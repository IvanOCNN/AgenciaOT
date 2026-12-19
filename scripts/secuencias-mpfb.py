"""
Las secuencias de los puestos: lo que cada uno hace con las cosas, de punta a
punta y en bucle. Cebar y tomar mate en el sillón.

    blender --background --factory-startup --python scripts/secuencias-mpfb.py -- sillon [--quien fabricio] [--sin-render] [--sin-exportar] [--reagarrar]

Usa `poses-mpfb.py` como biblioteca: el cuerpo, el IK de dos huesos, los
contactos y el agarre son los de ahí. Lo que cambia:

- el tiempo va en segundos y cada cosa pasa por estados encadenados;
- las cosas (`Prop`) van agarradas a una mano o sueltas, y se exportan como
  pistas `prop_<nombre>` del mismo clip, en los ejes del modelo: el sitio
  cuelga cada objeto de un nodo con ese nombre (ver specs/personajes.md);
- hay un clip por persona, en `public/models/poses/<quien>/`.
"""
import importlib.util
import json
import math
import os
import shutil
import subprocess
import sys
import time

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Con la salida a un archivo, que cada renglón llegue cuando se escribe: los agarres tardan minutos.
sys.stdout.reconfigure(line_buffering=True)
_spec = importlib.util.spec_from_file_location('poses_mpfb', os.path.join(RAIZ, 'scripts', 'poses-mpfb.py'))
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

X, Y, Z, H, rot, nv, mm = P.X, P.Y, P.Z, P.H, P.rot, P.nv, P.mm
ARGS = P.ARGS
chequeo = P.chequeo


def arg(nombre, omision):
    return ARGS[ARGS.index(nombre) + 1] if nombre in ARGS else omision


QUIEN = arg('--quien', 'fabricio')
GENTE = os.path.join(RAIZ, 'blender', 'salida', 'gente')
REVISION = os.path.join(GENTE, 'poses', QUIEN)
CLIPS = os.path.join(RAIZ, 'public', 'models', 'poses', QUIEN)
OBJETOS = os.path.join(RAIZ, 'public', 'models', 'objetos')
AGARRES = os.path.join(GENTE, 'poses', f'agarres-{QUIEN}.json')
FPS = P.FPS


def rampa(T, a, b):
    """De 0 a 1 entre los segundos `a` y `b`, suave."""
    x = min(max((T - a) / (b - a), 0.0), 1.0)
    return x * x * x * (x * (6 * x - 15) + 10)


def marco(hacia, inclina=0.0):
    """Los ejes de un objeto parado: su +x hacia `hacia` (en planta) y volcado `inclina` grados para ese lado."""
    x = Vector((hacia[0], hacia[1], 0.0)).normalized()
    y = Z.cross(x)
    return rot(y, inclina) @ Matrix((x, y, Z)).transposed()


def estado(lugar, giro):
    return (Vector(lugar), giro.to_quaternion())


def cadena(T, inicial, pasos):
    """Arranca en `inicial` y va a cada estado de `pasos` —(estado, desde, hasta)— a su hora."""
    p, q = inicial[0].copy(), inicial[1].copy()
    for (p1, q1), a, b in pasos:
        k = rampa(T, a, b)
        if k > 0:
            p, q = p.lerp(p1, k), q.slerp(q1, k)
    return p, q


def matriz(p, q):
    M = q.to_matrix().to_4x4()
    M.translation = p
    return M


# ---------------------------------------------------------------------------
# La escena y las cosas


def abrir(quien):
    """Como `poses-mpfb.abrir`, con el cuerpo de quien se pida."""
    cuerpo = os.path.join(GENTE, f'{quien}-cuerpo.blend')
    bpy.ops.wm.open_mainfile(filepath=P.CUARTO)
    escena = bpy.context.scene
    escena.render.fps = FPS
    for o in list(bpy.data.objects):
        if (o.type == 'ARMATURE' or (o.parent and o.parent.type == 'ARMATURE')
                or (o.type == 'MESH' and any(md.type == 'ARMATURE' for md in o.modifiers))):
            bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    with bpy.data.libraries.load(cuerpo, link=False) as (fuente, destino):
        destino.objects = [n for n in fuente.objects if n in (f'{quien}_alto', f'{quien}_esqueleto')]
    col = bpy.data.collections.new('Secuencias')
    escena.collection.children.link(col)
    for o in destino.objects:
        col.objects.link(o)
    arm, malla = bpy.data.objects[f'{quien}_esqueleto'], bpy.data.objects[f'{quien}_alto']
    piel = bpy.data.materials.new('piel_revision')
    piel.diffuse_color = (0.80, 0.58, 0.46, 1)
    malla.data.materials.append(piel)
    return arm, malla


def suelto(nombre):
    """
    Una pieza suelta del cuarto (`sueltos.glb`, con su luz en los vértices),
    parada en el origen: la base en z 0 y el eje en z. Las del cuarto con esa
    marca se esconden: desde acá la lleva la mano.
    """
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.get('ot_suelto') == nombre:
            o.hide_render = True
            o.hide_set(True)
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=P.SUELTOS)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    pieza = next(o for o in nuevos if o.type == 'MESH' and o.name.startswith(f'suelto_{nombre}'))
    mw = pieza.matrix_world.copy()
    pieza.parent = None
    pieza.matrix_world = Matrix.Identity(4)
    pieza.data.transform(mw)
    for o in nuevos:
        if o is not pieza:
            bpy.data.objects.remove(o)
    co = np.array([tuple(v.co) for v in pieza.data.vertices])
    abajo = co[co[:, 2] < co[:, 2].min() + 0.01]
    pieza.data.transform(Matrix.Translation((-float(abajo[:, 0].mean()), -float(abajo[:, 1].mean()), -float(co[:, 2].min()))))
    capa = pieza.data.color_attributes.active_color
    for m in list(pieza.data.materials):
        if m is not None and m.users <= 1:
            bpy.data.materials.remove(m)
    pieza.data.materials.clear()
    mat = bpy.data.materials.get('suelto') or bpy.data.materials.new('suelto')
    mat.use_nodes = True
    if capa is not None and not any(n.type == 'VERTEX_COLOR' for n in mat.node_tree.nodes):
        atributo = mat.node_tree.nodes.new('ShaderNodeVertexColor')
        atributo.layer_name = capa.name
        mat.node_tree.links.new(atributo.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    pieza.data.materials.append(mat)
    pieza.name = pieza.data.name = nombre
    pieza['ot_sin_choque'] = True
    return pieza


def hacer_chorro():
    """El chorro de agua del termo: un prisma fino de 1 m, de z 0 a z -1. Se estira con la escala."""
    bm = bmesh.new()
    r = 0.0028
    aros = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in np.radians((0, 90, 180, 270))] for z in (0.0, -1.0)]
    for i in range(4):
        bm.faces.new((aros[0][i], aros[1][i], aros[1][(i + 1) % 4], aros[0][(i + 1) % 4]))
    return P.a_objeto('chorro', bm, [P.material('chorro_agua', (0.72, 0.86, 0.95), 0.2)])


