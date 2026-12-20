"""
Las cuatro poses de los puestos, hechas a mano sobre el esqueleto `mixamo` de
MPFB y medidas contra los muebles del estudio.

    blender --background --factory-startup --python scripts/poses-mpfb.py [-- cafe sillon isla gamer] [--sin-render] [--sin-exportar]

Abre `cuarto.blend`, saca a la gente de antes y trae el cuerpo de referencia
(`blender/salida/gente/fabricio-cuerpo.blend`). Cada pose se arma con IK con
polo en brazos y piernas y Copy Rotation en manos y pies, contra objetivos
puestos sobre los muebles medidos; el tronco, la cabeza y los dedos van a
giros. Se hornea a giros sueltos (un cuadro por cuadro, sin restricciones), se
chequea contra los muebles y contra sí mismo con distancia de BVH y se exporta
como clip de `public/models/poses/`: centímetros, nombres `mixamorig:*` y
meshopt, como los de antes. Deja también la taza y el mate de
`public/models/objetos/` y las capturas de `blender/salida/gente/poses/`.

Ver specs/personajes.md.
"""
import importlib.util
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import time

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]
from mathutils.kdtree import KDTree  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUARTO = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'cuarto.blend')
CUERPO = os.path.join(RAIZ, 'blender', 'salida', 'gente', 'fabricio-cuerpo.blend')
REVISION = os.path.join(RAIZ, 'blender', 'salida', 'gente', 'poses')
CLIPS = os.path.join(RAIZ, 'public', 'models', 'poses')
OBJETOS = os.path.join(RAIZ, 'public', 'models', 'objetos')
#: Lo suelto del cuarto con su luz en los vértices: lo deja `hornear-cuarto.py`.
SUELTOS = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'sueltos.glb')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

FPS = 30
#: El aire que queda entre la piel y lo que toca: apoyado, sin hundirse.
APOYO = 0.0005
#: La suela: quien posa está descalzo y en el sitio va calzado. Medida en la gamer, con
#: el pie apoyado: la zapatilla baja 1,4 cm del pie desnudo. Sin esto se hundía eso.
SUELA = 0.015
#: Lo más que algo puede quedar adentro de un mueble o de sí mismo.
MAXIMO = 0.002
#: Cada cuántos cuadros se chequea.
CADA = 3
DEPURAR = "--depurar" in ARGS

#: puesto → acción del sitio, archivo y segundos del bucle.
POSES = {
    'cafe': dict(puesto='puesto_cafe', accion='cafe', archivo='pose-cafe.glb', segundos=5),
    'sillon': dict(puesto='puesto_sillon', accion='viendo', archivo='pose-viendo.glb', segundos=6),
    'isla': dict(puesto='puesto_isla', accion='tipeando', archivo='pose-tipeando.glb', segundos=5),
    'gamer': dict(puesto='puesto_gamer', accion='jugando', archivo='pose-jugando.glb', segundos=5),
}

spec = importlib.util.spec_from_file_location('chequeo', os.path.join(RAIZ, 'scripts', 'chequear-traspaso.py'))
chequeo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chequeo)
# Acá no se perdona nada: lo que pasa de cero se cuenta.
chequeo.TOLERANCIA_CUERPO = 0.0
chequeo.TOLERANCIA_EN_MANO = 0.0
chequeo.TOLERANCIA_ENTRE_MUSLOS = 0.0
chequeo.EN_LA_MANO = {}

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
LADOS = ('Left', 'Right')
DEDOS = ('Index', 'Middle', 'Ring', 'Pinky')
LADO = {'Left': 1, 'Right': -1}
#: Lo más que dobla cada falange, en grados: nudillo, medio y punta.
TOPE_DEDO = (90, 105, 80)
TOPE_PULGAR = (50, 60, 80)


def H(n):
    return 'mixamorig:' + n


def mm(x):
    return f'{x * 1000:.1f}'.replace('.', ',')


def campana(t, centro, ancho):
    """Un golpe suave de 0 a 1 y de vuelta, centrado en `centro` (en fase, con vuelta)."""
    d = (t - centro + 0.5) % 1.0 - 0.5
    return 0.5 * (1 + math.cos(math.pi * abs(d) / ancho)) if abs(d) < ancho else 0.0


def meseta(t, sube, arriba, baja, abajo):
    """De 0 a 1 entre `sube` y `arriba`, se queda, y vuelve entre `baja` y `abajo`."""
    def s(x):
        x = min(max(x, 0.0), 1.0)
        return x * x * (3 - 2 * x)
    if t < sube or t >= abajo:
        return 0.0
    if t < arriba:
        return s((t - sube) / (arriba - sube))
    if t < baja:
        return 1.0
    return 1.0 - s((t - baja) / (abajo - baja))


def rot(eje, grados):
    return Matrix.Rotation(math.radians(grados), 3, Vector(eje).normalized())


def nv(*v):
    return Vector(v).normalized()


def actualizar():
    bpy.context.view_layer.update()


# ---------------------------------------------------------------------------
# La escena


def abrir():
    bpy.ops.wm.open_mainfile(filepath=CUARTO)
    escena = bpy.context.scene
    escena.render.fps = FPS
    # La gente de antes no va: su esqueleto y sus poses son de Mixamo.
    for o in list(bpy.data.objects):
        if (o.type == 'ARMATURE' or (o.parent and o.parent.type == 'ARMATURE')
                or (o.type == 'MESH' and any(md.type == 'ARMATURE' for md in o.modifiers))):
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    with bpy.data.libraries.load(CUERPO, link=False) as (fuente, destino):
        destino.objects = [n for n in fuente.objects if n in ('fabricio_alto', 'fabricio_esqueleto')]
    col = bpy.data.collections.new('PosesMPFB')
    escena.collection.children.link(col)
    for o in destino.objects:
        col.objects.link(o)
    arm, malla = bpy.data.objects['fabricio_esqueleto'], bpy.data.objects['fabricio_alto']
    piel = bpy.data.materials.new('piel_revision')
    piel.diffuse_color = (0.80, 0.58, 0.46, 1)
    malla.data.materials.append(piel)
    return arm, malla


def obj(nombre):
    return bpy.data.objects[nombre]


def puntos(o):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    m = ev.to_mesh()
    co = np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get('co', co)
    mw = np.array(ev.matrix_world)
    ev.to_mesh_clear()
    co = co.reshape(-1, 3)
    return co @ mw[:3, :3].T + mw[:3, 3]


def de_nombre(*nombres):
    """Las mallas que se llaman así o, si el nombre termina en _, que empiezan así:
    los portafiltros sueltos son una pieza por grupo."""
    return [o for o in bpy.data.objects if o.type == 'MESH'
            and any(o.name == n or (n.endswith('_') and o.name.startswith(n)) for n in nombres)]


def puntos_de(*nombres):
    return np.vstack([puntos(o) for o in de_nombre(*nombres)])


def arbol(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    vs, fs = [], []
    for o in objs:
        ev = o.evaluated_get(dg)
        m = ev.to_mesh()
        mw = ev.matrix_world
        base = len(vs)
        vs += [mw @ v.co for v in m.vertices]
        fs += [[base + i for i in p.vertices] for p in m.polygons]
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, fs)


class Lugar:
    """El marco de un puesto: quien está ahí mira a -Y y su izquierda es +X."""

    def __init__(self, nombre):
        self.e = obj(nombre)
        self.m = self.e.matrix_world.copy()
        self.inv = self.m.inverted()

    def local(self, p):
        return self.inv @ Vector(p)

    def mundo(self, p):
        return self.m @ Vector(p)

    def locales(self, arr):
        m = np.array(self.inv)
        return arr @ m[:3, :3].T + m[:3, 3]

    def caja(self, objs):
        co = np.vstack([self.locales(puntos(o)) for o in objs])
        return co.min(axis=0), co.max(axis=0)

    def rayo(self, arbol_, desde, hacia, largo=3.0):
        o = self.mundo(desde)
        d = (self.m.to_3x3() @ Vector(hacia)).normalized()
        hit = arbol_.ray_cast(o, d, largo)[0]
        return None if hit is None else self.local(hit)


def informe(titulo, filas):
    print(f'\n[medidas] {titulo} (m, en el puesto: +x a la izquierda de quien está, -y adelante, z arriba)')
    for k, v in filas.items():
        if isinstance(v, (Vector, tuple, list, np.ndarray)):
            print(f'  {k:22s} ' + ' '.join(f'{c:7.3f}' for c in v))
        else:
            print(f'  {k:22s} {v:7.3f}')


# ---------------------------------------------------------------------------
# Las medidas de cada puesto, tomadas de los muebles


#: La campana con el cuerpo del portafiltro, y los mangos: juntos o, con los portafiltros sueltos, por grupo.
GRUPO = ('sanremo_grupos', 'sanremo_canasta_')
MANGOS = ('sanremo_mangos', 'sanremo_mango_')


def medir_cafe(L):
    grupos = L.locales(puntos_de(*GRUPO))
    # Los tres grupos se separan por x: el que queda frente a quien está parado.
    xs = np.sort(grupos[:, 0])
    cortes = [xs[0] - 1] + [(a + b) / 2 for a, b in zip(xs[:-1], xs[1:]) if b - a > 0.05] + [xs[-1] + 1]
    de, a = min(zip(cortes[:-1], cortes[1:]), key=lambda r: abs((r[0] + r[1]) / 2))

    def del_grupo(*nombres):
        p = L.locales(puntos_de(*nombres))
        return p[(p[:, 0] > de) & (p[:, 0] < a)]

    grupo = del_grupo(*GRUPO)
    picos = del_grupo('sanremo_picos', 'sanremo_pico_')
    mango = del_grupo(*MANGOS)
    # El mango es lo que sale del grupo hacia quien lo agarra.
    sale = mango[mango[:, 1] > grupo[:, 1].max() - 0.005]
    c = sale.mean(axis=0)
    eje = Vector(np.linalg.svd(sale - c)[2][0])
    if eje.y < 0:
        eje = -eje
    proy = (sale - c) @ np.array(eje)
    punta = Vector(c) + eje * float(proy.max())
    radio = float(np.median(np.linalg.norm(np.cross(sale - c, np.array(eje)), axis=1)))
    pico = Vector((picos[:, 0].mean(), picos[:, 1].mean(), picos[:, 2].min()))
    rejilla = L.rayo(arbol([obj('sanremo_rejilla'), obj('sanremo_bandeja'), obj('sanremo_bandeja_hueco')]),
                     pico - Vector((0, 0, 0.003)), (0, 0, -1))
    mesada = L.caja([obj('cocina_mesada_fondo')])
    m = dict(grupo_x=float(grupo[:, 0].mean()), grupo_abajo=float(grupo[:, 2].min()), grupo_frente=float(grupo[:, 1].max()),
             mango_punta=punta, mango_eje=eje, mango_radio=radio, mango_largo=float(proy.max() - proy.min()),
             pico=pico, rejilla=rejilla.z, hueco=pico.z - rejilla.z,
             bandeja_frente=float(L.caja([obj('sanremo_bandeja')])[1][1]), mesada_frente=float(mesada[1][1]),
             mesada=float(mesada[1][2]))
    informe('café: la San Remo, el grupo del medio', m)
    return m


def medir_sillon(L):
    sofa = [o for o in bpy.data.objects if o.name.startswith('sofa_') and o.type == 'MESH']
    t = arbol(sofa)
    asiento = {}
    for y in np.arange(-0.10, 0.65, 0.05):
        p = L.rayo(t, (0, y, 1.5), (0, 0, -1))
        if p is not None:
            asiento[round(float(y), 2)] = p.z
    respaldo = {}
    for z in np.arange(0.40, 0.75, 0.05):
        p = L.rayo(t, (0, -0.5, z), (0, 1, 0))
        if p is not None:
            respaldo[round(float(z), 2)] = p.y
    frente = L.rayo(t, (0, -1.2, 0.30), (0, 1, 0))
    alto = max(((L.rayo(t, (0, y, 1.5), (0, 0, -1)) or Vector()).z, y) for y in np.arange(0.4, 0.9, 0.01))
    alfombra = L.rayo(arbol([obj('alfombra_living')]), (0, -0.6, 1.0), (0, 0, -1))
    tele = L.caja([obj('tele_pantalla')])
    print('\n[medidas] sillón: el asiento, de adelante hacia atrás (y: z)')
    print('  ' + '  '.join(f'{y:+.2f}: {z:.3f}' for y, z in asiento.items()))
    print('[medidas] sillón: el frente del respaldo, de abajo hacia arriba (z: y)')
    print('  ' + '  '.join(f'{z:.2f}: {y:+.3f}' for z, y in respaldo.items()))
    m = dict(asiento=asiento[0.25], frente=frente.y, respaldo_50=respaldo[0.5], respaldo_70=respaldo[0.7],
             respaldo_alto=alto[0], respaldo_alto_y=float(alto[1]), alfombra=alfombra.z,
             tele=Vector((tele[0] + tele[1]) / 2), ratona=float(L.caja([obj('mesa_ratona_tapa')])[1][1]))
    informe('sillón', m)
    m['sofa'] = [o.name for o in sofa]
    return m


def medir_isla(L):
    asiento = L.rayo(arbol([obj('silla_1_asiento')]), (0, 0.0, 1.0), (0, 0, -1))
    respaldo = L.rayo(arbol([obj('silla_1_respaldo')]), (0, -0.5, 0.75), (0, 1, 0))
    tapa = L.rayo(arbol([obj('mesa_tapa_1')]), (0, -0.5, 1.0), (0, 0, -1))
    borde = L.rayo(arbol([obj('mesa_tapa_1')]), (0, 0.5, tapa.z - 0.01), (0, -1, 0))
    # En el cuarto publicado las teclas van en el cuerpo del teclado.
    teclas = L.caja([obj('teclado_1_teclas' if 'teclado_1_teclas' in bpy.data.objects else 'teclado_1_cuerpo')])
    pantalla = L.caja([obj('imac_1_pantalla')])
    m = dict(asiento=asiento.z, asiento_frente=float(L.caja([obj('silla_1_asiento')])[0][1]), respaldo=respaldo.y,
             tapa=tapa.z, borde=borde.y, teclas_lo=teclas[0], teclas_hi=teclas[1],
             pantalla=Vector((pantalla[0] + pantalla[1]) / 2), piso=0.0)
    informe('isla: la silla, la mesa y el teclado del iMac', m)
    return m


def medir_gamer(L):
    asiento = L.rayo(arbol([obj(n) for n in ('silla_gamer_asiento', 'silla_gamer_asiento_pano')]), (0, -0.05, 1.0), (0, 0, -1))
    respaldo = L.rayo(arbol([obj(n) for n in ('silla_gamer_respaldo', 'silla_gamer_respaldo_pano', 'silla_gamer_cojin_lumbar')]),
                      (0, -0.5, asiento.z + 0.25), (0, 1, 0))
    brazos = L.caja([obj('silla_gamer_brazos_almohadillas')])
    tapa = L.rayo(arbol([obj('gamer_mesa')]), (0, -0.6, 1.0), (0, 0, -1))
    borde = L.rayo(arbol([obj('gamer_mesa')]), (0, 0.3, tapa.z - 0.002), (0, -1, 0))
    teclas = L.caja([obj('setup_teclas')])
    mouse = L.caja([obj('setup_mouse_cuerpo')])
    apoyapies = L.caja([obj('gamer_apoyapies')])
    pantalla = L.caja([obj('setup_pantalla')])
    m = dict(asiento=asiento.z, respaldo=respaldo.y, brazos_alto=float(brazos[1][2]), brazos_x=float(brazos[1][0]),
             brazos_frente=float(brazos[0][1]), tapa=tapa.z, borde=borde.y, teclas_lo=teclas[0], teclas_hi=teclas[1],
             mouse_lo=mouse[0], mouse_hi=mouse[1], apoyapies=float(apoyapies[1][2]),
             apoyapies_y=(float(apoyapies[0][1]), float(apoyapies[1][1])), pantalla=Vector((pantalla[0] + pantalla[1]) / 2))
    informe('gamer: la silla, el set y el apoyapiés', m)
    return m


# ---------------------------------------------------------------------------
# El cuerpo: el tronco y los dedos a giros; brazos y piernas, a dos huesos


