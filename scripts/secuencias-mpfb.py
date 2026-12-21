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
from mathutils import Matrix, Quaternion, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Con la salida a un archivo, que cada renglón llegue cuando se escribe: los agarres tardan minutos.
sys.stdout.reconfigure(line_buffering=True)
_spec = importlib.util.spec_from_file_location('poses_mpfb', os.path.join(RAIZ, 'scripts', 'poses-mpfb.py'))
P = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(P)

X, Y, Z, H, rot, nv, mm = P.X, P.Y, P.Z, P.H, P.rot, P.nv, P.mm
ARGS = P.ARGS

sys.path.insert(0, os.path.join(RAIZ, 'scripts'))
import caminar  # noqa: E402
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
    # El agua cae vertical mientras el pico apunta en diagonal. La sección
    # proyectada sobre la boca llega casi al doble de su radio en el sillón.
    r = 0.0016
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

    def agarrar(self, prop, hacia, clave=None, **kw):
        """El agarre de `prop`, buscado una vez por cuerpo y guardado en `agarres-<quien>.json` (con `clave`, o su nombre)."""
        guardados = {}
        if os.path.exists(AGARRES):
            with open(AGARRES, encoding='utf-8') as fh:
                guardados = json.load(fh)
        lado = prop.lado
        clave = clave or prop.nombre
        claves = [('falanges', lado, k) for k in P.DEDOS + ('Thumb',)] + [('cruce', lado), ('giro_pulgar', lado)]
        g = guardados.get(clave)
        if g and '--reagarrar' not in ARGS:
            prop.G = Matrix(g['G'])
            for k, v in zip(claves, g['ajuste']):
                self.ajuste[k] = v
            print(f'  agarre de {prop.nombre}: el guardado')
            return
        self.cosa = prop
        P.agarrar(self, lado, hacia=self.L.m.to_3x3() @ Vector(hacia), **kw)
        self.cosa = None
        guardados[clave] = dict(G=[list(r) for r in prop.G], ajuste=[self.ajuste[k] for k in claves])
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
    #: Joaquín toma dos sorbos y se queda quieto (`SORBOS_MATE`): la vuelta es más larga.
    segundos = {'joaquin': 26}.get(QUIEN, segundos)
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
    #: El mate de `poses-mpfb` mide 7 cm y en la mano no se leía: uno de calabaza mide 8 a 9. Con 1,2
    #: (8,4 cm), desde la cámara del living un revisor que no sabía qué era no lo distinguía de la mano.
    ESCALA_MATE = 1.4
    PUNTA = Vector((0.049, 0.0, 0.145)) * ESCALA_MATE   # la punta de la bombilla, en el mate
    BOCA_MATE = 0.070 * ESCALA_MATE
    # Las horas, en segundos.
    AL_MEDIO, CEBA, VUELCA, ENDEREZA, DEJA, SUBE, TOMA, BAJA, YA = 1.2, 2.5, 3.3, 5.0, 5.7, 6.4, 7.7, 10.3, 11.8
    #: Los sorbos de cada vuelta: (sube, toma, baja, ya). Joaquín, como se toma un mate: el primero,
    #: baja el mate a la falda y espera, el segundo más largo (2,4 s con la bombilla en la boca), y
    #: 8,8 s quieto antes de volver a cebar.
    SORBOS_MATE = {'joaquin': ((6.4, 7.7, 9.3, 10.5), (12.8, 13.6, 16.0, 17.2))}.get(QUIEN, ((SUBE, TOMA, BAJA, YA),))
    #: Cómo toma cada sorbo: (mentón, cuánto se inclina adelante en grados, cuánto vuelca el mate al
    #: costado en grados). Joaquín toma el segundo con la cabeza y el pecho más abajo: a la misma altura
    #: que el primero, los dos se leían iguales. Y el mate, volcado al costado sobre la punta de la
    #: bombilla: de frente quedaba casi delante de la boca.
    FORMA_SORBO = {'joaquin': ((-0.10, 0.0, 14.0), (-0.32, 5.0, 14.0))}
    #: En el sitio arranca acá (va a los extras del .glb): Joaquín, llevándose el mate a la boca.
    ARRANCA = {'joaquin': 6.4}.get(QUIEN)
    #: Respiraciones por vuelta.
    RESPIRA = {'joaquin': 6}.get(QUIEN, 3)

    def forma_sorbo(self, i):
        formas = self.FORMA_SORBO.get(QUIEN, ((self.MENTON, 0.0, 0.0),))
        return formas[min(i or 0, len(formas) - 1)]

    def tomando(self, T):
        """De 0 a 1, cuánto tiene el mate arriba, y el sorbo en curso (su número y sus horas), o None."""
        for i, (su, to, ba, ya) in enumerate(self.SORBOS_MATE):
            if su <= T < ya:
                return rampa(T, su, to) - rampa(T, ba, ya), i, (su, to, ba, ya)
        return 0.0, None, None

    def preparar(self):
        rig = self.rig
        mate = hacer_mate_de_calabaza()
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
        # Partido como viene, también da borde la costura de la pared con el chaflán, a
        # 3,5 mm y en 43 mm de radio: sólo el agujero, que está en z 0.
        borde = [e for e in bm.edges if e.is_boundary and all(v.co.z < 0.001 for v in e.verts)]
        # Del glTF viene con los vértices partidos y el borde no cierra una vuelta, así que
        # `holes_fill` no tapa nada: el disco se arma aparte, con los puntos del borde.
        puntos = {}
        for e in borde:
            for v in e.verts:
                puntos[(round(v.co.x, 5), round(v.co.y, 5))] = v.co.z
        orden = sorted(puntos, key=lambda p: math.atan2(p[1], p[0]))
        tapa = [bm.faces.new([bm.verts.new((x, y, puntos[(x, y)])) for x, y in orden])] if len(orden) > 2 else []
        # Mirando abajo: el sitio no dibuja la cara de atrás, y con la normal adentro
        # el fondo se veía hueco, con la remera a través.
        for c in tapa:
            c.normal_update()
            if c.normal.z > 0:
                c.normal_flip()
        print(f'  termo: fondo de {len(tapa)} caras, {len(puntos)} puntos'
              + (f' en {max(math.hypot(*p) for p in puntos) * 1000:.0f} mm de radio' if puntos else ''))
        bm.to_mesh(termo.cosa.data)
        bm.free()
        self.bandas_del_termo(termo.cosa.data)
        termo.co = np.array([tuple(v.co) for v in termo.cosa.data.vertices])
        co = termo.co
        radios = np.linalg.norm(co[:, :2], axis=1)
        cuerpo = float(radios[co[:, 2] < 0.02].max())   # el torno no tiene anillos a media altura
        lejos = co[radios > cuerpo + 0.018]
        barra = lejos[np.linalg.norm(lejos[:, :2], axis=1) > np.linalg.norm(lejos[:, :2], axis=1).max() - 0.012]
        alto = float(co[:, 2].max())   # con el pico agrandado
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

    #: Las bandas de acero cepillado del termo: (desde, hasta) en metros, sobre la base.
    #: El anillo va en el pie de la tapa (el cuerpo termina a 27,5 cm): más abajo lo tapaba la
    #: mano, que agarra a 23.
    BANDAS_TERMO = ((0.0, 0.026), (0.276, 0.290))
    #: Con 0,62 y 0,40 el acero salía blanco, como pintado.
    ACERO = (0.26, 0.26, 0.28)

    def bandas_del_termo(self, me):
        """
        El cuerpo del termo es un torno sin anillos de punta a punta, y en la mano se leía
        como un caño liso. Se corta en las bandas de `BANDAS_TERMO`, que llevan material de
        acero: el pie y el anillo de la tapa, como un termo de verdad.
        """
        bm = bmesh.new()
        bm.from_mesh(me)
        r = float(max(math.hypot(v.co.x, v.co.y) for v in bm.verts if v.co.z < 0.02))
        for z0, z1 in self.BANDAS_TERMO:
            for z in (z0, z1):
                if z <= 0.0:
                    continue
                geo = bm.verts[:] + bm.edges[:] + bm.faces[:]
                bmesh.ops.bisect_plane(bm, geom=geo, plane_co=(0, 0, z), plane_no=(0, 0, 1))
        bm.to_mesh(me)
        bm.free()
        capa = me.color_attributes.active_color
        if capa is None:
            return

        def en_banda(p):
            # La tapa tiene 4,0 cm de radio contra 4,3 del cuerpo: el margen la incluye.
            return math.hypot(p.x, p.y) > r - 0.006 and any(z0 - 1e-4 <= p.z <= z1 + 1e-4 for z0, z1 in self.BANDAS_TERMO)

        # La luz horneada es la del termo parado en el cuarto, y en la mano gira con él: tomado
        # del cuerpo, la cara sin luz quedaba hacia la cámara y el termo se veía casi negro. Se
        # empareja hacia lo más claro, con un resto de la de antes para que no quede plano.
        lum = np.array([sum(d.color[:3]) / 3.0 for d in capa.data])
        alto = float(np.percentile(lum, 85))

        def emparejar(dato):
            c = dato.color
            l = max(sum(c[:3]) / 3.0, 1e-5)
            k = alto * (0.8 + 0.2 * min(l / alto, 1.0)) / l
            dato.color = (c[0] * k, c[1] * k, c[2] * k, c[3])

        for d in capa.data:
            emparejar(d)

        # Pintadas sobre la luz del cuarto no se leían: con la luz PS1 en escalones, el
        # acero caía en el mismo que el azul. Van con material propio, que el sitio
        # dibuja con el trato de quien lo lleva (`comoQuienLoLleva`).
        me.materials.append(P.material('termo_acero', self.ACERO, rugosidad=0.35))
        acero = len(me.materials) - 1
        for f in me.polygons:
            if en_banda(f.center) and abs(f.normal.z) < 0.5:
                f.material_index = acero
        self.tapa_del_termo(me, acero)

    #: Cuánto se agranda el pico, desde su base.
    PICO_TERMO = 1.6

    def tapa_del_termo(self, me, acero):
        """
        Desde el living, el termo era un caño azul con un punto rojo: un revisor que no sabía
        qué era lo tomó por una botella. La cebadora va de acero, del anillo para arriba, y el
        pico, con su botón, un 60% más grande: lo que lo hace termo es la tapa con pico.
        Con el material del acero, sin llamadas de más.
        """
        # El tope, del borde de la tapa (38 mm del eje): el pico llega a 34 y es más alto.
        tope = max(v.co.z for v in me.vertices if 0.035 < math.hypot(v.co.x, v.co.y) < 0.045) + 0.0005
        # El pico apunta a +x (`medir_termo`); el botón va a 14 mm del eje.
        base = Vector((0.014, 0.0, tope))
        pico = {v.index for v in me.vertices if v.co.z > tope and math.hypot(v.co.x - base.x, v.co.y) < 0.03}
        for i in pico:
            v = me.vertices[i]
            v.co = base + (v.co - base) * self.PICO_TERMO
        arriba = self.BANDAS_TERMO[-1][1]
        for f in me.polygons:
            if f.center.z > arriba - 1e-4 and not pico.intersection(f.vertices):
                f.material_index = acero
        print(f'  termo: tope de la tapa en {tope * 100:.1f} cm; el pico y el botón, {len(pico)} puntos')

    #: Del cuerpo, a qué altura sobre la base: a la del asa, que queda del otro lado. Más abajo el
    #: brazo no llegaba al termo parado en 287 de 420 cuadros.
    ALTOS_CUERPO = (0.17, 0.20, 0.23)

    def agarrar_cuerpo(self):
        """
        El termo del cuerpo, como se toma muchas veces: la palma contra el termo y los dedos
        envolviéndolo, debajo del asa. El pico, del lado de la palma, como en `agarrar_asa`:
        así los estados (`desde_el_asa`) valen igual, con los dedos alrededor del termo en vez
        de por el hueco del asa. Desde la cámara del sillón el asa tapaba los dedos. El asa
        va del lado de la muñeca, que al cebar mira al pecho; del lado opuesto a la palma
        colgaba abajo como un aro suelto. El termo es más ancho que el mate: el pulgar se
        prueba también abierto.
        """
        rig, lado = self.rig, 'Left'
        self.evaluar(0.0)
        m3 = (rig.arm.matrix_world @ rig.pb[H(lado + 'Hand')].matrix).to_3x3().normalized()
        n = m3 @ (rig.R[H(lado + 'Hand')].to_3x3().transposed() @ rig.marco_mano[lado][1])
        self.agarrar(self.props['termo'], hacia=self.L.inv.to_3x3() @ n, clave='termo_cuerpo2', alto_cosa=self.termo_alto,
                     altos=self.ALTOS_CUERPO, cruces=(-60.0, -40.0, -20.0, 0.0, 20.0))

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
        aire = math.sin(2 * math.pi * self.RESPIRA * t)
        mira_mate = rampa(T, self.AL_MEDIO, self.CEBA) - rampa(T, self.ENDEREZA, self.SUBE)
        toma, i, _ = self.tomando(T)
        menton, adelante, _ = self.forma_sorbo(i)
        c = Vector((0.0, m['frente'] + self.FONDO, m['asiento'] + 0.10)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, -self.PELVIS)])
        e = self.ESPINA
        # Lo que se inclina de más no vuelve con la mirada sino cuando el mate sube a la boca: antes, el brazo no llegaba.
        k = (self.SE_INCLINA - 1.0) * (rampa(T, self.AL_MEDIO, self.CEBA) - rampa(T, self.SUBE, self.TOMA))
        rig.girar('Spine', X, e[0] + 1.5 * (mira_mate + k))
        rig.girar('Spine1', X, e[1] + 0.5 * aire + 2.5 * (mira_mate + k) + (1.0 + adelante) * toma)
        bebe = self.bebe(T)
        rig.girar('Spine2', X, e[2] - 0.5 * aire + 2.0 * (mira_mate + k) + 1.5 * toma - self.ATRAS_SORBO * bebe)
        rig.girar('LeftShoulder', Y, 1.0 - 0.4 * aire)
        rig.girar('RightShoulder', Y, -1.0 + 0.4 * aire)
        quieto = 1.0 - max(mira_mate, toma)
        tele = m['tele'] + Vector((0.05 * quieto * math.sin(2 * math.pi * t), 0, 0.03 * quieto * math.sin(4 * math.pi * t)))
        ojos = rig.ojos()[0]
        abajo = getattr(self, 'medio', ojos + Vector((0, -0.3, -0.5)))
        hacia = tele.lerp(ojos + (abajo + Vector((0, 0, 0.07)) - ojos).normalized() * 2.0, mira_mate)
        # Al tomar baja apenas la cara: la bombilla sube, no la cabeza a buscarla.
        hacia = hacia.lerp(ojos + nv(0, -1, -0.22 + menton - self.MENTON) * 2.0, toma)
        # Mientras chupa, el mentón sube y el mate se empina (`mate_ahora`): bajando el mate
        # la pose era la misma y desde el living no se distinguía el sorbo.
        hacia = hacia.lerp(ojos + nv(0, -1, menton) * 2.0, bebe)
        rig.mirar(hacia)

    #: Cuánto se inclina hacia el mate al cebar, sobre los 6° de siempre. Joaquín ceba más abajo y
    #: adelante (`CEBADO_DE`): con el mate a la altura del pecho el termo y el brazo le tapaban la cara.
    SE_INCLINA = {'joaquin': 2.2}.get(QUIEN, 1.0)

    #: Cuánto se empina el mate, de más, mientras chupa; cuánto sube el mentón (la mirada, de -1 a 1)
    #: y cuánto va atrás el pecho. Joaquín toma derecho, por la bombilla: con 20° y el mentón arriba
    #: se leía empinando una botella.
    EMPINA = {'joaquin': 4.0}.get(QUIEN, 20.0)
    MENTON = {'joaquin': -0.10}.get(QUIEN, 0.12)
    ATRAS_SORBO = {'joaquin': 0.5}.get(QUIEN, 2.5)

    def bebe(self, T):
        """De 0 a 1: el sorbo, con la bombilla ya en la boca y antes de bajar el mate."""
        _, i, horas = self.tomando(T)
        if i is None:
            return 0.0
        su, to, ba, ya = horas
        return rampa(T, to, to + 0.8) - rampa(T, ba - 0.5, ba)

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
        e['mate_medio'] = estado(c + Vector((self.LADO_CEBA, -self.ADELANTE_CEBA, self.ALTO_CEBA)) + self.ajuste.get('mate_medio', Vector()), marco((0.15, 1.0)))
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

    #: Cómo ceba, por quien (las horas son aparte: CEBA es cuándo). VUELCO: cuánto se acuesta el termo; ALTO_CEBA, ADELANTE_CEBA y LADO_CEBA:
    #: dónde va el mate, desde la cadera; CHORRO: del pico a la boca del mate. Los de siempre son los
    #: del clip de Fabricio, que no se rehizo. Joaquín es el del sillón en el sitio: con los de
    #: siempre, de frente el codo le tapaba la cara, el termo era una barra azul sobre la remera y la
    #: mano tapaba el pico.
    #: CODO_CEBA: hacia dónde va el codo del termo, desde la muñeca. A Joaquín, a la altura de la
    #: muñeca y 45 cm afuera, la manga se estiraba en una punta, como un ala.
    CEBADO = dict(VUELCO=94.0, ALTO_CEBA=0.23, ADELANTE_CEBA=0.27, LADO_CEBA=-0.03, CHORRO=0.048,
                  CODO_CEBA=(0.45, 0.05, 0.05), TERMO_EN=(0.31, -0.19), HACIA_PARADO=(0.25, -1.0, 0.0),
                  CODO_PARADO=(-0.10, 0.06), HACIA_CEBA=(0.0, -1.0, -0.25), AGARRE='asa', ALINEA_CEBA=(0.0, 0.0, 0.0))
    #: A Joaquín, el del sitio, el asa va de frente a la cámara del sillón: los dedos, desde el asa
    #: hacia el cuerpo del termo, van afuera con el termo parado y abajo con el termo volcado. Con
    #: los dedos hacia adelante el asa quedaba de canto y el cuerpo del termo tapaba la mano.
    CEBADO_DE = {'joaquin': dict(VUELCO=72.0, ALTO_CEBA=0.15, ADELANTE_CEBA=0.38, LADO_CEBA=0.0, CHORRO=0.075,
                                 CODO_CEBA=(0.36, 0.05, -0.16), TERMO_EN=(0.33, -0.28), HACIA_PARADO=(0.0, -1.0, 0.0),
                                 CODO_PARADO=(0.10, 0.0), HACIA_CEBA=(0.0, -1.0, 0.4), AGARRE='cuerpo',
                                 ALINEA_CEBA=(1.0, 0.0, 0.10))}
    _ceba = {**CEBADO, **CEBADO_DE.get(QUIEN, {})}
    VUELCO, ALTO_CEBA, ADELANTE_CEBA = _ceba['VUELCO'], _ceba['ALTO_CEBA'], _ceba['ADELANTE_CEBA']
    LADO_CEBA, CHORRO, CODO_CEBA = _ceba['LADO_CEBA'], _ceba['CHORRO'], _ceba['CODO_CEBA']
    HACIA_CEBA = _ceba['HACIA_CEBA']  # de siempre, el asa del lado del pecho y el termo adelante, como una pava
    #: El termo parado, entre una cebada y otra: TERMO_EN, el eje, en x e y desde la cadera; HACIA_PARADO,
    #: la mano detrás del asa y el termo adelante; CODO_PARADO, el codo bajo la muñeca y afuera. Fabricio
    #: lo deja al lado de la cadera con el codo alto: se leía la mano en la cintura. Joaquín, junto a la
    #: rodilla y con el codo abajo, pegado. Entre las piernas chocaba con el mate al subir a tomar.
    TERMO_EN, HACIA_PARADO, CODO_PARADO = _ceba['TERMO_EN'], _ceba['HACIA_PARADO'], _ceba['CODO_PARADO']
    #: Al cebar, cuánto va el codo del termo detrás de la mano (como en el sorbo del café), cuánto más
    #: abajo de esa línea y cuánto afuera. Con el codo sólo afuera, la muñeca se desviaba 62 a 67° hacia
    #: el meñique; justo detrás de la mano, el antebrazo entraba 6 cm en el torso al subir y bajar el termo.
    #: Sólo a Joaquín: con 0, el codo va a CODO_CEBA, como antes.
    ALINEA_CEBA = _ceba['ALINEA_CEBA']
    AGARRE_TERMO = _ceba['AGARRE']

    def mate_ahora(self):
        """Dónde va el mate en este instante: (lugar, giro)."""
        e, T = self.e, self.T
        p, q = cadena(T, e['mate_falda'], [(e['mate_medio'], self.AL_MEDIO, self.CEBA)])
        toma, i, horas = self.tomando(T)
        if toma > 0:
            su, to, ba, ya = horas
            # La bombilla a 5 mm de los labios, el mate volcado hacia la cara.
            cara = self.rig.pose_fk(H('Head'))
            labios = cara @ self.LABIOS + cara.to_3x3().normalized() @ Vector((0, 0, 0.005))
            giro = rot(Y, self.forma_sorbo(i)[2]) @ marco((self.RUMBO_SORBO, 1.0), self.INCLINA_MATE + self.EMPINA * self.bebe(T))
            sorbo = (labios - giro @ self.PUNTA, giro.to_quaternion())
            vuelve = rampa(T, ba, ya)
            # El primero sale de donde cebó; los otros, de la falda.
            desde = (p, q) if vuelve == 0 and i == 0 else e['mate_falda']
            k = rampa(T, su, to) if vuelve == 0 else 1 - vuelve
            # De subida y de bajada pasa por delante del pecho, no por adentro.
            arco = Vector((0, -0.05, 0)) * math.sin(math.pi * k)
            p, q = desde[0].lerp(sorbo[0], k) + arco, desde[1].slerp(sorbo[1], k)
        elif T >= self.SORBOS_MATE[0][3]:
            p, q = e['mate_falda']
        return p, q

    INCLINA_MATE = 14.0
    #: La bombilla, al tomar, hacia su izquierda: el mate queda a la derecha de la boca. A Joaquín, con
    #: el mate delante de la boca, desde la cámara del living le tapaba media cara.
    RUMBO_SORBO = {'joaquin': 0.7}.get(QUIEN, 0.0)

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
        toma = self.tomando(self.T)[0]
        ceba = rampa(self.T, self.AL_MEDIO, self.CEBA) - rampa(self.T, self.DEJA, self.DEJA + 1.4)
        return {'Right': (Wd, self.polo_derecho('Right', Wd, Od, baja=0.08 + 0.10 * toma, afuera=0.06), Od),
                'Left': (Wi, self.polo_derecho('Left', Wi, Oi, baja=self.CODO_PARADO[0] + (0.04 - self.CODO_PARADO[0]) * ceba,
                                                  afuera=self.CODO_PARADO[1]) * (1 - ceba)
                         + (Wi + Vector(self.CODO_CEBA)).lerp(self.polo_derecho('Left', Wi, Oi, self.ALINEA_CEBA[1], self.ALINEA_CEBA[2]), self.ALINEA_CEBA[0]) * ceba, Oi)}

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
        # Por tamaño: guardado para otro mate, la mano quedaba adentro.
        self.agarrar(self.props['mate'], hacia=nv(0.80, 0.60, 0.0), clave=f'mate_{self.ESCALA_MATE:g}')
        if self.AGARRE_TERMO == 'cuerpo':
            self.agarrar_cuerpo()
        else:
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
        mete, suelta = self.ritmo(t)
        salta = self.respingo(t)
        for n, g in (('Spine', 3.0 - r + 1.5 * mete - 1.0 * suelta), ('Spine1', 4.0 + 0.5 * aire + self.METE[0] * mete - 1.5 * suelta - 6.0 * salta),
                     ('Spine2', 3.0 - 0.5 * aire + self.METE[1] * mete - 1.0 * suelta - 4.0 * salta)):
            rig.girar(n, X, g)
        # En la tele corre un juego de autos: el cuerpo se va con las curvas, una por lado.
        curva = self.CURVA * math.sin(2 * math.pi * (t + 0.15))
        rig.girar('Spine1', Z, 0.5 * curva)
        rig.girar('Spine2', Z, -2.0 + curva)
        for lado in P.LADOS:
            # Metido, los hombros suben y se juntan; al soltar, caen.
            rig.girar(lado + 'Shoulder', Y, P.LADO[lado] * (1.0 - 0.3 * aire + 2.0 * mete - 1.0 * suelta + 3.0 * salta))
        rig.mirar(m['pantalla'] + Vector((0.03 * math.sin(2 * math.pi * t * 2), 0, 0.02 * suelta + 0.03 * salta)))

    @staticmethod
    def respingo(t):
        """
        Un choque en el juego, a los 3,5 s: se echa atrás de golpe, con los hombros arriba y
        la cara alta, y vuelve despacio. Con el balanceo solo, dos revisores lo vieron
        "parejo, sin reacción".
        """
        def suave(x):
            x = min(max(x, 0.0), 1.0)
            return x * x * (3 - 2 * x)
        return suave((t - 0.70) / 0.04) - suave((t - 0.74) / 0.16)

    #: Cuánto se mete en la pantalla en lo tenso de la jugada: Spine1 y Spine2, en grados.
    METE = (8.0, 5.0)
    #: Cuánto se ladea con las curvas del juego, en Spine2 (Spine1, la mitad).
    CURVA = 4.0

    @staticmethod
    def ritmo(t):
        """
        La jugada, en la vuelta del clip: de 0 a 1, cuánto se mete en la pantalla (lo tenso,
        con el pico a un tercio) y cuánto se suelta después. Sin esto, en cualquier momento
        estaba igual y desde la cámara de la gamer se leía como una estatua.
        """
        s = math.sin(2 * math.pi * (t - 0.1))
        return max(s, 0.0) ** 2, max(-s, 0.0) ** 2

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
        # La búsqueda mide en 0 y 2,5 s; en los picos de la jugada (metido, el choque, suelto), aparte.
        print('  la panza en los picos: ' + ', '.join(
            f'{T} s {mm(self.holgura(self.evaluar(T / self.segundos), ["Spine", "Spine1", "Spine2"], mesa))} mm' for T in (1.75, 3.7, 4.25)))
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
    #: Con la muñeca 2 cm sobre las teclas, los dedos caían a pique, como en un piano, y desde la
    #: cámara del equipo las manos flotaban. Baja casi a la altura de las teclas.
    MUNECA_SOBRE = 0.006

    def pausa(self, t):
        """
        De 0 a 1: deja de teclear, se echa un poco atrás y levanta la vista, como quien piensa
        lo que sigue. Sin esto estaba igual en cualquier momento del clip.
        """
        return math.sin(math.pi * min(max((t - 0.55) / 0.35, 0.0), 1.0)) ** 2

    def tronco(self, t):
        rig, m = self.rig, self.m
        aire = 0.5 * (1 - math.cos(2 * math.pi * t))
        p = self.pausa(t)
        c = Vector((0.06, 0.07, m['asiento'] + 0.12)) + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(c, [(X, 6.0), (Z, 1.5)])
        for n, g in (('Spine', 2.0 - 1.0 * p), ('Spine1', 2.5 + 0.6 * aire - 3.0 * p), ('Spine2', 2.0 - 0.8 * aire - 2.5 * p)):
            rig.girar(n, X, g)
        for lado in P.LADOS:
            rig.girar(lado + 'Shoulder', Y, P.LADO[lado] * (5.0 - 0.5 * aire - 1.5 * p))
        rig.mirar(m['pantalla'] + Vector((0.05 * math.sin(2 * math.pi * t), 0, -0.03 + 0.06 * p)))

    def golpes(self, t, lado):
        k = 1.0 - self.pausa(t)
        return {d: k * v for d, v in super().golpes(t, lado).items()}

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