class Prop:
    """
    Una cosa del guion, en su marco propio (base en el origen, eje en z). Sigue
    a una mano con el agarre `G` (su matriz en los ejes del hueso) o queda
    donde la deje el guion. Tiene lo que `poses-mpfb.agarrar` le pide a un
    objeto: `colocar`, `puntos` y `arbol`.
    """

    def __init__(self, rig, nombre, obj, lado=None):
        self.rig, self.nombre, self.cosa, self.lado = rig, nombre, obj, lado
        self.G = None
        self.escala = Vector((1, 1, 1))
        self.co = np.array([tuple(v.co) for v in obj.data.vertices])
        self.caras = [list(p.vertices) for p in obj.data.polygons]

    def mano(self):
        Pm = self.rig.arm.matrix_world @ self.rig.pb[H(self.lado + 'Hand')].matrix
        M = Pm.to_3x3().normalized().to_4x4()
        M.translation = Pm.translation
        return M

    def colocar(self, mundo, ejes=None):
        self.cosa.matrix_world = mundo
        self.G = self.mano().inverted() @ mundo

    def seguir(self):
        if self.G is not None:
            self.cosa.matrix_world = self.mano() @ self.G

    def puntos(self):
        mw = np.array(self.cosa.matrix_world)
        return self.co @ mw[:3, :3].T + mw[:3, 3]

    def arbol(self):
        return BVHTree.FromPolygons([Vector(p) for p in self.puntos()], self.caras)


# ---------------------------------------------------------------------------
# Una secuencia


class Secuencia(P.Pose):
    """Una pose de `poses-mpfb` con el tiempo en segundos, varias cosas y los agarres guardados."""

    segundos = 10
    #: Los instantes (s) que se miran en las capturas.
    miradas = (0.0,)

    def __init__(self, *a):
        super().__init__(*a)
        self.props = {}
        self.T = 0.0

    def poner(self, t):
        self.T = (t % 1.0) * self.segundos
        super().poner(t)

    def evaluar(self, t):
        self.poner(t)
        P.actualizar()
        self.colocar_props()
        return P.cuerpo_mundo(self.rig)

    def colocar_props(self):
        for p in self.props.values():
            p.seguir()

    # --- la mano que lleva algo: sale de dónde tiene que estar el objeto

    def mano_para(self, prop, lugar, q):
        """Muñeca y giro de la mano (en el puesto) para que `prop` quede en `lugar` con el giro `q`."""
        Hm = self.L.inv @ self.rig.arm.matrix_world @ matriz(lugar, q) @ prop.G.inverted()
        return Hm.translation, Hm.to_3x3().normalized()

    def polo_derecho(self, lado, muneca, giro, baja=0.10, afuera=0.05):
        """El codo donde deja la muñeca derecha: detrás de la mano, a lo largo de los dedos; y un poco abajo y afuera."""
        d = giro @ (self.rig.R[H(lado + 'Hand')].to_3x3().transposed() @ self.rig.marco_mano[lado][0])
        return muneca - d * self.rig.largo[H(lado + 'ForeArm')] + Vector((P.LADO[lado] * afuera, 0, -baja))

    def agarrar(self, prop, hacia, **kw):
        """El agarre de `prop`, buscado una vez por cuerpo y guardado en `agarres-<quien>.json`."""
        guardados = {}
        if os.path.exists(AGARRES):
            with open(AGARRES, encoding='utf-8') as fh:
                guardados = json.load(fh)
        lado = prop.lado
        claves = [('falanges', lado, k) for k in P.DEDOS + ('Thumb',)] + [('cruce', lado), ('giro_pulgar', lado)]
        g = guardados.get(prop.nombre)
        if g and '--reagarrar' not in ARGS:
            prop.G = Matrix(g['G'])
            for k, v in zip(claves, g['ajuste']):
                self.ajuste[k] = v
            print(f'  agarre de {prop.nombre}: el guardado')
            return
        self.cosa = prop
        P.agarrar(self, lado, hacia=self.L.m.to_3x3() @ Vector(hacia), **kw)
        self.cosa = None
        guardados[prop.nombre] = dict(G=[list(r) for r in prop.G], ajuste=[self.ajuste[k] for k in claves])
        with open(AGARRES, 'w', encoding='utf-8') as fh:
            json.dump(guardados, fh, indent=1)


# ---- El sillón: cebar un mate y tomarlo


def medir_sillon(L):
    sofa = [o for o in bpy.data.objects if o.name.startswith('sofa_') and o.type == 'MESH']
    t = P.arbol(sofa)

    def asiento(x, y):
        p = L.rayo(t, (x, y, 1.5), (0, 0, -1))
        return p.z if p is not None else None

    respaldo = {round(float(z), 2): L.rayo(t, (0, -0.5, z), (0, 1, 0)).y for z in np.arange(0.40, 0.66, 0.05)}
    alto = max(((asiento(0, y) or -1.0), float(y)) for y in np.arange(0.4, 0.9, 0.01))
    frente = L.rayo(t, (0, -1.2, asiento(0, 0.2) - 0.10), (0, 1, 0))
    alfombra = L.rayo(P.arbol([P.obj('alfombra_living')]), (0, -0.6, 1.0), (0, 0, -1))
    tele = L.caja([P.obj('tele_pantalla')])
    m = dict(asiento=asiento(0, 0.25), frente=frente.y, respaldo_45=respaldo[0.45], respaldo_60=respaldo[0.6],
             respaldo_alto=alto[0], respaldo_alto_y=alto[1], alfombra=alfombra.z, tele=Vector((tele[0] + tele[1]) / 2))
    P.informe('sillón', m)
    m['sofa'] = [o.name for o in sofa]
    m['asiento_en'] = asiento
    return m