class Rig:
    def __init__(self, arm, malla):
        self.arm, self.malla = arm, malla
        self.pb = arm.pose.bones
        for p in self.pb:
            p.rotation_mode = 'QUATERNION'
        self.R = {b.name: b.matrix_local.copy() for b in arm.data.bones}
        self.padre = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
        self.orden = []

        def bajar(b):
            self.orden.append(b.name)
            for c in b.children:
                bajar(c)

        for b in arm.data.bones:
            if b.parent is None:
                bajar(b)
        self.largo = {b.name: b.length for b in arm.data.bones}
        nombres = [g.name for g in malla.vertex_groups]
        self.hueso_v = np.array([nombres[max(v.groups, key=lambda g: g.weight).group] if len(v.groups) else ''
                                 for v in malla.data.vertices])
        self.base = {}
        self.marco_mano = {lado: self.marco_mano_reposo(lado) for lado in LADOS}
        self.bisagra = {}
        for lado in LADOS:
            self.bisagra[lado + 'Arm'] = self.eje_bisagra(lado + 'Arm', lado + 'ForeArm')
            self.bisagra[lado + 'UpLeg'] = self.eje_bisagra(lado + 'UpLeg', lado + 'Leg')

    def cabeza(self, n):
        return self.R[H(n)].translation.copy()

    def dir_reposo(self, n):
        return (self.R[H(n)].to_3x3() @ Y).normalized()

    def eje_bisagra(self, sup, inf):
        u, f = self.dir_reposo(sup), self.dir_reposo(inf)
        return u.cross(f).normalized(), math.degrees(u.angle(f))

    def marco_mano_reposo(self, lado):
        """Hacia dónde van los dedos (d), mira la palma (n) y está el pulgar (t), en reposo."""
        d = (self.cabeza(lado + 'HandMiddle1') - self.cabeza(lado + 'Hand')).normalized()
        t = self.cabeza(lado + 'HandIndex1') - self.cabeza(lado + 'HandPinky1')
        t = (t - t.dot(d) * d).normalized()
        n = d.cross(t) if lado == 'Left' else t.cross(d)
        return d, n, t

    # --- el tronco, a giros sobre ejes del puesto

    def reset(self):
        self.base = {n: Matrix.Identity(4) for n in self.R}

    def pose_fk(self, n):
        p = self.padre[n]
        B = self.base.get(n, Matrix.Identity(4))
        if p is None:
            return self.R[n] @ B
        return self.pose_fk(p) @ (self.R[p].inverted() @ self.R[n]) @ B

    def girar(self, n, eje, grados):
        """Gira el hueso sobre su cabeza, alrededor de un eje del puesto."""
        n = H(n)
        P = self.pose_fk(n)
        A3 = (P @ self.base[n].inverted()).to_3x3()
        self.base[n] = (A3.transposed() @ rot(eje, grados) @ A3).to_4x4() @ self.base[n]

    def poner_cadera(self, lugar, giros):
        """La cabeza de la cadera en `lugar`, girada en orden por `giros` (ejes del puesto)."""
        n = H('Hips')
        Q = Matrix.Identity(3)
        for eje, g in giros:
            Q = rot(eje, g) @ Q
        P = Matrix.Translation(Vector(lugar)) @ (Q @ self.R[n].to_3x3()).to_4x4()
        self.base[n] = self.R[n].inverted() @ P

    def ojos(self):
        P = self.pose_fk(H('Head'))
        return P.translation + P.to_3x3() @ Vector((0, 0.09, 0.085)), (P.to_3x3() @ Z).normalized()

    def mirar(self, objetivo, reparto=(0.4, 0.6), vueltas=3):
        """Cuello y cabeza hacia `objetivo`: primero de costado, después arriba o abajo."""
        for _ in range(vueltas):
            ojos, cara = self.ojos()
            hacia = (Vector(objetivo) - ojos).normalized()
            giro = math.degrees(math.atan2(-hacia.x, -hacia.y) - math.atan2(-cara.x, -cara.y))
            giro = (giro + 180) % 360 - 180
            for n, r in zip(('Neck', 'Head'), reparto):
                self.girar(n, Z, -giro * r)
            ojos, cara = self.ojos()
            costado = cara.cross(Z).normalized()
            arriba = math.degrees(math.asin(max(-1, min(1, hacia.z))) - math.asin(max(-1, min(1, cara.z))))
            for n, r in zip(('Neck', 'Head'), reparto):
                self.girar(n, costado, arriba * r)

    # --- un miembro de dos huesos: el IK lo confirma

    def miembro(self, sup, inf, fin, objetivo, polo, orientacion=None):
        """
        Lleva la punta de `inf` a `objetivo`, con el codo o la rodilla hacia
        `polo`, doblando sólo por la bisagra del reposo. `orientacion` (3x3, en
        el puesto) es la de `fin`: el giro sobre su eje que pide la mano o el pie
        lo hace el antebrazo o la pierna, no la muñeca ni el tobillo.
        """
        hs, hi, hf = H(sup), H(inf), H(fin)
        a, b = self.largo[hs], self.largo[hi]
        A = self.pose_fk(self.padre[hs]) @ (self.R[self.padre[hs]].inverted() @ self.R[hs])
        S = A.translation
        d = Vector(objetivo) - S
        alcanza = d.length <= (a + b) * 0.995
        c = min(d.length, (a + b) * 0.995)
        d.normalize()
        p = Vector(polo) - S
        p = (p - p.dot(d) * d).normalized()
        x = (a * a - b * b + c * c) / (2 * c)
        E = S + d * x + p * math.sqrt(max(a * a - x * x, 0.0))
        W = S + d * c
        u_n, f_n = (E - S).normalized(), (W - E).normalized()
        h_r, ang_r = self.bisagra[sup]
        u_r = self.dir_reposo(sup)
        h_n = u_n.cross(f_n).normalized()
        F_r = Matrix((u_r, h_r, u_r.cross(h_r))).transposed()
        F_n = Matrix((u_n, h_n, u_n.cross(h_n))).transposed()
        P_sup3 = F_n @ F_r.transposed() @ self.R[hs].to_3x3()
        self.base[hs] = (A.to_3x3().transposed() @ P_sup3).to_4x4()
        dobla = math.degrees(u_n.angle(f_n)) - ang_r
        h_loc = self.R[hi].to_3x3().transposed() @ h_r
        rel_i = self.R[hs].to_3x3().transposed() @ self.R[hi].to_3x3()
        rel_f = self.R[hi].to_3x3().transposed() @ self.R[hf].to_3x3()
        eje_f = (rel_f.transposed() @ Y).normalized()
        tau = 0.0
        for _ in range(4):
            B_i = rot(h_loc, dobla) @ rot(Y, tau)
            P_i3 = P_sup3 @ rel_i @ B_i
            if orientacion is None:
                break
            q = ((P_i3 @ rel_f).transposed() @ orientacion).to_quaternion()
            tw = 2 * math.degrees(math.atan2(Vector((q.x, q.y, q.z)).dot(eje_f), q.w))
            tw = (tw + 180) % 360 - 180
            if abs(tw) < 0.01:
                break
            tau += tw
        self.base[hi] = B_i.to_4x4()
        if orientacion is not None:
            self.base[hf] = ((P_sup3 @ rel_i @ B_i @ rel_f).transposed() @ orientacion).to_4x4()
        return dict(hombro=S, codo=E, punta=W, tau=tau, dobla=dobla + ang_r, alcanza=alcanza)

    def orientacion_mano(self, lado, dedos, palma):
        """La mano con los dedos hacia `dedos` y la palma mirando a `palma` (en el puesto)."""
        d_r, n_r, t_r = self.marco_mano[lado]
        d = Vector(dedos).normalized()
        n = Vector(palma)
        n = (n - n.dot(d) * d).normalized()
        t = n.cross(d) if lado == 'Left' else d.cross(n)
        F_r = Matrix((d_r, n_r, t_r)).transposed()
        F_n = Matrix((d, n, t)).transposed()
        return F_n @ F_r.transposed() @ self.R[H(lado + 'Hand')].to_3x3()

    def muneca_para(self, lado, dedo, punto, orientacion, corrimiento=Vector()):
        """Dónde va la muñeca para que el nudillo de `dedo` caiga en `punto` (+ `corrimiento`) con la mano así orientada."""
        R = orientacion @ self.R[H(lado + 'Hand')].to_3x3().transposed()
        return Vector(punto) + Vector(corrimiento) - R @ (self.cabeza(f'{lado}Hand{dedo}1') - self.cabeza(lado + 'Hand'))

    def orientacion_pie(self, lado, rumbo=0.0, punta=0.0):
        """El pie del reposo, girado `rumbo` grados (+ hacia la izquierda) y con la punta `punta` grados hacia abajo."""
        M = rot(Z, rumbo)
        return rot(M @ X, -punta) @ M @ self.R[H(lado + 'Foot')].to_3x3()

    # --- los dedos

    def dedo(self, lado, dedo, angulos, abre=0.0):
        """Flexión de cada falange (grados, hacia la palma) y apertura del primero (+ hacia el pulgar)."""
        n_r = self.marco_mano[lado][1]
        for i, g in enumerate(angulos, 1):
            g = max(-5.0, min(g, TOPE_DEDO[i - 1]))
            hn = H(f'{lado}Hand{dedo}{i}')
            R3t = self.R[hn].to_3x3().transposed()
            M = rot(R3t @ self.dir_reposo(f'{lado}Hand{dedo}{i}').cross(n_r).normalized(), g)
            if i == 1 and abre:
                M = rot(R3t @ n_r, abre * LADO[lado]) @ M
            self.base[hn] = M.to_4x4()

    def pulgar(self, lado, flexion, cruce=0.0, giro=0.0):
        """El pulgar: flexión de sus falanges hacia la palma, cruce sobre ella y giro del primero."""
        n_r = self.marco_mano[lado][1]
        for i, g in enumerate(flexion, 1):
            g = max(-5.0, min(g, TOPE_PULGAR[i - 1]))
            hn = H(f'{lado}HandThumb{i}')
            d = self.dir_reposo(f'{lado}HandThumb{i}')
            R3t = self.R[hn].to_3x3().transposed()
            M = rot(R3t @ d.cross(n_r).normalized(), g)
            if i == 1:
                M = rot(R3t @ n_r, -cruce * LADO[lado]) @ rot(Y, giro * LADO[lado]) @ M
            self.base[hn] = M.to_4x4()

    def aplicar(self):
        for n, B in self.base.items():
            self.pb[n].matrix_basis = B


# ---------------------------------------------------------------------------
# Objetivos, restricciones y horneado


class Objetivos:
    """Los Empty de las restricciones, colgados de la armadura: en el puesto."""

    def __init__(self, rig):
        self.rig = rig
        self.e = {}
        self.ik = {}
        self.restricciones = []

    def vacio(self, nombre):
        if nombre not in self.e:
            e = bpy.data.objects.new(nombre, None)
            bpy.context.scene.collection.objects.link(e)
            e.parent = self.rig.arm
            e.matrix_parent_inverse = Matrix.Identity(4)
            self.e[nombre] = e
        return self.e[nombre]

    def poner(self, nombre, lugar, giro=None):
        M = (giro if giro is not None else Matrix.Identity(3)).to_4x4()
        M.translation = Vector(lugar)
        self.vacio(nombre).matrix_basis = M

    def armar(self, miembros):
        """IK con polo en el segundo hueso de cada miembro y Copy Rotation en la mano o el pie."""
        pb = self.rig.pb
        for _, inf, fin in miembros:
            ik = pb[H(inf)].constraints.new('IK')
            ik.name = 'ik_mpfb'
            ik.target = self.vacio(f'ik_{inf}')
            ik.pole_target = self.vacio(f'polo_{inf}')
            ik.chain_count = 2
            ik.use_tail = True
            ik.use_stretch = False
            ik.iterations = 500
            cr = pb[H(fin)].constraints.new('COPY_ROTATION')
            cr.name = 'giro_mpfb'
            cr.target = self.vacio(f'giro_{fin}')
            cr.target_space = cr.owner_space = 'WORLD'
            self.ik[inf] = ik
            self.restricciones += [(H(inf), ik), (H(fin), cr)]

    def silenciar(self, si):
        for _, c in self.restricciones:
            c.mute = si

    def angulos_de_polo(self, miembros, a_mano, evaluar):
        """
        El `pole_angle` de cada IK: el que deja el codo o la rodilla y el giro
        del antebrazo donde los puso la solución a mano. Se busca, no se deduce:
        depende de la caída del hueso en reposo.
        """
        rig = self.rig

        def error(inf):
            evaluar()
            P, A = rig.pb[H(inf)].matrix, a_mano[H(inf)]
            return (P.translation - A.translation).length + 0.05 * (P.to_3x3() @ X - A.to_3x3() @ X).length

        for _, inf, _ in miembros:
            ik = self.ik[inf]
            mejor = min((error_de(ik, math.radians(g), error, inf), g) for g in range(-180, 180, 10))
            g, paso = mejor[1], 5.0
            while paso > 0.01:
                g = min((g - paso, g, g + paso), key=lambda x: error_de(ik, math.radians(x), error, inf))
                paso /= 2
            ik.pole_angle = math.radians(g)

    def quitar(self):
        for n, c in self.restricciones:
            self.rig.pb[n].constraints.remove(c)
        self.restricciones = []
        for e in self.e.values():
            bpy.data.objects.remove(e, do_unlink=True)
        self.e = {}


def error_de(ik, angulo, error, inf):
    ik.pole_angle = angulo
    return error(inf)


def leer_bases(rig):
    """Las bases que deja la pose evaluada, restricciones incluidas: lo que se hornea."""
    P = {n: rig.pb[n].matrix.copy() for n in rig.orden}
    salida = {}
    for n in rig.orden:
        p = rig.padre[n]
        B = rig.R[n].inverted() @ P[n] if p is None else (P[p] @ rig.R[p].inverted() @ rig.R[n]).inverted() @ P[n]
        salida[n] = (B.to_quaternion().normalized(), B.translation.copy())
    return salida


def grabar(arm, nombre, cuadros, escala=1.0):
    """Una acción con una clave por cuadro: el giro de cada hueso y el lugar de la cadera."""
    accion = bpy.data.actions.new(nombre)
    ad = arm.animation_data_create()
    ad.action = accion
    ref = cuadros[0]
    for f, bases in enumerate(cuadros):
        for n, (q, t) in bases.items():
            pb = arm.pose.bones[n]
            pb.rotation_quaternion = -q if q.dot(ref[n][0]) < 0 else q
            pb.keyframe_insert('rotation_quaternion', frame=f, group=n)
            if n == H('Hips'):
                pb.location = t * escala
                pb.keyframe_insert('location', frame=f, group=n)
    for fc in chequeo.curvas(accion):
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR'
    return accion


# ---------------------------------------------------------------------------
# Contactos y chequeos


class Muebles:
    def __init__(self, excluir):
        t0 = time.time()
        self.todos = chequeo.obstaculos(bpy.context.evaluated_depsgraph_get(), excluir)
        self.por_nombre = {ob['obj'].name: ob for ob in self.todos}
        print(f'\n[muebles] {len(self.todos)} mallas que chocan, en {time.time() - t0:.1f} s')

    def de(self, nombres):
        return [self.por_nombre[n] for n in nombres if n in self.por_nombre]

    def empiezan(self, *prefijos):
        return [ob for ob in self.todos if ob['obj'].name.startswith(prefijos)]


def con_signo(co, obs, margen=0.03):
    """La distancia con signo de cada punto al mueble más cercano de `obs`: negativa adentro (como `chequear-traspaso.py`)."""
    d = np.full(len(co), np.inf)
    for ob in obs:
        cerca = np.nonzero(np.all((co >= ob['min'] - margen) & (co <= ob['max'] + margen), axis=1))[0]
        for i in cerca:
            v = Vector(co[i])
            punto, normal, _, dist = ob['bvh'].find_nearest(v, margen + 0.01)
            if punto is None:
                continue
            if (v - punto).dot(normal) < 0 and chequeo.encerrado(ob['bvh'], v):
                dist = -dist
            d[i] = min(d[i], dist)
    return d


def hundido(co, nombres, obs):
    """El punto más adentro de un mueble, sin tolerancia: (m, quién, en qué)."""
    peor = (0.0, '', '', None)
    lo, hi = co.min(axis=0), co.max(axis=0)
    for ob in obs:
        if np.any(ob['max'] + 0.01 < lo) or np.any(ob['min'] - 0.01 > hi):
            continue
        for i in np.nonzero(np.all((co >= ob['min'] - 1e-4) & (co <= ob['max'] + 1e-4), axis=1))[0]:
            v = Vector(co[i])
            punto, normal, _, dist = ob['bvh'].find_nearest(v, 0.5)
            if punto is None or (v - punto).dot(normal) >= 0 or dist <= peor[0]:
                continue
            if chequeo.encerrado(ob['bvh'], v):
                peor = (dist, nombres[i], ob['obj'].name, v)
    return peor


def cuerpo_mundo(rig):
    return chequeo.vertices_mundo(rig.malla, bpy.context.evaluated_depsgraph_get())


def vertices_de(rig, huesos):
    return np.nonzero(np.isin(rig.hueso_v, [H(h) for h in huesos]))[0]


def de_la_mano(lado, dedo):
    return [f'{lado}Hand{dedo}{i}' for i in (1, 2, 3)]


# ---------------------------------------------------------------------------
# Lo que llevan en la mano: la taza y el mate


def torno(perfil, lados):
    """Un sólido de revolución cerrado: (radio, alto, material), de abajo hacia arriba, con radio 0 en las puntas."""
    bm = bmesh.new()
    anillos = []
    for r, z, _ in perfil:
        if r == 0:
            anillos.append([bm.verts.new((0, 0, z))])
        else:
            anillos.append([bm.verts.new((r * math.cos(2 * math.pi * k / lados), r * math.sin(2 * math.pi * k / lados), z))
                            for k in range(lados)])
    for i in range(len(anillos) - 1):
        a, b, mat = anillos[i], anillos[i + 1], perfil[i + 1][2]
        for k in range(lados):
            k2 = (k + 1) % lados
            if len(a) == 1:
                f = bm.faces.new((a[0], b[k], b[k2]))
            elif len(b) == 1:
                f = bm.faces.new((a[k], a[k2], b[0]))
            else:
                f = bm.faces.new((a[k], a[k2], b[k2], b[k]))
            f.material_index = mat
    return bm


def tubo(bm, camino, radio, lados, mat):
    """Un tubo cerrado a lo largo de `camino`."""
    anillos = []
    for i, p in enumerate(camino):
        t = (Vector(camino[min(i + 1, len(camino) - 1)]) - Vector(camino[max(i - 1, 0)])).normalized()
        a = t.cross(Z if abs(t.z) < 0.9 else X).normalized()
        b = t.cross(a)
        anillos.append([bm.verts.new(Vector(p) + radio * (math.cos(2 * math.pi * k / lados) * a + math.sin(2 * math.pi * k / lados) * b))
                        for k in range(lados)])
    for a, b in zip(anillos[:-1], anillos[1:]):
        for k in range(lados):
            bm.faces.new((a[k], a[(k + 1) % lados], b[(k + 1) % lados], b[k])).material_index = mat
    bm.faces.new(list(reversed(anillos[0]))).material_index = mat
    bm.faces.new(anillos[-1]).material_index = mat


def material(nombre, color, rugosidad=0.5):
    m = bpy.data.materials.get(nombre) or bpy.data.materials.new(nombre)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Metallic'].default_value = 0.0
        bsdf.inputs['Roughness'].default_value = rugosidad
    return m


def a_objeto(nombre, bm, mats):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o['ot_sin_choque'] = True
    return o


def hacer_taza(alto):
    """Un pocillo de espresso de loza con su café; `alto` sale del hueco bajo el pico. El asa, hacia +x."""
    r0, r1 = 0.020, 0.029
    perfil = [(0, 0, 0), (r0, 0, 0), (r0 + 0.002, 0.003, 0), (r1 - 0.004, alto * 0.45, 0), (r1, alto, 0),
              (r1 - 0.003, alto, 0), (r1 - 0.007, alto * 0.62, 0), (0.0, alto * 0.62, 1)]
    bm = torno(perfil, 16)
    c = Vector((r1 - 0.002 + 0.010, 0, alto * 0.56))
    tubo(bm, [c + Vector((0.010 * math.cos(a), 0, 0.012 * math.sin(a))) for a in np.radians(np.linspace(-120, 120, 9))],
         0.0032, 6, 0)
    return a_objeto('taza', bm, [material('taza_loza', (0.86, 0.84, 0.80), 0.35), material('taza_cafe', (0.20, 0.10, 0.05), 0.25)])