# ---- La cocina: un café entero, de la máquina a la banqueta


def adelante3(giro):
    return Vector((math.sin(giro), -math.cos(giro), 0.0))


def izquierda3(giro):
    return Vector((math.cos(giro), math.sin(giro), 0.0))


def tramos(u, claves):
    """Entre claves (u, valor), suave de una a la otra."""
    if u <= claves[0][0]:
        return claves[0][1]
    for (a, va), (b, vb) in zip(claves[:-1], claves[1:]):
        if u <= b:
            return va + (vb - va) * caminar.suave((u - a) / (b - a))
    return claves[-1][1]


def mezcla(a, b, k):
    return tuple(x.slerp(y, k) if isinstance(x, Quaternion) else x.lerp(y, k) for x, y in zip(a, b))


def encadena(T, inicial, pasos):
    """Como `cadena`, con estados de cualquier largo; los que son funciones se piden sólo si hacen falta."""
    e = inicial() if callable(inicial) else inicial
    for otro, a, b in pasos:
        k = rampa(T, a, b)
        if k > 0:
            e = mezcla(e, otro() if callable(otro) else otro, k)
    return e


def encadena_v(T, inicial, pasos):
    v = inicial
    for otro, a, b in pasos:
        k = rampa(T, a, b)
        if k > 0:
            v = v + (otro - v) * k
    return v


def medir_cocina(L):
    m = P.medir_cafe(L)
    lo, hi = L.caja([P.obj('banqueta_1_asiento')])
    m['banqueta'] = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, float(hi[2])))
    m['banqueta_radio'] = float(hi[0] - lo[0]) / 2
    lo, hi = L.caja([P.obj('banqueta_1_aro')])
    m['aro'], m['aro_radio'] = float(hi[2]), float(hi[0] - lo[0]) / 2 - 0.007
    lo, hi = L.caja([P.obj('isla_tapa')])
    m['isla_lo'], m['isla_hi'] = Vector(lo), Vector(hi)
    lo, hi = L.caja(P.de_nombre('sanremo_canasta_1'))
    m['canasta'] = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, float(hi[2])))
    # El botón del grupo: de la botonera, el que queda a la derecha del eje, a mano.
    b = L.locales(P.puntos_de('sanremo_botones'))
    b = b[np.abs(b[:, 0] - m['grupo_x']) < 0.13]
    xs = np.sort(np.unique(np.round(b[:, 0], 3)))
    cortes = [xs[0] - 1] + [(p + q) / 2 for p, q in zip(xs[:-1], xs[1:]) if q - p > 0.008] + [xs[-1] + 1]
    botones = [b[(b[:, 0] > de) & (b[:, 0] < a)] for de, a in zip(cortes[:-1], cortes[1:])]
    boton = min(botones, key=lambda g: abs(float(g[:, 0].mean()) - (m['grupo_x'] - 0.045)))
    m['boton'] = Vector((float(boton[:, 0].mean()), float(boton[:, 1].max()), float(boton[:, 2].mean())))
    P.informe('cocina: la banqueta, la isla y el botón',
              {k: m[k] for k in ('banqueta', 'banqueta_radio', 'aro', 'aro_radio', 'isla_lo', 'isla_hi', 'canasta', 'boton')})
    print(f'  botones del grupo: {len(botones)}, en x ' + ' '.join(f'{float(g[:, 0].mean()):.3f}' for g in botones))
    # Dónde queda trabado el portafiltro: la caja de sus piezas, antes de esconderlas.
    piezas = [o for o in bpy.data.objects if o.type == 'MESH' and o.get('ot_suelto') == 'portafiltro_1']
    m['porta_min'] = np.vstack([P.puntos(o) for o in piezas]).min(axis=0)
    m['porta_piezas'] = [o.name for o in piezas]
    return m


#: El asa del pocillo: su centro afuera de la pared, sus dos radios (ancho y alto), el del tubo y a
#: qué alto va. Con 10 × 12 mm el agujero dejaba 14 mm y el índice no pasaba.
ASA_TAZA = dict(afuera=0.012, ancho=0.015, alto=0.016, tubo=0.0035, a=0.56)


def asa_de_pocillo(r1, alto, n):
    """El eje del asa, en `n` puntos: de abajo arriba, afuera de la pared."""
    a = ASA_TAZA
    return [Vector((r1 + a['afuera'] + a['ancho'] * math.cos(t), 0, alto * a['a'] + a['alto'] * math.sin(t)))
            for t in np.radians(np.linspace(-120, 120, n))]


#: El esmalte de afuera del pocillo, el verde de las tazas del estudio (`cafe_comun.py`). Blanco
#: entero, desde la cocina era un bloque que la luz quemaba, y el asa no se distinguía.
ESMALTE_POCILLO = (0.045, 0.20, 0.135)


def hacer_mate_de_calabaza():
    """
    El mate de Joaquín, 7 cm antes de escalar: calabaza panzona y oscura, cuello angosto,
    virola de alpaca, la yerba en montañita sobre el borde y la bombilla fina con el pico
    doblado. El de `poses-mpfb` (un torno parejo, naranja, con la yerba bajo el borde y una
    bombilla gruesa y clara) se leía como un vaso con sorbete. La boca, el alto y la punta
    de la bombilla son los mismos: el agarre y el sorbo no cambian.
    """
    perfil = [(0, 0, 0), (0.017, 0, 0), (0.025, 0.005, 0), (0.032, 0.016, 0), (0.0345, 0.028, 0), (0.033, 0.040, 0),
              (0.028, 0.050, 0), (0.0235, 0.056, 0), (0.0240, 0.062, 0), (0.0248, 0.0625, 1), (0.0250, 0.070, 1),
              (0.0215, 0.0705, 2), (0.012, 0.0745, 2), (0, 0.0755, 2)]
    bm = P.torno(perfil, 14)
    base = Vector((0.004, 0.0, 0.030))
    d = Vector((0.036, 0.0, 0.112))
    P.tubo(bm, [base, base + d * 0.80, base + d * 0.94 + Vector((0.003, 0.0, 0.001)), base + d + Vector((0.010, 0.0, 0.002))],
           0.0030, 6, 3)
    return P.a_objeto('mate', bm, [P.material('mate_calabaza', (0.075, 0.040, 0.018), 0.6),
                                   P.material('mate_virola', (0.62, 0.62, 0.64), 0.25),
                                   P.material('mate_yerba', (0.22, 0.34, 0.07), 0.95),
                                   P.material('mate_bombilla', (0.72, 0.72, 0.74), 0.2)])


#: Hacia dónde puede ir el asa en los sorbos, en grados desde su izquierda (negativo, adelante).
#: El asa en el sorbo, entre los que se prueban: gana el que menos dobla la muñeca. Fijo en -15°, para
#: que el asa asomara hacia la cámara de la cocina, la muñeca doblaba 78 a 83°.
RUMBO_SORBO = range(-165, 166, 15)


def hacer_pocillo(alto, r0, r1):
    """Un pocillo de café con leche, vacío: el café va aparte, para que suba y baje. El asa, hacia +x.
    Esmaltado por fuera, con el asa; el labio y adentro, en loza."""
    perfil = [(0, 0, 0), (r0, 0, 0), (r0 + 0.002, 0.003, 0), (r1 - 0.005, alto * 0.45, 0), (r1, alto, 0),
              (r1 - 0.003, alto, 1), (r1 - 0.008, alto * 0.30, 1), (0.0, alto * 0.22, 1)]
    bm = P.torno(perfil, 16)
    P.tubo(bm, asa_de_pocillo(r1, alto, 11), ASA_TAZA['tubo'], 6, 0)
    return P.a_objeto('taza', bm, [P.material('taza_esmalte', ESMALTE_POCILLO, 0.3),
                                   P.material('taza_loza', (0.86, 0.84, 0.80), 0.35)])


def hacer_cafe(radio, nombre='cafe', color=(0.16, 0.08, 0.04)):
    """El café adentro del pocillo: un disco que sube al llenarse y baja con cada sorbo. Con otro color, la leche que lo corta."""
    bm = P.torno([(0, -0.003, 0), (radio, -0.003, 0), (radio, 0, 0), (0, 0, 0)], 12)
    return P.a_objeto(nombre, bm, [P.material(nombre + '_liquido', color, 0.25)])


#: El asa de la jarrita, en su perfil (afuera de la pared, alto): sale de arriba, baja derecha y termina suelta.
ASA_JARRA = ((-0.004, 0.104), (0.012, 0.110), (0.030, 0.110), (0.040, 0.104), (0.044, 0.094), (0.044, 0.030), (0.042, 0.020), (0.036, 0.012))
#: Y su tramo derecho, el que va en el puño: a cuánto de la pared, de qué alto a qué alto y su radio.
BARRA_JARRA = (0.044, 0.020, 0.100, 0.006)