class Mate(Secuencia):
    """
    Sentado en el sillón, la espalda en el respaldo y los pies en la alfombra.
    El mate en la derecha y el termo en la izquierda, parado en el almohadón.
    Cada vuelta: lleva el mate al medio, lo ceba con el termo, deja el termo,
    toma con la bombilla en la boca y baja el mate.
    """

    puesto, accion, archivo, segundos = 'puesto_sillon', 'viendo', 'pose-viendo.glb', 14
    miradas = (0.0, 4.2, 8.8)
    medir = staticmethod(medir_sillon)
    vistas = [('cuerpo', (0.9, -1.9, 1.25), (0.0, 0.1, 0.6), 30), ('lado', (1.7, 0.1, 0.9), (0.0, 0.15, 0.6), 30),
              ('frente', (0.0, -2.1, 0.95), (0.0, 0.1, 0.62), 35), ('manos', (0.25, -0.50, 0.30), 'manos', 45),
              ('termo', (0.35, -0.30, 0.22), 'Left', 50)]

    PELVIS = 13.0                   # cuánto cae atrás la cadera
    ESPINA = (3.5, 4.5, 2.0)        # la columna vuelve adelante: el pecho queda casi derecho
    RODILLA = {'Left': 90.0, 'Right': 95.0}
    #: De la cadera al frente del almohadón: el sillón es más hondo que el muslo, y con
    #: la espalda en el respaldo las pantorrillas quedan adentro. Se sienta adelante, derecho.
    FONDO = 0.345
    ANCHO_PIES = 0.27               # como en el video: rodillas abiertas, pies bien plantados
    LABIOS = Vector((0.0, 0.015, 0.143))
    #: El mate de `poses-mpfb` mide 7 cm y en la mano no se leía: uno de calabaza mide 8 a 9.
    ESCALA_MATE = 1.2
    PUNTA = Vector((0.049, 0.0, 0.145)) * ESCALA_MATE   # la punta de la bombilla, en el mate
    BOCA_MATE = 0.070 * ESCALA_MATE
    # Las horas, en segundos.
    AL_MEDIO, CEBA, VUELCA, ENDEREZA, DEJA, SUBE, TOMA, BAJA, YA = 1.2, 2.5, 3.3, 5.0, 5.7, 6.4, 7.7, 10.3, 11.8

    def preparar(self):
        rig = self.rig
        mate = P.hacer_mate()
        for v in mate.data.vertices:
            v.co *= self.ESCALA_MATE
        self.props['mate'] = Prop(rig, 'mate', mate, 'Right')
        self.props['termo'] = Prop(rig, 'termo', suelto('termo'), 'Left')
        self.props['chorro'] = Prop(rig, 'chorro', hacer_chorro())
        self.medir_termo()
        self.listo = False

    def medir_termo(self):
        """
        El termo de `propios/cafe/mate.py`, medido de su malla: el pico rojo es lo
        más alto y dice para dónde ceba (+x); el asa, el tramo recto más lejos
        del eje, a 90° del pico.
        """
        termo = self.props['termo']
        co = termo.co
        alto = float(co[:, 2].max())
        pico = co[co[:, 2] > alto - 0.002].mean(axis=0)
        # Se gira sobre su eje para que el pico quede en +x.
        giro = Matrix.Rotation(-math.atan2(pico[1], pico[0]), 4, 'Z')
        termo.cosa.data.transform(giro)
        # En el cuarto apoya en la mesa y no tiene fondo; levantado, se vería hueco.
        bm = bmesh.new()
        bm.from_mesh(termo.cosa.data)
        borde = [e for e in bm.edges if e.is_boundary and all(v.co.z < 0.002 for v in e.verts)]
        bmesh.ops.holes_fill(bm, edges=borde, sides=0)
        bm.to_mesh(termo.cosa.data)
        bm.free()
        termo.co = np.array([tuple(v.co) for v in termo.cosa.data.vertices])
        co = termo.co
        radios = np.linalg.norm(co[:, :2], axis=1)
        cuerpo = float(radios[co[:, 2] < 0.02].max())   # el torno no tiene anillos a media altura
        lejos = co[radios > cuerpo + 0.018]
        barra = lejos[np.linalg.norm(lejos[:, :2], axis=1) > np.linalg.norm(lejos[:, :2], axis=1).max() - 0.012]
        self.PICO = Vector(co[co[:, 2] > alto - 0.002].mean(axis=0).tolist())
        self.ASA = Vector((float(barra[:, 0].mean()), float(barra[:, 1].mean()), float(barra[:, 2].min()) + 0.012))
        self.asa_largo = float(barra[:, 2].max() - barra[:, 2].min()) - 0.024
        self.termo_alto, self.termo_radio = alto, cuerpo
        print(f'  termo: {alto * 100:.1f} cm de alto, {cuerpo * 100:.1f} cm de radio; pico en ' + ' '.join(f'{v:.3f}' for v in self.PICO)
              + '; el asa, desde ' + ' '.join(f'{v:.3f}' for v in self.ASA) + f', {self.asa_largo * 100:.1f} cm de tramo recto')
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.009, radius2=0.009, depth=self.asa_largo,
                              matrix=Matrix.Translation((0, 0, self.asa_largo / 2)))
        self.asa = Prop(self.rig, 'asa', P.a_objeto('asa_del_termo', bm, [P.material('asa_guia', (0.1, 0.1, 0.1))]), 'Left')
        self.asa.cosa.hide_render = True

    def agarrar_asa(self):
        """
        El termo, del asa: la barra cruzada sobre la base de los dedos, que la
        enganchan por adentro, y el puño hacia el cuerpo del termo. El pico
        queda del lado de la palma: se ceba girando el antebrazo.
        """
        rig, termo, asa, lado = self.rig, self.props['termo'], self.asa, 'Left'
        guardados = {}
        if os.path.exists(AGARRES):
            with open(AGARRES, encoding='utf-8') as fh:
                guardados = json.load(fh)
        claves = [('falanges', lado, k) for k in P.DEDOS + ('Thumb',)] + [('cruce', lado), ('giro_pulgar', lado)]
        g = guardados.get('termo')
        if g and '--reagarrar' not in ARGS:
            termo.G = Matrix(g['G'])
            for k, v in zip(claves, g['ajuste']):
                self.ajuste[k] = v
            print('  agarre de termo: el guardado')
            return
        fuera = Matrix.Translation(-self.ASA)
        mano = P.vertices_de(rig, [lado + 'Hand'] + [f'{lado}Hand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)])
        contra_asa, contra_termo = P.contra_cosa(asa), P.contra_cosa(termo)
        mejor = None
        for k in P.DEDOS + ('Thumb',):
            self.ajuste[('falanges', lado, k)] = [0.0, 0.0, 0.0]
        self.ajuste[('cruce', lado)], self.ajuste[('giro_pulgar', lado)] = -20.0, 0.0
        co = self.evaluar(0.0)
        Pm = {n: rig.arm.matrix_world @ rig.pb[H(lado + n)].matrix for n in ('Hand', 'HandIndex1', 'HandPinky1')}
        m3 = Pm['Hand'].to_3x3().normalized()
        d, n, t = (m3 @ (rig.R[H(lado + 'Hand')].to_3x3().transposed() @ v) for v in rig.marco_mano[lado])
        nudillos = (Pm['HandIndex1'].translation + Pm['HandPinky1'].translation) / 2
        dedos = P.vertices_de(rig, [lado + 'Hand'] + [f'{lado}Hand{k}{i}' for k in P.DEDOS for i in (1, 2, 3)])

        def poner_asa(a_lo_largo, separa):
            # El termo del lado de los dedos: pasan por el hueco entre el asa y el cuerpo y
            # vuelven hacia la palma; el asa queda en el gancho.
            M = Matrix((n, d, t)).transposed().to_4x4()
            M.translation = nudillos + d * a_lo_largo + n * separa - t * (self.asa_largo / 2)
            asa.colocar(M)
            termo.colocar(M @ fuera)

        # Envolver sólo cierra, y los dedos estirados ya atraviesan el termo: se prueban
        # ganchos hechos y, para cada uno, dónde queda el asa con nada metido y más dedos tocando.
        yemas = {k: P.vertices_de(rig, [f'{lado}Hand{k}2', f'{lado}Hand{k}3']) for k in P.DEDOS}
        for gancho in ((60, 80, 50), (65, 85, 60), (70, 90, 55), (70, 100, 60), (80, 95, 60), (50, 90, 60), (55, 100, 70)):
            for k in P.DEDOS:
                self.ajuste[('falanges', lado, k)] = list(map(float, gancho))
            self.ajuste[('falanges', lado, 'Thumb')] = [10.0, 20.0, 20.0]
            self.ajuste[('cruce', lado)], self.ajuste[('giro_pulgar', lado)] = 10.0, 0.0
            co = self.evaluar(0.0)
            for a_lo_largo in np.arange(-0.010, 0.0301, 0.004):
                for separa in np.arange(0.004, 0.0361, 0.003):
                    poner_asa(float(a_lo_largo), float(separa))
                    adentro = max(0.0, float(-contra_asa(co[mano]).min()), float(-contra_termo(co[mano]).min()))
                    tocan = sum(1 for k in P.DEDOS if float(contra_asa(co[yemas[k]]).min()) < 0.003)
                    nota = tocan - max(0.0, adentro - 0.0012) * 2000   # lo que perdona el chequeo es 2 mm
                    if mejor is None or nota > mejor[0]:
                        mejor = (nota, termo.G.copy(), [list(self.ajuste[k]) if isinstance(self.ajuste[k], list) else self.ajuste[k] for k in claves])
                        print(f'    gancho {gancho}, asa a {a_lo_largo * 1000:.0f} mm de los nudillos y {separa * 1000:.0f} de la palma: '
                              f'tocan {tocan}, la mano {mm(adentro)} mm adentro')
        termo.G = mejor[1]
        for k, v in zip(claves, mejor[2]):
            self.ajuste[k] = v
        guardados['termo'] = dict(G=[list(r) for r in termo.G], ajuste=mejor[2])
        with open(AGARRES, 'w', encoding='utf-8') as fh:
            json.dump(guardados, fh, indent=1)

    # --- el cuerpo

    def tronco(self, t):
        rig, m, T = self.rig, self.m, self.T
        aire = math.sin(2 * math.pi * 3 * t)
        mira_mate = rampa(T, self.AL_MEDIO, self.CEBA) - rampa(T, self.ENDEREZA, self.SUBE)
        toma = rampa(T, self.SUBE, self.TOMA) - rampa(T, self.BAJA, self.YA)
        c = Vector((0.0, m['frente'] + self.FONDO, m['asiento'] + 0.10)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, -self.PELVIS)])
        e = self.ESPINA
        rig.girar('Spine', X, e[0] + 1.5 * mira_mate)
        rig.girar('Spine1', X, e[1] + 0.5 * aire + 2.5 * mira_mate + 1.0 * toma)
        rig.girar('Spine2', X, e[2] - 0.5 * aire + 2.0 * mira_mate + 1.5 * toma)
        rig.girar('LeftShoulder', Y, 1.0 - 0.4 * aire)
        rig.girar('RightShoulder', Y, -1.0 + 0.4 * aire)
        quieto = 1.0 - max(mira_mate, toma)
        tele = m['tele'] + Vector((0.05 * quieto * math.sin(2 * math.pi * t), 0, 0.03 * quieto * math.sin(4 * math.pi * t)))
        ojos = rig.ojos()[0]
        abajo = getattr(self, 'medio', ojos + Vector((0, -0.3, -0.5)))
        hacia = tele.lerp(ojos + (abajo + Vector((0, 0, 0.07)) - ojos).normalized() * 2.0, mira_mate)
        # Al tomar baja apenas la cara: la bombilla sube, no la cabeza a buscarla.
        hacia = hacia.lerp(ojos + nv(0, -1, -0.22) * 2.0, toma)
        rig.mirar(hacia)

    def piernas(self, t):
        rig, sal, m = self.rig, {}, self.m
        yh = rig.pose_fk(H('Hips')).translation.y
        for lado, s, rumbo in (('Left', 1, 14), ('Right', -1, -11)):
            tobillo = (Vector((s * self.ANCHO_PIES, yh - 0.50, m['alfombra'] + rig.cabeza(lado + 'Foot').z + P.SUELA))
                       + self.ajuste.get(('pie', lado), Vector()))
            sal[lado] = (tobillo, tobillo + Vector((s * 0.10, -0.5, 0.8)), rig.orientacion_pie(lado, rumbo, 0))
        return sal

    # --- los estados del mate y del termo, en el puesto

    def estados(self):
        rig, m = self.rig, self.m
        c = rig.pose_fk(H('Hips')).translation
        e = {}
        # El mate: en la falda sobre el muslo derecho; al medio, entre las piernas, para cebar.
        e['mate_falda'] = estado(c + Vector((-0.17, -0.27, 0.165)) + self.ajuste.get('mate_falda', Vector()), marco((0.80, 0.60)))
        # Al cebar, la bombilla hacia él: el termo llega de la izquierda y no la cruza. Como en el
        # video: el mate a la altura de la panza y el termo acostado arriba, con el codo afuera.
        e['mate_medio'] = estado(c + Vector((-0.03, -0.27, 0.230)) + self.ajuste.get('mate_medio', Vector()), marco((0.15, 1.0)))
        boca = e['mate_medio'][0] + Vector((0, 0, self.BOCA_MATE))
        self.medio = boca
        # El termo: parado en el almohadón, a la izquierda; después arriba del mate y volcado.
        G3 = self.props['termo'].G.to_3x3()

        def desde_el_asa(hacia, eje):
            """El giro del termo con su eje en `eje` y los dedos, desde el asa, hacia `hacia`: su cuerpo."""
            hacia = Vector(hacia).normalized()
            hacia = (hacia - hacia.dot(eje) * eje).normalized()
            return rig.orientacion_mano('Left', hacia, hacia.cross(eje)) @ G3

        # Parado en el almohadón, a la izquierda: la mano por afuera, en el asa, como en el video.
        parado = desde_el_asa(self.HACIA_PARADO, Z)
        x, y = self.TERMO_EN[0], c.y + self.TERMO_EN[1]
        e['termo_parado'] = estado(Vector((x, y, m['asiento_en'](x, y) + 0.004)) + self.ajuste.get('termo', Vector()), parado)
        # Volcado, como en el video: acostado y cruzado delante del pecho, el fondo a la
        # izquierda y el pico sobre el mate; la mano arriba, en el asa, con el codo afuera.
        eje = rot(Y, -self.VUELCO) @ Z
        giro = desde_el_asa(self.HACIA_CEBA, eje)
        # El chorro cae del lado de adelante y a la izquierda de la boca, lejos de la bombilla.
        e['termo_volcado'] = estado(boca + Vector((0.012, -0.015, self.CHORRO)) - giro @ self.PICO, giro)
        # Antes de volcar: a medio acostar, con el pico ya arriba y a la izquierda del mate.
        giro = rot(Y, self.VUELCO - 30.0) @ giro
        e['termo_arriba'] = estado(boca + Vector((0.08, 0.0, 0.12)) - giro @ self.PICO, giro)
        return e

    VUELCO = 94.0                   # cuánto se acuesta el termo al cebar
    CHORRO = 0.048                  # del pico a la boca del mate: más cerca, la boca del termo tocaba la mano
    HACIA_CEBA = (0.0, -1.0, -0.25)  # el asa del lado del pecho y el termo adelante, como una pava
    HACIA_PARADO = (0.25, -1.0, 0.0)  # parado: la mano detrás del asa, el termo adelante
    TERMO_EN = (0.33, -0.30)        # el eje del termo parado: x, y desde la cadera

    def mate_ahora(self):
        """Dónde va el mate en este instante: (lugar, giro)."""
        e, T = self.e, self.T
        p, q = cadena(T, e['mate_falda'], [(e['mate_medio'], self.AL_MEDIO, self.CEBA)])
        toma = rampa(T, self.SUBE, self.TOMA) - rampa(T, self.BAJA, self.YA)
        if toma > 0:
            # La bombilla a 5 mm de los labios, el mate volcado hacia la cara.
            cara = self.rig.pose_fk(H('Head'))
            labios = cara @ self.LABIOS + cara.to_3x3().normalized() @ Vector((0, 0, 0.005))
            giro = marco((self.ajuste.get('sorbo_rumbo', 0.0), 1.0), self.INCLINA_MATE)
            sorbo = (labios - giro @ self.PUNTA, giro.to_quaternion())
            vuelve = rampa(T, self.BAJA, self.YA)
            desde = (p, q) if vuelve == 0 else e['mate_falda']
            k = rampa(T, self.SUBE, self.TOMA) if vuelve == 0 else 1 - vuelve
            # De subida y de bajada pasa por delante del pecho, no por adentro.
            arco = Vector((0, -0.05, 0)) * math.sin(math.pi * k)
            p, q = desde[0].lerp(sorbo[0], k) + arco, desde[1].slerp(sorbo[1], k)
        elif T >= self.YA:
            p, q = e['mate_falda']
        return p, q

    INCLINA_MATE = 14.0

    def termo_ahora(self):
        e = self.e
        # Sube derecho antes de venir al medio, y vuelve igual: en línea recta cruzaba el muslo.
        alzado = (e['termo_parado'][0] + Vector((0.02, -0.03, 0.20)), e['termo_parado'][1])
        sobre = (e["termo_volcado"][0] + Vector((0.0, 0.0, 0.09)), e['termo_volcado'][1])
        return cadena(self.T, e['termo_parado'], [
            (alzado, self.AL_MEDIO, self.AL_MEDIO + 0.7),
            (e['termo_arriba'], self.AL_MEDIO + 0.5, self.CEBA - 0.2),
            # Se acuesta arriba del mate y recién ahí baja: girando cerca, la boca del termo lo atravesaba.
            (sobre, self.CEBA - 0.4, self.CEBA + 0.4),
            (e['termo_volcado'], self.CEBA + 0.3, self.VUELCA),
            (sobre, self.ENDEREZA, self.ENDEREZA + 0.4),
            (e['termo_arriba'], self.ENDEREZA + 0.3, self.DEJA),
            (alzado, self.DEJA, self.DEJA + 0.8),
            (e['termo_parado'], self.DEJA + 0.6, self.DEJA + 1.4)])

    def brazos(self, t):
        rig = self.rig
        if not self.listo:
            # Sin agarre todavía: las manos al aire, donde `agarrar` las puede medir.
            sal = {}
            for lado, s, d, n in (('Right', -1, nv(0.60, -0.80, 0.0), nv(0.80, 0.60, 0.0)), ('Left', 1, nv(0.35, -0.94, 0.0), nv(-0.94, -0.35, 0.0))):
                hombro = rig.pose_fk(H(lado + 'Arm')).translation
                W = hombro + Vector((-s * 0.02, -0.30, -0.14))
                sal[lado] = (W, hombro + Vector((s * 0.2, 0.1, -0.3)), rig.orientacion_mano(lado, d, n))
            return sal
        Wd, Od = self.mano_para(self.props['mate'], *self.mate_ahora())
        Wi, Oi = self.mano_para(self.props['termo'], *self.termo_ahora())
        toma = rampa(self.T, self.SUBE, self.TOMA) - rampa(self.T, self.BAJA, self.YA)
        ceba = rampa(self.T, self.AL_MEDIO, self.CEBA) - rampa(self.T, self.DEJA, self.DEJA + 1.4)
        return {'Right': (Wd, self.polo_derecho('Right', Wd, Od, baja=0.08 + 0.10 * toma, afuera=0.06), Od),
                'Left': (Wi, self.polo_derecho('Left', Wi, Oi, baja=-0.10 + 0.14 * ceba, afuera=0.06) * (1 - ceba)
                         + (Wi + Vector((0.45, 0.05, 0.05))) * ceba, Oi)}

    def manos(self, t):
        suelta = {'Index': ((30, 40, 25), 0), 'Middle': ((35, 45, 25), 0), 'Ring': ((40, 50, 30), 2), 'Pinky': ((45, 55, 30), 4)}
        for lado in P.LADOS:
            self.dedos(lado, suelta, pulgar=((20, 25, 25), 0, 0))

    def colocar_props(self):
        super().colocar_props()
        ch = self.props['chorro']
        cae = rampa(self.T, self.VUELCA - 0.15, self.VUELCA + 0.1) - rampa(self.T, self.ENDEREZA - 0.1, self.ENDEREZA + 0.15) if self.listo else 0.0
        if cae <= 0.01:
            # Guardado adentro del termo, sin tamaño.
            M = self.props['termo'].cosa.matrix_world @ Matrix.Translation((0, 0, self.termo_alto * 0.5))
            ch.cosa.matrix_world = M @ Matrix.Scale(0.001, 4)
            return
        arriba = self.L.inv @ self.props['termo'].cosa.matrix_world @ self.PICO
        Mm = self.L.inv @ self.props['mate'].cosa.matrix_world
        fondo = (Mm @ Vector((0, 0, self.BOCA_MATE - 0.012))).z
        M = Matrix.Translation(arriba) @ Matrix.Diagonal((1, 1, max(arriba.z - fondo, 0.005) * cae, 1))
        ch.cosa.matrix_world = self.L.m @ M

    # --- los contactos

    def asentar_todo(self):
        print('[asentar] sillón')
        rig, m = self.rig, self.m
        asiento = self.muebles.de(['sofa_asientos'])
        respaldo = self.muebles.de(['sofa_respaldos', 'sofa_casco'])
        d1 = self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], asiento + respaldo, Z, vueltas=6)
        c = rig.pose_fk(H('Hips')).translation
        linea = math.degrees((rig.pose_fk(H('Neck')).translation - c).angle(Z))
        print(f'  cola {mm(d1)} mm del asiento; cadera en ' + ' '.join(f'{v:.3f}' for v in c) + f'; línea cadera-cuello {linea:.0f}°')
        for _ in range(2):
            for lado in P.LADOS:
                lo, hi = -0.30, 0.40
                for _ in range(14):
                    y = (lo + hi) / 2
                    self.ajuste[('pie', lado)] = Vector((0, y, self.ajuste.get(('pie', lado), Vector()).z))
                    self.poner(0.0)
                    lo, hi = (lo, y) if self.soluciones[lado + 'Leg']['dobla'] > self.RODILLA[lado] else (y, hi)
                self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], P.pisos(self.muebles), Z, vueltas=6, hueco=P.SUELA)
            # Si una pantorrilla toca el frente del sillón, se corre entero hacia adelante.
            d3 = self.asentar('cadera', ['LeftLeg', 'RightLeg'], self.muebles.de(m['sofa']), -Y, vueltas=4, hueco=0.004, solo_si_hunde=True)
            self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], asiento + respaldo, Z, vueltas=4)
        print(f'  pantorrillas a {mm(d3)} mm del frente del sillón')
        self.evaluar(0.0)
        rod = {l: self.soluciones[l + 'Leg'] for l in P.LADOS}
        print('  rodillas: ' + ', '.join(f'{l} {rod[l]["dobla"]:.0f}°, tobillo en ' + ' '.join(f'{v:.3f}' for v in rod[l]['punta']) for l in P.LADOS)
              + f'; separadas {(rod["Left"]["codo"] - rod["Right"]["codo"]).length * 100:.0f} cm; alto {rod["Left"]["codo"].z:.3f}')
        # Los agarres: el mate con la bombilla hacia la palma; el termo, del cuerpo.
        self.agarrar(self.props['mate'], hacia=nv(0.80, 0.60, 0.0))
        self.agarrar_asa()
        self.listo = True
        self.e = self.estados()
        # El termo, apoyado en el almohadón.
        almohadon = contra_obs(asiento)
        for _ in range(8):
            self.e = self.estados()
            self.evaluar(0.0)
            d = float(almohadon(self.props['termo'].puntos()).min())
            if abs(d - 0.001) < 0.0003:
                break
            self.ajuste['termo'] = self.ajuste.get('termo', Vector()) + Vector((0, 0, 0.001 - d))
        print(f'  termo: {mm(d)} mm sobre el almohadón')
        self.e = self.estados()
        for T in (0.0, 2.5, 4.2, 6.4, 8.8, 11.0):
            self.evaluar(T / self.segundos)
            s = self.soluciones
            print(f'  {T:4.1f} s: codos {s["RightForeArm"]["dobla"]:.0f}° y {s["LeftForeArm"]["dobla"]:.0f}°; muñecas '
                  f'{P.doblez(rig, "Right"):.0f}° y {P.doblez(rig, "Left"):.0f}°; alcanza: {s["RightForeArm"]["alcanza"]} {s["LeftForeArm"]["alcanza"]}')