def hacer_mate():
    """Un mate de calabaza, 7 cm, con virola y bombilla."""
    perfil = [(0, 0, 0), (0.019, 0, 0), (0.026, 0.005, 0), (0.033, 0.020, 0), (0.034, 0.034, 0), (0.030, 0.050, 0),
              (0.026, 0.060, 1), (0.027, 0.066, 1), (0.026, 0.070, 1), (0.022, 0.069, 2), (0, 0.067, 2)]
    bm = torno(perfil, 14)
    base = Vector((0.004, 0.0, 0.030))
    punta = base + Vector((0.036, 0.0, 0.112))
    tubo(bm, [base, base + (punta - base) * 0.88, punta + Vector((0.009, 0.0, 0.003))], 0.0032, 6, 1)
    return a_objeto('mate', bm, [material('mate_calabaza', (0.33, 0.19, 0.09), 0.7),
                                 material('mate_virola', (0.62, 0.62, 0.64), 0.3),
                                 material('mate_yerba', (0.30, 0.38, 0.12), 0.9)])


class EnLaMano:
    """Un objeto colgado de la mano como lo cuelga el sitio: centro y medidas en los ejes del hueso, sin su escala."""

    def __init__(self, rig, cosa, lado):
        self.rig, self.cosa, self.lado, self.hueso = rig, cosa, lado, H(lado + 'Hand')
        self.centro = None
        #: Cómo están sus ejes en la mano, o None si son los de la mano (`fijar`).
        self.giro = None
        self.original = [v.co.copy() for v in cosa.data.vertices]

    def colocar(self, mundo, ejes=None):
        """Como `fijar`, desde la forma con que nació: se puede probar más de un lugar."""
        for v, c in zip(self.cosa.data.vertices, self.original):
            v.co = c
        self.cosa.matrix_world = mundo
        self.fijar(mundo, ejes)

    def mano(self):
        P = self.rig.arm.matrix_world @ self.rig.pb[self.hueso].matrix
        M = P.to_3x3().normalized().to_4x4()
        M.translation = P.translation
        return M

    def fijar(self, mundo, ejes=None):
        """
        Pasa sus vértices a los ejes de la mano de este momento, centrados en su
        caja. Con `ejes` (3 × 3, en el mundo), a esos: la caja queda derecha con
        el objeto y no con la mano, y `giro` dice cómo van en ella. Es lo que
        necesita el mouse, que se apoya en el pad con la mano inclinada.
        """
        mano = self.mano()
        if ejes is None:
            M, E = mano.inverted() @ mundo, None
            self.giro = None
        else:
            E = ejes.normalized()
            self.giro = (mano.to_3x3().transposed() @ E).to_quaternion()
            M = E.transposed().to_4x4() @ mundo
        co = np.array([tuple(M @ v.co) for v in self.cosa.data.vertices])
        lo, hi = co.min(axis=0), co.max(axis=0)
        c = Vector((lo + hi) / 2)
        self.centro = c if E is None else mano.inverted() @ (E @ c)
        self.medidas = Vector(hi - lo)
        for v, p in zip(self.cosa.data.vertices, co):
            v.co = Vector(p) - c
        self.cosa.data.update()
        self.seguir()

    def seguir(self):
        if self.centro is not None:
            m = self.mano() @ Matrix.Translation(self.centro)
            self.cosa.matrix_world = m if self.giro is None else m @ self.giro.to_matrix().to_4x4()

    def puntos(self):
        mw = np.array(self.cosa.matrix_world)
        co = np.array([tuple(v.co) for v in self.cosa.data.vertices])
        return co @ mw[:3, :3].T + mw[:3, 3]

    def arbol(self):
        return BVHTree.FromPolygons([Vector(p) for p in self.puntos()], [list(p.vertices) for p in self.cosa.data.polygons])