def hacer_jarra(alto, radio):
    """La jarrita de la leche: de acero, con el pico hacia +x, el asa hacia +y y la leche adentro."""
    perfil = [(0, 0, 0), (radio, 0, 0), (radio + 0.002, alto * 0.35, 0), (radio - 0.003, alto, 0), (radio - 0.006, alto, 0),
              (radio - 0.004, alto * 0.62, 0), (0, alto * 0.62, 1)]
    bm = P.torno(perfil, 12)
    for v in bm.verts:
        if v.co.z > alto * 0.99 and abs(v.co.y) < 1e-5 and v.co.x > 0:
            v.co.x += 0.007
    # El asa: un tubo en el plano yz, con el mismo marco en todos sus anillos para que no se retuerza.
    camino = [Vector((0.0, radio + y, z)) for y, z in ASA_JARRA]
    lados, r, anillos = 6, BARRA_JARRA[3], []
    for i, p in enumerate(camino):
        tg = (camino[min(i + 1, len(camino) - 1)] - camino[max(i - 1, 0)]).normalized()
        b = tg.cross(X)
        anillos.append([bm.verts.new(p + r * (math.cos(2 * math.pi * k / lados) * X + math.sin(2 * math.pi * k / lados) * b)) for k in range(lados)])
    for a, b in zip(anillos[:-1], anillos[1:]):
        for k in range(lados):
            bm.faces.new((a[k], a[(k + 1) % lados], b[(k + 1) % lados], b[k]))
    bm.faces.new(list(reversed(anillos[0])))
    bm.faces.new(anillos[-1])
    return P.a_objeto('lechera', bm, [P.material('jarra_acero', (0.27, 0.28, 0.30), 0.3), P.material('leche', (0.96, 0.95, 0.90), 0.4)])


def hacer_chorros(nombre, color, radio, separa):
    """Dos hilos de 1 m, de z 0 a z -1: los dos picos del portafiltro; sin `separa`, uno solo. Se estiran con la escala."""
    bm = bmesh.new()
    for cx in ((-separa / 2, separa / 2) if separa else (0.0,)):
        aros = [[bm.verts.new((cx + radio * math.cos(a), radio * math.sin(a), z)) for a in np.radians((0, 90, 180, 270))] for z in (0.0, -1.0)]
        for i in range(4):
            bm.faces.new((aros[0][i], aros[1][i], aros[1][(i + 1) % 4], aros[0][(i + 1) % 4]))
    return P.a_objeto(nombre, bm, [P.material(nombre, color, 0.2)])


class Mango:
    """
    El portafiltro visto desde su mango: el eje z a lo largo, de la raíz hacia
    quien lo agarra. Es lo que `agarrar` sabe envolver.
    """

    def __init__(self, prop, marco):
        self.prop, self.marco, self.lado, self.nombre = prop, marco, prop.lado, prop.nombre

    G = property(lambda s: s.prop.G, lambda s, v: setattr(s.prop, 'G', v))

    def colocar(self, mundo, ejes=None):
        self.prop.colocar(mundo @ self.marco.inverted())

    def puntos(self):
        return self.prop.puntos()

    def arbol(self):
        return self.prop.arbol()


#: Los dedos de una mano en un renglón: tres falanges por dedo, las del pulgar, su cruce y su giro, y cuánto abre cada dedo.
def dedos_v(indice, mayor, anular, menique, pulgar, cruce=0.0, giro=0.0, abre=(0.0, 0.0, 2.0, 4.0)):
    return np.array([*indice, *mayor, *anular, *menique, *pulgar, cruce, giro, *abre], float)


#: Suelta: cada dedo más cerrado que el de al lado, del índice al meñique, y juntos. En reposo el rig los
#: abre 32° del índice al meñique, y con 10 a 18° de doblez se leían tiesos y abiertos como una garra.
#: El pulgar descansa a lo largo del índice: cruzado sobre la palma y girado, como lo buscó una grilla
#: contra el costado del índice. Sin eso quedaba a 7 cm, adelante, y la mano hacía una C.
SUELTA = dedos_v((22, 30, 14), (26, 36, 16), (28, 34, 15), (30, 36, 16), (4, 6, 4), 50.0, 50.0, abre=(-10.0, 0.0, 6.0, 9.0))
PLANA = dedos_v((6, 8, 6), (6, 8, 6), (8, 10, 8), (10, 12, 8), (4, 6, 6), -8.0)
APUNTA = dedos_v((4, 4, 4), (62, 78, 45), (66, 80, 45), (70, 80, 45), (30, 38, 42), 42.0)
EN_EL_MUSLO = dedos_v((12, 18, 10), (14, 20, 11), (15, 20, 10), (16, 20, 10), (8, 10, 8), -2.0, abre=(-8.0, 0.0, 5.0, 8.0))