def contra_obs(obs):
    return lambda co: P.con_signo(co, obs)


# ---- La PC gamer: jugando con la espalda en el respaldo


class Jugar(Secuencia, P.Gamer):
    """
    El gamer de `poses-mpfb` contra la mesa de verdad (75 cm): sentado hacia
    el borde de la silla y derecho, metido en el juego; los hombros sueltos, el
    antebrazo derecho sobre la mesa con la mano en el mouse y la izquierda en
    WASD, como en los videos. El mouse viaja en el clip como la cosa `mouse`.
    """

    puesto, accion, archivo, segundos = 'puesto_gamer', 'jugando', 'pose-jugando.glb', 5
    miradas = (0.0, 2.5)
    medir = staticmethod(P.medir_gamer)
    vistas = P.VISTAS['gamer'] + [('frente', (0.0, -1.9, 1.0), (0.0, -0.2, 0.6), 35), ('piernas', (1.3, -0.45, 0.25), (0.0, -0.35, 0.25), 35)]

    def tronco(self, t):
        rig, m = self.rig, self.m
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        c = Vector((0.0, 0.06, m['asiento'] + 0.11)) + self.ajuste.get('cadera', Vector())
        r = self.ajuste.get('reclina', 0.0)
        rig.poner_cadera(c, [(X, 2.0 - r)])
        for n, g in (('Spine', 3.0 - r), ('Spine1', 4.0 + 0.5 * aire), ('Spine2', 3.0 - 0.5 * aire)):
            rig.girar(n, X, g)
        rig.girar('Spine2', Z, -2.0)
        for lado in P.LADOS:
            rig.girar(lado + 'Shoulder', Y, P.LADO[lado] * (1.0 - 0.3 * aire))
        rig.mirar(m['pantalla'] + Vector((0.03 * math.sin(2 * math.pi * t * 2), 0, 0.0)))

    def piernas(self, t):
        rig, sal = self.rig, {}
        for lado, s in P.LADO.items():
            tobillo = Vector((s * 0.14, -0.52 + (0.03 if lado == 'Right' else 0.0), self.m['apoyapies'] + rig.cabeza(lado + 'Foot').z))
            tobillo += self.ajuste.get(('pie', lado), Vector())
            sal[lado] = (tobillo, tobillo + Vector((s * 0.1, -0.4, 0.7)), rig.orientacion_pie(lado, s * 8))
        return sal

    #: Los nudillos, desde la cola del mouse: con 3,6 cm la palma quedaba detrás y los dedos
    #: colgaban por encima; a 7 cm las yemas pasaban la punta. A 5,5 la palma cubre el lomo.
    NUDILLOS = 0.055

    def brazos(self, t):
        rig, m = self.rig, self.m
        sal = super().brazos(t)
        mx, my = self.mouse[0], m['mouse_hi'][1]
        giro_d = rot(Z, math.degrees(self.punteria(t)[1])) @ rig.orientacion_mano('Right', nv(0.03, -1.0, -0.12), nv(0.10, 0.0, -1.0))
        nudillo = self.marco(t) @ Vector((mx - 0.006, my - self.NUDILLOS, m['mouse_hi'][2] + 0.010))
        muneca_d = rig.muneca_para('Right', 'Middle', nudillo, giro_d) + self.ajuste.get('derecha', Vector())
        # El codo bajo, al costado y atrás: el antebrazo baja de la almohadilla al pad.
        sal['Right'] = (muneca_d, muneca_d + Vector((-0.20, 0.40, -0.25)), giro_d)
        return sal

    def manos(self, t):
        super().manos(t)
        clic = max(P.campana(t, c, 0.03) for c in self.CLICS)
        # Índice y mayor arqueados sobre los botones, las yemas en su frente; anular y meñique abrazan el costado.
        self.dedos('Right', {'Index': ((30, 45, 25), -1), 'Middle': ((30, 48, 25), 0), 'Ring': ((40, 55, 30), -3),
                             'Pinky': ((45, 60, 32), -5)}, pulgar=((12, 12, 10), 12, 0), extra={'Index': -0.08 * clic})

    def colocar_props(self):
        if self.cosa is not None and self.cosa.centro is not None:
            self.cosa.seguir()

    def asiento_gamer(self):
        """Sólo lo que se sienta: con el respaldo adentro, asentar en z levantaba la cadera 12 cm."""
        return self.muebles.empiezan('silla_gamer_asiento')

    def asentar_todo(self):
        print('[asentar] gamer, contra el respaldo')
        respaldo = self.muebles.de(['silla_gamer_respaldo', 'silla_gamer_respaldo_pano', 'silla_gamer_cojin_lumbar'])
        for _ in range(2):
            self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], self.asiento_gamer(), Z, vueltas=4)
            d = self.asentar('cadera', ['Hips', 'Spine', 'Spine1', 'Spine2'], respaldo, -Y, vueltas=6)
        print(f'  espalda a {mm(d)} mm del respaldo; cadera en ' + ' '.join(f'{v:.3f}' for v in self.rig.pose_fk(H('Hips')).translation))
        empiezan = self.muebles.empiezan
        self.muebles.empiezan = lambda *p: self.asiento_gamer() if p == ('silla_gamer_',) else empiezan(*p)
        try:
            super().asentar_todo()
        finally:
            self.muebles.empiezan = empiezan
        # El asiento es más hondo que el muslo: con la espalda en el respaldo, la corva apretaba su
        # borde. Se corre entero adelante hasta despegarla, como quien se sienta en una silla honda.
        for _ in range(2):
            d = self.asentar('cadera', ['LeftLeg', 'RightLeg'], self.asiento_gamer(), -Y, vueltas=5, hueco=0.004, solo_si_hunde=True)
            self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], self.asiento_gamer(), Z, vueltas=4)
        # Con panza, la mesa la toca: se echa atrás de a un grado hasta dejarle 1 cm.
        mesa = self.muebles.de(['gamer_mesa'])
        for _ in range(12):
            panza = min(self.holgura(self.evaluar(T / self.segundos), ['Spine', 'Spine1', 'Spine2'], mesa) for T in (0.0, 2.5))
            if panza >= 0.010:
                break
            self.ajuste['reclina'] = self.ajuste.get('reclina', 0.0) + 1.0
        atras = self.holgura(self.evaluar(0.0), ['Hips', 'Spine', 'Spine1', 'Spine2'], respaldo)
        print(f'  corvas a {mm(d)} mm del asiento; la panza a {mm(panza)} mm de la mesa (echado {self.ajuste.get("reclina", 0.0):.0f}°); '
              f'la espalda a {mm(atras)} mm del respaldo')
        self.props['mouse'] = Prop(self.rig, 'mouse', self.cosa.cosa, 'Right')
        for T in (0.0, 1.2, 2.5, 3.7):
            self.evaluar(T / self.segundos)
            s = self.soluciones
            print(f'  {T:4.1f} s: codos {s["RightForeArm"]["dobla"]:.0f}° y {s["LeftForeArm"]["dobla"]:.0f}°; muñecas '
                  f'{P.doblez(self.rig, "Right"):.0f}° y {P.doblez(self.rig, "Left"):.0f}°; alcanza: {s["RightForeArm"]["alcanza"]} {s["LeftForeArm"]["alcanza"]}')