def hacer_raton():
    """
    El mouse del set gamer, en el mundo y donde está en el cuarto. Con la luz
    que le dejó `hornear-cuarto.py` en los vértices (`sueltos.glb`), y su
    material `suelto`, que el sitio dibuja como lo suelto del cuarto. Las
    piezas del cuarto se esconden: desde acá lo lleva la mano.
    """
    piezas = [o for o in bpy.data.objects if o.type == 'MESH' and o.get('ot_suelto') == 'mouse']
    if not piezas:
        raise SystemExit('[gamer] el cuarto no tiene el mouse marcado (ot_suelto): ¿es de antes de armar-cuarto.py?')
    aca = np.vstack([puntos(o) for o in piezas])
    for o in piezas:
        o.hide_render = True
        o.hide_set(True)
    if not os.path.exists(SUELTOS):
        print('[gamer] AVISO: falta sueltos.glb; el mouse va gris y sin su luz (corré hornear-cuarto.py)')
        dg = bpy.context.evaluated_depsgraph_get()
        bm = bmesh.new()
        for o in piezas:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
            me.transform(o.matrix_world)
            bm.from_mesh(me)
            bpy.data.meshes.remove(me)
        for f in bm.faces:
            f.material_index = 0
        return a_objeto('raton', bm, [material('raton_gris', (0.05, 0.05, 0.06), 0.5)])
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SUELTOS)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    raton = next(o for o in nuevos if o.type == 'MESH' and o.name.startswith('suelto_mouse'))
    mw = raton.matrix_world.copy()
    raton.parent = None
    raton.matrix_world = Matrix.Identity(4)
    raton.data.transform(mw)
    for o in nuevos:
        if o is not raton:
            bpy.data.objects.remove(o)
    # El horneado tiene que ser de este mismo armado del cuarto.
    co = np.array([tuple(v.co) for v in raton.data.vertices])
    corre = (aca.min(axis=0) + aca.max(axis=0)) / 2 - (co.min(axis=0) + co.max(axis=0)) / 2
    if np.linalg.norm(corre) > 0.001:
        print(f'[gamer] AVISO: el mouse de sueltos.glb está {mm(float(np.linalg.norm(corre)))} mm corrido: horneá el cuarto de nuevo')
    raton.data.transform(Matrix.Translation(Vector(corre.tolist())))
    capa = raton.data.color_attributes.active_color
    if capa is None:
        raise SystemExit('[gamer] el mouse de sueltos.glb vino sin color en los vértices')
    for m in list(raton.data.materials):
        if m is not None and m.users <= 1:
            bpy.data.materials.remove(m)
    raton.data.materials.clear()
    viejo = bpy.data.materials.get('suelto')
    if viejo:
        bpy.data.materials.remove(viejo)
    suelto = bpy.data.materials.new('suelto')
    suelto.use_nodes = True
    atributo = suelto.node_tree.nodes.new('ShaderNodeVertexColor')
    atributo.layer_name = capa.name
    suelto.node_tree.links.new(atributo.outputs['Color'], suelto.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    raton.data.materials.append(suelto)
    raton.name = raton.data.name = 'raton'
    raton['ot_sin_choque'] = True
    return raton


def exportar_objeto(cosa, nombre):
    """En los ejes del hueso y sin pasar a Y arriba: el sitio lo cuelga tal cual en `centro`."""
    crudo = os.path.join(REVISION, f'{nombre}-crudo.glb')
    final = os.path.join(OBJETOS, f'{nombre}.glb')
    guardado = cosa.matrix_world.copy()
    cosa.matrix_world = Matrix.Identity(4)
    bpy.ops.object.select_all(action='DESELECT')
    cosa.select_set(True)
    bpy.context.view_layer.objects.active = cosa
    bpy.ops.export_scene.gltf(filepath=crudo, export_format='GLB', use_selection=True, export_yup=False,
                              export_apply=True, export_animations=False, export_skins=False)
    cosa.matrix_world = guardado
    node = shutil.which('node')
    if node is None or subprocess.run([node, 'scripts/preparar-objeto.mjs', crudo, final], cwd=RAIZ).returncode != 0:
        raise SystemExit(f'[objetos] no se pudo comprimir {crudo}')
    tris = sum(len(p.vertices) - 2 for p in cosa.data.polygons)
    print(f'[objetos] {final}: {tris} triángulos, {os.path.getsize(final) / 1024:.1f} KB')


# ---------------------------------------------------------------------------
# Las poses. Cada una es una función del instante t (0 a 1, con vuelta) que
# pone el tronco, los objetivos y los dedos. Los números salen de los muebles.


class Pose:
    momento = 0.5
    miembros = [(l + 'Arm', l + 'ForeArm', l + 'Hand') for l in LADOS] + [(l + 'UpLeg', l + 'Leg', l + 'Foot') for l in LADOS]
    cosa = None

    def __init__(self, rig, objetivos, L, m, muebles):
        self.rig, self.ob, self.L, self.m, self.muebles = rig, objetivos, L, m, muebles
        self.ajuste = {}
        self.soluciones = {}

    def poner(self, t):
        rig = self.rig
        rig.reset()
        self.tronco(t)
        for lado, (punta, polo, giro) in self.piernas(t).items():
            self.objetivo(lado + 'Leg', lado + 'Foot', rig.miembro(lado + 'UpLeg', lado + 'Leg', lado + 'Foot', punta, polo, giro), giro)
        for lado, (punta, polo, giro) in self.brazos(t).items():
            self.objetivo(lado + 'ForeArm', lado + 'Hand', rig.miembro(lado + 'Arm', lado + 'ForeArm', lado + 'Hand', punta, polo, giro), giro)
        self.manos(t)
        rig.aplicar()

    def evaluar(self, t):
        self.poner(t)
        actualizar()
        if self.cosa:
            self.cosa.seguir()
        return cuerpo_mundo(self.rig)

    def objetivo(self, inf, fin, s, giro):
        self.ob.poner(f'ik_{inf}', s['punta'])
        medio = (s['hombro'] + s['punta']) / 2
        self.ob.poner(f'polo_{inf}', s['codo'] + (s['codo'] - medio).normalized() * 0.3)
        self.ob.poner(f'giro_{fin}', Vector(), giro)
        self.soluciones[inf] = s

    # --- contactos: se asientan en t = 0 y valen para todo el bucle

    def holgura(self, co, huesos, obs):
        idx = vertices_de(self.rig, huesos)
        d = con_signo(co[idx], obs)
        return float(d.min()) if len(d) else math.inf

    def asentar(self, clave, huesos, obs, eje, vueltas=4, hueco=APOYO, solo_si_hunde=False):
        """Corre `self.ajuste[clave]` sobre `eje` hasta que `huesos` queden a `hueco` de `obs`."""
        for _ in range(vueltas):
            d = self.holgura(self.evaluar(0.0), huesos, obs)
            if DEPURAR: print("    asentar", clave, huesos[0], d, tuple(round(c, 3) for c in self.ajuste.get(clave, Vector())))
            if d == math.inf and not solo_si_hunde:
                # Lejos de todo: se arrima de a 2,5 cm.
                self.ajuste[clave] = self.ajuste.get(clave, Vector()) - Vector(eje) * 0.025
                continue
            if d == math.inf or abs(d - hueco) < 0.0002 or (solo_si_hunde and d >= hueco):
                break
            self.ajuste[clave] = self.ajuste.get(clave, Vector()) + Vector(eje) * (hueco - d)
        return d

    def curvar(self, lado, dedos, contra, maximo=1.6, hueco=APOYO):
        """
        Cada dedo se cierra hasta tocar `contra` con `hueco` de aire, por
        bisección sobre su curva base: {dedo: (escala, holgura)}.
        """
        lo = {k: 0.0 for k in dedos}
        hi = {k: maximo for k in dedos}
        idx = {k: vertices_de(self.rig, [f'{lado}HandThumb{i}' for i in (1, 2, 3)] if k == 'Thumb' else de_la_mano(lado, k))
               for k in dedos}
        for _ in range(11):
            for k in dedos:
                self.ajuste[('curva', lado, k)] = (lo[k] + hi[k]) / 2
            co = self.evaluar(0.0)
            for k in dedos:
                d = float(np.min(contra(co[idx[k]])))
                if d >= hueco:
                    lo[k] = self.ajuste[('curva', lado, k)]
                else:
                    hi[k] = self.ajuste[('curva', lado, k)]
        for k in dedos:
            self.ajuste[('curva', lado, k)] = lo[k]
        co = self.evaluar(0.0)
        return {k: (lo[k], float(np.min(contra(co[idx[k]])))) for k in dedos}

    def dedos(self, lado, base, pulgar=None, extra=None, levanta=None):
        """
        La curva base de cada dedo por la escala que dejó `curvar`, más lo que suma el instante.
        `levanta` sube un dedo entero desde el nudillo, en grados: estirarlo con la mano
        inclinada baja la yema en vez de subirla.
        """
        extra, levanta = extra or {}, levanta or {}
        for dedo, (angulos, abre) in base.items():
            s = self.ajuste.get(('curva', lado, dedo), 1.0) + extra.get(dedo, 0.0)
            fijas = self.ajuste.get(('falanges', lado, dedo))
            g = [g * (1 + extra.get(dedo, 0.0)) for g in fijas] if fijas else [g * s for g in angulos]
            g[0] -= levanta.get(dedo, 0.0)
            self.rig.dedo(lado, dedo, g, abre)
        if pulgar:
            flex, cruce, giro = pulgar
            s = self.ajuste.get(('curva', lado, 'Thumb'), 1.0) + extra.get('Thumb', 0.0)
            fijas = self.ajuste.get(('falanges', lado, 'Thumb'))
            self.rig.pulgar(lado, [g * (1 + extra.get('Thumb', 0.0)) for g in fijas] if fijas else [g * s for g in flex],
                            cruce + self.ajuste.get(('cruce', lado), 0.0),
                            giro + self.ajuste.get(('giro_pulgar', lado), 0.0))

    def apoyar_pulgar(self, lado, contra, cruces=(-20, -10, 0, 10, 20, 30, 40), preferido=10.0):
        """El pulgar doblado hasta apoyarse, con el cruce más cercano a `preferido` que lo deje tocar sin meterse."""
        mejor = None
        for c in cruces:
            self.ajuste[('cruce', lado)] = c
            r = self.curvar(lado, ['Thumb'], contra, maximo=2.5)['Thumb']
            if abs(r[1] - APOYO) < 0.001 and (mejor is None or abs(c - preferido) < abs(mejor[0] - preferido)):
                mejor = (c, r[0])
        if mejor is None:
            return self.cruzar(lado, contra, desde=-80.0)
        self.ajuste[('cruce', lado)] = mejor[0]
        self.ajuste[('curva', lado, 'Thumb')] = mejor[1]
        idx = vertices_de(self.rig, [f'{lado}HandThumb{i}' for i in (1, 2, 3)])
        return mejor[0], float(np.min(contra(self.evaluar(0.0)[idx])))

    def apoyar_dedos(self, lado, yemas, obs, otra=None, antebrazo=None, apoyo_palma=None, muneca_z=None, tope=30.0, evitar=None,
                     curva_max=1.5):
        """
        Lleva la mano para que cada yema quede sobre su punto de `yemas` (en el
        puesto), sin meterse en `obs`, con la muñeca derecha y lejos de `otra`
        (un KDTree de la otra mano). Mueve la muñeca y la gira; después cada dedo
        baja hasta tocar. `antebrazo`, si viene, son muebles donde se apoya.
        """
        rig, clave = self.rig, ('muneca', lado)
        mano = vertices_de(rig, [lado + 'Hand'] + [f'{lado}Hand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        brazo = vertices_de(rig, [lado + 'ForeArm'])
        palma = vertices_de(rig, [lado + 'Hand'])
        brazo_todo = vertices_de(rig, [lado + 'ForeArm', lado + 'Arm'])
        dedos = list(yemas)

        todos = DEDOS + ('Thumb',)

        def poner(x):
            self.ajuste[clave] = Vector(x[:3])
            self.ajuste[('rumbo', lado)], self.ajuste[('cabeceo', lado)], self.ajuste[('alabeo', lado)] = x[3], x[4], x[5]
            for i, k in enumerate(todos):
                self.ajuste[('curva', lado, k)] = x[6 + i]

        def puntas():
            return {k: self.L.local(rig.arm.matrix_world @ (rig.pb[H(f'{lado}Hand{k}3')].matrix @ Vector((0, rig.largo[H(f'{lado}Hand{k}3')], 0))))
                    for k in dedos}

        def costo(x):
            poner(x)
            co = self.evaluar(0.0)
            p = puntas()
            c = sum(((p[k] - Vector(yemas[k])).length * 1000 / 4) ** 2 for k in dedos)
            libre = con_signo(co[mano], obs).min()
            c += 100 * max(0.0, 0.3 - libre * 1000) ** 2
            c += 0.5 * max(0.0, doblez(rig, lado) - tope) ** 2
            c += sum(20 * max(0.0, x[6 + i] - curva_max) ** 2 + 20 * max(0.0, 0.3 - x[6 + i]) ** 2 for i in range(len(todos)))
            if muneca_z is not None:
                mz = self.L.local(rig.arm.matrix_world @ rig.pb[H(lado + 'Hand')].matrix.translation).z
                c += ((mz - muneca_z) * 1000 / 6) ** 2
            if otra is not None:
                c += 100 * max(0.0, 8 - min(otra.find(q)[2] for q in co[mano[::3]]) * 1000) ** 2
            if antebrazo:
                g = con_signo(co[brazo], antebrazo).min()
                c += 100 * max(0.0, 0.3 - g * 1000) ** 2 + 1.0 * (min(g, 0.05) * 1000 - 1.0) ** 2
            if evitar:
                c += 100 * max(0.0, 2.0 - con_signo(co[brazo_todo], evitar).min() * 1000) ** 2
            if apoyo_palma:
                g = con_signo(co[palma], apoyo_palma).min()
                c += 2 * (min(g, 0.05) * 1000 - 0.5) ** 2
            return c

        x = np.array([0, 0, 0, 0, 0, 0] + [1.0] * len(todos), float)
        # Primero la mano entera: el centro de las yemas sobre el centro de las teclas.
        for _ in range(3):
            poner(x)
            self.evaluar(0.0)
            p = puntas()
            x[:3] += np.array(sum((Vector(yemas[k]) - p[k] for k in dedos), Vector()) / len(dedos))
        n = len(todos)
        for paso in (0.015, 0.005):
            # Por partes: la muñeca y su giro, después los dedos, después todo junto.
            sub, _ = nelder_mead(lambda v: costo(np.concatenate([v, x[6:]])), x[:6], [paso] * 3 + [paso * 800] * 3, vueltas=300)
            x[:6] = sub
            sub, _ = nelder_mead(lambda v: costo(np.concatenate([x[:6], v])), x[6:], [paso * 20] * n, vueltas=300)
            x[6:] = sub
        x, f = nelder_mead(costo, x, [0.002] * 3 + [1.5] * 3 + [0.05] * n, vueltas=400)
        poner(x)
        co = self.evaluar(0.0)
        p = puntas()
        lejos = max((p[k] - Vector(yemas[k])).length for k in dedos)
        mz = self.L.local(rig.arm.matrix_world @ rig.pb[H(lado + 'Hand')].matrix.translation)
        cz = self.L.local(rig.arm.matrix_world @ rig.pb[H(lado + 'ForeArm')].matrix.translation)
        print(f'  mano {lado}: muñeca en ' + ' '.join(f'{v:.3f}' for v in mz) + ', codo en ' + ' '.join(f'{v:.3f}' for v in cz))
        print(f'  mano {lado}: las yemas a {mm(lejos)} mm de su lugar como mucho; muñeca {doblez(rig, lado):.0f}°; '
              f'lo más cerca de un mueble {mm(con_signo(co[mano], obs).min())} mm'
              + (f'; antebrazo {mm(con_signo(co[brazo], antebrazo).min())} mm de la mesa' if antebrazo else ''))
        # Cada dedo baja hasta tocar su tecla; el que no llega se queda como lo dejó la búsqueda.
        antes = {k: self.ajuste[('curva', lado, k)] for k in dedos}
        r = self.curvar(lado, dedos, contra_muebles(obs), maximo=min(curva_max + 0.2, max(antes.values()) + 0.4))
        for k, (escala, holgura) in r.items():
            if holgura > 0.002 or holgura < 0:
                self.ajuste[('curva', lado, k)] = antes[k]
        print(f'  dedos {lado}: ' + ', '.join(f'{k} {v[0]:.2f} ({mm(v[1])} mm)' for k, v in r.items()))
        return co

    def kd_de(self, huesos):
        co = self.evaluar(0.0)[vertices_de(self.rig, huesos)]
        kd = KDTree(len(co))
        for i, p in enumerate(co):
            kd.insert(p, i)
        kd.balance()
        return kd

    def cruzar(self, lado, contra, desde=-40.0, hasta=60.0, hueco=APOYO):
        """El pulgar cruza hacia el índice hasta tocar `contra` con `hueco` de aire: (grados, holgura)."""
        idx = vertices_de(self.rig, [f'{lado}HandThumb{i}' for i in (1, 2, 3)])
        lo, hi = desde, hasta
        for _ in range(12):
            self.ajuste[('cruce', lado)] = (lo + hi) / 2
            d = float(np.min(contra(self.evaluar(0.0)[idx])))
            if d >= hueco:
                lo = self.ajuste[('cruce', lado)]
            else:
                hi = self.ajuste[('cruce', lado)]
        self.ajuste[('cruce', lado)] = lo
        return lo, float(np.min(contra(self.evaluar(0.0)[idx])))


def obstaculo(o):
    """Una malla suelta con la forma de `chequeo.obstaculos`, donde está ahora."""
    mw = o.matrix_world
    verts = [mw @ v.co for v in o.data.vertices]
    arr = np.array([tuple(v) for v in verts])
    return {'obj': o, 'bvh': BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in o.data.polygons]),
            'min': arr.min(axis=0), 'max': arr.max(axis=0), 'tol': 0.0}


def doblez(rig, lado):
    """Cuánto dobla la muñeca, en grados, contra el reposo: con lo que deja la pose evaluada."""
    fa, ma = H(lado + 'ForeArm'), H(lado + 'Hand')
    rel = rig.pb[fa].matrix.to_3x3().normalized().transposed() @ rig.pb[ma].matrix.to_3x3().normalized()
    reposo = rig.R[fa].to_3x3().transposed() @ rig.R[ma].to_3x3()
    return math.degrees((reposo.transposed() @ rel).to_quaternion().angle)


def nelder_mead(f, x0, pasos, vueltas=300, tol=1e-9):
    """Minimiza `f` sin derivadas: alcanza para los pocos números de un agarre."""
    n = len(x0)
    simplex = [np.array(x0, float)] + [np.array(x0, float) + np.eye(n)[i] * pasos[i] for i in range(n)]
    valores = [f(x) for x in simplex]
    for _ in range(vueltas):
        orden = np.argsort(valores)
        simplex, valores = [simplex[i] for i in orden], [valores[i] for i in orden]
        if valores[-1] - valores[0] < tol:
            break
        c = np.mean(simplex[:-1], axis=0)
        r = c + (c - simplex[-1])
        fr = f(r)
        if fr < valores[0]:
            e = c + 2 * (c - simplex[-1])
            fe = f(e)
            simplex[-1], valores[-1] = (e, fe) if fe < fr else (r, fr)
        elif fr < valores[-2]:
            simplex[-1], valores[-1] = r, fr
        else:
            k = c + 0.5 * (simplex[-1] - c)
            fk = f(k)
            if fk < valores[-1]:
                simplex[-1], valores[-1] = k, fk
            else:
                for i in range(1, n + 1):
                    simplex[i] = simplex[0] + 0.5 * (simplex[i] - simplex[0])
                    valores[i] = f(simplex[i])
    i = int(np.argmin(valores))
    return simplex[i], valores[i]


def a_un_camino(co, camino, radio):
    """La distancia de cada punto a un tubo de radio `radio` sobre `camino` (puntos en el mundo)."""
    d = np.linalg.norm(co[:, None, :] - camino[None, :, :], axis=2).min(axis=1)
    return d - radio


def contra_muebles(obs):
    return lambda co: con_signo(co, obs)


def envolver(pose, lado, dedos, contra, hueco=APOYO, forma=(1.0, 1.0, 0.7)):
    """
    Cada dedo se cierra entero con `forma` hasta tocar; después, de la base a
    la punta, cada falange sigue cerrando hasta que ella o las que vienen
    tocan. Así la mano rodea lo que agarra en vez de tocarlo sólo con una
    parte. Sólo cierra: si el dedo ya arranca metido, queda abierto y lo dice
    la holgura. Deja los ángulos en `pose.ajuste[('falanges', lado, dedo)]`.
    """
    rig = pose.rig
    tope = {k: (TOPE_PULGAR if k == 'Thumb' else TOPE_DEDO) for k in dedos}
    desde = {k: [vertices_de(rig, [f'{lado}Hand{k}{j}' for j in range(i + 1, 4)]) for i in range(3)] for k in dedos}

    def biseccion(poner, idx, lo, hi):
        lo, hi = dict(lo), dict(hi)
        for _ in range(10):
            for k in dedos:
                poner(k, (lo[k] + hi[k]) / 2)
            co = pose.evaluar(0.0)
            for k in dedos:
                v = (lo[k] + hi[k]) / 2
                if float(np.min(contra(co[idx[k]]))) >= hueco:
                    lo[k] = v
                else:
                    hi[k] = v
        for k in dedos:
            poner(k, lo[k])

    def entero(k, v):
        pose.ajuste[('falanges', lado, k)] = [min(f * v, tope[k][i]) for i, f in enumerate(forma)]

    biseccion(entero, {k: desde[k][0] for k in dedos}, {k: 0.0 for k in dedos}, {k: max(tope[k]) for k in dedos})
    for vuelta_ in range(2):
        for i in range(3):
            def una(k, v, i=i):
                pose.ajuste[('falanges', lado, k)][i] = v
            biseccion(una, {k: desde[k][i] for k in dedos}, {k: pose.ajuste[('falanges', lado, k)][i] for k in dedos},
                      {k: tope[k][i] for k in dedos})
    co = pose.evaluar(0.0)
    return {k: (list(pose.ajuste[('falanges', lado, k)]), float(np.min(contra(co[desde[k][0]])))) for k in dedos}


def agarrar(pose, lado, hacia, alto_cosa=0.070, largos=(-0.028, -0.018, -0.008), altos=(0.020, 0.027, 0.034), sesgo=0.0,
            cruces=(-10.0, 10.0, 30.0, 50.0)):
    """
    Un objeto de torno en el puño, con su eje a lo ancho de la palma (del meñique
    al índice): la palma apoyada a 1 mm y cada dedo envuelto falange por
    falange. El pulgar cierra del otro lado, por debajo del borde. Prueba
    lugares a lo largo de los dedos y del eje y se queda con el que más abraza.
    `hacia` es para dónde mira su +x. Con `sesgo`, el eje cruza la palma en diagonal,
    esos grados hacia los dedos: un mango tomado al sesgo. `cruces`: cuánto se prueba
    cruzar el pulgar; en algo ancho, abierto (negativo). Devuelve la matriz del objeto,
    en el mundo.
    """
    rig, cosa = pose.rig, pose.cosa
    contra = contra_cosa(cosa)
    palma = vertices_de(rig, [lado + 'Hand'])
    yema = {k: vertices_de(rig, [f'{lado}Hand{k}3']) for k in DEDOS + ('Thumb',)}

    def marco():
        pose.evaluar(0.0)
        P = {n: rig.arm.matrix_world @ rig.pb[H(lado + n)].matrix for n in ('Hand', 'HandIndex1', 'HandPinky1')}
        m3 = P['Hand'].to_3x3().normalized()
        d, n, t = (m3 @ (rig.R[H(lado + 'Hand')].to_3x3().transposed() @ v) for v in rig.marco_mano[lado])
        return d, n, t, (P['HandIndex1'].translation + P['HandPinky1'].translation) / 2

    def matriz(a_lo_largo, alto, separa):
        d, n, t, nudillos = marco()
        eje = (t * math.cos(math.radians(sesgo)) + d * math.sin(math.radians(sesgo))).normalized()
        x = (hacia - hacia.dot(eje) * eje).normalized()
        M = Matrix((x, eje.cross(x), eje)).transposed().to_4x4()
        centro = nudillos + d * a_lo_largo + n * separa
        M.translation = centro - eje * alto
        return M, centro, eje, n

    def vuelta(centro, eje, n, co, k):
        """Cuántos grados da la yema de `k` alrededor del eje, desde la palma; y a qué altura queda."""
        p = Vector(co[yema[k]].mean(axis=0)) - centro
        h = p.dot(eje)
        p = (p - h * eje).normalized()
        return math.degrees(p.angle(-n)), h

    def apoyar_palma(a_lo_largo, alto):
        for k in DEDOS + ('Thumb',):
            pose.ajuste[('falanges', lado, k)] = [0.0, 0.0, 0.0]
        lo, hi = 0.0, 0.09
        for _ in range(12):
            sep = (lo + hi) / 2
            cosa.colocar(matriz(a_lo_largo, alto, sep)[0])
            g = float(contra(pose.evaluar(0.0)[palma]).min())
            lo, hi = (lo, sep) if g > 0.001 else (sep, hi)
        M, centro, eje, n = matriz(a_lo_largo, alto, hi)
        cosa.colocar(M)
        return hi, centro, eje, n

    # Primero los cuatro dedos, en cada lugar.
    lugares = []
    for a_lo_largo in largos:
        for alto in altos:
            pose.ajuste[('cruce', lado)], pose.ajuste[('giro_pulgar', lado)] = -30.0, 0.0
            sep, centro, eje, n = apoyar_palma(a_lo_largo, alto)
            r = envolver(pose, lado, list(DEDOS), contra)
            co = pose.evaluar(0.0)
            tocan = sum(1 for v in r.values() if 0.0 <= v[1] < 0.0015)
            giran = [vuelta(centro, eje, n, co, k)[0] for k in DEDOS]
            lugares.append((tocan * 100 + sum(min(g, 170) for g in giran[:3]) / 3, a_lo_largo, alto, sep, r))
    lugares.sort(key=lambda v: -v[0])
    # Después el pulgar, en los tres mejores: del otro lado y por debajo del borde.
    mejor = None
    for nota_d, a_lo_largo, alto, sep, r in lugares[:3]:
        for cruce in cruces:
            for giro in (0.0, 30.0, 60.0):
                pose.ajuste[('cruce', lado)], pose.ajuste[('giro_pulgar', lado)] = cruce, giro
                cosa.colocar(matriz(a_lo_largo, alto, sep)[0])
                for k, v in r.items():
                    pose.ajuste[('falanges', lado, k)] = list(v[0])
                p = envolver(pose, lado, ['Thumb'], contra)['Thumb']
                co = pose.evaluar(0.0)
                _, centro, eje, n = matriz(a_lo_largo, alto, sep)
                giro_p, h = vuelta(centro, eje, n, co, 'Thumb')
                debajo = (alto_cosa - alto) - h  # cuánto queda la yema por debajo del borde
                # El pulgar que arranca adentro no vale, salvo que no haya otro.
                nota = (-1000 if p[1] < 0.0 else 0) + nota_d + (100 if p[1] < 0.0015 else 0) + min(giro_p, 150) - 20 * max(0.0, 0.010 - debajo) * 100
                if mejor is None or nota > mejor[0]:
                    mejor = (nota, a_lo_largo, alto, sep, r, cruce, giro, p, giro_p, debajo)
    _, a_lo_largo, alto, sep, r, cruce, giro, p, giro_p, debajo = mejor
    if p[1] < 0.0:
        print(f'  AVISO: el pulgar queda {mm(-p[1])} mm adentro en todos los lugares probados')
    pose.ajuste[('cruce', lado)], pose.ajuste[('giro_pulgar', lado)] = cruce, giro
    M = matriz(a_lo_largo, alto, sep)[0]
    cosa.colocar(M)
    for k, v in r.items():
        pose.ajuste[('falanges', lado, k)] = list(v[0])
    pose.ajuste[('falanges', lado, 'Thumb')] = list(p[0])
    co = pose.evaluar(0.0)
    _, centro, eje, n = matriz(a_lo_largo, alto, sep)
    print(f'  agarre: {a_lo_largo * 100:+.1f} cm desde los nudillos, {alto * 100:.1f} cm de alto, palma a {sep * 100:.1f} cm del eje; '
          f'pulgar cruzado {cruce:.0f}° y girado {giro:.0f}°, {giro_p:.0f}° alrededor y {debajo * 1000:.0f} mm debajo del borde')
    print('  falanges: ' + '; '.join(f'{k} ' + '/'.join(f'{g:.0f}' for g in v[0]) + f' ({mm(v[1])} mm, {vuelta(centro, eje, n, co, k)[0]:.0f}°)'
                                     for k, v in list(r.items()) + [('Thumb', p)]))
    return M


def contra_cosa(cosa):
    def medir(co):
        t = cosa.arbol()
        salida = np.empty(len(co))
        for i, p in enumerate(co):
            v = Vector(p)
            punto, normal, _, dist = t.find_nearest(v, 0.2)
            if punto is None:
                salida[i] = 1.0
            else:
                salida[i] = -dist if (v - punto).dot(normal) < 0 and chequeo.encerrado(t, v, 0.2) else dist
        return salida
    return medir


def pisos(muebles):
    return muebles.empiezan('piso', 'alfombra', 'gamer_apoyapies')


# ---- 1. El café: de pie frente a la San Remo


class Cafe(Pose):
    """La derecha traba el mango del portafiltro; la izquierda sostiene la taza bajo el pico y la mira."""

    def preparar(self):
        m = self.m
        self.alto_taza = round(min(0.08, m['hueco'] - 0.012), 3)
        # Bajo el pico, 4 mm sobre la rejilla, con el asa hacia adelante y a la izquierda.
        self.asa = nv(1.0, 0.35, 0)
        self.taza_lugar = Vector((m['pico'].x, m['pico'].y, m['rejilla'] + 0.007))
        self.cosa = EnLaMano(self.rig, hacer_taza(self.alto_taza), 'Left')
        self.cosa.cosa.matrix_world = self.taza_mundo()
        T = self.L.inv @ self.taza_mundo()
        self.asa = (T.to_3x3() @ X).normalized()
        self.barra = T @ Vector((0.047, 0, self.alto_taza * 0.56))
        self.camino_asa = np.array([tuple(self.taza_mundo() @ Vector((0.037 + 0.010 * math.cos(a), 0, self.alto_taza * 0.56 + 0.012 * math.sin(a))))
                                    for a in np.radians(np.linspace(-120, 120, 41))])

    def taza_mundo(self):
        return self.L.m @ Matrix.Translation(self.taza_lugar) @ Matrix.Rotation(math.atan2(self.asa.y, self.asa.x), 4, 'Z')

    def tronco(self, t):
        rig = self.rig
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        vaiven = math.sin(2 * math.pi * t)
        c = Vector((-0.03, -0.20, rig.cabeza('Hips').z - 0.012)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c + Vector((0, 0, 0.0015 * aire)), [(Y, -1.5 * vaiven), (Z, 3.0), (X, 4.0)])
        for n, g in (('Spine', 3.0), ('Spine1', 4.0 + 0.7 * aire), ('Spine2', 2.0 - 1.0 * aire)):
            rig.girar(n, X, g)
        rig.girar('Spine1', Y, 1.0 * vaiven)
        rig.girar('LeftShoulder', Y, 1.5 - 0.6 * aire)
        rig.girar('RightShoulder', Y, -1.5 + 0.6 * aire)
        rig.mirar(self.taza_lugar + Vector((0.004 * vaiven, 0, self.alto_taza)))

    def piernas(self, t):
        rig, sal = self.rig, {}
        for lado, s in LADO.items():
            tobillo = Vector((-0.03 + s * 0.12, -0.17 + (0.03 if lado == 'Right' else 0.0), rig.cabeza(lado + 'Foot').z))
            tobillo += self.ajuste.get(('pie', lado), Vector())
            sal[lado] = (tobillo, tobillo + Vector((s * 0.08, -0.5, 0.45)), rig.orientacion_pie(lado, s * 8))
        return sal

    def brazos(self, t):
        m, rig = self.m, self.rig
        # La derecha empuja el mango hacia el grupo, dos veces por vuelta, sin soltarlo.
        empuje = 0.002 * (campana(t, 0.3, 0.12) + campana(t, 0.72, 0.12))
        eje = m['mango_eje']
        agarre = m['mango_punta'] - eje * (0.060 + empuje)
        # Desde arriba y la derecha, en diagonal: el mango cruza la palma y los dedos lo envuelven del otro lado.
        a = self.ajuste
        giro_d = (rot(Z, a.get('rumbo_d', 0.0)) @ rot(X, a.get('cabeceo_d', 0.0)) @ rot(eje, a.get('alabeo_d', 0.0))
                  @ rig.orientacion_mano('Right', nv(1.0, -0.5, -0.3), nv(0.25, 0.0, -1.0)))
        muneca_d = rig.muneca_para('Right', 'Middle', agarre, giro_d, Z * 0.03) + a.get('derecha', Vector())
        # La izquierda toma el asa desde arriba con la punta del índice y la del pulgar.
        asa = self.asa
        lado_asa = asa.cross(Z).normalized()
        d_i = (-asa * 0.75 - Z * 0.65).normalized()
        n_i = d_i.cross(-lado_asa).normalized()
        giro_i = rot(Z, a.get('rumbo_i', 0.0)) @ rot(lado_asa, a.get('cabeceo_i', 0.0)) @ rig.orientacion_mano('Left', d_i, n_i)
        muneca_i = rig.muneca_para('Left', 'Index', self.barra + asa * 0.035 + Z * 0.045, giro_i) + a.get('izquierda', Vector())
        return {'Right': (muneca_d, muneca_d + Vector((-0.30, 0.20, -0.35)), giro_d),
                'Left': (muneca_i, muneca_i + Vector((0.30, 0.25, -0.35)), giro_i)}

    def manos(self, t):
        aprieta = 0.03 * (campana(t, 0.3, 0.12) + campana(t, 0.72, 0.12))
        self.dedos('Right', {d: ((45, 60, 35), a) for d, a in zip(DEDOS, (-2, 0, 2, 4))}, pulgar=((10, 15, 15), 0, 0),
                   extra={'Index': aprieta, 'Middle': aprieta, 'Ring': aprieta, 'Pinky': aprieta})
        self.dedos('Left', {'Index': ((30, 40, 25), 0), 'Middle': ((45, 60, 35), 3), 'Ring': ((50, 65, 35), 5),
                            'Pinky': ((55, 65, 35), 8)}, pulgar=((10, 20, 20), 20, 0))

    def asentar_todo(self):
        print('[asentar] café')
        for lado in LADOS:
            d = self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], pisos(self.muebles), Z, hueco=SUELA)
            print(f'  pie {lado}: {mm(d)} mm del piso')
        maquina = self.muebles.empiezan('sanremo_')
        mango = self.muebles.de([o.name for o in de_nombre(*MANGOS)])
        m, rig = self.m, self.rig
        # La derecha: la palma apoyada en el mango, la mano centrada en él y la muñeca derecha.
        palma = vertices_de(rig, ['RightHand'])
        derecha = vertices_de(rig, ['RightHand'] + [f'RightHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        for k in DEDOS + ('Thumb',):
            self.ajuste[('curva', 'Right', k)] = 0.2
        agarre = m['mango_punta'] - m['mango_eje'] * 0.060

        def poner_d(x):
            self.ajuste['derecha'] = Vector(x[:3])
            self.ajuste['rumbo_d'], self.ajuste['cabeceo_d'], self.ajuste['alabeo_d'] = x[3:6]

        def costo_d(x):
            poner_d(x)
            co = self.evaluar(0.0)
            g = con_signo(co[palma], mango).min()
            libre = con_signo(co[derecha], maquina).min()
            centro = self.L.local(Vector(co[palma].mean(axis=0)))
            a_lo_largo = (centro - agarre).dot(m['mango_eje'])
            return ((g * 1000 - 0.5) ** 2 + 100 * max(0.0, 0.2 - libre * 1000) ** 2 + (a_lo_largo * 1000 / 5) ** 2
                    + 0.5 * max(0.0, doblez(rig, 'Right') - 35) ** 2)

        x = [0, 0, 0, 0, 0, 0]
        for paso in (0.015, 0.005):
            x, _ = nelder_mead(costo_d, x, [paso] * 3 + [paso * 1000] * 3, vueltas=300)
        poner_d(x)
        co = self.evaluar(0.0)
        print(f'  palma derecha: {mm(con_signo(co[palma], mango).min())} mm del mango; muñeca {doblez(rig, "Right"):.0f}° '
              f'(giros {x[3]:.0f}°, {x[4]:.0f}°, {x[5]:.0f}°)')
        r = self.curvar('Right', list(DEDOS), contra_muebles(maquina))
        r['Thumb'] = self.cruzar('Right', contra_muebles(maquina))
        print('  dedos derechos contra el mango: ' + ', '.join(f'{k} {v[0]:.2f} ({mm(v[1])} mm)' for k, v in r.items()))
        # La izquierda: el asa entre las yemas del índice y del pulgar, sin tocar nada más.
        taza = [obstaculo(self.cosa.cosa)]
        puntas = {k: vertices_de(rig, [f'LeftHand{k}3']) for k in ('Index', 'Thumb')}
        mano = vertices_de(rig, ['LeftHand'] + [f'LeftHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        otra = KDTree(len(derecha))
        for i, p in enumerate(self.evaluar(0.0)[derecha]):
            otra.insert(p, i)
        otra.balance()
        entre_manos = lambda co: min(otra.find(p)[2] for p in co)

        def poner(x):
            self.ajuste['izquierda'] = Vector(x[:3])
            self.ajuste[('curva', 'Left', 'Index')] = x[3]
            self.ajuste[('cruce', 'Left')] = x[4]
            self.ajuste[('curva', 'Left', 'Thumb')] = x[5]
            self.ajuste['rumbo_i'], self.ajuste['cabeceo_i'] = x[6], x[7]

        def costo(x):
            poner(x)
            co = self.evaluar(0.0)
            di = a_un_camino(co[puntas['Index']], self.camino_asa, 0.0032).min()
            dt = a_un_camino(co[puntas['Thumb']], self.camino_asa, 0.0032).min()
            libre = min(con_signo(co[mano], taza).min(), con_signo(co[mano], maquina).min())
            manos = entre_manos(co[mano])
            return (100 * max(0.0, 6 - manos * 1000) ** 2 + (di * 1000 - 0.5) ** 2 + (dt * 1000 - 0.5) ** 2 + 100 * max(0.0, 0.2 - libre * 1000) ** 2
                    + 0.5 * max(0.0, doblez(rig, 'Left') - 35) ** 2 + 0.3 * max(0.0, x[3] - 2.0) ** 2)

        x = [0, 0, 0, 1.0, 0.0, 1.0, 0.0, 0.0]
        for paso in (0.015, 0.006, 0.003):
            x, _ = nelder_mead(costo, x, [paso, paso, paso, paso * 20, paso * 1000, paso * 20, paso * 1000, paso * 1000], vueltas=300)
        poner(x)
        co = self.evaluar(0.0)
        di = a_un_camino(co[puntas['Index']], self.camino_asa, 0.0032).min()
        dt = a_un_camino(co[puntas['Thumb']], self.camino_asa, 0.0032).min()
        libre = min(con_signo(co[mano], taza).min(), con_signo(co[mano], maquina).min())
        print(f'  pinza izquierda: índice {mm(di)} mm y pulgar {mm(dt)} mm del asa; lo más cerca de algo, {mm(libre)} mm; '
              f'muñeca {doblez(rig, "Left"):.0f}°, {mm(entre_manos(co[mano]))} mm de la otra mano (curva índice {x[3]:.2f}, pulgar {x[5]:.2f}, cruce {x[4]:.0f}°)')
        self.cosa.fijar(self.taza_mundo())


# ---- 2. El sillón: recostado mirando la tele, con el mate


class Sillon(Pose):
    """
    Recostado en el sillón mirando la tele: la cola adelantada, la cintura
    contra los almohadones del respaldo, las rodillas abiertas y los pies en la
    alfombra. La izquierda sostiene el mate delante del pecho y una vez por
    vuelta lo sube hasta que la bombilla llega a los labios; el antebrazo
    derecho descansa sobre el respaldo.
    """

    momento = 0.63
    TRONCO = 27.0            # grados de la línea cadera-cuello contra la vertical
    RODILLA = {'Left': 65.0, 'Right': 74.0}  # flexión: el pie izquierdo, más adelante
    LABIOS = Vector((0.0, 0.015, 0.143))     # en los ejes del hueso de la cabeza: +y arriba, +z adelante

    def preparar(self):
        self.cosa = EnLaMano(self.rig, hacer_mate(), 'Left')
        self.reclina = 40.0
        self.derecha_en_respaldo = True
        self.muneca_muslo = Vector()

    def sorbo(self, t):
        return meseta(t, 0.40, 0.55, 0.72, 0.86)

    def tronco(self, t):
        rig, m = self.rig, self.m
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        sorbo = self.sorbo(t)
        c = Vector((0.0, 0.30, m['asiento'] + 0.10)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, -self.reclina), (Z, 2.0), (Y, -1.5)])
        # La cintura apoyada, el pecho más derecho: así mira la tele sin forzar el cuello.
        for n, g in (('Spine', 9.0), ('Spine1', 12.0 + 0.6 * aire), ('Spine2', 11.0 - 0.6 * aire + 2.0 * sorbo)):
            rig.girar(n, X, g)
        rig.girar('Spine1', Z, -1.5)
        rig.girar('LeftShoulder', Y, 1.0 - 0.5 * aire)
        rig.girar('RightShoulder', Y, -1.0 + 0.5 * aire)
        quieto = 1.0 - sorbo
        rig.mirar(m['tele'] + Vector((0.05 * quieto * math.sin(2 * math.pi * t), 0,
                                      0.04 * quieto * math.sin(4 * math.pi * t) - 0.70 * sorbo)))

    def piernas(self, t):
        rig, sal, m = self.rig, {}, self.m
        for lado, s, ancho, y, rumbo in (('Left', 1, 0.11, -0.30, 9), ('Right', -1, 0.095, -0.24, -6)):
            tobillo = Vector((s * ancho, y, m['alfombra'] + rig.cabeza(lado + 'Foot').z)) + self.ajuste.get(('pie', lado), Vector())
            sal[lado] = (tobillo, tobillo + Vector((s * 0.06, -0.5, 0.6)), rig.orientacion_pie(lado, rumbo, 0))
        return sal

    # --- los brazos

    def giro_mate(self):
        a = self.ajuste
        return (rot(Z, a.get('rumbo_i', 0.0)) @ rot(X, a.get('cabeceo_i', 0.0)) @ rot(Y, a.get('alabeo_i', 0.0))
                @ self.rig.orientacion_mano('Left', nv(-0.45, -1.0, 0.0), nv(-1.0, 0.45, 0.0)))

    def labios(self):
        """Dónde están los labios ahora, con la cabeza de este instante (en el puesto)."""
        return self.rig.pose_fk(H('Head')) @ self.LABIOS

    def brazos(self, t):
        rig, a = self.rig, self.ajuste
        sorbo = self.sorbo(t)
        hombro_i = rig.pose_fk(H('LeftArm')).translation
        giro_i = self.giro_mate()
        muneca_i = getattr(self, 'muneca_mate', hombro_i + Vector((-0.02, -0.30, -0.10))) + a.get('izquierda', Vector())
        if sorbo > 0 and hasattr(self, 'punta'):
            # La bombilla a 6 mm de los labios: la muñeca sale de ahí y del giro del sorbo.
            giro_s = rot(X, a.get('sorbo_x', 0.0)) @ rot(Y, a.get('sorbo_y', 0.0)) @ rot(Z, a.get('sorbo_z', 0.0)) @ giro_i
            cara = rig.pose_fk(H('Head')).to_3x3().normalized()
            muneca_s = self.labios() + cara @ Vector((0, 0, 0.006)) - giro_s @ self.punta
            muneca_i = muneca_i.lerp(muneca_s, sorbo)
            giro_i = giro_i.to_quaternion().slerp(giro_s.to_quaternion(), sorbo).to_matrix()
        # Al tomar, el codo se abre un poco hacia afuera.
        polo_i = hombro_i + Vector((0.14, 0.10, -0.30)).lerp(Vector((0.22, -0.35, -0.15)) + a.get('polo_s', Vector()), sorbo)
        return {'Left': (muneca_i, polo_i, giro_i), 'Right': self.brazo_derecho(t)}

    def brazo_derecho(self, t):
        rig, a, m = self.rig, self.ajuste, self.m
        S = rig.pose_fk(H('RightArm')).translation
        ua, fa = rig.largo[H('RightArm')], rig.largo[H('RightForeArm')]
        if self.derecha_en_respaldo:
            # El codo sobre el lomo del respaldo y el antebrazo a lo largo, hacia afuera.
            ye, ze = m['respaldo_alto_y'] + 0.005, m['respaldo_alto'] + 0.032 + a.get('derecha', Vector()).z
            r2 = ua * ua - (ye - S.y) ** 2 - (ze - S.z) ** 2
            E = Vector((S.x - math.sqrt(max(r2, 1e-6)), ye, ze))
            W = E + nv(-1.0, -0.12, -0.02) * fa
            giro = rig.orientacion_mano('Right', nv(-1.0, -0.25, -0.35), nv(0.0, 0.1, -1.0))
            return (W, E, giro)
        # Si no: la mano boca abajo sobre el muslo derecho, a mitad de camino a la rodilla.
        W = self.muneca_muslo + a.get('derecha', Vector())
        giro = (rot(Z, a.get('rumbo_d', 0.0)) @ rot(X, a.get('cabeceo_d', 0.0))
                @ rig.orientacion_mano('Right', nv(-0.1, -1.0, -0.3), nv(0.0, 0.0, -1.0)))
        return (W, W + Vector((-0.30, 0.25, 0.05)), giro)

    def manos(self, t):
        self.dedos('Left', {'Index': ((35, 45, 25), -3), 'Middle': ((40, 50, 30), 0), 'Ring': ((45, 55, 30), 3),
                            'Pinky': ((50, 60, 30), 6)}, pulgar=((20, 25, 25), 0, 0))
        self.dedos('Right', {'Index': ((10, 16, 8), 0), 'Middle': ((12, 18, 10), 0), 'Ring': ((14, 22, 12), 2),
                             'Pinky': ((18, 26, 14), 4)}, pulgar=((5, 10, 10), 5, 0))

    # --- medidas del cuerpo

    def linea_tronco(self):
        P = self.rig.pose_fk
        return math.degrees((P(H('Neck')).translation - P(H('Hips')).translation).angle(Z))

    def abduccion_derecha(self):
        """El brazo derecho contra el costado, en el plano del pecho (grados)."""
        P = self.rig.pose_fk
        S, E = P(H('RightArm')).translation, P(H('RightForeArm')).translation
        arriba = (P(H('Neck')).translation - P(H('Hips')).translation).normalized()
        frente = X.cross(arriba).normalized()
        u = (E - S).normalized()
        u = u - u.dot(frente) * frente
        return math.degrees(math.atan2(-u.dot(X), -u.dot(arriba)))

    def asentar_todo(self):
        print('[asentar] sillón')
        rig, m = self.rig, self.m
        sofa = self.muebles.de(m['sofa'])
        asiento = self.muebles.de(['sofa_asientos'])
        respaldo = self.muebles.de(['sofa_respaldos', 'sofa_casco'])
        # El tronco: la línea cadera-cuello a TRONCO grados de la vertical.
        lo, hi = 10.0, 70.0
        for _ in range(16):
            self.reclina = (lo + hi) / 2
            rig.reset()
            self.tronco(0.0)
            lo, hi = (self.reclina, hi) if self.linea_tronco() < self.TRONCO else (lo, self.reclina)
        print(f'  la cadera se va {self.reclina:.1f}° atrás; la línea cadera-cuello, {self.linea_tronco():.1f}°')
        for _ in range(3):
            d2 = self.asentar('cadera', ['Hips', 'Spine', 'Spine1'], respaldo, -Y, vueltas=6)
            d1 = self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], asiento + respaldo, Z, vueltas=4)
        print(f'  cola {mm(d1)} mm del asiento, cintura {mm(d2)} mm del respaldo; cadera en '
              + ' '.join(f'{v:.3f}' for v in rig.pose_fk(H('Hips')).translation))
        # Las piernas: cada pie adelante o atrás hasta la flexión pedida, después apoyado.
        for _ in range(2):
            for lado in LADOS:
                lo, hi = -0.35, 0.35
                for _ in range(14):
                    y = (lo + hi) / 2
                    self.ajuste[('pie', lado)] = Vector((0, y, self.ajuste.get(('pie', lado), Vector()).z))
                    self.poner(0.0)
                    flex = self.soluciones[lado + 'Leg']['dobla']
                    lo, hi = (lo, y) if flex > self.RODILLA[lado] else (y, hi)
                self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], pisos(self.muebles), Z, vueltas=6, hueco=SUELA)
        self.evaluar(0.0)
        rod = {l: self.soluciones[l + 'Leg'] for l in LADOS}
        pies = {l: self.L.local(rig.arm.matrix_world @ rig.pb[H(l + 'Foot')].matrix.translation) for l in LADOS}
        print('  rodillas: ' + ', '.join(f'{l} {rod[l]["dobla"]:.0f}° de flexión ({180 - rod[l]["dobla"]:.0f}° adentro), pie en y {pies[l].y:.3f}'
                                         for l in LADOS)
              + f'; separadas {(rod["Left"]["codo"] - rod["Right"]["codo"]).length * 100:.1f} cm')
        for lado in LADOS:
            print(f'  pie {lado}: {mm(self.holgura(self.evaluar(0.0), [lado + "Foot", lado + "ToeBase"], pisos(self.muebles)))} mm de la alfombra')
        # La derecha: en el respaldo si el hombro no pasa de 75°; si no, en el muslo.
        self.evaluar(0.0)
        ab = self.abduccion_derecha()
        S = rig.pose_fk(H('RightArm')).translation
        r2 = rig.largo[H('RightArm')] ** 2 - (m['respaldo_alto_y'] - S.y) ** 2 - (m['respaldo_alto'] + 0.032 - S.z) ** 2
        print(f'  hombro derecho en ' + ' '.join(f'{v:.3f}' for v in S) + f'; abducción para el respaldo {ab:.0f}°')
        d = None
        if r2 <= 0 or ab > 75:
            self.derecha_en_respaldo = False
            cad = rig.pose_fk(H('RightUpLeg')).translation
            rod_ = rig.pose_fk(H('RightLeg')).translation
            # Hacia la rodilla y por el lado de afuera: lejos de la ingle.
            self.muneca_muslo = cad + (rod_ - cad) * 0.52 + Vector((-0.035, 0.0, 0.10))
            print('  el codo no llega bien al respaldo: la mano va al muslo')
            d = self.apoyar_en_el_muslo()
        else:
            d = self.asentar('derecha', ['RightForeArm', 'RightHand'], sofa, Z, vueltas=8)
        self.evaluar(0.0)
        print(f'  brazo derecho: abducción {self.abduccion_derecha():.0f}°, codo {self.soluciones["RightForeArm"]["dobla"]:.0f}°, '
              f'{"antebrazo" if self.derecha_en_respaldo else "palma"} a {mm(d)} mm de donde se apoya; alcanza: {self.soluciones["RightForeArm"]["alcanza"]}')
        contra = contra_muebles(sofa) if self.derecha_en_respaldo else self.contra_muslo
        r = self.curvar('Right', list(DEDOS) + ['Thumb'], contra, maximo=1.6)
        print('  dedos derechos: ' + ', '.join(f'{k} {v[0]:.2f} ({mm(v[1])} mm)' for k, v in r.items()))
        self.mate_en_la_mano()

    def apoyar_en_el_muslo(self):
        """La mano derecha boca abajo sobre el muslo: la muñeca derecha y la palma a 1 mm."""
        rig = self.rig
        co = self.evaluar(0.0)
        muslo = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras_de(rig, vertices_de(rig, ['RightUpLeg', 'RightLeg']))])

        def contra(puntos):
            salida = []
            for p in puntos:
                v = Vector(p)
                q, nrm, _, dist = muslo.find_nearest(v, 0.3)
                salida.append(0.3 if q is None else (-dist if (v - q).dot(nrm) < 0 else dist))
            return np.array(salida)

        self.contra_muslo = contra
        palma = vertices_de(rig, ['RightHand'] + [f'RightHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        for k in DEDOS + ('Thumb',):
            self.ajuste[('curva', 'Right', k)] = 0.3

        def costo(x):
            self.ajuste['rumbo_d'], self.ajuste['cabeceo_d'] = x
            self.evaluar(0.0)
            return max(0.0, doblez(rig, 'Right') - 12) ** 2 + 0.01 * (x[0] ** 2 + x[1] ** 2)

        x, _ = nelder_mead(costo, [0.0, 0.0], [15, 15], vueltas=80)
        self.ajuste['rumbo_d'], self.ajuste['cabeceo_d'] = x
        lo, hi = -0.15, 0.15
        for _ in range(16):
            z = (lo + hi) / 2
            self.ajuste['derecha'] = Vector((0, 0, z))
            g = float(contra(self.evaluar(0.0)[palma]).min())
            lo, hi = (lo, z) if g > 0.001 else (z, hi)
        self.ajuste['derecha'] = Vector((0, 0, hi))
        return float(contra(self.evaluar(0.0)[palma]).min())

    def mate_en_la_mano(self):
        rig, L = self.rig, self.L
        # El esternón: el pecho por delante, a la altura de Spine2 más 8 cm.
        co = self.evaluar(0.0)
        S2 = rig.pose_fk(H('Spine2'))
        punto = S2.translation + (S2.to_3x3() @ Y).normalized() * 0.08
        pecho = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras_de(rig, vertices_de(rig, ['Spine1', 'Spine2']))])
        hit = pecho.ray_cast(L.mundo(punto + Vector((0, -0.5, 0))), L.m.to_3x3() @ Y, 1.0)[0]
        esternon = L.local(hit) if hit is not None else punto + Vector((0, -0.10, 0))
        self.esternon = esternon
        meta = esternon + Vector((0.07, -0.22, 0.0))
        print('  esternón en ' + ' '.join(f'{v:.3f}' for v in esternon) + '; la mano, 22 cm adelante: ' + ' '.join(f'{v:.3f}' for v in meta))
        hombro = rig.pose_fk(H('LeftArm')).translation
        self.muneca_mate = meta + (hombro - meta).normalized() * 0.05
        # El mate en el puño: apoyado en la palma, los dedos alrededor y el pulgar cerrado del otro lado.
        M = agarrar(self, 'Left', hacia=L.m.to_3x3() @ Y)
        punta_mundo = M @ Vector((0.049, 0.0, 0.145))
        # La punta de la bombilla en los ejes de la mano, desde la muñeca.
        self.evaluar(0.0)
        self.punta = self.giro_mate().transposed() @ (L.local(punta_mundo) - rig.pose_fk(H('LeftHand')).translation)
        # Lo que tiene que quedar lejos: el tronco y los muslos.
        idx = vertices_de(rig, ['Hips', 'Spine', 'Spine1', 'Spine2', 'LeftUpLeg', 'RightUpLeg'])
        caras = caras_de(rig, idx)
        self.caras_tronco = caras
        tronco = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras])
        mano = vertices_de(rig, ['LeftHand'] + [f'LeftHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])

        def lejos(puntos, arbol_=None):
            arbol_ = arbol_ or tronco
            return min(arbol_.find_nearest(Vector(p), 1.0)[3] or 1.0 for p in puntos[::2])

        def centro_mano():
            return (rig.pose_fk(H('LeftHand')).translation + rig.pose_fk(H('LeftHandMiddle1')).translation) / 2

        def poner(x):
            self.ajuste['izquierda'] = Vector(x[:3])
            self.ajuste['rumbo_i'], self.ajuste['cabeceo_i'], self.ajuste['alabeo_i'] = x[3], x[4], x[5]

        def costo(x):
            poner(x)
            co = self.evaluar(0.0)
            s = self.soluciones['LeftForeArm']
            recto = math.degrees((self.cosa.cosa.matrix_world.to_3x3() @ Z).angle(L.m.to_3x3() @ Z))
            c = ((centro_mano() - meta).length * 1000 / 15) ** 2
            c += max(0.0, abs(s['dobla'] - 100) - 6) ** 2
            c += 2 * max(0.0, doblez(rig, 'Left') - 28) ** 2
            c += 0.3 * max(0.0, recto - 8) ** 2
            c += 0.05 * max(0.0, 110 - lejos(co[mano]) * 1000) ** 2 + 0.05 * max(0.0, 60 - lejos(self.cosa.puntos()) * 1000) ** 2
            return c + (0 if s['alcanza'] else 1e4)

        x = [0, 0, 0, 0, 0, 0]
        for paso in (0.03, 0.01):
            x, f = nelder_mead(costo, x, [paso] * 3 + [paso * 800] * 3, vueltas=250)
        poner(x)
        co = self.evaluar(0.0)
        s = self.soluciones['LeftForeArm']
        print(f'  mate: la mano a {mm((centro_mano() - meta).length)} mm de donde iba; codo {s["dobla"]:.0f}°; muñeca {doblez(rig, "Left"):.0f}°; '
              f'mano a {lejos(co[mano]) * 100:.1f} cm del tronco y los muslos; el mate a {lejos(self.cosa.puntos()) * 100:.1f} cm')
        r = envolver(self, 'Left', list(DEDOS) + ['Thumb'], contra_cosa(self.cosa))
        print('  dedos contra el mate: ' + ', '.join(f'{k} ' + '/'.join(f'{g:.0f}' for g in v[0]) + f' ({mm(v[1])} mm)' for k, v in r.items()))
        # El sorbo: el giro del mate que deja la muñeca derecha y la bombilla en los labios.
        pico = 0.63
        izquierdo = {H(f'Left{n}') for n in ('Arm', 'ForeArm', 'Hand')} | {H(f'LeftHand{k}{i}') for k in DEDOS + ('Thumb',) for i in (1, 2, 3)}
        resto = np.array([i for i, n in enumerate(rig.hueso_v) if n and n not in izquierdo])
        caras_resto = caras_de(rig, resto)

        def poner_s(y):
            self.ajuste['sorbo_x'], self.ajuste['sorbo_y'], self.ajuste['sorbo_z'] = y[:3]
            self.ajuste['polo_s'] = Vector((y[3], y[4], 0.0))

        brazo = vertices_de(rig, ['LeftArm', 'LeftForeArm'])

        def hundido_en(arbol_, puntos):
            peor = 0.0
            for p in puntos[::3]:
                v = Vector(p)
                q, nrm, _, dist = arbol_.find_nearest(v, 0.2)
                if q is not None and (v - q).dot(nrm) < 0:
                    peor = max(peor, dist)
            return peor

        def costo_s(y):
            poner_s(y)
            c = 0.01 * sum(v * v for v in y[:3]) + 0.5 * sum(max(0.0, abs(v) - 35) ** 2 for v in y[:3])
            for t in (0.47, 0.63, 0.79):
                co = self.evaluar(t)
                s = self.soluciones['LeftForeArm']
                cuerpo = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras_resto])
                t_ = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras])
                c += 5 * max(0.0, doblez(rig, 'Left') - 30) ** 2
                c += 100 * max(0.0, 3.0 - lejos(self.cosa.puntos(), cuerpo) * 1000) ** 2
                c += 0.5 * max(0.0, 112 - lejos(co[mano], t_) * 1000) ** 2
                # El antebrazo, a 2 cm del torso como poco: con otro cuerpo el ajuste lo arrima.
                c += 100 * (hundido_en(cuerpo, co[brazo]) * 1000 + (20.0 - min(20.0, lejos(co[brazo], cuerpo) * 1000))) ** 2
                c += 0 if s['alcanza'] else 1e4
            return c

        y, f = nelder_mead(costo_s, [-40.0, 9.0, -4.0, 0.0, 0.0], [8, 8, 8, 0.15, 0.15], vueltas=160)
        poner_s(y)
        co = self.evaluar(pico)
        t_ = BVHTree.FromPolygons([Vector(p) for p in co], [list(f) for f in caras])
        print(f'  sorbo: giro {y[0]:.0f}° {y[1]:.0f}° {y[2]:.0f}°, polo {y[3]:+.2f} {y[4]:+.2f}; muñeca {doblez(rig, "Left"):.0f}°; codo {self.soluciones["LeftForeArm"]["dobla"]:.0f}°; '
              f'mano a {lejos(co[mano], t_) * 100:.1f} cm del tronco; alcanza: {self.soluciones["LeftForeArm"]["alcanza"]}')
        self.evaluar(0.0)

    def informe(self, cuadros):
        """Lo que pide el brief, cuadro por cuadro del bucle horneado."""
        rig = self.rig
        escena = bpy.context.scene
        mano = vertices_de(rig, ['LeftHand'] + [f'LeftHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        codo, libre, libre_mate, cuello, tronco, munec, rodillas = [], [], [], [], [], [], []
        for f in range(0, len(cuadros), 2):
            escena.frame_set(f)
            self.cosa.seguir()
            co = cuerpo_mundo(rig)
            arbol_ = BVHTree.FromPolygons([Vector(p) for p in co], [list(c) for c in self.caras_tronco])
            libre.append(min(arbol_.find_nearest(Vector(p), 1.0)[3] or 1.0 for p in co[mano]))
            libre_mate.append(min(arbol_.find_nearest(Vector(p), 1.0)[3] or 1.0 for p in self.cosa.puntos()))
            M = {n: rig.pb[H(n)].matrix for n in ('LeftArm', 'LeftForeArm', 'Spine2', 'Head', 'Neck', 'Hips', 'LeftLeg', 'RightLeg')}
            codo.append(math.degrees((M['LeftArm'].to_3x3() @ Y).angle(M['LeftForeArm'].to_3x3() @ Y)))
            cuello.append(math.degrees((M['Head'].to_3x3() @ Y).angle(M['Spine2'].to_3x3() @ Y)))
            tronco.append(math.degrees((M['Neck'].translation - M['Hips'].translation).angle(Z)))
            rodillas.append((M['LeftLeg'].translation - M['RightLeg'].translation).length)
            munec.append(doblez(rig, 'Left'))
        print(f'[sillón] codo izquierdo {min(codo):.0f}° a {max(codo):.0f}°; muñeca hasta {max(munec):.0f}°; '
              f'la mano, a {min(libre) * 100:.1f} cm del tronco y los muslos como mínimo (el mate, {min(libre_mate) * 100:.1f} cm); '
              f'cuello contra el pecho hasta {max(cuello):.0f}°; línea cadera-cuello {min(tronco):.0f}° a {max(tronco):.0f}°; '
              f'rodillas a {min(rodillas) * 100:.0f}-{max(rodillas) * 100:.0f} cm')
        return dict(codo=(min(codo), max(codo)), libre=min(libre), cuello=max(cuello))


def caras_de(rig, vertices):
    """Las caras de la malla del cuerpo cuyos vértices están todos en `vertices`."""
    dentro = np.zeros(len(rig.malla.data.vertices), bool)
    dentro[vertices] = True
    return [tuple(p.vertices) for p in rig.malla.data.polygons if all(dentro[i] for i in p.vertices)]


# ---- 3. La isla: tecleando en el iMac


class Isla(Pose):
    """Sentado derecho, apenas hacia adelante; los antebrazos apoyados en la mesa y los dedos en la fila del medio."""

    momento = 0.3
    #: La muñeca, sobre las teclas, al apoyar los dedos.
    MUNECA_SOBRE = 0.020

    def preparar(self):
        m = self.m
        lo, hi = m['teclas_lo'], m['teclas_hi']
        self.tecla = (hi[1] - lo[1]) / 5
        # La fila del medio contando desde adelante (espacio, zxc, asd) y las teclas desde el borde izquierdo.
        fila = hi[1] - self.tecla * 2.5
        a = hi[0] - 2.25 * self.tecla
        z = hi[2]
        self.yemas = {'Left': {'Pinky': a, 'Ring': a - self.tecla, 'Middle': a - 2 * self.tecla, 'Index': a - 3 * self.tecla},
                      'Right': {'Index': a - 6 * self.tecla, 'Middle': a - 7 * self.tecla, 'Ring': a - 8 * self.tecla,
                                'Pinky': a - 9 * self.tecla}}
        # La punta del hueso queda unos 7 mm arriba de la yema; el dedo largo, un poco más adelante.
        self.yemas = {l: {k: Vector((x, fila - (0.004 if k == 'Middle' else 0.0), z + 0.008)) for k, x in v.items()}
                      for l, v in self.yemas.items()}
        self.yemas['Left']['Thumb'] = Vector((a - 3.6 * self.tecla, hi[1] - 0.5 * self.tecla, z + 0.010))
        self.yemas['Right']['Thumb'] = Vector((a - 5.4 * self.tecla, hi[1] - 0.5 * self.tecla, z + 0.010))

    def tronco(self, t):
        rig, m = self.rig, self.m
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        c = Vector((0.06, 0.07, m['asiento'] + 0.12)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, 6.0), (Z, 1.5)])
        for n, g in (('Spine', 2.0), ('Spine1', 2.5 + 0.6 * aire), ('Spine2', 2.0 - 0.8 * aire)):
            rig.girar(n, X, g)
        for lado in LADOS:
            rig.girar(lado + 'Shoulder', Y, LADO[lado] * (5.0 - 0.5 * aire))
        rig.mirar(m['pantalla'] + Vector((0.05 * math.sin(2 * math.pi * t), 0, -0.03)))

    def piernas(self, t):
        rig, sal = self.rig, {}
        for lado, s in LADO.items():
            tobillo = Vector((0.06 + s * 0.14, -0.50 + (0.05 if lado == 'Left' else 0.0), rig.cabeza(lado + 'Foot').z))
            tobillo += self.ajuste.get(('pie', lado), Vector())
            sal[lado] = (tobillo, tobillo + Vector((s * 0.1, -0.4, 0.7)), rig.orientacion_pie(lado, s * 10))
        return sal

    def brazos(self, t):
        rig, sal, a = self.rig, {}, self.ajuste
        for lado, s in LADO.items():
            medio = self.yemas[lado]['Middle']
            giro = (rot(Z, a.get(('rumbo', lado), 0.0)) @ rot(X, a.get(('cabeceo', lado), 0.0)) @ rot(Y, a.get(('alabeo', lado), 0.0))
                    @ rig.orientacion_mano(lado, nv(-s * 0.15, -1.0, -0.18), nv(-s * 0.15, -0.05, -1.0)))
            muneca = rig.muneca_para(lado, 'Middle', medio + Vector((0, 0.020, 0.018)), giro) + a.get(('muneca', lado), Vector())
            sal[lado] = (muneca, muneca + Vector((s * 0.35, 0.35, -0.25)), giro)
        return sal

    def golpes(self, t, lado):
        """Cuánto sube cada dedo en `t`: 0 apoyado en la tecla, 1 arriba (unos 6 mm). De a uno: el golpe es la vuelta a la tecla."""
        semilla = {'Left': 0.0, 'Right': 0.37}[lado]
        sal = {}
        if getattr(self, 'quietos', False):
            return {k: 0.0 for k in DEDOS + ('Thumb',)}
        sal['Thumb'] = 0.0  # el pulgar descansa en la barra: estirarlo lo baja, no lo sube
        for i, dedo in enumerate(DEDOS):
            n = {'Index': 5, 'Middle': 4, 'Ring': 3, 'Pinky': 2}[dedo]
            sal[dedo] = max(campana(t, (semilla + 0.11 * i + k / n + 0.03 * math.sin(7 * k + i)) % 1.0, 0.028) for k in range(n))
        return sal

    def manos(self, t):
        for lado in LADOS:
            g = self.golpes(t, lado)
            self.dedos(lado, {'Index': ((12, 18, 10), -2), 'Middle': ((12, 20, 10), 0), 'Ring': ((14, 22, 10), 2),
                              'Pinky': ((16, 24, 10), 6)}, pulgar=((8, 14, 12), 30, 0),
                       levanta={k: 7.0 * v for k, v in g.items()})

    def asentar_todo(self):
        print('[asentar] isla')
        self.quietos = True  # los dedos se calibran apoyados, sin golpes
        try:
            self.asentar_isla()
        finally:
            self.quietos = False

    def asentar_isla(self):
        silla = self.muebles.empiezan('silla_1_')
        mesa = self.muebles.de(['mesa_tapa_1'])
        teclado = self.muebles.empiezan('teclado_1_')
        for _ in range(2):
            for lado in LADOS:
                self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], pisos(self.muebles), Z, hueco=SUELA)
            d = self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], silla, Z)
        print(f'  cola {mm(d)} mm del asiento')
        # Los dedos apoyados, para hornear: los golpes los levantan.
        # La muñeca baja, casi a la altura de las teclas, y derecha.
        alto = self.m['teclas_hi'][2] + self.MUNECA_SOBRE
        self.apoyar_dedos('Left', self.yemas['Left'], teclado + mesa, antebrazo=mesa, muneca_z=alto, tope=12.0, curva_max=1.3)
        self.apoyar_dedos('Right', self.yemas['Right'], teclado + mesa, otra=self.kd_de(['LeftHand'] + de_la_mano('Left', 'Index') + de_la_mano('Left', 'Middle')),
                          antebrazo=mesa, muneca_z=alto, tope=12.0, curva_max=1.3)
        # La palma, a 4 mm del teclado: en t = 0 roza y el resto del bucle la hunde unos milímetros.
        # Se sube la muñeca y los dedos vuelven a bajar hasta las teclas.
        for lado in LADOS:
            palma = vertices_de(self.rig, [lado + 'Hand'])
            g = float(con_signo(self.evaluar(0.0)[palma], teclado + mesa).min())
            if g < 0.004:
                self.ajuste[('muneca', lado)] = self.ajuste.get(('muneca', lado), Vector()) + Vector((0, 0, 0.004 - g))
                r = self.curvar(lado, list(DEDOS), contra_muebles(teclado + mesa), maximo=1.8)
                print(f'  palma {lado}: estaba a {mm(g)} mm, sube {mm(0.004 - g)} mm; dedos ' + ', '.join(f'{k} {v[0]:.2f} ({mm(v[1])} mm)' for k, v in r.items()))
        # El pulgar descansa en la barra: si quedó metido en el teclado, se cruza hasta apoyarse.
        idx = {l: vertices_de(self.rig, [f'{l}HandThumb{i}' for i in (1, 2, 3)]) for l in LADOS}
        for lado in LADOS:
            antes = (self.ajuste.get(('cruce', lado), 0.0), self.ajuste[('curva', lado, 'Thumb')])
            g0 = float(con_signo(self.evaluar(0.0)[idx[lado]], teclado + mesa).min())
            c, g = self.apoyar_pulgar(lado, contra_muebles(teclado + mesa))
            if g < 0 or g0 < g < 0:
                self.ajuste[('cruce', lado)], self.ajuste[('curva', lado, 'Thumb')] = antes
                c, g = antes[0], g0
            print(f'  pulgar {lado}: cruce {c:.0f}°, {mm(g)} mm de la barra')