class Cafe(Secuencia):
    """
    El café entero. Traba el portafiltro, pone el pocillo bajo el pico, aprieta
    el botón y espera mientras cae. Saca el pocillo, lo corta con la leche de la
    jarrita, rodea la isla, se sienta en la banqueta corrida, de espaldas a la isla y de
    cara al estudio, y toma un sorbo. Va una vez: desde BUCLE, el sitio repite
    el tramo sentado.

    Las manos y el pocillo, como en el video de referencia: el mango tomado
    por arriba y al sesgo, el pocillo del asa.
    """

    puesto, accion, archivo, segundos = 'puesto_cafe', 'cafe', 'pose-cafe.glb', 35.4
    mano_siempre = True
    miradas = (0.0, 0.5, 1.4, 2.1, 3.2, 4.6, 6.5, 7.5, 9.5, 10.2, 11.3, 12.3, 13.8, 15.5, 16.9, 18.8, 20.7, 22.5, 24.3, 25.3, 26.1, 27.0, 28.9, 31.4, 34.1, 35.4)
    medir = staticmethod(medir_cocina)

    ALTO_TAZA = 0.052               # entra bajo el pico, que deja 6,2 cm
    RADIO_TAZA = 0.040
    BASE_TAZA = 0.027
    LABIOS = Vector((0.0, 0.012, 0.143))
    Y0 = -0.36                      # dónde se para frente a la máquina
    DELANTE = 0.42                  # de pie delante de la banqueta, de espaldas a ella
    PEGADO = 0.30                   # después del paso atrás, con las corvas casi en el asiento
    MEDIO = 0.06                    # a medio sentar: la cola ya sobre el asiento, en el medio
    FONDO = 0.025                   # sentado: la cadera, desde el eje de la banqueta
    ESTIRA = 0.972                  # cuánto llega a estirar la pierna al caminar
    PIVOTA = 0.4                    # cuánto gira el pie sobre la planta, al despegar, hacia su pisada siguiente
    INCLINA_CURVA = 5.0             # lo más que se inclina el tronco hacia adentro de una curva (°)
    FRENA = 0.35                    # cuánto más despacio dobla una esquina de 50 cm (ver `caminar.Camino`)
    PASOS = 16                      # los de cada paseo; el último cierra 0,3 s después de llegar
    ABIERTO = 0.11                  # de parado, cada tobillo desde el medio
    ANDANDO = 0.105                 # y al andar: con 8,8 cm las piernas del short se cruzaban
    TELA = 0.045                    # lo que cuelga el short bajo el muslo, sentado: el cuerpo se mide desnudo
    TELA_ARRIBA = 0.015             # y lo que abulta arriba del muslo, donde apoya la mano
    DESPEJE = 0.012                 # al sentarse y pararse, lo que les queda a los muslos del borde: sentado, las piernas quedan a 15 mm del aro
    TALON = 0.22                    # cuánto antes de despegar levanta el talón (s)
    TALON_ATRAS = 0.045             # del tobillo al apoyo del talón
    DESTRABADO = -38.0              # el mango al entrar: a la izquierda de quien lo pone

    # La leche: una jarrita en la bandeja, al fondo, entre el grupo del medio y el de su derecha, con el asa hacia él.
    # Se la toma del asa: entre los dos mangos no hay lugar para abrazarla de costado.
    ALTO_JARRA, RADIO_JARRA = 0.118, 0.031
    JARRA = (-0.118, -0.915)                # dónde descansa, en la rejilla
    PALMA_JARRA = 0.0                       # la palma, en el asa: mira a su izquierda; girada hacia él, el antebrazo da en el mango vecino
    RECIBE_EN = Vector((0.09, -0.61, 1.12)) # el pocillo mientras recibe la leche, delante del pecho
    VUELCA = 58.0

    # Las horas, en segundos. Las manos van de a una cerca del grupo: juntas, se cruzaban.
    FRENTE, ABAJO, CALZA, TRABA = 0.7, 1.15, 1.45, 2.1      # el portafiltro: al frente, bajo el grupo, calza y gira
    SUELTA_D = 2.2                                          # la derecha lo suelta y sube hacia el botón
    TAZA_VA, TAZA_ANTES, TAZA_BAJO = 2.9, 3.6, 4.2          # el pocillo: al frente de la bandeja y bajo el pico
    SUELTA_I, CUELGA_I = 4.3, 5.6
    BOTON, APRETADO, VUELVE_D, CUELGA_D = 4.5, 4.8, 5.0, 6.1   # aprieta el botón y baja la mano
    CAE, CORTA = 5.2, 8.0                                   # el café: de verdad tarda 25 s, y se lee en menos de 3
    BUSCA_I, TOMA_I = 8.2, 9.3                              # la izquierda vuelve al pocillo
    SACA, ALZA, RECIBE, LLEVA = 9.9, 10.3, 10.9, 14.3       # lo saca, lo alza y lo tiene quieto para la leche
    BUSCA_L, TOMA_L, SOBRE_L = 8.5, 10.2, 11.3              # la derecha va a la jarrita, la toma y la trae sobre el pocillo
    VIERTE, CORTA_L = 11.7, 12.9                            # la leche
    VUELVE_L, DEJA_L, CUELGA_L = 13.4, 14.4, 15.9           # la devuelve a la bandeja
    SALE, CAMINA = 14.8, 8.2                                # rodea la isla
    # Los giros grandes, casi en el lugar y al compás de los pasos: el pie que queda plantado no se tuerce más de 50°.
    PIVOTES = (1.5, 1.3)                                    # al salir y al llegar (s)
    SIENTA, DURA_SENTARSE = 23.6, 3.0
    AL_ARO = 45.0                   # dónde apoya cada pie en el aro, desde el frente (°)
    PELVIS_SENTADO = -1.0           # cuánto queda atrás la pelvis, ya sentado (°)
    #: El clip va una vez y queda sentado: de BUCLE al final, el sitio lo repite (va en el .glb). Sin
    #: volver a la máquina dura 35 s y no 55. Lo que se mueve solo en el tiempo (el aire, la mirada
    #: al estudio) tiene que dar vueltas enteras en ese tramo, que dura REPITE.
    BUCLE, REPITE = 27.0, 8.4
    SORBOS = ((27.8, 1.1, 1.0, 1.1, 30.0),)                  # empieza, sube, toma, baja; cuánto lo vuelca

    # --- las cosas

    def preparar(self):
        rig, m, L = self.rig, self.m, self.L
        self.listo = False
        self.tabla_z = self.despeje = None
        assert abs(self.BUCLE + self.REPITE - self.segundos) < 1e-6
        self.rumbo = {'lleva': 30.0, 'descansa': 30.0, 'sorbo': 30.0, 'espera': 30.0}
        self.alza = {'lleva': 0.07, 'descansa': 0.17, 'espera': 0.13}
        self.c = None
        self.dedos_de = {}
        # El cuerpo, medido en reposo.
        cadera = rig.cabeza('Hips')
        self.z0 = cadera.z
        self.pie0 = {l: rig.cabeza(l + 'Foot') - cadera for l in P.LADOS}
        self.muslo0 = {l: rig.cabeza(l + 'UpLeg') - cadera for l in P.LADOS}
        self.pierna = {l: rig.largo[H(l + 'UpLeg')] + rig.largo[H(l + 'Leg')] for l in P.LADOS}
        self.planta = {l: abs((rig.cabeza(l + 'ToeBase') - rig.cabeza(l + 'Foot')).y) for l in P.LADOS}
        self.brazo = {l: rig.largo[H(l + 'Arm')] + rig.largo[H(l + 'ForeArm')] for l in P.LADOS}
        self.palma = {l: rig.R[H(l + 'Hand')].to_3x3().transposed() @ rig.marco_mano[l][1] for l in P.LADOS}
        self.dedo = {l: rig.R[H(l + 'Hand')].to_3x3().transposed() @ rig.marco_mano[l][0] for l in P.LADOS}
        print(f'  cuerpo: cadera a {self.z0:.3f}; tobillos en ' + ', '.join(' '.join(f'{v:.3f}' for v in self.pie0[l]) for l in P.LADOS)
              + f'; pierna {self.pierna["Left"]:.3f}, planta {self.planta["Left"]:.3f}, brazo {self.brazo["Left"]:.3f}')
        # El portafiltro del grupo del medio: el del cuarto se esconde y deja de chocar.
        porta = Prop(rig, 'portafiltro', suelto('portafiltro_1'), 'Right')
        porta.sin_muebles = True
        self.props['portafiltro'] = porta
        self.muebles.todos = [ob for ob in self.muebles.todos if ob['obj'].name not in m['porta_piezas']]
        for n in m['porta_piezas']:
            self.muebles.por_nombre.pop(n, None)
        self.trabado = L.inv @ Matrix.Translation(Vector((m['porta_min'] - porta.co.min(axis=0)).tolist()))
        # El mango, en el marco del portafiltro: de la raíz hacia quien lo agarra, con el lomo en x.
        en_porta = self.trabado.inverted()
        eje = (en_porta.to_3x3() @ m['mango_eje']).normalized()
        raiz = en_porta @ (m['mango_punta'] - m['mango_eje'] * m['mango_largo'])
        lomo = (Z - Z.dot(eje) * eje).normalized()
        marco_ = Matrix((lomo, eje.cross(lomo), eje)).transposed().to_4x4()
        marco_.translation = raiz
        self.mango = Mango(porta, marco_)
        # El pocillo, su café y los dos hilos que caen.
        self.props['taza'] = Prop(rig, 'taza', hacer_pocillo(self.ALTO_TAZA, self.BASE_TAZA, self.RADIO_TAZA), 'Left')
        self.props['cafe'] = Prop(rig, 'cafe', hacer_cafe(0.025))
        self.props['chorro_cafe'] = Prop(rig, 'chorro_cafe', hacer_chorros('chorro_cafe', (0.24, 0.12, 0.05), 0.0016, 0.012))
        self.props['cafe'].liquido = self.props['chorro_cafe'].liquido = True
        # La jarrita, el hilo de leche y la leche que queda arriba del café.
        self.props['lechera'] = Prop(rig, 'lechera', hacer_jarra(self.ALTO_JARRA, self.RADIO_JARRA), 'Right')
        # El asa, como la ve el puño: el eje a lo largo y la palma de su lado.
        self.asa_jarra = Mango(self.props['lechera'], Matrix.Translation((0.0, self.RADIO_JARRA + BARRA_JARRA[0], BARRA_JARRA[1]))
                               @ Matrix.Rotation(math.radians(self.PALMA_JARRA), 4, 'Z'))
        self.props['chorro_leche'] = Prop(rig, 'chorro_leche', hacer_chorros('chorro_leche', (0.96, 0.95, 0.90), 0.0024, 0.0))
        self.props['cortado'] = Prop(rig, 'cortado', hacer_cafe(0.025, 'cortado', (0.56, 0.37, 0.21)))
        self.props['chorro_leche'].liquido = self.props['cortado'].liquido = True
        self.jarra0 = Vector((self.JARRA[0], self.JARRA[1], m['rejilla'] + 0.004))
        self.rumbo_jarra = 40.0
        self.prueba_j = None
        self.props['lechera'].cosa.matrix_world = L.m @ Matrix.Translation(self.jarra0)
        self.asa_taza = np.array([tuple(v) for v in asa_de_pocillo(self.RADIO_TAZA, self.ALTO_TAZA, 41)])
        self.hueco_taza = Vector((self.RADIO_TAZA + ASA_TAZA['afuera'], 0, self.ALTO_TAZA * ASA_TAZA['a']))
        self.planear()

    def planear(self):
        """Los dos paseos y dónde pisa en cada uno."""
        m = self.m
        self.PASO = (self.CAMINA + 0.3) / self.PASOS
        self.C = Vector((m['banqueta'].x, m['banqueta'].y))
        self.P0 = Vector((m['grupo_x'], self.Y0))
        pasillo = (m['mesada_frente'] + m['isla_lo'].y) / 2 - 0.03
        xc = m['isla_hi'].x + 0.345      # entre la isla y las manijas de la heladera hay 68 cm, y él con los brazos mide 62: por el medio
        A = self.C + Vector((0.0, self.DELANTE))
        puntos = [self.P0, (self.P0.x + 0.45, pasillo), (xc, pasillo), (xc, A.y), A]
        ida = caminar.Camino(puntos, [0, 0.30, 0.50, 0.50, 0], frena=self.FRENA)
        self.ida = caminar.Paseo(ida, self.SALE, self.CAMINA, 0.0, math.pi, gira=1.5, pivote0=self.PIVOTES[0], pivote1=self.PIVOTES[1])
        self.gs = self.ida.giro1
        print(f'  camino: {ida.largo:.2f} m en {self.CAMINA} s; llega mirando a {math.degrees(self.gs):.0f}°')
        parado = lambda paseo, T: {l: self.huella(l, *paseo.en(T), 0.0) for l in P.LADOS}
        self.pasos_ida = caminar.Pisadas(self.ida.en, parado(self.ida, self.SALE), self.caidas(self.ida, 'Left'), self.PASO,
                                         lambda l, p, g, T: self.huella(l, p, g, self.ida.anda(T)))
        assert self.pasos_ida.caidas[-1][0] < self.SIENTA

    def caidas(self, paseo, primero):
        """A qué hora cae cada pie: uno por paso, hasta que los dos caen donde la cadera ya paró."""
        lados = ('Left', 'Right') if primero == 'Left' else ('Right', 'Left')
        sale, t, quietos = [], paseo.t0 + self.PASO, 0
        while quietos < 2:
            sale.append((t, lados[len(sale) % 2]))
            quietos += t + self.PASO / 2 >= paseo.t1
            t += self.PASO
        return sale

    def huella(self, lado, p, g, anda):
        """Dónde apoya el tobillo con la cadera en `p` mirando a `g`: de parado, como en reposo; al andar, más junto."""
        s = P.LADO[lado]
        ancho = self.ABIERTO * (1 - anda) + self.ANDANDO * anda
        return (p + caminar.izquierda(g) * s * ancho - caminar.adelante(g) * self.pie0[lado].y, g + s * math.radians(7 - 3 * anda))

    # --- el cuerpo

    def u_sienta(self, T):
        """Cuánto lleva de sentarse: 0 de pie delante de la banqueta, 1 sentado."""
        return min(max((T - self.SIENTA) / self.DURA_SENTARSE, 0.0), 1.0)

    def sorbo_ahora(self, T):
        """Cuánto tiene el pocillo en la boca (0 a 1) y cuánto lo vuelca."""
        for t0, sube, toma, baja, vuelca in self.SORBOS:
            k = rampa(T, t0, t0 + sube) - rampa(T, t0 + sube + toma, t0 + sube + toma + baja)
            if k > 0:
                return k, vuelca
        return 0.0, 0.0

    def alcanza_ahora(self, T):
        """Cuánto se estira hacia la máquina: al poner y al sacar el pocillo, y al botón."""
        return max(rampa(T, self.TAZA_VA + 0.3, self.TAZA_ANTES) - rampa(T, self.SUELTA_I + 0.2, self.CUELGA_I),
                   rampa(T, self.BUSCA_I, self.TOMA_I - 0.2) - rampa(T, self.SACA, self.RECIBE),
                   rampa(T, self.BUSCA_L, self.TOMA_L - 0.3) - rampa(T, self.TOMA_L + 0.2, self.SOBRE_L),
                   rampa(T, self.VUELVE_L, self.DEJA_L - 0.3) - rampa(T, self.DEJA_L + 0.1, self.DEJA_L + 0.6))

    def cuerpo(self, T):
        """Dónde está y cómo: la cadera en planta, su alto, el giro y lo que hace con el tronco."""
        m = self.m
        zp = self.z0 - 0.012
        c = dict(pelvis=1.0, ladea=0.0, tuerce=0.0, espina=(1.5, 2.5, 1.5), anda=0.0, balanceo=0.0, u=0.0, corre=0.0)
        if T < self.SIENTA:
            paseo, pasos = self.ida, self.pasos_ida
            xy, g = paseo.en(T)
            anda = paseo.anda(T)
            lado, u = pasos.fase(T)
            s = P.LADO[lado]
            c.update(anda=anda, balanceo=s * math.cos(math.pi * u) * anda, corre=s * 0.016 * math.sin(math.pi * u) * anda,
                     tuerce=-s * 4.0 * math.cos(math.pi * u) * anda, pelvis=1.0 + 1.5 * anda)
            # En la curva el tronco se inclina hacia adentro, lo que pide la vuelta (v·ω contra g), con tope.
            (xa, ga), (xb, gb) = paseo.en(T - 0.1), paseo.en(T + 0.1)
            giro = (gb - ga + math.pi) % (2 * math.pi) - math.pi
            vuelta = math.degrees(math.atan((xb - xa).length / 0.2 * giro / 0.2 / 9.81))
            c['curva'] = max(-self.INCLINA_CURVA, min(self.INCLINA_CURVA, vuelta)) * anda
            z = zp - 0.010 * anda
            alc = self.alcanza_ahora(T)
            if alc > 0:
                c['pelvis'] += 4.0 * alc
                c['espina'] = (1.5 + 3.0 * alc, 2.5 + 3.0 * alc, 1.5 + 2.0 * alc)
                xy = xy + Vector((0.0, -0.03 * alc))
        else:
            u = self.u_sienta(T)
            g = self.gs
            sentado = m['banqueta'].z + 0.10 + self.ajuste.get('asiento', Vector()).z
            fondo = self.FONDO + self.ajuste.get('fondo', 0.0)
            # Se apoya en el borde con los pies en el piso, los sube al aro y recién ahí se corre al fondo:
            # con un pie todavía en el piso, el muslo de esa pierna cruzaba el borde del asiento.
            # Se corre al fondo desde que sube el segundo pie: esperando a que llegara, en medio segundo se iba
            # 9,5 cm atrás, y se leía encaramado en el borde y después un salto.
            # La cola cae ya en el medio (`MEDIO`): cayendo en el borde, a 12 cm, se leía encaramado y
            # después deslizándose atrás. Para eso los pies suben al aro mientras apoya: con un pie en el
            # piso y la cola en el medio, el muslo de esa pierna entraba 11 a 18 mm en el borde del asiento.
            d = tramos(u, [(0.0, self.DELANTE), (0.22, self.PEGADO), (0.50, self.MEDIO), (0.75, fondo)])
            z = tramos(u, [(0.22, zp), (0.46, sentado)])
            xy = self.C + caminar.adelante(g) * d
            toma, _ = self.sorbo_ahora(T)
            # Termina derecho: con la pelvis 6° atrás se leía echado contra un respaldo que no hay.
            c['pelvis'] = tramos(u, [(0.0, 1.0), (0.22, 5.0), (0.45, 13.0), (0.60, 9.0), (0.85, 3.0), (1.0, self.PELVIS_SENTADO)])
            c['espina'] = tuple(tramos(u, [(0.0, a), (0.45, b), (1.0, d_)]) - e * toma
                                for a, b, d_, e in zip((1.5, 2.5, 1.5), (5.0, 5.0, 3.0), self.ESPINA_SENTADO, (2.0, 2.0, 1.0)))
            c['u'] = u
            if self.despeje is not None:
                z += float(np.interp(u, self.grilla, self.despeje))
        if self.tabla_z is not None:
            k = (T * FPS) % len(self.tabla_z)
            i = int(k)
            z = min(z, self.tabla_z[i] + (self.tabla_z[(i + 1) % len(self.tabla_z)] - self.tabla_z[i]) * (k - i))
        aire = math.sin(2 * math.pi * T / (self.REPITE / 2))
        c['inclina'] = min(max((c['pelvis'] - 3.0) / 10.0, 0.0), 1.0)
        c.update(xy=xy, giro=g, z=z, aire=aire, R=rot(Z, math.degrees(g)), f=adelante3(g), l=izquierda3(g))
        return c

    def tronco(self, t):
        rig, T = self.rig, self.T
        c = self.c = self.cuerpo(T)
        g = math.degrees(c['giro'])
        lugar = Vector((c['xy'].x, c['xy'].y, c['z'])) + c['l'] * c['corre'] + self.ajuste.get('cadera', Vector())
        rig.poner_cadera(lugar, [(X, c['pelvis']), (Y, c['ladea']), (Z, g + c['tuerce'])])
        lat, e = c['l'], c['espina']
        for hueso, k in (('Spine', 0.4), ('Spine1', 0.35), ('Spine2', 0.25)):
            rig.girar(hueso, c['f'], -k * c.get('curva', 0.0))
        rig.girar('Spine', lat, e[0])
        rig.girar('Spine1', lat, e[1] + 0.5 * c['aire'])
        rig.girar('Spine2', lat, e[2] - 0.5 * c['aire'])
        # Los hombros van contra la cadera: lo que ella tuerce, el pecho lo devuelve. Mientras cae
        # el café, el pecho se vuelve hacia la isla (`vistazo`).
        v, s = self.vistazo(T, c)
        rig.girar('Spine1', Z, -0.6 * c['tuerce'] + s * self.VUELVE_PECHO[0] * v)
        rig.girar('Spine2', Z, -0.7 * c['tuerce'] + s * self.VUELVE_PECHO[1] * v)
        atras = -c['f']
        rig.girar('LeftShoulder', atras, 1.2 - 0.4 * c['aire'])
        rig.girar('RightShoulder', atras, -1.2 + 0.4 * c['aire'])
        self.mirar(self.mira_ahora(c), c)

    CUELLO = math.radians(62)
    #: Caminando: cuántos segundos adelante en el camino mira, y cuánto se corre hacia el frente del cuerpo.
    ADELANTA_MIRADA, MIRA_AL_FRENTE = 1.0, 0.4
    #: Mientras cae el café mira por encima del hombro hacia la isla: cuánto vuelve el pecho (Spine1 y Spine2).
    VUELVE_PECHO = (12.0, 14.0)
    VISTAZO = (6.1, 6.6, 7.2, 7.7)

    def vistazo(self, T, c):
        """
        De 0 a 1, cuánto se vuelve hacia la isla mientras cae el café, y para qué lado. De
        espaldas a la cámara de la cocina, mirando la taza los cinco segundos, un revisor
        lo vio "parado e inmóvil, no se entiende qué hace".
        """
        a, b, d, e = self.VISTAZO
        v = rampa(T, a, b) - rampa(T, d, e)
        hacia = Vector((self.C.x - c['xy'].x, self.C.y - c['xy'].y, 0.0))
        return v, (1.0 if hacia.dot(c['l']) > 0 else -1.0)

    def mirar(self, objetivo, c):
        """La cabeza hacia `objetivo`, sin girar el cuello más de lo que gira."""
        ojos = self.rig.ojos()[0]
        d = Vector(objetivo) - ojos
        f, l = c['f'], c['l']
        # Pasado el tope del cuello no se queda clavado en él: vuelve al frente a medida que el punto
        # queda más atrás. Clavado, un punto que pasaba por detrás lo hacía saltar de un hombro al
        # otro en un cuadro (de -52° a +52° a los 27,7 s, yendo a sentarse).
        crudo = math.atan2(d.dot(l), d.dot(f))
        lat = crudo if abs(crudo) <= self.CUELLO else math.copysign(self.CUELLO * (math.pi - abs(crudo)) / (math.pi - self.CUELLO), crudo)
        # Un punto casi debajo de los ojos no tiene rumbo: la banqueta, al sentarse, le giraba la
        # cabeza 27° y la volvía en una décima. El giro de costado se apaga hacia la vertical.
        lat *= min(1.0, math.hypot(d.dot(f), d.dot(l)) / (0.4 * d.length))
        alt = max(math.radians(-34), min(math.radians(25), math.atan2(d.z, math.hypot(d.dot(f), d.dot(l)))))
        self.rig.mirar(ojos + ((f * math.cos(lat) + l * math.sin(lat)) * math.cos(alt) + Z * math.sin(alt)) * 2.0)

    def mira_ahora(self, c):
        """A dónde mira: una cadena de puntos, como las de las manos."""
        T, m = self.T, self.m
        ojos = self.rig.ojos()[0]

        def a(punto):
            return (ojos + (Vector(punto) - ojos).normalized() * 2.0,)

        def camino(paseo):
            # Un segundo adelante en el camino, y un poco hacia donde va el cuerpo: a 1,3 s, rodeando la
            # isla la cabeza iba a 57° del pecho y volvía en un segundo.
            p, _ = paseo.en(T + self.ADELANTA_MIRADA)
            return lambda: a(Vector((p.x, p.y, 1.30)).lerp(Vector((c['xy'].x, c['xy'].y, 1.30)) + c['f'] * 3.0, self.MIRA_AL_FRENTE))

        def taza():
            return a(self.props['taza'].cosa.matrix_world.translation if not self.listo else self.taza_ahora(c)[0] + Z * self.ALTO_TAZA)

        def estudio():
            ancho = math.sin(2 * math.pi * T / self.REPITE)
            return a(Vector((c['xy'].x, c['xy'].y, 1.25)) + c['f'] * 4.0 + c['l'] * (-1.2 + 1.6 * ancho))

        frente = lambda: a(Vector((c['xy'].x, c['xy'].y, 1.42)) + c['f'] * 3.0)
        pasos = [(taza, self.TAZA_VA, self.TAZA_VA + 0.6), (a(m['boton']), self.BOTON - 0.35, self.BOTON - 0.05),
                 (taza, self.APRETADO + 0.1, self.CAE), (a(Vector((self.C.x, self.C.y, 1.15))), self.VISTAZO[0], self.VISTAZO[1]),
                 (taza, self.VISTAZO[2], self.VISTAZO[3]), (a(self.jarra0 + Z * 0.05), self.BUSCA_L, self.BUSCA_L + 0.5), (taza, self.SOBRE_L - 0.6, self.SOBRE_L),
                 (a(self.jarra0 + Z * 0.05), self.VUELVE_L + 0.2, self.VUELVE_L + 0.8), (camino(self.ida), self.SALE, self.SALE + 0.7),
                 (a(Vector((self.C.x, self.C.y, m['banqueta'].z))), self.ida.t1 - 0.5, self.ida.t1 + 0.2),
                 (estudio, self.SIENTA + 1.4, self.SIENTA + 2.6)]
        # Sentado no mira el pocillo antes de alzarlo: desde la cámara de la cocina, que lo ve desde arriba,
        # con la cabeza gacha se le tapaba la cara y se leía "derrumbado".
        for t0, sube, toma, baja, _ in self.SORBOS:
            pasos += [(frente, t0 + 0.2, t0 + sube), (estudio, t0 + sube + toma + 0.3, t0 + sube + toma + baja + 0.4)]
        # Al empezar mira el grupo, donde calza el portafiltro.
        grupo = a(Vector((m['grupo_x'], m['grupo_frente'], m['grupo_abajo'])))
        return encadena(T, grupo, pasos)[0]

    # --- los pies

    def tobillo_z(self, lado):
        return self.rig.cabeza(lado + 'Foot').z + self.ajuste.get(('pie', lado), Vector()).z

    def tobillo(self, lado, p, g, punta):
        """El tobillo con el pie en `p` mirando a `g` y la punta `punta` grados abajo: gira sobre la planta, o sobre el talón si sube."""
        f, az = caminar.adelante(g), self.tobillo_z(lado)
        apoyo, x = (p + f * self.planta[lado], -self.planta[lado]) if punta >= 0 else (p - f * self.TALON_ATRAS, self.TALON_ATRAS)
        a = math.radians(punta)
        fx, zz = x * math.cos(a) + az * math.sin(a), -x * math.sin(a) + az * math.cos(a)
        return Vector((apoyo.x + f.x * fx, apoyo.y + f.y * fx, zz))

    def pie_de_paso(self, lado, info):
        (p0, g0, vino) = info['desde']
        entra = -12.0 * min(1.0, vino / 0.5)
        if info['hacia'] is None:
            punta = entra * (1 - caminar.suave(info['cayo'] / 0.14))
            return dict(tobillo=self.tobillo(lado, p0, g0, punta), giro=g0, punta=punta)
        (p1, g1, va) = info['hacia']
        sale, entra1 = 28.0 * min(1.0, va / 0.5), -12.0 * min(1.0, va / 0.5)
        if info['vuelo'] is None:
            punta = entra * (1 - caminar.suave(info['cayo'] / 0.14))
            giro = g0
            if info['despega'] < self.TALON:
                k = caminar.suave(1 - info['despega'] / self.TALON)
                punta = max(punta, 0.0) + sale * k
                # Con el talón arriba gira sobre la planta hacia donde va: en una esquina, el pie que se
                # queda apoyado medio paso apuntaba 30° hacia donde venía.
                giro = g0 + (g1 - g0) * self.PIVOTA * k
            return dict(tobillo=self.tobillo(lado, p0, giro, punta), giro=giro, punta=punta)
        k = info['vuelo']
        k2 = k * k * (3 - 2 * k)
        punta = sale + (entra1 - sale) * caminar.suave(k * 1.15)
        tob = self.tobillo(lado, p0, g0, sale).lerp(self.tobillo(lado, p1, g1, entra1), k2)
        tob.z += (0.030 + 0.030 * min(1.0, va / 0.5)) * math.sin(math.pi * k) ** 1.5
        return dict(tobillo=tob, giro=g0 + (g1 - g0) * k2, punta=punta, vuela=k)

    def pie_sentandose(self, lado, u):
        """El pie al sentarse: da un paso atrás, queda en el piso y sube al aro."""
        m, s = self.m, P.LADO[lado]
        pA, gA, _ = self.pasos_ida.huellas[lado][-1]
        f, l = caminar.adelante(self.gs), caminar.izquierda(self.gs)
        pB = pA - f * (self.DELANTE - self.PEGADO)
        a, b = (0.03, 0.12) if lado == 'Left' else (0.13, 0.22)
        k = caminar.suave((u - a) / (b - a))
        tob = self.tobillo(lado, pA, gA, 0.0).lerp(self.tobillo(lado, pB, gA, 0.0), k)
        tob.z += 0.025 * math.sin(math.pi * k)
        giro, punta = gA, 6.0 * math.sin(math.pi * k)
        a, b = (0.38, 0.52) if lado == 'Left' else (0.34, 0.48)
        k = caminar.suave((u - a) / (b - a))
        if k > 0:
            # Los pies en el aro, a AL_ARO del frente, al ancho de la cadera y con las rodillas encima (ver
            # `piernas`). A 36° y con las rodillas 10 cm afuera, quedaban a 37 cm y los tobillos a 19: en X.
            r, a = m['aro_radio'], math.radians(self.AL_ARO)
            en_aro = self.C + f * (r * math.cos(a) - 0.030) + l * s * r * math.sin(a)
            arriba = Vector((en_aro.x, en_aro.y, m['aro'] + self.tobillo_z(lado))) + self.ajuste.get(('aro', lado), Vector())
            kz, kxy = caminar.suave(min(1.0, k * 1.6)), caminar.suave(max(0.0, (k - 0.25) / 0.75))
            tob = Vector((tob.x + (arriba.x - tob.x) * kxy, tob.y + (arriba.y - tob.y) * kxy, tob.z + (arriba.z - tob.z) * kz + 0.05 * math.sin(math.pi * k)))
            giro, punta = gA + (s * math.radians(10) - (gA - self.gs)) * k, 14.0 * k
        return dict(tobillo=tob, giro=giro, punta=punta)

    def pie_en(self, lado, T):
        if T < self.SIENTA:
            return self.pie_de_paso(lado, self.pasos_ida.pie(lado, T))
        return self.pie_sentandose(lado, self.u_sienta(T))

    def piernas(self, t):
        rig, sal, c = self.rig, {}, self.c
        self.pies = {}
        for lado, s in P.LADO.items():
            pie = self.pies[lado] = self.pie_en(lado, self.T)
            if pie.get('vuela') is not None:
                # En una curva la cuerda entre dos pisadas pasa por la otra pierna: el pie en vuelo se queda de su lado.
                lat = (pie['tobillo'] - Vector((c['xy'].x, c['xy'].y, 0.0))).dot(c['l']) * s
                if lat < 0.10:
                    pie['tobillo'] = pie['tobillo'] + c['l'] * s * (0.10 - lat) * caminar.suave(min(pie['vuela'], 1 - pie['vuela']) / 0.25)
            g = c['giro'] * 0.5 + pie['giro'] * 0.5
            # Sentado, la rodilla va sobre el tobillo: la canilla derecha, vista de frente.
            polo = pie['tobillo'] + rot(Z, math.degrees(g)) @ Vector((s * (0.06 - 0.05 * c['u']), -0.55, 0.5))
            sal[lado] = (pie['tobillo'], polo, rig.orientacion_pie(lado, math.degrees(pie['giro']), pie['punta']))
        return sal

    # --- el portafiltro y el pocillo, en el puesto

    def porta(self, giro, baja=0.0, sale=0.0, corre=0.0):
        """El portafiltro girado sobre el eje del grupo, `baja` m más abajo, `sale` m hacia quien lo tiene y `corre` m a su derecha."""
        eje = Vector((self.m['canasta'].x, self.m['canasta'].y, 0.0))
        M = (Matrix.Translation(Vector((-corre, sale, -baja))) @ Matrix.Translation(eje) @ Matrix.Rotation(math.radians(giro), 4, 'Z')
             @ Matrix.Translation(-eje) @ self.trabado)
        return (M.translation.copy(), M.to_quaternion())

    def porta_ahora(self):
        g = self.DESTRABADO
        # En la mano y lejos de la máquina va a su derecha: cruzado al medio, el antebrazo se metía en el torso.
        listo, frente, abajo = self.porta(g + 25, 0.045, 0.20, 0.20), self.porta(g + 10, 0.035, 0.17, 0.12), self.porta(g, 0.035)
        calza, trabado = self.porta(g), self.porta(0.0)
        return cadena(self.T, listo, [
            (frente, 0.0, self.FRENTE), (abajo, self.FRENTE - 0.05, self.ABAJO), (calza, self.ABAJO, self.CALZA), (trabado, self.CALZA + 0.05, self.TRABA)])

    def giro_taza(self, asa, vuelca=0.0, hacia=None):
        """El pocillo con el asa hacia `asa` y volcado `vuelca` grados hacia `hacia`."""
        q = marco((asa.x, asa.y))
        return ((rot(Z.cross(hacia), vuelca) @ q) if vuelca else q).to_quaternion()

    def asa_del_cuerpo(self, c, clave):
        a = math.radians(self.rumbo[clave])
        return c['l'] * math.cos(a) - c['f'] * math.sin(a)

    def taza_lleva(self, c):
        # A 40 cm, antes de salir la mano daba en el mango del portafiltro de la izquierda.
        p = Vector((c['xy'].x, c['xy'].y, c['z'] + self.alza['lleva'] + 0.05 * c['inclina'])) + c['f'] * (0.32 + 0.10 * c['inclina']) + c['l'] * 0.12
        return (p, self.giro_taza(self.asa_del_cuerpo(c, 'lleva')))

    def taza_espera(self, c):
        """Frente a la máquina, mientras la derecha trabaja: a su izquierda, fuera del camino del portafiltro.
        A 30 cm adelante la mano entraba 2 cm en la máquina, y a 20 daba en el mango del portafiltro."""
        p = Vector((c['xy'].x, c['xy'].y, c['z'] + self.alza['espera'])) + c['f'] * 0.15 + c['l'] * 0.30
        return (p, self.giro_taza(self.asa_del_cuerpo(c, 'espera')))

    #: Sentado, entre sorbos, el pocillo delante de la panza: a 15 cm de la cadera y 38 adelante quedaba
    #: sobre la rodilla, y mirándolo, con la cabeza gacha, desde la cocina se leía "derrumbado".
    DESCANSA_DELANTE = 0.28
    #: La columna, ya sentado (Spine, Spine1, Spine2). Con 6, 6 y 4 se encorvaba 16° sobre el pocillo.
    ESPINA_SENTADO = (1.5, 2.0, 1.5)
    DESCANSA_ALTOS = (0.24, 0.28, 0.32)

    def taza_descansa(self, c):
        p = Vector((c['xy'].x, c['xy'].y, c['z'] + self.alza['descansa'] + 0.03 * c['inclina'])) + c['f'] * (self.DESCANSA_DELANTE + 0.10 * c['inclina']) + c['l'] * 0.11
        return (p, self.giro_taza(self.asa_del_cuerpo(c, 'descansa')))

    def taza_en_la_boca(self, c, vuelca, clave='sorbo'):
        """El borde en el labio de abajo, el pocillo volcado hacia la cara."""
        cara = self.rig.pose_fk(H('Head'))
        c3 = cara.to_3x3().normalized()
        labio = cara @ self.LABIOS + c3 @ Vector((0, -0.006, 0.005))
        atras = -(c3 @ Z)
        atras = Vector((atras.x, atras.y, 0.0)).normalized()
        borde = rot(Z.cross(atras), vuelca) @ (atras * self.RADIO_TAZA + Z * self.ALTO_TAZA)
        return (labio - borde, self.giro_taza(self.asa_del_cuerpo(c, clave), vuelca, atras))

    def taza_ahora(self, c):
        T, m = self.T, self.m
        bajo, antes, alto = self.taza_maquina()
        lleva, descansa, espera = (lambda: self.taza_lleva(c)), (lambda: self.taza_descansa(c)), (lambda: self.taza_espera(c))
        pasos = [(alto, self.TAZA_VA, self.TAZA_ANTES - 0.35), (antes, self.TAZA_ANTES - 0.4, self.TAZA_ANTES), (bajo, self.TAZA_ANTES, self.TAZA_BAJO),
                 (antes, self.TOMA_I + 0.1, self.SACA), (alto, self.SACA, self.ALZA), ((self.RECIBE_EN, bajo[1]), self.ALZA, self.RECIBE),
                 (lleva, self.CORTA_L + 0.7, self.LLEVA),
                 (descansa, self.SIENTA + 0.5 * self.DURA_SENTARSE, self.SIENTA + self.DURA_SENTARSE)]
        for t0, sube, toma, baja, vuelca in self.SORBOS:
            pasos += [((lambda v=vuelca: self.taza_en_la_boca(c, v, 'sorbo')), t0, t0 + sube), (descansa, t0 + sube + toma, t0 + sube + toma + baja)]
        return encadena(T, espera, pasos)

    # El asa a su izquierda y apenas hacia la máquina: el antebrazo llega desde el hombro y no cruza el
    # pecho. Con el asa hacia él, la mano tomaba el pocillo desde adelante y el antebrazo daba en la cadera.
    ASA_BAJO = nv(0.96, -0.26, 0.0)

    def taza_maquina(self):
        """El pocillo bajo el pico, en el frente de la bandeja y alzado delante de ella: entra y sale por ahí, a un lado del mango."""
        m = self.m
        bajo_p = Vector((m['pico'].x, m['pico'].y, m['rejilla'] + 0.003))
        q = self.giro_taza(self.ASA_BAJO)
        antes = bajo_p + Vector((0.050, 0.150, 0.001))
        return (bajo_p, q), (antes, q), (antes + Vector((0.02, 0.06, 0.05)), q)

    def jarra_ahora(self):
        """La jarrita: en la bandeja, alzada, y con el pico sobre el pocillo, derecha o volcada hacia su izquierda."""
        q0 = Quaternion()
        reposo = (self.jarra0, q0)
        # Sale de abajo de los grupos hacia él, y recién afuera sube.
        afuera, alzada = (self.jarra0 + Vector((0.0, 0.13, 0.002)), q0), (self.jarra0 + Vector((0.02, 0.19, 0.08)), q0)
        pico = Vector((self.RADIO_JARRA + 0.004, 0.0, self.ALTO_JARRA))

        def sobre(vuelca, corre, sube):
            # Girada en planta hacia donde menos dobla la muñeca: el pico mira al pocillo y la mano queda detrás.
            gira = rot(Z, self.rumbo_jarra)
            R = gira @ rot(Y, vuelca)
            return (self.RECIBE_EN + gira @ Vector((corre, 0.0, 0.0)) + Z * (self.ALTO_TAZA + sube) - R @ pico, R.to_quaternion())

        derecha, volcada = sobre(0.0, -0.060, 0.050), sobre(self.VUELCA, -0.014, 0.030)
        return cadena(self.T, reposo, [(afuera, self.TOMA_L + 0.05, self.TOMA_L + 0.35), (alzada, self.TOMA_L + 0.3, self.TOMA_L + 0.6),
                                       (derecha, self.TOMA_L + 0.55, self.SOBRE_L),
                                       (volcada, self.SOBRE_L, self.VIERTE + 0.1), (derecha, self.CORTA_L, self.VUELVE_L),
                                       (alzada, self.VUELVE_L, self.DEJA_L - 0.6), (afuera, self.DEJA_L - 0.65, self.DEJA_L - 0.35),
                                       (reposo, self.DEJA_L - 0.35, self.DEJA_L - 0.05)])

    def nivel(self, T):
        """Cuánto tiene el pocillo, de 0 a 1: el café primero, y la leche encima."""
        n = 0.7 * rampa(T, self.CAE + 0.2, self.CORTA) + 0.3 * rampa(T, self.VIERTE + 0.1, self.CORTA_L + 0.2)
        # Los sorbos no lo bajan: se repiten con el tramo sentado, y al volver a empezar el nivel saltaba.
        return n

    # --- las manos

    def polo(self, lado, W, O, c, baja=0.10, afuera=0.05):
        """El codo donde lo deja la muñeca derecha: detrás de la mano, y un poco abajo y afuera."""
        d = O @ self.dedo[lado]
        return W - d * self.rig.largo[H(lado + 'ForeArm')] + c['R'] @ Vector((P.LADO[lado] * afuera, 0, -baja))

    def mano_en(self, prop, estado, lado, c, baja=0.10, afuera=0.05):
        W, O = self.mano_para(prop, *estado)
        return (W, self.polo(lado, W, O, c, baja, afuera), O.to_quaternion())

    def cuelga(self, lado, c):
        """La mano colgando al costado; al andar va y viene contra la pierna de su lado."""
        rig, s = self.rig, P.LADO[lado]
        hombro = rig.pose_fk(H(lado + 'Arm')).translation
        va = -s * 0.11 * c['balanceo']
        # A 7,5 cm del hombro la mano rozaba el muslo al andar y se leía tomándolo.
        largo, sep = self.brazo[lado] * 0.955, 0.09
        W = hombro + c['R'] @ Vector((s * sep, -va - 0.02, -math.sqrt(largo ** 2 - va ** 2 - sep ** 2)))
        # Si el muslo viene para este lado (al girar, o sentado), la mano se abre: la muñeca, la palma y los dedos.
        pierna = self.soluciones.get(lado + 'Leg')
        if pierna:
            a, b, afuera = Vector(pierna['hombro']), Vector(pierna['codo']), c['R'] @ Vector((s, 0.0, 0.0))
            corre = 0.0
            for p in (W, W - Z * 0.09, W - Z * 0.17):
                v = p - (a + (b - a) * min(1.0, max(0.0, (p - a).dot(b - a) / (b - a).length_squared)))
                de_lado = v.dot(afuera)
                resto = (v - afuera * de_lado).length
                if resto < 0.178:
                    corre = max(corre, math.sqrt(0.178 ** 2 - resto ** 2) - de_lado)
            W = W + afuera * corre
            # Abrirse no lo estira: con el paso más ancho el muslo lo empujaba más allá de lo que da el brazo.
            if (W - hombro).length > largo:
                W = hombro + (W - hombro) * (largo / (W - hombro).length)
        O = rig.orientacion_mano(lado, c['R'] @ nv(s * 0.03, -0.14 - va * 1.5, -1.0), c['R'] @ Vector((-s, 0.0, 0.0)))
        return (W, hombro + c['R'] @ Vector((s * 0.14, 0.45, -0.28)), O.to_quaternion())

    #: La mano en la cintura, mientras cae el café: la muñeca sobre el hueso de la cadera,
    #: desde el medio, arriba de la articulación y atrás (m, en el marco del cuerpo).
    CINTURA = dict(afuera=0.27, arriba=0.20, atras=-0.04)
    #: Cuánto siguen los dedos en la cintura al antebrazo, de 0 (adelante y abajo) a 1.
    CINTURA_SIGUE = 1.0

    def en_cintura(self, lado, c):
        """La mano apoyada en la cintura: los dedos adelante y abajo, la palma contra la cadera y el codo afuera."""
        rig, s, k = self.rig, P.LADO[lado], self.CINTURA
        cadera = Vector((c['xy'].x, c['xy'].y, c['z']))
        W = cadera + c['R'] @ Vector((s * k['afuera'], k['atras'], k['arriba']))
        hombro = rig.pose_fk(H(lado + 'Arm')).translation
        polo = hombro + c['R'] @ Vector((s * 0.32, 0.12, -0.22))
        # Los dedos siguen al antebrazo, con la palma en la cadera: lo que queda es extensión, como
        # quien apoya la mano en la cintura. Con los dedos fijos adelante y abajo, la muñeca se
        # desviaba 75° hacia el pulgar.
        palma, dedos = c['R'] @ Vector((-s, 0.0, 0.0)), c['R'] @ nv(0.0, -0.8, -0.6)
        f = W - self.codo_ik(lado, hombro, W, polo)
        sigue = f - f.dot(palma) * palma
        if sigue.length > 1e-4 and sigue.normalized().dot(dedos) > 0:
            dedos = dedos.lerp(sigue.normalized(), self.CINTURA_SIGUE).normalized()
        O = rig.orientacion_mano(lado, dedos, palma)
        return (W, polo, O.to_quaternion())

    def codo_ik(self, lado, hombro, W, polo):
        """Dónde queda el codo entre `hombro` y la muñeca `W`, del lado de `polo`."""
        a, b = self.rig.largo[H(lado + 'Arm')], self.rig.largo[H(lado + 'ForeArm')]
        u = W - hombro
        d = max(1e-4, min(u.length, a + b - 1e-4))
        u = u.normalized()
        x = (a * a - b * b + d * d) / (2 * d)
        v = (polo - hombro) - (polo - hombro).dot(u) * u
        return hombro + u * x + v.normalized() * math.sqrt(max(0.0, a * a - x * x))

    def en_muslo(self, c):
        """La derecha, sentado: apoyada en el muslo, cerca de la rodilla."""
        rig = self.rig
        cadera = Vector((c['xy'].x, c['xy'].y, c['z']))
        W = cadera - c['l'] * 0.125 + c['f'] * 0.255 + Z * 0.135 + self.ajuste.get('muslo', Vector())
        O = rig.orientacion_mano('Right', c['R'] @ nv(0.22, -1.0, -0.10), c['R'] @ nv(0.0, -0.12, -1.0))
        return (W, W + c['R'] @ Vector((-0.34, 0.24, 0.02)), O.to_quaternion())

    def en_boton(self, lejos, c):
        """El índice derecho en el botón, o `lejos` m antes."""
        rig, m = self.rig, self.m
        O = rig.orientacion_mano('Right', nv(0.28, -1.0, 0.12), nv(0.0, 0.12, -1.0))
        d = O @ self.dedo['Right']
        largo = sum(rig.largo[H(f'RightHandIndex{i}')] for i in (1, 2, 3))
        punta = m['boton'] + Vector((0, lejos, 0)) + self.ajuste.get('boton', Vector())
        W = rig.muneca_para('Right', 'Index', punta - d * largo, O)
        return (W, W + Vector((-0.16, 0.26, -0.20)), O.to_quaternion())

    def derecha(self, c):
        porta = self.props['portafiltro']
        en_mango = lambda: self.mano_en(porta, self.porta_ahora(), 'Right', c, baja=0.07, afuera=0.16)

        def fuera():
            W, polo, q = en_mango()
            n = q.to_matrix() @ self.palma['Right']
            return (W - n * 0.05, polo - n * 0.05, q)

        jarra = self.props['lechera']
        def en_jarra():
            # Metida en la máquina, el codo queda detrás de la mano; cerca del cuerpo, afuera y a su derecha:
            # detrás de la mano estaba el torso.
            W, polo, q = self.mano_en(jarra, self.jarra_ahora(), 'Right', c, baja=0.10, afuera=0.0)
            hombro = self.rig.pose_fk(H('RightArm')).translation
            lejos = caminar.suave(((W - Vector((c['xy'].x, c['xy'].y, W.z))).dot(c['f']) - 0.30) / 0.14)
            return (W, (hombro + c['R'] @ Vector((-0.24, -0.10, -0.26))).lerp(polo, lejos), q)

        def corrida_j(corre):
            W, polo, q = en_jarra()
            return (W + corre, polo + corre, q)

        if self.prueba_j is not None:
            # La búsqueda de `llegar_al_asa`: la mano donde ella pida, fuera del guion.
            return corrida_j(self.prueba_j[0])
        # Al lado del asa, con los dedos en gancho; antes, por delante de la bandeja; y antes todavía, delante suyo:
        # de colgar sube ahí, que derecho cortaba el borde de la bandeja.
        antes_j, frente_j = (lambda: corrida_j(self.llega_j[0])), (lambda: corrida_j(self.llega_j[0] + Vector((-0.02, 0.10, 0.03))))
        lejos_j = lambda: corrida_j(self.llega_j[0] + Vector((-0.04, 0.20, 0.06)))

        cuelga, muslo = (lambda: self.cuelga('Right', c)), (lambda: self.en_muslo(c))
        cerca, toca = (lambda: self.en_boton(0.025, c)), (lambda: self.en_boton(0.0, c))
        S, D = self.SIENTA, self.DURA_SENTARSE
        def corrida(estado_, d):
            return lambda: (lambda e: (e[0] + d, e[1] + d, e[2]))(estado_())

        # Antes de bajar la mano se aparta: derecho, los dedos barrían el mango.
        atras, aparte = corrida(cerca, Vector((-0.10, 0.16, -0.03))), corrida(fuera, Vector((-0.12, 0.10, 0.02)))
        # Al muslo llega por arriba y por afuera, cuando la pierna ya subió al aro: derecho, lo cruzaba.
        sobre = lambda: (lambda e: (e[0] + Z * 0.11 - c['l'] * 0.08, e[1] + Z * 0.11 - c['l'] * 0.08, e[2]))(muslo())
        return encadena(self.T, en_mango, [
            (fuera, self.SUELTA_D + 0.08, self.SUELTA_D + 0.5), (cerca, self.SUELTA_D + 0.5, self.SUELTA_D + 1.0), (toca, self.BOTON - 0.12, self.BOTON + 0.03),
            (cerca, self.APRETADO, self.APRETADO + 0.2), (atras, self.VUELVE_D, self.VUELVE_D + 0.5), (cuelga, self.VUELVE_D + 0.4, self.CUELGA_D),
            (lejos_j, self.BUSCA_L, self.TOMA_L - 1.0), (frente_j, self.TOMA_L - 1.0, self.TOMA_L - 0.65), (antes_j, self.TOMA_L - 0.65, self.TOMA_L - 0.35),
            (en_jarra, self.TOMA_L - 0.35, self.TOMA_L - 0.05),
            (antes_j, self.DEJA_L + 0.05, self.DEJA_L + 0.35), (frente_j, self.DEJA_L + 0.35, self.DEJA_L + 0.65), (lejos_j, self.DEJA_L + 0.6, self.DEJA_L + 0.95),
            (cuelga, self.DEJA_L + 0.9, self.CUELGA_L),
            (sobre, S + 0.25 * D, S + 0.50 * D), (muslo, S + 0.82 * D, S + 0.97 * D)])

    def codo(self, lado, c):
        """Hacia dónde va el codo: atrás y abajo del hombro, pegado al cuerpo, para pasar entre la isla y la heladera; sentado se abre más."""
        hombro = self.rig.pose_fk(H(lado + 'Arm')).translation
        return hombro + c['R'] @ Vector((P.LADO[lado] * (0.10 + 0.14 * c['u']), 0.30, -0.25))

    #: Sentado, cuánto va el codo izquierdo detrás de la mano, y cuánto más abajo de esa línea: sobre
    #: ella la muñeca va derecha pero el codo sube al hombro; 12 cm abajo la deja extendida 12°.
    ALINEA_CODO, ALINEA_BAJA = 1.0, 0.12

    def izquierda(self, c):
        taza = self.props['taza']

        def en_taza(estado_=None):
            lugar, q = estado_ or self.taza_ahora(c)
            W, O = self.mano_para(taza, lugar, q)
            # Con el pocillo lejos, en la máquina, el codo acompaña a la mano; cerca del cuerpo, cuelga.
            lejos = caminar.suave(((lugar - Vector((c['xy'].x, c['xy'].y, lugar.z))).dot(c['f']) - 0.36) / 0.14)
            # Con el pocillo en la boca el codo va abajo y adelante, no abierto a la altura del hombro.
            hombro = self.rig.pose_fk(H('LeftArm')).translation
            boca = caminar.suave((W.z - hombro.z + 0.22) / 0.22)
            codo = self.codo('Left', c).lerp(hombro + c['R'] @ Vector((0.20, -0.30, -0.34)), boca)
            # Y detrás de la mano, a lo largo de los dedos, para que el antebrazo siga a la mano: con el
            # codo clavado, la muñeca doblaba 83° en el sorbo y 41° entre sorbos.
            # Sólo sentado: caminando con el pocillo, el codo bajo entraba 2,6 cm en el torso.
            S, D = self.SIENTA, self.DURA_SENTARSE
            sentado = rampa(self.T, S + 0.5 * D, S + D)
            codo = codo.lerp(self.polo_derecho('Left', W, O, self.ALINEA_BAJA, 0.0), self.ALINEA_CODO * sentado)
            return (W, codo.lerp(self.polo('Left', W, O, c, 0.12, 0.08), lejos), O.to_quaternion())

        def fuera():
            # El índice sale del asa por donde entró, a lo largo de él y un poco lejos de la loza.
            W, polo, q = en_taza()
            afuera = self.taza_ahora(c)[1] @ (Vector((0.006, 0.0, 0.0)) - self.indice_taza * 0.04)
            return (W + afuera, polo + afuera, q)

        def delante():
            # Delante de la bandeja: de ahí baja a colgar, y por ahí vuelve. Derecho, cruzaba el frente de la máquina.
            W, polo, q = en_taza(self.taza_maquina()[2])
            return (W + Vector((0.05, 0.03, 0.0)), polo, q)

        cuelga = lambda: self.cuelga('Left', c)
        # Mientras cae, la mano a la cintura: con los dos brazos colgando, de lejos parecía un maniquí.
        cintura = lambda: self.en_cintura('Left', c)
        return encadena(self.T, en_taza, [
            (fuera, self.SUELTA_I + 0.25, self.SUELTA_I + 0.5), (delante, self.SUELTA_I + 0.45, self.SUELTA_I + 0.9),
            (cuelga, self.SUELTA_I + 0.85, self.CUELGA_I), (cintura, self.CUELGA_I + 0.3, self.CUELGA_I + 1.2),
            (delante, self.BUSCA_I, self.BUSCA_I + 0.55), (fuera, self.BUSCA_I + 0.5, self.TOMA_I - 0.45), (en_taza, self.TOMA_I - 0.45, self.TOMA_I - 0.2)])

    def dedos_al_asa(self, falta):
        """Los dedos de la derecha cuando a la mano le falta `falta` (de 0 a 1) del último tramo hasta el asa."""
        cierra, abre = self.dedos_de['jarra'], self.llega_j[1]
        return cierra + (abre - cierra) * min(1.0, falta / 0.35)

    def llegar_al_asa(self):
        """
        Por dónde y con qué dedos llega la mano al asa. Los dedos tienen que pasar en gancho
        entre el asa y la pared de la jarrita, y el antebrazo no puede tocar el mango
        vecino: se prueban corridas y formas y queda la que más lejos pasa de todo.
        """
        rig, jarra = self.rig, self.props['lechera']
        guardados = {}
        if os.path.exists(AGARRES):
            with open(AGARRES, encoding='utf-8') as fh:
                guardados = json.load(fh)
        g = guardados.get('lechera_llega')
        if g and '--reagarrar' not in ARGS:
            self.llega_j = (Vector(g['corre']), np.array(g['dedos']))
            print('  llegada al asa: la guardada')
            return
        huesos = ['RightHand'] + [f'RightHand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)]
        mano, contra, maquina = P.vertices_de(rig, huesos), P.contra_cosa(jarra), self.muebles.empiezan('sanremo_')
        cierra, T = self.dedos_de['jarra'], self.TOMA_L - 0.3
        self.prueba_j = (Vector(), cierra)
        self.evaluar(T / self.segundos)
        O = self.mano_para(jarra, *self.jarra_ahora())[1]
        n, d = O @ self.palma['Right'], O @ self.dedo['Right']
        mejor = None
        for a in (0.045, 0.055, 0.065):
            for b in (0.0, 0.015, 0.03):
                corre = -n * a - d * b
                for fm in (0.6, 0.8, 1.0):
                    for fp in (0.2, 0.4, 0.6):
                        for fd in (0.0, 0.3):
                            abre = cierra.copy()
                            for k in range(4):
                                abre[3 * k], abre[3 * k + 1], abre[3 * k + 2] = abre[3 * k] * fm, abre[3 * k + 1] * fp, abre[3 * k + 2] * fd
                            abre[12:15] *= 0.3
                            abre[15] -= 25.0
                            self.llega_j, peor = (corre, abre), math.inf
                            for falta in (1.0, 0.45, 0.3, 0.15, 0.8, 0.6, 0.52, 0.38, 0.23, 0.08, 0.9, 0.7):
                                self.prueba_j = (corre * falta, self.dedos_al_asa(falta))
                                co = self.evaluar(T / self.segundos)
                                peor = min(peor, float(contra(co[mano]).min()), self.holgura(co, huesos + ['RightForeArm'], maquina))
                                if mejor is not None and peor <= mejor[0]:
                                    break
                            if mejor is None or peor > mejor[0]:
                                mejor = (peor, corre, abre, a, b, fm, fp, fd)
        self.prueba_j, self.llega_j = None, (mejor[1], mejor[2])
        print(f'  llegada al asa: {mejor[3] * 100:.1f} cm del lado de la palma y {mejor[4] * 100:.0f} cm atrás; dedos a {mejor[5]:.2f}/{mejor[6]:.2f}/{mejor[7]:.2f} '
              f'del cierre; lo más cerca que pasa, {mm(mejor[0])} mm')
        guardados['lechera_llega'] = dict(corre=list(mejor[1]), dedos=[float(x) for x in mejor[2]])
        with open(AGARRES, 'w', encoding='utf-8') as fh:
            json.dump(guardados, fh, indent=1)

    def agarra(self, que):
        """Si esa cosa está en la mano a esta hora."""
        T = self.T
        if que == 'taza':
            return T <= self.SUELTA_I + 0.25 or T >= self.TOMA_I + 0.05
        if que == 'lechera':
            return self.TOMA_L <= T <= self.DEJA_L
        return T <= self.TRABA

    def brazos(self, t):
        rig, c = self.rig, self.c
        if not self.listo:
            # Sin agarres todavía: las manos al aire, como van a tomar cada cosa.
            a = self.ajuste
            hombro = rig.pose_fk(H('RightArm')).translation
            Wd = hombro + Vector((0.04, -0.27, -0.16))
            Od = rig.orientacion_mano('Right', nv(1.0, -0.5, -0.3), nv(0.25, 0.0, -1.0))
            # El pocillo, con el índice pasado por el asa y el pulgar arriba de ella: la mano al
            # costado del asa, no encima de la taza. Los dedos cruzan el agujero (`lado_i` dice para
            # qué lado) y la palma mira a la taza.
            asa = (self.taza_aire.to_3x3() @ X).normalized()
            al_lado = asa.cross(Z).normalized()
            d_i = (al_lado * a.get('lado_i', 1.0) - Z * 0.2).normalized()
            Oi = (rot(Z, a.get('rumbo_i', 0.0)) @ rot(al_lado, a.get('cabeceo_i', 0.0))
                  @ rig.orientacion_mano('Left', d_i, -asa))
            hueco = self.taza_aire @ self.hueco_taza
            Wi = rig.muneca_para('Left', 'Index', hueco - d_i * 0.03, Oi) + a.get('izquierda', Vector())
            return {'Right': (Wd, Wd + Vector((-0.30, 0.20, -0.35)), Od), 'Left': (Wi, Wi + Vector((0.30, 0.25, -0.35)), Oi)}
        d, i = self.derecha(c), self.izquierda(c)
        return {'Right': (d[0], d[1], d[2].to_matrix()), 'Left': (i[0], i[1], i[2].to_matrix())}

    def poner_dedos(self, lado, v):
        for k, dedo in enumerate(P.DEDOS):
            self.rig.dedo(lado, dedo, [float(x) for x in v[3 * k:3 * k + 3]], float(v[17 + k]))
        self.rig.pulgar(lado, [float(x) for x in v[12:15]], float(v[15]), float(v[16]))

    BASE_D = {'Index': ((30, 40, 25), 0), 'Middle': ((35, 45, 25), 0), 'Ring': ((40, 50, 30), 2), 'Pinky': ((45, 55, 30), 4)}
    # La izquierda en el asa: el medio sostiene abajo y anular y meñique van sueltos, abiertos en
    # abanico. Cerrados del todo, la mano se leía como un puño bajo la taza.
    BASE_I = {'Index': ((30, 40, 25), 0), 'Middle': ((30, 45, 30), 3), 'Ring': ((30, 45, 30), 7), 'Pinky': ((30, 40, 25), 12)}

    def manos(self, t):
        rig, T = self.rig, self.T
        # Al despegar, el pie gira sobre la planta y los dedos quedan en el piso.
        for lado, pie in self.pies.items():
            if pie['punta'] > 0.5:
                rig.girar(lado + 'ToeBase', izquierda3(pie['giro']), pie['punta'])
        if not self.listo:
            self.dedos('Right', self.BASE_D, pulgar=((20, 25, 25), 0, 0))
            self.dedos('Left', self.BASE_I, pulgar=((10, 20, 20), 20, 0))
            return
        v, S, D = self.dedos_de, self.SIENTA, self.DURA_SENTARSE
        derecha = encadena_v(T, v['mango'], [
            (PLANA, self.SUELTA_D - 0.1, self.SUELTA_D + 0.15), (APUNTA, self.SUELTA_D + 0.5, self.SUELTA_D + 1.1),
            (SUELTA, self.APRETADO + 0.3, self.CUELGA_D),
            (self.llega_j[1], self.BUSCA_L + 0.3, self.TOMA_L - 0.7), (SUELTA, self.DEJA_L + 0.7, self.CUELGA_L),
            (EN_EL_MUSLO, S + 0.3 * D, S + 0.9 * D)])
        if self.prueba_j is not None:
            derecha = self.prueba_j[1]
        elif self.TOMA_L - 0.35 <= T <= self.DEJA_L + 0.35:
            # En el asa los dedos van con la mano: cierran al arrimarse y abren al irse, como los probó `llegar_al_asa`.
            falta = 1.0 - rampa(T, self.TOMA_L - 0.35, self.TOMA_L - 0.05) + rampa(T, self.DEJA_L + 0.05, self.DEJA_L + 0.35)
            derecha = self.dedos_al_asa(falta)
        self.poner_dedos('Right', derecha)
        # Con el índice en el asa los dedos no se mueven: abren recién afuera (`fuera`) y cierran antes de entrar.
        self.poner_dedos('Left', encadena_v(T, v['pinza'], [
            (v['abre_i'], self.SUELTA_I + 0.5, self.SUELTA_I + 0.7), (SUELTA, self.SUELTA_I + 0.75, self.CUELGA_I),
            (v['abre_i'], self.BUSCA_I + 0.2, self.BUSCA_I + 0.5), (v['pinza'], self.BUSCA_I + 0.55, self.TOMA_I - 0.5)]))

    def colocar_props(self):
        if not self.listo:
            return super().colocar_props()
        T, m, L, c = self.T, self.m, self.L, self.c
        porta, taza = self.props['portafiltro'], self.props['taza']
        if self.agarra('portafiltro'):
            porta.seguir()
        else:
            porta.cosa.matrix_world = L.m @ matriz(*self.porta_ahora())
        if self.agarra('taza'):
            taza.seguir()
        else:
            taza.cosa.matrix_world = L.m @ matriz(*self.taza_ahora(c))
        # El café: adentro del pocillo, a su nivel; vacío, chico y en el fondo.
        n = self.nivel(T)
        alto = self.ALTO_TAZA * (0.24 + 0.56 * n)
        radio = (self.RADIO_TAZA - 0.0085 + 0.005 * (alto / self.ALTO_TAZA - 0.30) / 0.70) if n > 0.02 else 0.006
        self.props['cafe'].cosa.matrix_world = taza.cosa.matrix_world @ Matrix.Translation((0, 0, alto)) @ Matrix.Diagonal((radio / 0.025, radio / 0.025, 1, 1))
        # La jarrita, su hilo y la leche que corta el café: una mancha que se abre arriba y queda hasta el último sorbo.
        jarra = self.props['lechera']
        if self.agarra('lechera'):
            jarra.seguir()
        else:
            jarra.cosa.matrix_world = L.m @ matriz(*self.jarra_ahora())
        cafe = self.props['cafe'].cosa.matrix_world
        abre = rampa(T, self.VIERTE + 0.15, self.CORTA_L + 0.4) if n > 0.02 else 0.0
        self.props['cortado'].cosa.matrix_world = (cafe @ Matrix.Translation((0, 0, 0.0006)) @ Matrix.Diagonal((0.15 + 0.85 * abre, 0.15 + 0.85 * abre, 1, 1))
                                                   if abre > 0.01 else taza.cosa.matrix_world @ Matrix.Translation((0, 0, self.ALTO_TAZA * 0.24)) @ Matrix.Scale(0.001, 4))
        vierte = rampa(T, self.VIERTE - 0.1, self.VIERTE + 0.15) - rampa(T, self.CORTA_L - 0.1, self.CORTA_L + 0.2)
        hilo = self.props['chorro_leche']
        if vierte <= 0.01:
            hilo.cosa.matrix_world = jarra.cosa.matrix_world @ Matrix.Translation((0, 0, self.ALTO_JARRA * 0.4)) @ Matrix.Scale(0.001, 4)
        else:
            pico_j = L.inv @ jarra.cosa.matrix_world @ Vector((self.RADIO_JARRA + 0.003, 0.0, self.ALTO_JARRA - 0.001))
            arriba = (L.inv @ cafe.translation).z
            hilo.cosa.matrix_world = L.m @ Matrix.Translation(pico_j) @ Matrix.Diagonal((1, 1, max(pico_j.z - arriba, 0.004) * vierte, 1))
        # Los hilos: del pico al café, mientras cae; si no, guardados adentro del pico.
        cae = rampa(T, self.CAE - 0.1, self.CAE + 0.2) - rampa(T, self.CORTA - 0.1, self.CORTA + 0.25)
        ch = self.props['chorro_cafe']
        if cae <= 0.01:
            ch.cosa.matrix_world = L.m @ Matrix.Translation(m['pico'] + Vector((0, 0, 0.012))) @ Matrix.Scale(0.001, 4)
            return
        fondo = (L.inv @ taza.cosa.matrix_world @ Vector((0, 0, alto))).z
        ch.cosa.matrix_world = L.m @ Matrix.Translation(m['pico']) @ Matrix.Diagonal((1, 1, max(m['pico'].z - fondo, 0.004) * cae, 1))

    # --- los contactos y los agarres

    def asentar_en(self, T, clave, huesos, obs, eje, vueltas=5, hueco=P.APOYO):
        """Como `asentar`, a la hora `T`."""
        for _ in range(vueltas):
            d = self.holgura(self.evaluar(T / self.segundos), huesos, obs)
            if d == math.inf:
                self.ajuste[clave] = self.ajuste.get(clave, Vector()) - Vector(eje) * 0.02
                continue
            if abs(d - hueco) < 0.0002:
                break
            self.ajuste[clave] = self.ajuste.get(clave, Vector()) + Vector(eje) * (hueco - d)
        return d

    def tomar_dedos(self, lado, base, pulgar):
        """Los dedos que dejó un agarre, en un renglón; y limpia el ajuste para el que sigue."""
        a = self.ajuste
        falanges = [a.get(('falanges', lado, k)) or [g * a.get(('curva', lado, k), 1.0) for g in base[k][0]] for k in P.DEDOS]
        del_pulgar = a.get(('falanges', lado, 'Thumb')) or [g * a.get(('curva', lado, 'Thumb'), 1.0) for g in pulgar[0]]
        v = dedos_v(*falanges, del_pulgar, pulgar[1] + a.get(('cruce', lado), 0.0), pulgar[2] + a.get(('giro_pulgar', lado), 0.0),
                    tuple(base[k][1] for k in P.DEDOS))
        for k in list(a):
            if isinstance(k, tuple) and len(k) > 1 and k[1] == lado and k[0] in ('falanges', 'curva', 'cruce', 'giro_pulgar'):
                del a[k]
        return v

    def pinzar(self):
        """
        El pocillo, del asa: el índice pasado por el agujero, la yema del pulgar arriba de ella y la
        mano al costado, sin subir sobre la boca ni tocar la loza. Se busca al aire, una vez por
        cuerpo. El índice cruza hacia adelante, con el pulgar arriba: cruzando hacia el cuerpo
        el antebrazo daba en el pecho. Antes eran dos yemas en el asa, y la mano quedaba
        colgando encima de la taza.
        """
        rig, taza = self.rig, self.props['taza']
        guardados = {}
        if os.path.exists(AGARRES):
            with open(AGARRES, encoding='utf-8') as fh:
                guardados = json.load(fh)

        def poner(x):
            self.ajuste['izquierda'] = Vector(x[:3])
            self.ajuste[('curva', 'Left', 'Index')] = x[3]
            self.ajuste[('cruce', 'Left')] = x[4]
            self.ajuste[('curva', 'Left', 'Thumb')] = x[5]
            self.ajuste['rumbo_i'], self.ajuste['cabeceo_i'] = x[6], x[7]

        g = guardados.get('taza')
        if g and 'lado' in g and '--reagarrar' not in ARGS:
            self.ajuste['lado_i'] = g['lado']
            poner(g['ajuste'])
            print('  agarre de taza: el guardado')
        else:
            obs = [P.obstaculo(taza.cosa)]
            falanges = [P.vertices_de(rig, [f'LeftHandIndex{i}']) for i in (2, 3)]
            yema = P.vertices_de(rig, ['LeftHandThumb3'])
            mano = P.vertices_de(rig, ['LeftHand'] + [f'LeftHand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)])
            Mw = np.array(taza.cosa.matrix_world)
            asa = (Mw @ np.c_[self.asa_taza, np.ones(len(self.asa_taza))].T).T[:, :3]
            arriba = asa[np.radians(np.linspace(-120, 120, len(asa))) > math.radians(35)]
            tubo = ASA_TAZA['tubo']
            hueco = (Mw @ np.array([*self.hueco_taza, 1]))[:3]
            base = taza.cosa.matrix_world.translation.z
            eje = np.array(taza.cosa.matrix_world.translation)[:2]

            def medir(x):
                poner(x)
                co = self.evaluar(0.0)
                pts = co[mano]
                # El índice pasa por el agujero: su eje, entre la falange del medio y la punta, cerca del centro.
                a_, b_ = co[falanges[0]].mean(axis=0), co[falanges[1]].mean(axis=0)
                u = float(np.clip(np.dot(hueco - a_, b_ - a_) / max(np.dot(b_ - a_, b_ - a_), 1e-9), 0, 1))
                di = float(np.linalg.norm(a_ + u * (b_ - a_) - hueco))
                # Sobre la boca cuenta sólo lo que queda encima de ella: al costado, la mano puede subir.
                cerca = np.linalg.norm(pts[:, :2] - eje, axis=1) < self.RADIO_TAZA + 0.007
                sobra = float(pts[cerca, 2].max()) - (base + self.ALTO_TAZA + 0.006) if cerca.any() else -1.0
                return (di, P.a_un_camino(co[yema], arriba, tubo).min(), P.con_signo(pts, obs).min(),
                        float(pts[:, 2].min()) - base, sobra)

            def partes(x):
                di, dt, libre, sobre, sobra = medir(x)
                return dict(sobra=30 * max(0.0, sobra * 1000) ** 2, sobre=30 * max(0.0, 4.0 - sobre * 1000) ** 2, indice=4 * max(0.0, di * 1000 - 2.5) ** 2,
                            pulgar=(dt * 1000 - 0.5) ** 2, loza=100 * max(0.0, 0.2 - libre * 1000) ** 2,
                            muneca=0.5 * max(0.0, P.doblez(rig, 'Left') - 35) ** 2, curva=0.3 * max(0.0, x[3] - 2.0) ** 2)

            costo = lambda x: sum(partes(x).values())
            lado_i = self.ajuste['lado_i'] = 1.0
            mejor = None
            for cabeceo in (-40.0, 0.0, 40.0):
                x = [0, 0, 0, 1.0, 0.0, 1.0, 0.0, cabeceo]
                for paso in (0.015, 0.006, 0.003):
                    x, _ = P.nelder_mead(costo, x, [paso, paso, paso, paso * 20, paso * 1000, paso * 20, paso * 1000, paso * 1000], vueltas=300)
                c_ = costo(x)
                print(f'  pinza izquierda desde {cabeceo:+.0f}°: ' + ', '.join(f'{k} {v:.0f}' for k, v in partes(x).items()))
                if mejor is None or c_ < mejor[0]:
                    mejor = (c_, x)
            x = mejor[1]
            di, dt, libre, sobre, sobra = medir(x)
            print(f'  pinza izquierda: el índice a {mm(di)} mm del centro del asa y el pulgar a {mm(dt)} mm de su lomo; lo más cerca de la loza, {mm(libre)} mm; '
                  f'{mm(sobre)} mm sobre la base; la mano sube {mm(sobra)} mm sobre la boca '
                  f'(curva índice {x[3]:.2f}, pulgar {x[5]:.2f}, cruce {x[4]:.0f}°)')
            guardados['taza'] = dict(ajuste=[float(v) for v in x], lado=lado_i)
            with open(AGARRES, 'w', encoding='utf-8') as fh:
                json.dump(guardados, fh, indent=1)
            poner(x)
        co = self.evaluar(0.0)
        taza.G = taza.mano().inverted() @ taza.cosa.matrix_world
        # Hacia dónde apunta el índice en el asa, en los ejes del pocillo: por ahí entra y sale la mano.
        a_, b_ = (Vector(co[P.vertices_de(rig, [f'LeftHandIndex{i}'])].mean(axis=0)) for i in (1, 3))
        self.indice_taza = (taza.cosa.matrix_world.to_3x3().inverted() @ (b_ - a_)).normalized()

    def girar_taza(self, clave, T, altos=(None,), rumbos=range(-60, 151, 15)):
        """
        El asa hacia donde menos dobla la muñeca, a la hora `T` (o la peor de varias); y, si hay
        de dónde elegir, a qué alto va el pocillo.
        """
        mejor = None
        horas = T if isinstance(T, tuple) else (T,)
        for alto in altos:
            if alto is not None:
                self.alza[clave] = alto
            for a in rumbos:
                self.rumbo[clave] = float(a)
                peor = None
                for h in horas:
                    self.evaluar(h / self.segundos)
                    s = self.soluciones['LeftForeArm']
                    nota = P.doblez(self.rig, 'Left') + (0 if s['alcanza'] else 200) + 0.5 * max(0.0, s['dobla'] - 105)
                    if peor is None or nota > peor[0]:
                        peor = (nota, P.doblez(self.rig, 'Left'), s['dobla'])
                if mejor is None or peor[0] < mejor[0]:
                    mejor = (peor[0], float(a), peor[1], alto, peor[2])
        self.rumbo[clave] = mejor[1]
        if mejor[3] is not None:
            self.alza[clave] = mejor[3]
        print(f'  pocillo, {clave}: el asa a {mejor[1]:.0f}° de su izquierda' + (f', {mejor[3] * 100:.0f} cm sobre la cadera' if mejor[3] is not None else '')
              + f'; muñeca {mejor[2]:.0f}°, codo {mejor[4]:.0f}°')

    def tabular_alto(self):
        """Hasta qué alto puede subir la cadera en cada cuadro sin estirar de más ninguna pierna."""
        n = round(self.segundos * FPS)
        self.tabla_z = None
        crudo = np.empty(n)
        for k in range(n):
            T = k / FPS
            c = self.cuerpo(T)
            z = 9.0
            for lado in P.LADOS:
                tob = self.pie_en(lado, T)['tobillo']
                j = Vector((c['xy'].x, c['xy'].y, 0.0)) + c['l'] * c['corre'] + c['R'] @ Vector((self.muslo0[lado].x, self.muslo0[lado].y, 0.0))
                llega = self.pierna[lado] * self.ESTIRA
                z = min(z, tob.z + math.sqrt(max(llega ** 2 - (j.x - tob.x) ** 2 - (j.y - tob.y) ** 2, 1e-4)) - self.muslo0[lado].z)
            crudo[k] = z
        liso = np.convolve(np.concatenate([crudo[-3:], crudo, crudo[:3]]), np.ones(7) / 7, 'valid')
        self.tabla_z = np.minimum(liso, crudo + 0.003)
        print(f'  alto de la cadera: parado {self.z0 - 0.012:.3f}; andando baja hasta '
              f'{self.tabla_z[int(self.SALE * FPS):int(self.ida.t1 * FPS)].min():.3f}')

    def despejar(self):
        """Al sentarse y pararse, la cadera sube lo que haga falta para que los muslos no crucen el asiento."""
        obs = self.muebles.empiezan('banqueta_1_')
        huesos = ['Hips', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']
        self.grilla = np.linspace(0, 1, 41)
        self.despeje = np.zeros(41)
        medir = lambda u: self.holgura(self.evaluar((self.SIENTA + u * self.DURA_SENTARSE) / self.segundos), huesos, obs)
        for i in range(1, 40):
            if medir(self.grilla[i]) >= self.DESPEJE:
                continue
            lo, hi = 0.0, 0.25
            for _ in range(8):
                self.despeje[i] = (lo + hi) / 2
                lo, hi = (lo, self.despeje[i]) if medir(self.grilla[i]) >= self.DESPEJE else (self.despeje[i], hi)
            self.despeje[i] = hi
        crudo = self.despeje.copy()
        tope = np.maximum(np.maximum(np.r_[crudo[1:], 0], crudo), np.r_[0, crudo[:-1]])
        self.despeje = np.maximum(crudo, np.convolve(np.r_[0, tope, 0], np.ones(3) / 3, 'valid'))
        self.despeje[[0, -1]] = 0.0
        peor = min((medir(u), u) for u in np.linspace(0.0125, 0.9875, 79))
        if peor[0] < 0.0:
            co = self.evaluar((self.SIENTA + peor[1] * self.DURA_SENTARSE) / self.segundos)
            print('    por parte: ' + ', '.join(f'{h} {mm(self.holgura(co, [h], obs))}' for h in huesos))
        print(f'  al sentarse la cadera sube hasta {mm(self.despeje.max())} mm de más (a u = {self.grilla[int(self.despeje.argmax())]:.2f}); '
              f'lo más cerca de la banqueta, {mm(peor[0])} mm (u = {peor[1]:.2f})')

    def asentar_todo(self):
        print('[asentar] cocina')
        rig, m = self.rig, self.m
        self.taza_aire = Matrix.Translation(Vector((self.P0.x + 0.17, self.P0.y - 0.30, self.z0 + 0.26))) @ marco((self.ASA_BAJO.x, self.ASA_BAJO.y)).to_4x4()
        self.props['taza'].cosa.matrix_world = self.L.m @ self.taza_aire
        self.pies = {}
        for lado in P.LADOS:
            d = self.asentar(('pie', lado), [lado + 'Foot', lado + 'ToeBase'], P.pisos(self.muebles), Z, hueco=P.SUELA)
            print(f'  pie {lado}: {mm(d)} mm del piso')
        # Los agarres, al aire: el mango por arriba y al sesgo; el pocillo, del asa.
        self.agarrar(self.mango, hacia=Z, alto_cosa=m['mango_largo'], largos=(-0.030, -0.020, -0.010), altos=(0.040, 0.052, 0.064), sesgo=-22.0)
        self.dedos_de['mango'] = self.tomar_dedos('Right', self.BASE_D, ((20, 25, 25), 0, 0))
        # La jarrita, del asa en el puño: el pico queda para donde mira la palma, así vuelca girando el antebrazo.
        self.agarrar(self.asa_jarra, hacia=nv(0.25, 0.0, -1.0), alto_cosa=0.20, largos=(-0.030, -0.020, -0.010), altos=(0.030, 0.036, 0.042))
        self.dedos_de['jarra'] = self.tomar_dedos('Right', self.BASE_D, ((20, 25, 25), 0, 0))
        self.llega_j = (Vector((-0.05, 0.0, 0.0)), self.dedos_de['jarra'].copy())
        self.props['lechera'].cosa.matrix_world = self.L.m @ Matrix.Translation(self.jarra0)
        self.pinzar()
        self.dedos_de['pinza'] = self.tomar_dedos('Left', self.BASE_I, ((10, 20, 20), 20, 0))
        abre = self.dedos_de['pinza'].copy()
        abre[0:3] *= 0.55
        abre[12:15] *= 0.5
        abre[15] -= 18.0
        self.dedos_de['abre_i'] = abre
        self.listo = True
        self.tabular_alto()
        self.llegar_al_asa()
        # El pocillo: para dónde va el asa en cada momento.
        # Al empezar trae el pocillo en la mano, al costado.
        self.girar_taza('espera', (0.3, 1.2, 2.2), (0.08, 0.13, 0.18))
        # Más bajo, al volver de la leche pasaba por la bandeja.
        self.girar_taza('lleva', self.LLEVA + 2.0, (0.08, 0.13))
        # Sentado, entre sorbos, el asa también va donde menos dobla la muñeca, entre todos los rumbos.
        self.girar_taza('descansa', self.SIENTA + self.DURA_SENTARSE + 0.3, self.DESCANSA_ALTOS)
        # En el sorbo, el asa va donde menos dobla la muñeca, entre todos los rumbos (RUMBO_SORBO).
        # Fija para que asomara hacia la cámara de la cocina, la muñeca doblaba 83°.
        self.girar_taza('sorbo', self.SORBOS[0][0] + self.SORBOS[0][1] + 0.3, rumbos=RUMBO_SORBO)
        # La jarrita sobre el pocillo: girada hacia donde menos dobla la muñeca, derecha y volcada.
        mejor = None
        for a in range(0, 91, 10):
            self.rumbo_jarra, nota, dobla = float(a), 0.0, []
            for T in (self.SOBRE_L - 0.02, self.VIERTE + 0.6):
                self.evaluar(T / self.segundos)
                s = self.soluciones['RightForeArm']
                dobla.append(P.doblez(self.rig, 'Right'))
                nota += dobla[-1] + (0 if s['alcanza'] else 200) + 0.5 * max(0.0, s['dobla'] - 110)
            if mejor is None or nota < mejor[0]:
                mejor = (nota, float(a), dobla)
        self.rumbo_jarra = mejor[1]
        print(f'  jarrita: girada {mejor[1]:.0f}°; muñeca {mejor[2][0]:.0f}° derecha y {mejor[2][1]:.0f}° volcada')
        # El botón: la yema del índice lo toca.
        maquina = self.muebles.empiezan('sanremo_')
        d = self.asentar_en(self.BOTON + 0.1, 'boton', ['RightHandIndex3'], maquina, Y, hueco=0.0008)
        print(f'  índice a {mm(d)} mm del botón')
        # La banqueta: sentado, con los dos pies en el aro.
        banqueta = self.muebles.empiezan('banqueta_1_')
        asiento, aro = self.muebles.de(['banqueta_1_asiento']), self.muebles.de(['banqueta_1_aro'])
        Ts = self.SIENTA + self.DURA_SENTARSE + 0.5
        for _ in range(2):
            d1 = self.asentar_en(Ts, 'asiento', ['Hips', 'LeftUpLeg', 'RightUpLeg'], asiento, Z, vueltas=6, hueco=P.APOYO + self.TELA)
            for lado in P.LADOS:
                d2 = self.asentar_en(Ts, ('aro', lado), [lado + 'Foot', lado + 'ToeBase'], aro, Z, vueltas=6, hueco=P.SUELA)
        self.evaluar(Ts / self.segundos)
        rod = {l: self.soluciones[l + 'Leg'] for l in P.LADOS}
        print(f'  sentado: cola a {mm(d1)} mm del asiento, pies a {mm(d2)} mm del aro; cadera en ' + ' '.join(f'{v:.3f}' for v in rig.pose_fk(H('Hips')).translation)
              + '; rodillas ' + ', '.join(f'{rod[l]["dobla"]:.0f}°' for l in P.LADOS)
              + f'; lo más cerca de la banqueta, {mm(self.holgura(self.evaluar(Ts / self.segundos), ["Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"], banqueta))} mm')
        # La derecha en el muslo: a 8 mm del short.
        mano = P.vertices_de(rig, ['RightHand', 'RightForeArm'] + [f'RightHand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)])
        muslo = P.vertices_de(rig, ['RightUpLeg', 'RightLeg', 'Hips'])
        sorbo = self.SORBOS[0][0] + self.SORBOS[0][1] + 0.3
        def sobre_el_muslo(T):
            co = self.evaluar(T / self.segundos)
            kd = P.KDTree(len(muslo))
            for i, p in enumerate(co[muslo]):
                kd.insert(p, i)
            kd.balance()
            cerca = min(co[mano], key=lambda p: kd.find(p)[2])
            en, _, dist = kd.find(cerca)
            return dist if cerca[2] - en.z > 0 else -dist

        for _ in range(8):
            # Quieto y en el sorbo, que echa el tronco atrás y baja el antebrazo.
            sobre = min(sobre_el_muslo(Ts), sobre_el_muslo(sorbo))
            if abs(sobre - 0.008 - self.TELA_ARRIBA) < 0.001:
                break
            self.ajuste['muslo'] = self.ajuste.get('muslo', Vector()) + Z * (0.008 + self.TELA_ARRIBA - sobre)
        print(f'  mano derecha a {mm(sobre)} mm del muslo; muñeca {P.doblez(rig, "Right"):.0f}°')
        self.tabular_alto()
        self.despejar()
        # El pocillo bajo el pico y las manos en la máquina: cuánto aire les queda.
        mano_i = ['LeftHand'] + [f'LeftHand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)]
        mano_d = ['RightHand'] + [f'RightHand{k}{i}' for k in P.DEDOS + ('Thumb',) for i in (1, 2, 3)]
        for T, huesos, que in ((self.TAZA_BAJO, mano_i, 'izquierda con el pocillo bajo el pico'), (self.TRABA + 0.05, mano_d, 'derecha con el mango trabado'),
                               (self.CALZA, mano_d, 'derecha al calzar')):
            co = self.evaluar(T / self.segundos)
            cerca = min((self.holgura(co, huesos, [ob]), ob['obj'].name) for ob in maquina)
            print(f'  {que}: {mm(cerca[0])} mm de la máquina ({cerca[1]})')
        tuerce = {l: (0.0, 0.0) for l in P.LADOS}
        for k in range(int(self.segundos * 10)):
            T = k / 10
            cc = self.cuerpo(T)
            for l in P.LADOS:
                pie = self.pie_en(l, T)
                if pie.get('vuela') is None:
                    d = abs(math.degrees(caminar.vuelta_corta(pie['giro'] - cc['giro'])))
                    tuerce[l] = max(tuerce[l], (d, T))
        print('  lo más que se tuerce un pie apoyado: ' + ', '.join(f'{l} {tuerce[l][0]:.0f}° a los {tuerce[l][1]:.1f} s' for l in P.LADOS))
        ver = [float(v) for v in os.environ.get('CAFE_VER', '').split(',') if v]
        for T in sorted(set(self.miradas) | set(ver)):
            self.evaluar(T / self.segundos)
            s = self.soluciones
            if T in ver:
                donde = lambda h: ' '.join(f'{v:.3f}' for v in rig.pose_fk(H(h)).translation)
                print(f'  {T:4.1f} s: cadera {donde("Hips")}; ' + '; '.join(f'{l} hombro {donde(l + "Arm")}, codo {donde(l + "ForeArm")}, muñeca {donde(l + "Hand")}, muslo {donde(l + "UpLeg")}, rodilla {donde(l + "Leg")}, tobillo {donde(l + "Foot")}, punta {donde(l + "ToeBase")}' for l in P.LADOS)
                      + f'; giro {math.degrees(self.c["giro"]):.0f}°'
                      + '; portafiltro ' + ' '.join(f'{v:.3f}' for v in self.porta_ahora()[0]))
            print(f'  {T:4.1f} s: codos {s["RightForeArm"]["dobla"]:.0f}° y {s["LeftForeArm"]["dobla"]:.0f}°; muñecas '
                  f'{P.doblez(rig, "Right"):.0f}° y {P.doblez(rig, "Left"):.0f}°; rodillas {s["RightLeg"]["dobla"]:.0f}° y {s["LeftLeg"]["dobla"]:.0f}°; '
                  f'alcanza: {s["RightForeArm"]["alcanza"]} {s["LeftForeArm"]["alcanza"]} {s["RightLeg"]["alcanza"]} {s["LeftLeg"]["alcanza"]}')

    # --- cómo se mira

    def vistas_en(self, T):
        """Las cámaras de revisión siguen al cuerpo: de frente, de costado, de atrás, las manos y el plano desde arriba."""
        c = self.cuerpo(T)
        centro = Vector((c['xy'].x, c['xy'].y, 0.95))
        de = lambda x, y, z: tuple(Vector((c['xy'].x, c['xy'].y, z)) + c['R'] @ Vector((x, y, 0.0)))
        mano = lambda x, y, z: tuple(c['R'] @ Vector((x, y, 0.0)) + Vector((0, 0, z)))
        frente = de(-1.5, -0.6, 1.5) if c['xy'].y < 0.2 else de(-1.0, -2.1, 1.45)
        vistas = [('frente', frente, tuple(centro), 30), ('lado', de(2.2, -0.3, 1.15), tuple(centro), 30),
                  ('manos', mano(0.40, -0.05, 0.30), 'manos', 40), ('sitio', (-2.22, 4.88, 3.2), tuple(centro), 70)]
        if self.BUSCA_L <= T <= self.CUELGA_L:
            # La leche se mira de su derecha y de arriba: desde la izquierda la tapa el portafiltro.
            vistas.append(('leche', (-0.40, -0.66, 1.60), (-0.06, -0.80, 1.12), 50))
        return vistas


SECUENCIAS = {'sillon': Mate, 'gamer': Jugar, 'isla': Tipear, 'cafe': Cafe}


def hornear(pose):
    """Un cuadro por cuadro con la solución a mano, y la matriz de cada cosa en el puesto."""
    rig, n = pose.rig, round(pose.segundos * FPS)
    cuadros, pistas, no_llega = [], {k: [] for k in pose.props}, {}
    for f in range(n):
        pose.evaluar(f / n)
        lejos = [k for k, s in pose.soluciones.items() if not s['alcanza']]
        if lejos:
            no_llega.setdefault(tuple(lejos), []).append(f)
        cuadros.append(P.leer_bases(rig))
        for k, p in pose.props.items():
            pistas[k].append(pose.L.inv @ p.cosa.matrix_world)
    # El último cuadro cierra el bucle: el primero, o el de BUCLE si el clip repite sólo desde ahí.
    vuelve = round(getattr(pose, 'BUCLE', 0.0) * FPS)
    cuadros.append(cuadros[vuelve])
    for k in pistas:
        pistas[k].append(pistas[k][vuelve])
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
    nombres_h = [str(g) for g in rig.hueso_v]
    solidos = {k: p for k, p in pose.props.items() if k != 'chorro' and not getattr(p, 'liquido', False)}
    siempre = getattr(pose, 'mano_siempre', False)
    manos = {k: P.vertices_de(rig, [p.lado + 'Hand'] + [f'{p.lado}Hand{d}{i}' for d in P.DEDOS + ('Thumb',) for i in (1, 2, 3)])
             for k, p in solidos.items() if p.lado}
    tramo = [float(v) for v in arg('--tramo', f'0,{pose.segundos}').split(',')]
    peor = (0.0, '', '', 0, Vector())
    en_cuerpo, en_mano, entre = (0.0, '', 0), (0.0, ''), (0.0, '', 0)
    resto, malos = {}, {}

    def anota(que, f, d, donde):
        if d > P.MAXIMO:
            malos.setdefault(que, []).append((f, d, donde))

    for k, p in solidos.items():
        if p.lado:
            propios = set(P.vertices_de(rig, [p.lado + 'Hand', p.lado + 'ForeArm'] + [f'{p.lado}Hand{d}{i}' for d in P.DEDOS + ('Thumb',) for i in (1, 2, 3)]))
            resto[k] = P.caras_de(rig, np.array([i for i in range(len(rig.hueso_v)) if i not in propios]))
    for f in range(0, len(cuadros), P.CADA):
        if not tramo[0] <= f / FPS <= tramo[1]:
            continue
        escena.frame_set(f)
        cuerpo = P.cuerpo_mundo(rig)
        co, quien = cuerpo, list(nombres)
        for k, p in solidos.items():
            if getattr(p, 'sin_muebles', False):
                continue
            pts = p.puntos()
            co = np.vstack([co, pts])
            quien += [k] * len(pts)
        d, parte, mueble, donde = P.hundido(co, quien, pose.muebles.todos)
        anota('muebles', f, d, f'{parte} en {mueble}')
        if d > peor[0]:
            peor = (d, parte, mueble, f, donde)
        for k, caras in resto.items():
            arbol_ = BVHTree.FromPolygons([Vector(v) for v in cuerpo], [list(c) for c in caras])
            for v in map(Vector, solidos[k].puntos()):
                q, nrm, cara, dist = arbol_.find_nearest(v, 0.1)
                if q is not None and (v - q).dot(nrm) < 0 and dist > P.MAXIMO and chequeo.encerrado(arbol_, v, 0.3):
                    anota('cosas', f, dist, f'{k} en {nombres[caras[cara][0]]}, en ' + ' '.join(f'{c:.3f}' for c in pose.L.local(v)))
                    if dist > en_cuerpo[0]:
                        en_cuerpo = (dist, f'{k} en {nombres[caras[cara][0]]}', f)
        ks = list(solidos)
        for i, a in enumerate(ks):
            for b in ks[i + 1:]:
                for uno, otro in ((a, b), (b, a)):
                    dd = float(-P.contra_cosa(solidos[otro])(solidos[uno].puntos()).min())
                    anota('entre', f, dd, f'{uno} en {otro}')
                    if dd > entre[0]:
                        entre = (dd, f'{uno} en {otro}', f)
        if siempre:
            for k, idx in manos.items():
                dist = P.contra_cosa(solidos[k])(cuerpo[idx])
                dd = float(-dist.min())
                pto = solidos[k].cosa.matrix_world.inverted() @ Vector(cuerpo[idx[int(dist.argmin())]])
                anota('mano', f, dd, f'{k}, {nombres_h[idx[int(dist.argmin())]]} en {pto.x:.3f} {pto.y:.3f} {pto.z:.3f}')
                if dd > en_mano[0]:
                    en_mano = (dd, f'{k}, a los {f / FPS:.1f} s')
    escena.frame_set(0)
    for k, idx in manos.items():
        if not siempre:
            p = solidos[k]
            dd = float(-P.contra_cosa(p)(P.cuerpo_mundo(rig)[idx]).min())
            if dd > en_mano[0]:
                en_mano = (dd, k)
    print(f'[chequeo] contra los muebles: {mm(peor[0])} mm' + (f' ({peor[1]} en {peor[2]}, a los {peor[3] / FPS:.1f} s, en el puesto '
          + ' '.join(f'{c:.3f}' for c in pose.L.local(peor[4])) + ')' if peor[1] else ''))
    print(f'[chequeo] las cosas en el cuerpo: {mm(en_cuerpo[0])} mm' + (f' ({en_cuerpo[1]}, a los {en_cuerpo[2] / FPS:.1f} s)' if en_cuerpo[1] else ''))
    print(f'[chequeo] la mano adentro de lo que agarra: {mm(en_mano[0])} mm' + (f' ({en_mano[1]})' if en_mano[1] else ''))
    print(f'[chequeo] una cosa en otra: {mm(entre[0])} mm' + (f' ({entre[1]}, a los {entre[2] / FPS:.1f} s)' if entre[1] else ''))
    # Cuándo pasa cada cosa: los tramos seguidos, con lo peor de cada uno.
    for que, lista in malos.items():
        grupo = []
        for item in lista + [None]:
            if item is None or (grupo and item[0] - grupo[-1][0] > P.CADA * 4):
                p_ = max(grupo, key=lambda g: g[1])
                print(f'    {que}: de {grupo[0][0] / FPS:.1f} a {grupo[-1][0] / FPS:.1f} s, {mm(p_[1])} mm a los {p_[0] / FPS:.1f} s ({p_[2]})')
                grupo = []
            if item is not None:
                grupo.append(item)
    t0 = time.time()
    chequeo.EN_LA_MANO.pop(pose.accion, None)
    propio = chequeo.probar_cuerpo(chequeo.Cuerpo(rig.arm, rig.malla), bpy.context.evaluated_depsgraph_get(), P.CADA * 2, pose.accion)
    p2 = max(propio.values(), key=lambda c: c[0], default=None)
    for c_ in sorted(propio.values(), key=lambda c: -c[0]):
        if c_[0] > P.MAXIMO:
            print(f'    propio: {mm(c_[0])} mm, {c_[3]} en {c_[4]}, a los {c_[1] / FPS:.1f} s')
    print(f'[chequeo] contra sí mismo: ' + (f'{mm(p2[0])} mm ({p2[3]} en {p2[4]}, a los {p2[1] / FPS:.1f} s)' if p2 else '0,0 mm') + f', en {time.time() - t0:.0f} s')
    juntas = P.articulaciones(rig, cuadros)
    print('[chequeo] articulaciones, lo peor: ' + '; '.join(f'{k} {v:.0f}' for k, v in sorted(juntas.items())))
    return max(peor[0], en_cuerpo[0], en_mano[0], entre[0], p2[0] if p2 else 0.0)


def capturas(pose, nombre):
    P.REVISION = REVISION
    P.VISTAS[nombre] = getattr(pose, 'vistas', None)
    pedidas = arg('--miradas', '')
    miradas = [float(v) for v in pedidas.split(',')] if pedidas else pose.miradas
    cosas = {p.cosa for p in pose.props.values()}
    corta = P.corta
    P.corta = lambda o, a, b: o not in cosas and corta(o, a, b)
    salida = []
    for T in miradas:
        if hasattr(pose, 'vistas_en'):
            P.VISTAS[nombre] = pose.vistas_en(T)
        salida += P.renders(nombre, pose.accion, pose.L, pose.rig, None, round(T * FPS), None, f'-{T:04.1f}s')
    return salida


def gltf(v):
    """Del puesto de Blender (z arriba, mira a -y) a los ejes del modelo en glTF (y arriba, mira a +z)."""
    return [v[0], v[2], -v[1]]


#: Tela contra tela y contra la piel, lo que perdona el chequeo del cuarto (`TOLERANCIA_CUERPO`, en `chequear-traspaso.py`).
TOLERANCIA_VESTIDO = 0.012
#: Y un muslo contra el otro (`TOLERANCIA_ENTRE_MUSLOS`): las dos piernas del short.
ENTRE_MUSLOS_VESTIDO = 0.012


def chequear_vestido(pose, arm, malla, cada=5):
    """
    Lo que mide el chequeo del cuarto (`chequear-traspaso.py`), acá y con los segundos:
    el cuerpo publicado, con su ropa, contra los muebles y contra sí mismo. El de las
    secuencias va desnudo, y la ropa abulta. Devuelve cuántos pares se pisan.
    """
    ruta = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'personajes', f'{QUIEN}.glb')
    if not os.path.exists(ruta):
        print(f'[vestido] falta {ruta}: corré antes `node scripts/preparar-cuarto.mjs`')
        return 0
    escena = bpy.context.scene
    antes_o, antes_a = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=ruta)
    nuevos = [o for o in bpy.data.objects if o not in antes_o]
    vestida = next(o for o in nuevos if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers))
    arm0 = next(m.object for m in vestida.modifiers if m.type == 'ARMATURE')
    arm0.animation_data_clear()
    arm0.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    # Se cuelga de este esqueleto: en reposo los huesos tienen que caer en el mismo lugar.
    # El publicado está parado sobre la suela: se corre entero lo que haga falta, y lo que sobra tiene que ser nada.
    pares = [(arm0.matrix_world @ arm0.data.bones[b.name].head_local, b.head_local) for b in arm.data.bones if b.name in arm0.data.bones]
    corre = sum((mio - suyo for suyo, mio in pares), Vector()) / len(pares)
    sobra = max((suyo + corre - mio).length for suyo, mio in pares)
    print(f'[vestido] el cuerpo publicado, corrido {" ".join(f"{c * 1000:.1f}" for c in corre)} mm a este esqueleto; sobra {mm(sobra)} mm')
    if sobra > 0.006:
        print('[vestido] AVISO: el cuerpo publicado no calza con este esqueleto: no se mide')
        for o in nuevos:
            bpy.data.objects.remove(o)
        return 0
    vestida.data.transform(Matrix.Translation(corre) @ vestida.matrix_world)
    vestida.parent = arm
    vestida.matrix_parent_inverse = Matrix.Identity(4)
    vestida.matrix_basis = Matrix.Identity(4)
    for m in vestida.modifiers:
        if m.type == 'ARMATURE':
            m.object = arm
    for o in nuevos:
        if o is not vestida:
            bpy.data.objects.remove(o)
    for a in [a for a in bpy.data.actions if a not in antes_a]:
        bpy.data.actions.remove(a)
    bpy.context.view_layer.update()

    dg = bpy.context.evaluated_depsgraph_get()
    obs = chequeo.obstaculos(dg, {malla, vestida} | {p.cosa for p in pose.props.values()})
    # Con lo que perdona el cuarto, no con el cero de las secuencias (`poses-mpfb.py`).
    antes_t, chequeo.TOLERANCIA_CUERPO = chequeo.TOLERANCIA_CUERPO, TOLERANCIA_VESTIDO
    chequeo.TOLERANCIA_ENTRE_MUSLOS = ENTRE_MUSLOS_VESTIDO
    partes = chequeo.partes(vestida)
    cuerpo = chequeo.Cuerpo(arm, vestida)
    saltear = cuerpo.de_fabrica(dg)
    tramo = [float(v) for v in arg('--tramo', f'0,{pose.segundos}').split(',')]
    hallados, bajo = {}, {}
    a, b = arm.animation_data.action.frame_range
    for f in range(int(a + 0.999), int(b) + 1, cada):
        if not tramo[0] <= f / FPS <= tramo[1]:
            continue
        escena.frame_set(f)
        co = chequeo.vertices_mundo(vestida, dg)
        lo, hi = co.min(axis=0), co.max(axis=0)
        ahora = {}
        for ob in obs:
            if np.any(ob['max'] + 0.01 < lo) or np.any(ob['min'] - 0.01 > hi):
                continue
            dentro = np.all((co >= ob['min'] - 1e-4) & (co <= ob['max'] + 1e-4), axis=1)
            for i in np.nonzero(dentro)[0]:
                v = Vector(co[i])
                punto, normal, _, dist = ob['bvh'].find_nearest(v, 0.5)
                if punto is None or dist <= ob['tol'] or (v - punto).dot(normal) >= 0 or not chequeo.encerrado(ob['bvh'], v):
                    continue
                clave = f'{partes[i]} en {ob["obj"].name}'
                # Bajo la tapa: en una tabla fina, lo hundido no pasa de medio espesor y no dice cuánto falta subir.
                bajo[clave] = max(bajo.get(clave, 0.0), float(ob['max'][2]) - v.z)
                if dist > ahora.get(clave, (0.0,))[0]:
                    ahora[clave] = (dist, pose.L.local(v))
        for (x, y), (dist, punto, _) in cuerpo.hundidos(dg, saltear).items():
            ahora[f'{x} en {y}'] = (dist, pose.L.local(Vector(punto)))
            if x.startswith('muslo') and y.startswith('muslo'):
                ingles = [(arm.matrix_world @ arm.pose.bones[H(l + 'UpLeg')].head - Vector(punto)).length for l in P.LADOS]
                bajo[f'{x} en {y}'] = max(bajo.get(f'{x} en {y}', 0.0), max(ingles))
        for clave, (dist, donde) in ahora.items():
            hallados.setdefault(clave, []).append((f, dist, donde))
    bpy.data.objects.remove(vestida)
    chequeo.TOLERANCIA_CUERPO = antes_t
    chequeo.TOLERANCIA_ENTRE_MUSLOS = 0.0
    if not hallados:
        print('[vestido] con la ropa puesta, nada atraviesa nada')
    for clave, casos in sorted(hallados.items(), key=lambda kv: -max(c[1] for c in kv[1])):
        f, dist, donde = max(casos, key=lambda c: c[1])
        tramos_, desde, ultimo = [], casos[0][0], casos[0][0]
        for g, _, _ in casos[1:] + [(10 ** 9, 0, None)]:
            if g - ultimo > cada:
                tramos_.append(f'{desde / FPS:.1f} a {ultimo / FPS:.1f}')
                desde = g
            ultimo = g
        print(f'[vestido] {clave}: {dist * 100:.1f} cm a los {f / FPS:.1f} s, en el puesto ' + ' '.join(f'{c:.3f}' for c in donde)
              + f'; de {"; de ".join(tramos_)} s'
              + (f'; hasta {bajo[clave] * 100:.1f} cm {"de la ingle más lejana" if " en muslo" in clave else "bajo su tapa"}' if clave in bajo else ''))
    return len(hallados)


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
        json.dump(dict(fps=FPS, props=datos, bucle=getattr(pose, 'BUCLE', None), arranca=getattr(pose, 'ARRANCA', None)), fh)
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
    if '--solo-chorro' in ARGS:
        exportar_prop(Prop(None, 'chorro', hacer_chorro()))
        return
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
        peor = 0.0 if '--sin-chequeo' in ARGS else chequear(pose, cuadros)
        vestido = 0 if '--sin-chequeo' in ARGS or '--sin-vestido' in ARGS else chequear_vestido(pose, arm, malla)
        if '--sin-render' not in ARGS:
            for ruta in capturas(pose, nombre):
                print(f'[render] {ruta}')
        if '--sin-exportar' not in ARGS:
            exportar(pose, cuadros, pistas)
        arm.animation_data_clear()
        print(f'[secuencias] {nombre}: lo más hundido {mm(peor)} mm (tope {mm(P.MAXIMO)}), y vestido se pisan {vestido} pares: '
              f'{"OK" if peor <= P.MAXIMO and not vestido else "MAL"}; en {time.time() - t1:.0f} s')
    print(f'[secuencias] listo en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