# ---------------------------------------------------------------------------
# Hornear, chequear, mirar y exportar


# ---- La isla: tipeando en el escritorio de la oficina


class Tipear(Secuencia, P.Isla):
    """
    El tecleo de `poses-mpfb` contra el escritorio con medidas de mueble (mesa
    a 74, asiento a 46): sentado derecho, los antebrazos hacia la mesa y los
    dedos en la fila del medio.
    """

    puesto, accion, archivo, segundos = 'puesto_isla', 'trabajar', 'pose-trabajar.glb', 5
    miradas = (0.0, 2.5)
    medir = staticmethod(P.medir_isla)
    vistas = P.VISTAS['isla'] + [('frente', (0.0, -1.7, 1.1), (0.0, -0.1, 0.75), 35)]

    def asentar_todo(self):
        # Sólo el asiento: con el respaldo en la lista, asentar en z sube la cadera hasta su borde.
        empiezan = self.muebles.empiezan
        asiento = empiezan('silla_1_asiento')
        self.muebles.empiezan = lambda *p: asiento if p == ('silla_1_',) else empiezan(*p)
        # La corva no aprieta el borde del asiento: se sienta más adelante, como en la del gamer.
        for _ in range(2):
            self.asentar('cadera', ['Hips', 'LeftUpLeg', 'RightUpLeg'], asiento, Z, vueltas=4)
            d = self.asentar('cadera', ['LeftLeg', 'RightLeg'], asiento, -Y, vueltas=5, hueco=0.004, solo_si_hunde=True)
        print(f'  corvas a {mm(d)} mm del asiento')
        try:
            super().asentar_todo()
        finally:
            self.muebles.empiezan = empiezan
        for T in (0.0, 2.5):
            self.evaluar(T / self.segundos)
            s = self.soluciones
            print(f'  {T:4.1f} s: codos {s["RightForeArm"]["dobla"]:.0f}° y {s["LeftForeArm"]["dobla"]:.0f}°; muñecas '
                  f'{P.doblez(self.rig, "Right"):.0f}° y {P.doblez(self.rig, "Left"):.0f}°; alcanza: {s["RightForeArm"]["alcanza"]} {s["LeftForeArm"]["alcanza"]}')