# ---- 4. La PC gamer: jugando, mouse y WASD


class Gamer(Pose):
    """Inclinado hacia el monitor, la derecha en el mouse y la izquierda en WASD, los pies en el apoyapiés."""

    #: La puntería de la vuelta: (t, x, y) del mouse sobre el pad, en metros desde su
    #: lugar. Un tirón hacia cada punto, que llega en su t, y ahí espera con una
    #: corrección fina: una cada 0,7 s, en 7 × 5 cm, como en el video de referencia.
    PUNTERIA = ((0.00, 0.000, 0.000), (0.14, 0.030, -0.012), (0.29, -0.010, 0.022), (0.43, 0.035, 0.006),
                (0.57, -0.025, -0.025), (0.71, 0.012, 0.018), (0.85, -0.035, -0.004))
    #: Lo que dura cada tirón, en fracción de la vuelta: 0,2 s.
    TIRON = 0.04
    #: Los clics, justo después de llegar: apuntar y disparar. Uno cada 2 a 3 s.
    CLICS = (0.30, 0.86)
    #: El radio con que gira el mouse al correrse: el codo, que es el que barre.
    CODO = 0.30

    #: A (anular), D (índice) y W (mayor), en orden a lo largo de la vuelta de 5 s. El pulgar no se levanta:
    #: donde dice 'Thumb' queda una pausa.
    TOQUES = ('Ring', 'Index', 'Ring', 'Index', 'Middle', 'Ring', 'Index', 'Ring', 'Middle', 'Index',
              'Ring', 'Index', 'Thumb', 'Ring', 'Index', 'Middle')

    def preparar(self):
        m = self.m
        lo, hi = m['teclas_lo'], m['teclas_hi']
        self.tecla = (hi[1] - lo[1]) / 6
        izq = hi[0]
        fila = lambda k: hi[1] - self.tecla * (k + 0.5)  # 0: la de adelante (espacio)
        self.wasd = {'Pinky': (izq - 0.9 * self.tecla, fila(1)), 'Ring': (izq - 2.25 * self.tecla, fila(2)),
                     'Middle': (izq - 3.0 * self.tecla, fila(3)), 'Index': (izq - 4.25 * self.tecla, fila(2))}
        self.mouse = ((m['mouse_lo'] + m['mouse_hi']) / 2)
        z = hi[2] + 0.008
        self.yemas = {k: Vector((x, y - (0.004 if k == 'Middle' else 0.0), z)) for k, (x, y) in self.wasd.items()}
        self.yemas['Thumb'] = Vector((izq - 5.6 * self.tecla, fila(0), z + 0.002))
        # El mouse va con la mano: para asentarla, quieto donde está.
        self.cosa = EnLaMano(self.rig, hacer_raton(), 'Right')
        self.raton_quieto = obstaculo(self.cosa.cosa)

    def punteria(self, t):
        """Cuánto se corrió el mouse en t (en el puesto) y cuánto giró, en radianes."""
        P = self.PUNTERIA
        i = max(k for k in range(len(P)) if P[k][0] <= t)
        j = (i + 1) % len(P)
        llega = P[j][0] if j else 1.0
        u = min(1.0, max(0.0, (t - (llega - self.TIRON)) / self.TIRON))
        s = u * u * u * (10 - 15 * u + 6 * u * u)
        x = P[i][1] + (P[j][1] - P[i][1]) * s + 0.0015 * math.sin(2 * math.pi * 6 * t)
        y = P[i][2] + (P[j][2] - P[i][2]) * s + 0.0010 * math.sin(2 * math.pi * 4 * t)
        return Vector((x, y, 0.0)), x / self.CODO

    def marco(self, t):
        """El mouse en t, en el puesto: corrido sobre el pad y girado sobre su centro."""
        d, giro = self.punteria(t)
        c = Vector((float(self.mouse[0]), float(self.mouse[1]), 0.0))
        return Matrix.Translation(c + d) @ Matrix.Rotation(giro, 4, 'Z') @ Matrix.Translation(-c)

    def tronco(self, t):
        rig, m = self.rig, self.m
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        c = Vector((0.0, 0.02, m['asiento'] + 0.12)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, 8.0)])
        for n, g in (('Spine', 4.0), ('Spine1', 5.0 + 0.5 * aire), ('Spine2', 4.0 - 0.7 * aire)):
            rig.girar(n, X, g)
        rig.girar('Spine2', Z, -2.0)
        for lado in LADOS:
            rig.girar(lado + 'Shoulder', Y, LADO[lado] * (2.5 - 0.5 * aire))
            rig.girar(lado + 'Shoulder', X, 4.0)
        rig.mirar(m['pantalla'] + Vector((0.03 * math.sin(2 * math.pi * t * 2), 0, 0.0)))

    def piernas(self, t):
        rig, sal = self.rig, {}
        for lado, s in LADO.items():
            tobillo = Vector((s * 0.13, -0.50 + (0.05 if lado == 'Right' else 0.0), self.m['apoyapies'] + rig.cabeza(lado + 'Foot').z))
            tobillo += self.ajuste.get(('pie', lado), Vector())
            sal[lado] = (tobillo, tobillo + Vector((s * 0.1, -0.4, 0.7)), rig.orientacion_pie(lado, s * 8))
        return sal

    def brazos(self, t):
        rig, m = self.rig, self.m
        # La derecha: la palma sobre el lomo del mouse, la muñeca detrás, en el pad. Mano y
        # mouse se corren juntos, como una sola pieza.
        mx, my = self.mouse[0], m['mouse_hi'][1]
        giro_d = rot(Z, math.degrees(self.punteria(t)[1])) @ rig.orientacion_mano('Right', nv(0.04, -1.0, -0.08), nv(0.12, 0.0, -1.0))
        # Los nudillos sobre el medio del lomo: las yemas llegan a los botones, la palma a la cola.
        nudillo = self.marco(t) @ Vector((mx - 0.010, my - 0.036, m['mouse_hi'][2] + 0.012))
        muneca_d = rig.muneca_para('Right', 'Middle', nudillo, giro_d) + self.ajuste.get('derecha', Vector())
        # La izquierda sobre WASD, un poco girada hacia adentro.
        a = self.ajuste
        giro_i = (rot(Z, a.get(('rumbo', 'Left'), 0.0)) @ rot(X, a.get(('cabeceo', 'Left'), 0.0)) @ rot(Y, a.get(('alabeo', 'Left'), 0.0))
                  @ rig.orientacion_mano('Left', nv(-0.25, -1.0, -0.18), nv(-0.2, -0.05, -1.0)))
        muneca_i = (rig.muneca_para('Left', 'Middle', self.yemas['Middle'] + Vector((0, 0.020, 0.018)), giro_i)
                    + a.get(('muneca', 'Left'), Vector()))
        return {'Right': (muneca_d, muneca_d + Vector((-0.3, 0.35, -0.3)), giro_d),
                'Left': (muneca_i, muneca_i + Vector((0.35, 0.35, -0.3)), giro_i)}

    def manos(self, t):
        clic = max(campana(t, c, 0.03) for c in self.CLICS)
        self.dedos('Right', {'Index': ((18, 22, 10), 0), 'Middle': ((18, 22, 10), 0), 'Ring': ((40, 45, 20), 2),
                             'Pinky': ((45, 50, 20), 5)}, pulgar=((10, 10, 10), 10, 0), extra={'Index': -0.08 * clic})
        # Apoyados todo el tiempo; cada toque levanta un dedo y lo vuelve a la tecla. Como en el video
        # de referencia: A y D alternadas casi siempre, W en toques cortos, un espacio por vuelta; unos 3 por segundo.
        sube = {k: 0.0 for k in ('Ring', 'Index', 'Middle', 'Thumb')}
        for i, k in enumerate(self.TOQUES if not getattr(self, 'quietos', False) else ()):
            sube[k] = max(sube[k], campana(t, (i + 0.5) / len(self.TOQUES) + 0.012 * math.sin(5.0 * i), 0.022))
        self.dedos('Left', {'Index': ((12, 18, 10), -3), 'Middle': ((12, 20, 10), 0), 'Ring': ((14, 22, 10), 3),
                            'Pinky': ((16, 24, 10), 8)}, pulgar=((8, 14, 12), 30, 0),
                   levanta={k: 7.0 * v for k, v in sube.items() if k != 'Thumb'})

    def asentar_todo(self):
        print('[asentar] gamer')
        self.quietos = True
        try:
            self.asentar_gamer()
        finally:
            self.quietos = False

    def asentar_gamer(self):
        silla = self.muebles.empiezan('silla_gamer_')
        mesa = self.muebles.de(['gamer_mesa'])
        mouse = [self.raton_quieto] + self.muebles.de(['setup_pad', 'setup_pad_ribete'])
        teclado = self.muebles.de(['setup_teclas', 'setup_teclado'])
        for _ in range(2):
            for lado in LADOS:
                self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], pisos(self.muebles), Z, hueco=SUELA)
            d = self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], silla, Z)
        print(f'  cola {mm(d)} mm del asiento')
        # La palma se apoya con los dedos estirados; después cada dedo baja hasta su botón.
        for k in DEDOS + ('Thumb',):
            self.ajuste[('curva', 'Right', k)] = 0.1
        d = self.asentar('derecha', ['RightHand'] + [f'RightHand{k}{i}' for k in DEDOS + ('Thumb',) for i in (1, 2, 3)], mouse, Z)
        print(f'  mano derecha {mm(d)} mm del mouse')
        r = self.curvar('Right', list(DEDOS) + ['Thumb'], contra_muebles(mouse + mesa), maximo=1.3)
        print('  dedos derechos contra el mouse: ' + ', '.join(f'{k} {v[0]:.2f} ({mm(v[1])} mm)' for k, v in r.items()))
        self.apoyar_dedos('Left', self.yemas, teclado + mesa, antebrazo=mesa, muneca_z=self.m['teclas_hi'][2] + 0.025, tope=12.0, curva_max=1.3,
                          evitar=self.muebles.empiezan('silla_gamer_brazos'),
                          otra=self.kd_de(['RightHand'] + de_la_mano('Right', 'Index') + de_la_mano('Right', 'Thumb')))
        # Desde acá el mouse va colgado de la mano, con su caja derecha sobre el pad.
        self.evaluar(0.0)
        self.cosa.colocar(self.L.m @ self.marco(0.0) @ self.L.inv, ejes=self.L.m.to_3x3())

    def informe(self, cuadros):
        """Que el mouse no se hunda en el pad, no vuele y no se salga de él."""
        escena = bpy.context.scene
        lo, hi = self.L.caja([obj('setup_pad')])
        bajo, alto, sobra = math.inf, -math.inf, math.inf
        for f in range(len(cuadros) - 1):
            escena.frame_set(f)
            self.cosa.seguir()
            co = self.L.locales(self.cosa.puntos())
            z = float(co[:, 2].min() - hi[2])
            bajo, alto = min(bajo, z), max(alto, z)
            sobra = min(sobra, float(min((co[:, :2].min(axis=0) - lo[:2]).min(), (hi[:2] - co[:, :2].max(axis=0)).min())))
        print(f'[gamer] el mouse sobre el pad: de {mm(bajo)} a {mm(alto)} mm (negativo, hundido); le sobran {mm(sobra)} mm de pad')


CLASES = {'cafe': Cafe, 'sillon': Sillon, 'isla': Isla, 'gamer': Gamer}


# ---------------------------------------------------------------------------
# Hornear, chequear, mirar y exportar


def hornear(pose, cuadros_n):
    rig, ob = pose.rig, pose.ob
    # El IK tiene que llegar a lo mismo que la solución a mano: se calibra el polo en t = 0.
    ob.silenciar(True)
    pose.evaluar(0.0)
    a_mano = {n: rig.pb[n].matrix.copy() for n in rig.orden}
    ob.silenciar(False)
    ob.angulos_de_polo(Pose.miembros, a_mano, lambda: pose.evaluar(0.0))
    cuadros, peor, no_llega = [], (0.0, '', 0), {}
    for f in range(cuadros_n):
        t = f / cuadros_n
        ob.silenciar(True)
        pose.evaluar(t)
        a_mano = {n: rig.pb[n].matrix.copy() for n in rig.orden}
        lejos = [k for k, s_ in pose.soluciones.items() if not s_['alcanza']]
        if lejos:
            no_llega.setdefault(tuple(lejos), []).append(f)
        ob.silenciar(False)
        pose.evaluar(t)
        for n in rig.orden:
            d = (rig.pb[n].matrix.translation - a_mano[n].translation).length
            if d > peor[0]:
                peor = (d, n, f)
        cuadros.append(leer_bases(rig))
    cuadros.append(cuadros[0])
    for k, fs_ in no_llega.items():
        print(f'[hornear] AVISO: {", ".join(k)} no llega en {len(fs_)} cuadros (del {fs_[0]} al {fs_[-1]})')
    print(f'[hornear] el IK contra la solución a mano: {mm(peor[0])} mm como mucho ({peor[1]}, cuadro {peor[2]})')
    return cuadros