SECUENCIAS = {'sillon': Mate, 'gamer': Jugar, 'isla': Tipear}


def hornear(pose):
    """Un cuadro por cuadro con la solución a mano, y la matriz de cada cosa en el puesto."""
    rig, n = pose.rig, pose.segundos * FPS
    cuadros, pistas, no_llega = [], {k: [] for k in pose.props}, {}
    for f in range(n):
        pose.evaluar(f / n)
        lejos = [k for k, s in pose.soluciones.items() if not s['alcanza']]
        if lejos:
            no_llega.setdefault(tuple(lejos), []).append(f)
        cuadros.append(P.leer_bases(rig))
        for k, p in pose.props.items():
            pistas[k].append(pose.L.inv @ p.cosa.matrix_world)
    cuadros.append(cuadros[0])
    for k in pistas:
        pistas[k].append(pistas[k][0])
    for k, fs in no_llega.items():
        print(f'[hornear] AVISO: {", ".join(k)} no llega en {len(fs)} cuadros (del {fs[0]} al {fs[-1]})')
    return cuadros, pistas


def seguir_cuadro(pose, pistas):
    """Las cosas van a su lugar cada vez que cambia el cuadro: así las ven los chequeos y las capturas."""
    for h in list(bpy.app.handlers.frame_change_post):
        if getattr(h, '__name__', '') == 'al_cambiar':
            bpy.app.handlers.frame_change_post.remove(h)
    if not pistas:
        return

    def al_cambiar(escena, *_):
        f = min(max(escena.frame_current, 0), len(next(iter(pistas.values()))) - 1)
        for k, p in pose.props.items():
            p.cosa.matrix_world = pose.L.m @ pistas[k][f]
    bpy.app.handlers.frame_change_post.append(al_cambiar)