def poner_cuadro(rig, bases):
    for n, (q, t) in bases.items():
        rig.pb[n].rotation_quaternion = q
        rig.pb[n].location = t if n == H('Hips') else Vector()


def articulaciones(rig, cuadros):
    """Codos y rodillas que doblan para su lado, muñecas y dedos en su rango: el peor de cada uno."""
    R = rig.R
    peor = {}

    def anota(k, v):
        if k not in peor or abs(v) > abs(peor[k]):
            peor[k] = v

    for bases in cuadros[::5]:
        P = {}
        for n in rig.orden:
            q, t = bases[n]
            B = q.to_matrix().to_4x4()
            B.translation = t
            p = rig.padre[n]
            P[n] = R[n] @ B if p is None else P[p] @ (R[p].inverted() @ R[n]) @ B
        for lado in LADOS:
            for sup, inf in (('Arm', 'ForeArm'), ('UpLeg', 'Leg')):
                u = P[H(lado + sup)].to_3x3() @ Y
                f = P[H(lado + inf)].to_3x3() @ Y
                h_r = rig.bisagra[lado + sup][0]
                h = P[H(lado + sup)].to_3x3() @ (R[H(lado + sup)].to_3x3().transposed() @ h_r)
                dobla = math.degrees(u.angle(f))
                lado_ok = u.cross(f).dot(h)
                anota(f'{lado} {"codo" if sup == "Arm" else "rodilla"} (grados)', dobla)
                if dobla > 3 and lado_ok < 0:
                    anota(f'{lado} {"codo" if sup == "Arm" else "rodilla"} AL REVÉS', dobla)
            for fin, inf in (('Hand', 'ForeArm'), ('Foot', 'Leg')):
                q = bases[H(lado + fin)][0]
                rel = R[H(lado + inf)].to_3x3().transposed() @ R[H(lado + fin)].to_3x3()
                eje = (rel.transposed() @ Y).normalized()
                v = Vector((q.x, q.y, q.z))
                giro = 2 * math.degrees(math.atan2(v.dot(eje), q.w))
                total = math.degrees(q.angle)
                torcida = math.degrees(2 * math.acos(min(1, math.sqrt(q.w ** 2 + v.dot(eje) ** 2))))
                nombre = 'muñeca' if fin == 'Hand' else 'tobillo'
                anota(f'{lado} {nombre}, doblada (grados)', torcida)
                if fin == 'Hand':
                    anota(f'{lado} {nombre}, torcida sobre el antebrazo (grados)', giro)
            for dedo in DEDOS + ('Thumb',):
                for i in (1, 2, 3):
                    q = bases[H(f'{lado}Hand{dedo}{i}')][0]
                    anota(f'{lado} dedos (grados)', math.degrees(q.angle))
        for n in ('Neck', 'Head'):
            anota(f'{n} (grados)', math.degrees(bases[H(n)][0].angle))
    return peor


def chequear(pose, accion_nombre, cuadros):
    rig = pose.rig
    escena = bpy.context.scene
    nombres = [chequeo.parte_del_cuerpo(g) for g in rig.hueso_v]
    peor, peor_caja = (0.0, '', '', 0), (0.0, '', 0)
    for f in range(0, len(cuadros), CADA):
        escena.frame_set(f)
        if pose.cosa:
            pose.cosa.seguir()
        co = cuerpo_mundo(rig)
        quien = list(nombres)
        if pose.cosa:
            extra = pose.cosa.puntos()
            co = np.vstack([co, extra])
            quien += [pose.cosa.cosa.name] * len(extra)
            caja = chequeo.en_la_mano(rig.arm, accion_nombre)
            if caja:
                dc = hundido(caja['puntos'], [caja['nombre']] * len(caja['puntos']), pose.muebles.todos)[:3]
                if dc[0] > peor_caja[0]:
                    peor_caja = (dc[0], dc[2], f)
        d, parte, mueble, donde = hundido(co, quien, pose.muebles.todos)
        if os.environ.get('OT_CUADROS'):
            print(f'    cuadro {f}: {mm(d)} mm ({parte} en {mueble})')
        if d > peor[0]:
            peor = (d, parte, mueble, f, donde)
    print(f'[chequeo] contra los muebles, lo más hundido: {mm(peor[0])} mm' + (f' ({peor[1]} en {peor[2]}, cuadro {peor[3]}, en el puesto '
          + ' '.join(f'{c:.3f}' for c in pose.L.local(peor[4])) + ')' if peor[1] else ''))
    if pose.cosa:
        print(f'[chequeo] la caja que usa chequear-traspaso para lo que lleva: {mm(peor_caja[0])} mm' + (f' en {peor_caja[1]}' if peor_caja[1] else '')
              + ' (es más grande que el objeto: no cuenta para el tope)')
    # Contra sí mismo: el chequeo del cuarto sin tolerancia, sin la caja de lo que lleva.
    t0 = time.time()
    cuerpo = chequeo.Cuerpo(rig.arm, rig.malla)
    caja = chequeo.EN_LA_MANO.pop(accion_nombre, None)
    propio = chequeo.probar_cuerpo(cuerpo, bpy.context.evaluated_depsgraph_get(), CADA * 2, accion_nombre)
    p2 = max(propio.values(), key=lambda c: c[0], default=None)
    texto = f'{mm(p2[0])} mm ({p2[3]} en {p2[4]}, cuadro {p2[1]})' if p2 else '0,0 mm'
    print(f'[chequeo] contra sí mismo: {texto}, en {time.time() - t0:.0f} s')
    if caja:
        chequeo.EN_LA_MANO[accion_nombre] = caja
        con_caja = chequeo.probar_cuerpo(cuerpo, bpy.context.evaluated_depsgraph_get(), CADA * 2, accion_nombre)
        pc = max((v for k, v in con_caja.items() if caja[0] in (v[3], v[4])), key=lambda c: c[0], default=None)
        print(f'[chequeo] la caja de {caja[0]} contra el cuerpo: ' + (f'{mm(pc[0])} mm ({pc[3]} en {pc[4]})' if pc else '0,0 mm')
              + ' (es más grande que el objeto: no cuenta para el tope)')
    # Lo que lleva, de verdad, contra el resto del cuerpo.
    p4 = 0.0
    if pose.cosa:
        lado = pose.cosa.lado
        propios_mano = set(vertices_de(rig, [lado + 'Hand', lado + 'ForeArm'] + [f'{lado}Hand{d}{i}' for d in DEDOS + ('Thumb',) for i in (1, 2, 3)]))
        resto = np.array([i for i in range(len(rig.hueso_v)) if i not in propios_mano])
        caras = caras_de(rig, resto)
        for f in range(0, len(cuadros), CADA):
            escena.frame_set(f)
            pose.cosa.seguir()
            co = cuerpo_mundo(rig)
            arbol_ = BVHTree.FromPolygons([Vector(p) for p in co], [list(c) for c in caras])
            for p in pose.cosa.puntos():
                v = Vector(p)
                q, nrm, _, dist = arbol_.find_nearest(v, 0.1)
                if q is not None and (v - q).dot(nrm) < 0 and dist > p4 and chequeo.encerrado(arbol_, v, 0.3):
                    p4 = dist
        print(f'[chequeo] {pose.cosa.cosa.name} contra el resto del cuerpo: {mm(p4)} mm')
    # La mano contra lo que sostiene: los dedos no se meten en la taza ni en el mate.
    p3 = 0.0
    if pose.cosa:
        lado = pose.cosa.lado
        idx = vertices_de(rig, [lado + 'Hand'] + [f'{lado}Hand{d}{i}' for d in DEDOS + ('Thumb',) for i in (1, 2, 3)])
        for f in range(0, len(cuadros), CADA):
            escena.frame_set(f)
            pose.cosa.seguir()
            d = contra_cosa(pose.cosa)(cuerpo_mundo(rig)[idx])
            p3 = max(p3, float(-d.min()))
        print(f'[chequeo] la mano adentro de {pose.cosa.cosa.name}: {mm(max(p3, 0.0))} mm')
    juntas = articulaciones(rig, cuadros)
    print('[chequeo] articulaciones, lo peor del bucle:')
    for k, v in sorted(juntas.items()):
        print(f'  {k:52s} {v:7.1f}')
    return dict(muebles=peor[0], propio=max(p2[0] if p2 else 0.0, p4), mano=max(p3, 0.0), detalle=(peor, p2), juntas=juntas)


def camara(L, desde, hacia, lente=35):
    cam = bpy.data.objects.get('cam_revision') or bpy.data.objects.new('cam_revision', bpy.data.cameras.new('cam_revision'))
    if cam.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(cam)
    o, h = L.mundo(desde), L.mundo(hacia)
    cam.location = o
    cam.rotation_euler = (h - o).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lente
    cam.data.clip_start = 0.02
    bpy.context.scene.camera = cam
    return cam


#: (nombre, desde, hacia, lente). `hacia` puede ser una mano ('Left', 'Right') o
#: las dos ('manos'): ahí `desde` es el corrimiento de la cámara desde ese punto.
VISTAS = {
    'cafe': [('cuerpo', (-1.1, 0.7, 1.55), (0.02, -0.35, 1.0), 30), ('lado', (1.4, -0.25, 1.35), (0.0, -0.35, 0.95), 30),
             ('manos', (0.40, -0.05, 0.30), 'manos', 40), ('mano-izq', (0.20, -0.14, 0.16), 'Left', 50),
             ('mano-der', (-0.22, 0.12, 0.22), 'Right', 50)],
    'sillon': [('cuerpo', (0.9, -1.9, 1.25), (0.0, 0.1, 0.6), 30), ('lado', (1.7, 0.1, 0.9), (0.0, 0.15, 0.6), 30),
               ('manos', (0.30, -0.45, 0.30), 'Left', 45), ('mano-der', (-0.30, -0.30, 0.30), 'Right', 45)],
    'isla': [('cuerpo', (-1.0, 0.9, 1.5), (0.05, -0.3, 0.75), 30), ('lado', (1.4, -0.3, 1.0), (0.05, -0.25, 0.75), 30),
             ('manos', (0.0, 0.30, 0.32), 'manos', 40), ('mano-izq', (0.25, -0.08, 0.12), 'Left', 50)],
    'gamer': [('cuerpo', (-1.0, 0.9, 1.4), (0.0, -0.3, 0.6), 30), ('lado', (1.4, -0.3, 0.95), (0.0, -0.25, 0.65), 30),
              ('manos', (0.0, -0.30, 0.55), 'manos', 30), ('mano-izq', (0.25, -0.05, 0.12), 'Left', 50),
              ('mano-der', (-0.12, -0.22, 0.20), 'Right', 45)],
}


def corta(o, a, b):
    """Si la caja de `o` corta el segmento de `a` a `b` (en el mundo)."""
    c = [o.matrix_world @ Vector(v) for v in o.bound_box]
    lo = Vector([min(p[i] for p in c) for i in range(3)])
    hi = Vector([max(p[i] for p in c) for i in range(3)])
    t0, t1, d = 0.0, 1.0, b - a
    for i in range(3):
        if abs(d[i]) < 1e-9:
            if a[i] < lo[i] or a[i] > hi[i]:
                return False
            continue
        u, v = (lo[i] - a[i]) / d[i], (hi[i] - a[i]) / d[i]
        t0, t1 = max(t0, min(u, v)), min(t1, max(u, v))
        if t0 > t1:
            return False
    return True


def renders(nombre, accion, L, rig, cosa=None, cuadro=0, vistas=None, sufijo=''):
    escena = bpy.context.scene
    try:
        escena.render.engine = 'BLENDER_WORKBENCH'
    except TypeError:
        escena.render.engine = 'BLENDER_EEVEE'
    sh = escena.display.shading
    sh.light, sh.color_type = 'STUDIO', 'MATERIAL'
    sh.show_shadows, sh.show_cavity = False, True
    escena.render.resolution_x, escena.render.resolution_y = 1200, 800
    escena.render.resolution_percentage = 100
    escena.view_settings.view_transform = 'Standard'
    escena.frame_set(cuadro)
    if cosa:
        cosa.seguir()
    propios = {rig.arm, rig.malla} | ({cosa.cosa} if cosa else set())
    mallas = [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE', 'FONT') and o not in propios]
    antes = {o: o.hide_render for o in mallas}
    salida = []
    for vista, desde, hacia, lente in VISTAS[nombre]:
        if vistas and vista not in vistas:
            continue
        if isinstance(hacia, str):
            manos = [L.local(rig.arm.matrix_world @ rig.pb[H(l + 'HandMiddle1')].matrix.translation)
                     for l in (LADOS if hacia == 'manos' else (hacia,))]
            hacia = sum(manos, Vector()) / len(manos)
            desde = hacia + Vector(desde)
        cam = camara(L, desde, hacia, lente)
        a, b = L.mundo(desde), L.mundo(hacia)
        # Lo que tapa: todo lo que cruza la vista hasta 25 cm antes de lo que se mira.
        b = a + (b - a) * max(0.0, 1 - 0.25 / (b - a).length)
        for o in mallas:
            o.hide_render = antes[o] or o.name.startswith(('techo', 'vigas', 'colgante', 'conducto', 'riel')) or corta(o, a, b)
        escena.render.filepath = os.path.join(REVISION, f'{accion}-{vista}{sufijo}.png')
        bpy.ops.render.render(write_still=True)
        salida.append(escena.render.filepath)
    for o, h in antes.items():
        o.hide_render = h
    return salida


def glb_json(ruta):
    with open(ruta, 'rb') as fh:
        datos = fh.read()
    largo = struct.unpack('<I', datos[12:16])[0]
    j = json.loads(datos[20:20 + largo])
    bin_ = datos[20 + largo + 8:]
    return j, bin_


def leer_accesor(j, bin_, i):
    a = j['accessors'][i]
    bv = j['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bin_, dtype=np.float32, count=a['count'] * n, offset=off).reshape(a['count'], n)


def exportar_clip(rig, accion, archivo, cuadros):
    """
    Una copia del esqueleto en centímetros, con sólo esta acción: armadura a 0,01 y
    huesos por 100. Y acostado como los de Mixamo: la armadura girada 90° en x y
    los huesos -90°, que en el mundo es lo mismo. Así la cadera del clip está en
    los ejes de los otros cuerpos (ver specs/personajes.md, «La raíz de Mixamo»).
    """
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    copia = rig.arm.copy()
    copia.data = rig.arm.data.copy()
    copia.animation_data_clear()
    bpy.context.scene.collection.objects.link(copia)
    copia.parent = None
    copia.matrix_world = Matrix.Identity(4)
    copia.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X') @ Matrix.Scale(100, 4))
    copia.rotation_mode = 'XYZ'
    copia.rotation_euler = (math.pi / 2, 0, 0)
    copia.scale = (0.01, 0.01, 0.01)
    grabar(copia, accion, cuadros, escala=100.0)
    bpy.ops.object.select_all(action='DESELECT')
    copia.select_set(True)
    bpy.context.view_layer.objects.active = copia
    ruta = os.path.join(CLIPS, archivo)
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='ACTIONS', export_skins=True, export_morph=False,
                              export_image_format='NONE', export_apply=False, export_force_sampling=True,
                              export_frame_range=False, export_anim_slide_to_zero=True)
    datos = copia.data
    bpy.data.objects.remove(copia, do_unlink=True)
    bpy.data.armatures.remove(datos)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    # Lo que el sitio va a leer: un clip, la cadera vertical en el primer cuadro y el bucle cerrado.
    j, bin_ = glb_json(ruta)
    anim = j['animations']
    assert len(anim) == 1 and anim[0]['name'] == accion, [a['name'] for a in anim]
    cerrado, cadera = 0.0, None
    for c in anim[0]['channels']:
        s = anim[0]['samplers'][c['sampler']]
        v = leer_accesor(j, bin_, s['output'])
        cerrado = max(cerrado, float(np.abs(v[0] - v[-1]).max()))
        if c['target']['path'] == 'translation' and j['nodes'][c['target']['node']]['name'] == H('Hips'):
            cadera = v[0]
    tiempos = leer_accesor(j, bin_, anim[0]['samplers'][0]['input'])
    vertical = int(np.argmax(np.abs(cadera)))
    print(f'[clip] {archivo}: {len(anim[0]["channels"])} pistas, {tiempos[0, 0]:.3f} a {tiempos[-1, 0]:.3f} s, '
          f'cadera en el primer cuadro {tuple(round(float(c), 1) for c in cadera)} cm (vertical: eje {vertical}), '
          f'primero contra último {cerrado:.2e}')
    # Con la raíz de Mixamo la altura de la cadera va en -z, como en los clips de antes.
    assert vertical == 2 and cadera[2] < 0, 'la cadera no tiene la altura en -z'
    return ruta


def comprimir(rutas):
    """meshopt, como `preparar-personajes.mjs`."""
    codigo = (
        "import { NodeIO } from '@gltf-transform/core';"
        "import { ALL_EXTENSIONS } from '@gltf-transform/extensions';"
        "import { dedup, prune, meshopt } from '@gltf-transform/functions';"
        "import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';"
        "import { statSync } from 'node:fs';"
        "await MeshoptEncoder.ready; await MeshoptDecoder.ready;"
        "const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)"
        ".registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });"
        "for (const f of process.argv.slice(1).filter((a) => a.endsWith('.glb'))) {"
        "  const antes = statSync(f).size; const doc = await io.read(f);"
        "  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));"
        "  await io.write(f, doc); console.log(`[clip] ${f}: ${(antes / 1024).toFixed(0)} KB -> ${(statSync(f).size / 1024).toFixed(0)} KB`); }"
    )
    node = shutil.which('node')
    if node is None or subprocess.run([node, '--input-type=module', '-e', codigo, *rutas], cwd=RAIZ).returncode != 0:
        raise SystemExit('[clip] no se pudo comprimir con meshopt')


#: Cómo se llama lo que lleva cada pose: su .glb, y en mayúsculas su constante de `enLaMano.ts`.
OBJETO_DE = {'cafe': 'taza', 'sillon': 'mate', 'gamer': 'raton'}


def giro_ts(cosa):
    """El giro de lo que lleva en la mano, como lo escriben `enLaMano.ts` y `EN_LA_MANO`: (x, y, z, w), o nada."""
    if cosa.giro is None:
        return ()
    q = cosa.giro
    return ((round(q.x, 4), round(q.y, 4), round(q.z, 4), round(q.w, 4)),)


def constante_ts(nombre, pose_, lado, cosa):
    c, m = cosa.centro, cosa.medidas
    giro = ''.join(f', giro: [{", ".join(str(v) for v in g)}]' for g in giro_ts(cosa))
    print(f'[en la mano] {nombre}: {{ pose: \'{pose_}\', mano: \'{"izquierda" if lado == "Left" else "derecha"}\', '
          f'centro: [{c.x:.4f}, {c.y:.4f}, {c.z:.4f}], medidas: [{m.x:.4f}, {m.y:.4f}, {m.z:.4f}]{giro} }}')


def main():
    t0 = time.time()
    os.makedirs(REVISION, exist_ok=True)
    arm, malla = abrir()
    rig = Rig(arm, malla)
    print(f'[poses] cuerpo de referencia: {len(malla.data.vertices)} vértices, {len(arm.data.bones)} huesos')
    pedidas = [a for a in ARGS if a in POSES] or list(POSES)
    muebles = Muebles({malla})
    resumen, guardadas = {}, {}
    for nombre in pedidas:
        t1 = time.time()
        cfg = POSES[nombre]
        print(f'\n========== {nombre}: {cfg["accion"]} ({cfg["archivo"]})')
        L = Lugar(cfg['puesto'])
        m = globals()[f'medir_{nombre}'](L)
        arm.parent = L.e
        arm.matrix_parent_inverse = Matrix.Identity(4)
        arm.matrix_basis = Matrix.Identity(4)
        arm.animation_data_clear()
        ob = Objetivos(rig)
        ob.armar(Pose.miembros)
        pose = CLASES[nombre](rig, ob, L, m, muebles)
        pose.preparar()
        ob.silenciar(True)
        pose.asentar_todo()
        ob.silenciar(False)
        if pose.cosa:
            chequeo.EN_LA_MANO[cfg['accion']] = (pose.cosa.cosa.name, pose.cosa.lado + 'Hand',
                                                 tuple(pose.cosa.centro), tuple(pose.cosa.medidas)) + giro_ts(pose.cosa)
        cuadros = hornear(pose, cfg['segundos'] * FPS)
        ob.quitar()
        rig.reset()
        rig.aplicar()
        accion = grabar(arm, cfg['accion'], cuadros)
        r = chequear(pose, cfg['accion'], cuadros)
        if hasattr(pose, 'informe'):
            pose.informe(cuadros)
        if '--sin-render' not in ARGS:
            for ruta in renders(nombre, cfg['accion'], L, rig, pose.cosa):
                print(f'[render] {ruta}')
            # El momento de más movimiento de la vuelta, para ver que no se rompe nada.
            for ruta in renders(nombre, cfg['accion'], L, rig, pose.cosa, round(pose.momento * len(cuadros[:-1])), ('cuerpo', 'lado'), '-momento'):
                print(f'[render] {ruta}')
        resumen[nombre] = r
        guardadas[nombre] = cuadros
        if pose.cosa:
            constante_ts(OBJETO_DE[nombre].upper(), cfg['accion'], pose.cosa.lado, pose.cosa)
            if '--sin-exportar' not in ARGS:
                exportar_objeto(pose.cosa.cosa, OBJETO_DE[nombre])
            pose.cosa.cosa.hide_render = True
            pose.cosa.cosa.hide_viewport = True
        if '--sin-exportar' not in ARGS:
            comprimir([exportar_clip(rig, cfg['accion'], cfg['archivo'], cuadros)])
        else:
            bpy.data.actions.remove(accion)
        arm.animation_data_clear()
        print(f'[poses] {nombre} en {time.time() - t1:.0f} s')
    print('\n========== resumen: lo más hundido de cada pose (tope 2 mm)')
    malas = 0
    for nombre, r in resumen.items():
        peor = max(r['muebles'], r['propio'], r['mano'])
        malas += peor > MAXIMO
        print(f'  {nombre:7s} {POSES[nombre]["accion"]:9s} muebles {mm(r["muebles"]):>5} mm, sí mismo {mm(r["propio"]):>5} mm, '
              f'la mano en lo que lleva {mm(r["mano"]):>5} mm  {"OK" if peor <= MAXIMO else "MAL"}')
    print(f'\n[poses] {malas} poses pasan de {mm(MAXIMO)} mm; listo en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