def chequear(pose, cuadros):
    rig, escena = pose.rig, bpy.context.scene
    nombres = [chequeo.parte_del_cuerpo(g) for g in rig.hueso_v]
    solidos = {k: p for k, p in pose.props.items() if k != 'chorro'}
    peor = (0.0, '', '', 0, Vector())
    en_cuerpo, en_mano, entre = (0.0, '', 0), (0.0, ''), (0.0, '', 0)
    resto = {}
    for k, p in solidos.items():
        if p.lado:
            propios = set(P.vertices_de(rig, [p.lado + 'Hand', p.lado + 'ForeArm'] + [f'{p.lado}Hand{d}{i}' for d in P.DEDOS + ('Thumb',) for i in (1, 2, 3)]))
            resto[k] = P.caras_de(rig, np.array([i for i in range(len(rig.hueso_v)) if i not in propios]))
    for f in range(0, len(cuadros), P.CADA):
        escena.frame_set(f)
        cuerpo = P.cuerpo_mundo(rig)
        co, quien = cuerpo, list(nombres)
        for k, p in solidos.items():
            pts = p.puntos()
            co = np.vstack([co, pts])
            quien += [k] * len(pts)
        d, parte, mueble, donde = P.hundido(co, quien, pose.muebles.todos)
        if d > peor[0]:
            peor = (d, parte, mueble, f, donde)
        for k, caras in resto.items():
            arbol_ = BVHTree.FromPolygons([Vector(v) for v in cuerpo], [list(c) for c in caras])
            for v in map(Vector, solidos[k].puntos()):
                q, nrm, cara, dist = arbol_.find_nearest(v, 0.1)
                if q is not None and (v - q).dot(nrm) < 0 and dist > en_cuerpo[0] and chequeo.encerrado(arbol_, v, 0.3):
                    en_cuerpo = (dist, f'{k} en {nombres[caras[cara][0]]}', f)
        ks = list(solidos)
        for i, a in enumerate(ks):
            for b in ks[i + 1:]:
                for uno, otro in ((a, b), (b, a)):
                    dd = float(-P.contra_cosa(solidos[otro])(solidos[uno].puntos()).min())
                    if dd > entre[0]:
                        entre = (dd, f'{uno} en {otro}', f)
    escena.frame_set(0)
    for k, p in solidos.items():
        if p.lado:
            idx = P.vertices_de(rig, [p.lado + 'Hand'] + [f'{p.lado}Hand{d}{i}' for d in P.DEDOS + ('Thumb',) for i in (1, 2, 3)])
            dd = float(-P.contra_cosa(p)(P.cuerpo_mundo(rig)[idx]).min())
            if dd > en_mano[0]:
                en_mano = (dd, k)
    print(f'[chequeo] contra los muebles: {mm(peor[0])} mm' + (f' ({peor[1]} en {peor[2]}, a los {peor[3] / FPS:.1f} s, en el puesto '
          + ' '.join(f'{c:.3f}' for c in pose.L.local(peor[4])) + ')' if peor[1] else ''))
    print(f'[chequeo] las cosas en el cuerpo: {mm(en_cuerpo[0])} mm' + (f' ({en_cuerpo[1]}, a los {en_cuerpo[2] / FPS:.1f} s)' if en_cuerpo[1] else ''))
    print(f'[chequeo] la mano adentro de lo que agarra: {mm(en_mano[0])} mm' + (f' ({en_mano[1]})' if en_mano[1] else ''))
    print(f'[chequeo] una cosa en otra: {mm(entre[0])} mm' + (f' ({entre[1]}, a los {entre[2] / FPS:.1f} s)' if entre[1] else ''))
    t0 = time.time()
    chequeo.EN_LA_MANO.pop(pose.accion, None)
    propio = chequeo.probar_cuerpo(chequeo.Cuerpo(rig.arm, rig.malla), bpy.context.evaluated_depsgraph_get(), P.CADA * 2, pose.accion)
    p2 = max(propio.values(), key=lambda c: c[0], default=None)
    print(f'[chequeo] contra sí mismo: ' + (f'{mm(p2[0])} mm ({p2[3]} en {p2[4]}, a los {p2[1] / FPS:.1f} s)' if p2 else '0,0 mm') + f', en {time.time() - t0:.0f} s')
    juntas = P.articulaciones(rig, cuadros)
    print('[chequeo] articulaciones, lo peor: ' + '; '.join(f'{k} {v:.0f}' for k, v in sorted(juntas.items())))
    return max(peor[0], en_cuerpo[0], en_mano[0], entre[0], p2[0] if p2 else 0.0)


def capturas(pose, nombre):
    P.REVISION = REVISION
    P.VISTAS[nombre] = pose.vistas
    cosas = {p.cosa for p in pose.props.values()}
    corta = P.corta
    P.corta = lambda o, a, b: o not in cosas and corta(o, a, b)
    salida = []
    for T in pose.miradas:
        salida += P.renders(nombre, pose.accion, pose.L, pose.rig, None, round(T * FPS), None, f'-{T:04.1f}s')
    return salida


def gltf(v):
    """Del puesto de Blender (z arriba, mira a -y) a los ejes del modelo en glTF (y arriba, mira a +z)."""
    return [v[0], v[2], -v[1]]


def exportar(pose, cuadros, pistas):
    os.makedirs(CLIPS, exist_ok=True)
    P.CLIPS = CLIPS
    ruta = P.exportar_clip(pose.rig, pose.accion, pose.archivo, cuadros)
    datos = {}
    for k, ms in pistas.items():
        rots, previo = [], None
        for M in ms:
            q = M.to_quaternion()
            if previo is not None and q.dot(previo) < 0:
                q.negate()
            previo = q
            rots.append(gltf((q.x, q.y, q.z)) + [q.w])
        esc = [list(M.to_scale()) for M in ms]
        datos[k] = dict(pos=[gltf(M.translation) for M in ms], rot=rots)
        if max(abs(c - 1.0) for e in esc for c in e) > 1e-4:
            datos[k]['esc'] = [[e[0], e[2], e[1]] for e in esc]
    pistas_json = os.path.join(REVISION, f'{pose.accion}-pistas.json')
    with open(pistas_json, 'w', encoding='utf-8') as fh:
        json.dump(dict(fps=FPS, props=datos), fh)
    node = shutil.which('node')
    if node is None or subprocess.run([node, 'scripts/pistas-de-props.mjs', ruta, pistas_json], cwd=RAIZ).returncode != 0:
        raise SystemExit('[clip] no se pudieron sumar las pistas de las cosas')
    for k, p in pose.props.items():
        exportar_prop(p)


def exportar_prop(p):
    """La cosa en su marco propio, con y arriba: el sitio la cuelga del nodo `prop_<nombre>`."""
    crudo = os.path.join(REVISION, f'{p.nombre}-crudo.glb')
    # `prop-`: el mate.glb de siempre es otro, en los ejes del hueso (lo usan las poses compartidas).
    final = os.path.join(OBJETOS, f'prop-{p.nombre}.glb')
    # Una copia suelta, sin padre ni restricciones: con la original el exportador
    # tomaba el lugar del cuarto aunque se le pusiera la identidad, y el clip lo sumaba otra vez.
    copia = bpy.data.objects.new(p.nombre, p.cosa.data)
    bpy.context.scene.collection.objects.link(copia)
    bpy.ops.object.select_all(action='DESELECT')
    copia.select_set(True)
    bpy.context.view_layer.objects.active = copia
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=crudo, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_animations=False, export_skins=False)
    bpy.data.objects.remove(copia)
    node = shutil.which('node')
    if node is None or subprocess.run([node, 'scripts/preparar-objeto.mjs', crudo, final], cwd=RAIZ).returncode != 0:
        raise SystemExit(f'[objetos] no se pudo comprimir {crudo}')
    print(f'[objetos] {final}: {sum(len(c) - 2 for c in p.caras)} triángulos, {os.path.getsize(final) / 1024:.1f} KB')


def main():
    t0 = time.time()
    os.makedirs(REVISION, exist_ok=True)
    pedidas = [a for a in ARGS if a in SECUENCIAS] or list(SECUENCIAS)
    arm, malla = abrir(QUIEN)
    rig = P.Rig(arm, malla)
    muebles = P.Muebles({malla})
    for nombre in pedidas:
        t1 = time.time()
        Clase = SECUENCIAS[nombre]
        print(f'\n========== {nombre}: {Clase.accion}, {QUIEN}')
        L = P.Lugar(Clase.puesto)
        m = Clase.medir(L)
        arm.parent = L.e
        arm.matrix_parent_inverse = Matrix.Identity(4)
        arm.matrix_basis = Matrix.Identity(4)
        arm.animation_data_clear()
        ob = P.Objetivos(rig)
        ob.armar(P.Pose.miembros)
        ob.silenciar(True)
        pose = Clase(rig, ob, L, m, muebles)
        pose.preparar()
        pose.asentar_todo()
        cuadros, pistas = hornear(pose)
        ob.quitar()
        rig.reset()
        rig.aplicar()
        P.grabar(arm, pose.accion, cuadros)
        seguir_cuadro(pose, pistas)
        peor = chequear(pose, cuadros)
        if '--sin-render' not in ARGS:
            for ruta in capturas(pose, nombre):
                print(f'[render] {ruta}')
        if '--sin-exportar' not in ARGS:
            exportar(pose, cuadros, pistas)
        arm.animation_data_clear()
        print(f'[secuencias] {nombre}: lo más hundido {mm(peor)} mm (tope {mm(P.MAXIMO)}) {"OK" if peor <= P.MAXIMO else "MAL"}; en {time.time() - t1:.0f} s')
    print(f'[secuencias] listo en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
