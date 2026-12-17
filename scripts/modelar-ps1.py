"""
Arma el `.blend` de un integrante low-poly, estilo PS1, en `origen/personajes/`.

Es la herramienta, no la entrega: lo que importa es el `.blend`, que queda para
abrirlo y tocarlo a mano. Ver specs/personajes.md, "El estilo PS1".

    blender --background --factory-startup --python scripts/modelar-ps1.py -- ivan

Cómo se modela, en el orden de un box modeling:

- **Medio cuerpo y espejo.** Se arma la mitad izquierda (x > 0) y un `Mirror`
  con clipping pone la otra. Los vértices del medio quedan en x = 0 justo.
- **Anillos sobre el esqueleto.** Cada parte es una sucesión de anillos que
  sigue sus huesos, con tres en cada articulación (antes, en y después) para que
  doble sin aplastarse. Los anillos se apoyan sobre el modelo v3 (un rayo desde
  el eje del hueso hasta su superficie): es una retopología, y por eso la
  silueta y las proporciones son las de la persona.
- **Lo que la retopología no da, se dibuja.** Las manos (las del v3 tienen los
  dedos pegados), el pie con forma de zapatilla, los bordes de la ropa y los
  mechones de pelo. Lo que cambia de uno a otro está en `ps1_ropa.py`.
- **Pesos por anillo.** Cada anillo sabe de qué hueso es: en el medio de un
  hueso pesa 1; en la articulación, mitad y mitad. Son los pesos rígidos de un
  personaje de consola, sin manchas.

Después va `textura-ps1.py`, que hornea el color del v3 a su textura: la piel y
el pelo tal cual, de la foto, y la ropa en una paleta corta.
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]
from mathutils.kdtree import KDTree  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ps1_ropa import ROPA  # noqa: E402
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
QUIEN = next((a for a in ARGS if not a.startswith('--')), 'ivan')

#: De dónde sale cada uno: el FBX de Mixamo, con su esqueleto y su textura.
FUENTES = {
    'ivan': 'ivan-v3/ivan-idle.fbx',
    'joaquin': 'joaquin-v3/joaquin-idle.fbx',
    'nilo': 'nilo-v3/nilo-idle.fbx',
    # El v2 de Rodin, pasado a pose T por fabricio-en-t.py: sólo la forma; el color sale de sus fotos.
    'fabricio': 'fabricio-v2/fabricio-t.fbx',
}
FUENTE = os.path.join(RAIZ, 'origen', 'modelos', FUENTES[QUIEN])
SALIDA = os.path.join(RAIZ, 'origen', 'personajes', f'{QUIEN}.blend')

H = 'mixamorig:'
PUESTO = ROPA[QUIEN]


# ── Escena y referencia ────────────────────────────────────────────────────

def importar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=FUENTE, automatic_bone_orientation=True)
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    ref = next(o for o in bpy.data.objects if o.type == 'MESH')
    arm.name = f'{QUIEN}_rig'
    arm.data.name = f'{QUIEN}_rig'
    ref.name = f'{QUIEN}_v3_referencia'
    # El FBX deja el esqueleto en el primer cuadro de su clip, no en reposo.
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    arm.data.pose_position = 'REST'
    a_metros(arm)
    injertar_dedos(arm)
    if PUESTO.get('ejes') == 'ivan':
        igualar_ejes(arm)
    return arm, ref


def a_metros(arm):
    """El FBX de Rodin trae el esqueleto en centímetros con el objeto a 0,01; los
    de Meshy, en metros. `publicar-ps1.py` cuenta con metros: si no, la cadera
    quedaba a 93 m en el .glb y las poses no se podían ajustar."""
    if abs(arm.scale.x - 1) < 1e-6:
        return
    for o in [arm] + list(arm.children):
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    print(f'[ps1] {QUIEN}: esqueleto pasado a metros')


def igualar_ejes(arm):
    """Los ejes de cada hueso, como los de Iván. Las poses son giros locales: con
    otro giro de reposo en un hueso (a Fabricio la mano le quedaba 41° torcida al
    pasar de A a T), el mismo clip lo dobla para otro lado."""
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(RAIZ, 'origen', 'modelos', FUENTES['ivan']),
                             automatic_bone_orientation=True)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    donante = next(o for o in nuevos if o.type == 'ARMATURE')
    z = {b.name: (donante.matrix_world @ b.matrix_local).to_3x3().col[2] for b in donante.data.bones}
    for o in nuevos:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    local = arm.matrix_world.inverted().to_3x3()
    for eb in arm.data.edit_bones:
        if eb.name in z:
            eb.align_roll((local @ z[eb.name]).normalized())
    bpy.ops.object.mode_set(mode='OBJECT')


def injertar_dedos(arm):
    """Joaquín y Nilo se riggearon con un solo dedo por mano: les faltan pulgar,
    medio, anular y meñique. Se copian los de Iván, puestos en su mano y a su
    escala; así la orientación de cada dedo respecto de la mano es la de
    Mixamo y las poses compartidas los doblan igual.
    """
    if H + 'LeftHandMiddle1' in arm.data.bones:
        return
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(RAIZ, 'origen', 'modelos', FUENTES['ivan']),
                             automatic_bone_orientation=True)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    donante = next(o for o in nuevos if o.type == 'ARMATURE')

    def reposo(a):
        return {b.name: (a.matrix_world @ b.matrix_local, a.matrix_world @ b.head_local, a.matrix_world @ b.tail_local)
                for b in a.data.bones}
    D, O = reposo(donante), reposo(arm)
    for o in nuevos:
        bpy.data.objects.remove(o, do_unlink=True)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    local = arm.matrix_world.inverted()
    for lado in ('Left', 'Right'):
        mano = f'{H}{lado}Hand'
        escala = ((O[f'{mano}Index1'][1] - O[mano][1]).length / (D[f'{mano}Index1'][1] - D[mano][1]).length)
        T = O[mano][0] @ Matrix.Scale(escala, 4) @ D[mano][0].inverted()
        for dedo in ('Thumb', 'Middle', 'Ring', 'Pinky'):
            for i in range(1, 5):
                n = f'{mano}{dedo}{i}'
                nuevo = eb.new(n)
                nuevo.head = local @ (T @ D[n][1])
                nuevo.tail = local @ (T @ D[n][2])
                z = local.to_3x3() @ T.to_3x3() @ D[n][0].to_3x3().col[2]
                nuevo.align_roll(z.normalized())
                nuevo.parent = eb[mano if i == 1 else f'{mano}{dedo}{i - 1}']
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'[ps1] {QUIEN}: dedos injertados de Iván')


def arbol(ref):
    """La superficie del v3, en el mundo y en reposo, para tirarle rayos."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ref.evaluated_get(dg)
    m = ev.to_mesh()
    vs = [ref.matrix_world @ v.co for v in m.vertices]
    caras = [tuple(p.vertices) for p in m.polygons]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, caras)


# ── La malla, en listas ────────────────────────────────────────────────────

class Malla:
    def __init__(self):
        self.v = []      # posiciones en el mundo
        self.w = []      # {hueso: peso}
        self.f = []      # índices
        self.costuras = set()

    def vert(self, p, pesos):
        self.v.append(Vector(p))
        self.w.append(dict(pesos))
        return len(self.v) - 1

    def cara(self, *ix):
        if len(set(ix)) >= 3:
            self.f.append(tuple(ix))

    def costura(self, a, b):
        self.costuras.add((min(a, b), max(a, b)))

    def costura_lazo(self, lazo, cerrado=True):
        n = len(lazo)
        for i in range(n if cerrado else n - 1):
            self.costura(lazo[i], lazo[(i + 1) % n])

    def puente(self, a, b, cerrado=True):
        """Quads entre dos anillos de igual cantidad."""
        n = len(a)
        for i in range(n if cerrado else n - 1):
            j = (i + 1) % n
            self.cara(a[i], a[j], b[j], b[i])

    def cremallera(self, a, ta, b, tb):
        """Triángulos entre dos cadenas abiertas de distinta cantidad, por parámetro."""
        i = j = 0
        while i < len(a) - 1 or j < len(b) - 1:
            if j == len(b) - 1 or (i < len(a) - 1 and ta[i + 1] <= tb[j + 1]):
                self.cara(a[i], a[i + 1], b[j])
                i += 1
            else:
                self.cara(a[i], b[j + 1], b[j])
                j += 1

    def cremallera_cerrada(self, a, b, centro, eje_a, eje_b):
        """Lo mismo entre dos lazos cerrados: se ordenan por ángulo y se cierran."""
        def ang(i):
            d = self.v[i] - centro
            return math.atan2(d.dot(eje_b), d.dot(eje_a)) % (2 * math.pi)

        def abierto(lazo):
            k = min(range(len(lazo)), key=lambda i: ang(lazo[i]))
            lazo = lazo[k:] + lazo[:k]
            t = [ang(i) for i in lazo]
            # Que el lazo crezca en ángulo: si no, va al revés.
            if len(t) > 2 and (t[1] - t[0]) % (2 * math.pi) > math.pi:
                lazo = [lazo[0]] + lazo[1:][::-1]
                t = [ang(i) for i in lazo]
            t = [(x - t[0]) % (2 * math.pi) for x in t]
            return lazo + [lazo[0]], t + [2 * math.pi]

        la, ta = abierto(a)
        lb, tb = abierto(b)
        self.cremallera(la, ta, lb, tb)


# ── Pesos ──────────────────────────────────────────────────────────────────

def carpa(valor, cadena):
    """Pesos a lo largo de una cadena de huesos: 1 en el medio, ½ y ½ en la junta.

    `cadena` es [(hueso, valor de su cabeza), ...], en orden y con el valor del
    final del último al final. Un vértice en la cabeza de un hueso queda mitad
    de ése y mitad del anterior.
    """
    # Antes de la primera cabeza, el primer hueso entero: sin esto caía en el
    # último tramo y el ruedo de la remera seguía al cuello.
    (_, a0), (_, a1) = cadena[0], cadena[1]
    if (valor - a0) * (a1 - a0) < 0:
        return {cadena[0][0]: 1.0}
    for i in range(len(cadena) - 1):
        (hueso, a), (_, b) = cadena[i], cadena[i + 1]
        if (valor - a) * (valor - b) <= 0 or i == len(cadena) - 2:
            s = max(0.0, min(1.0, (valor - a) / (b - a)))
            previo = cadena[i - 1][0] if i > 0 else None
            siguiente = cadena[i + 1][0] if i + 1 < len(cadena) - 1 else None
            if s < 0.5 and previo:
                return {previo: 0.5 - s, hueso: 0.5 + s}
            if s > 0.5 and siguiente:
                return {hueso: 1.5 - s, siguiente: s - 0.5}
            return {hueso: 1.0}
    return {cadena[0][0]: 1.0}


# ── El cuerpo ──────────────────────────────────────────────────────────────

def construir(arm, bvh):
    def B(n):
        return arm.matrix_world @ arm.data.bones[H + n].head_local

    def rayo(o, d, rmin, rmax, extra=0.004, afuera=False):
        """Cuánto hay del eje a la superficie del v3 en esa dirección.

        Meshy deja cáscaras adentro (los ojos, el pelo sobre el cráneo): desde
        el eje se choca primero con ésas. `afuera` tira el rayo desde lejos
        hacia el eje y se queda con la piel de afuera, que es la silueta.
        """
        d = d.normalized()
        if afuera:
            loc, _, _, dist = bvh.ray_cast(o + d * rmax, -d, rmax)
            return rmin if loc is None else max(rmin, rmax - dist + extra)
        loc, _, _, dist = bvh.ray_cast(o, d, rmax)
        if loc is None:
            return rmax
        return max(rmin, dist + extra)

    m = Malla()
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    FRENTE = -Y

    # ── Tronco: medio anillo de 12 lados, de adelante (0°) a atrás (180°) ──
    columnas = [0, 30, 60, 90, 120, 150, 180]
    columna = [B('Hips').y, B('Spine').y, B('Spine1').y, B('Spine2').y, B('Neck').y]
    alturas_col = [B('Hips').z, B('Spine').z, B('Spine1').z, B('Spine2').z, B('Neck').z]

    def y_columna(z):
        if z <= alturas_col[0]:
            return columna[0]
        for i in range(len(alturas_col) - 1):
            if alturas_col[i] <= z <= alturas_col[i + 1]:
                s = (z - alturas_col[i]) / (alturas_col[i + 1] - alturas_col[i])
                return columna[i] * (1 - s) + columna[i + 1] * s
        return columna[-1]

    tronco = [('Hips', B('Hips').z), ('Spine', B('Spine').z), ('Spine1', B('Spine1').z),
              ('Spine2', B('Spine2').z), ('Neck', B('Neck').z), ('Head', B('Head').z)]
    tronco = [(H + n, z) for n, z in tronco]

    def dir_tronco(th):
        r = math.radians(th)
        return Vector((math.sin(r), -math.cos(r), 0))

    def anillo_tronco(z, rmin, rmax, extra=0.004, pesos=None, escala=1.0):
        o = Vector((0, y_columna(z), z))
        ids = []
        for th in columnas:
            d = dir_tronco(th)
            p = o + d * rayo(o, d, rmin, rmax, extra, afuera=True) * escala
            if th in (0, 180):
                p.x = 0.0
            ids.append(m.vert(p, pesos or carpa(z, tronco)))
        return ids

    # El hueco del brazo: el primer anillo del brazo, apoyado en el costado.
    hombro = B('LeftArm')
    codo = B('LeftForeArm')
    muneca = B('LeftHand')

    def centro_brazo(x):
        if x <= codo.x:
            s = (x - hombro.x) / (codo.x - hombro.x)
            return hombro.lerp(codo, s)
        s = (x - codo.x) / (muneca.x - codo.x)
        return codo.lerp(muneca, s)

    def dir_brazo(th):
        r = math.radians(th)
        return Z * math.cos(r) + FRENTE * math.sin(r)

    lados6 = [0, 60, 120, 180, 240, 300]

    def anillo_brazo(x, rmin, rmax, extra=0.004, pesos=None, radio_de=None, sumar=0.0):
        o = centro_brazo(x)
        o.x = x
        oo = centro_brazo(radio_de) if radio_de else o
        if radio_de:
            oo.x = radio_de
        ids = []
        brazo = [(H + 'LeftArm', hombro.x), (H + 'LeftForeArm', codo.x), (H + 'LeftHand', muneca.x)]
        for th in lados6:
            d = dir_brazo(th)
            r = rayo(oo, d, rmin, rmax, extra) + sumar
            ids.append(m.vert(o + d * r, pesos or carpa(x, brazo + [('fin', muneca.x + 0.2)])))
        return ids

    # Pelvis abajo: de ahí salen las piernas. Entrepierna en el medio.
    z_entrepierna = B('LeftUpLeg').z - 0.10
    # La remera termina en la cadera: un anillo adentro y otro afuera, a la
    # misma altura, hacen el borde.
    z_remera = B('Hips').z - 0.01
    R = [
        anillo_tronco(B('LeftUpLeg').z - 0.06, 0.08, 0.25, 0.005,
                      pesos={H + 'Hips': 0.6, H + 'LeftUpLeg': 0.4}),           # 0 pelvis
        anillo_tronco(z_remera - 0.004, 0.08, 0.25, 0.002),                     # 1 el short, bajo la remera
        anillo_tronco(z_remera, 0.08, 0.25, 0.016),                             # 2 el borde de la remera
    ]
    R.append(anillo_tronco(B('Spine').z + 0.01, 0.08, 0.25, 0.006))             # 3 cintura
    R.append(anillo_tronco(B('Spine1').z, 0.08, 0.25, 0.006))                   # 4 panza
    R.append(anillo_tronco((B('Spine1').z + B('Spine2').z) / 2, 0.08, 0.25, 0.006))  # 5
    R.append(anillo_tronco(B('Spine2').z + 0.02, 0.08, 0.25, 0.006))            # 6 pecho
    z_axila = hombro.z - 0.075
    R.append(anillo_tronco(z_axila, 0.08, 0.22, 0.006))                         # 7 axila
    R.append(anillo_tronco(hombro.z + 0.035, 0.05, 0.22, 0.006,
                           pesos={H + 'Spine2': 0.6, H + 'LeftShoulder': 0.4})) # 8 hombro

    # El hueco: columnas 60-90-120 de la axila y del hombro.
    x_hueco = hombro.x - 0.01
    radio_hueco = anillo_brazo(hombro.x + 0.06, 0.035, 0.09, 0.006)  # para medir
    rh = [(m.v[i] - centro_brazo(hombro.x + 0.06)).length for i in radio_hueco]
    for i in radio_hueco:
        m.v[i] = Vector((9, 9, 9))  # se descarta abajo
    rh = sum(rh) / len(rh) * 1.12
    c = centro_brazo(x_hueco)
    c.x = x_hueco
    arriba = {60: 60, 90: 0, 120: 300}     # columna del tronco -> lado del hexágono
    abajo = {60: 120, 90: 180, 120: 240}
    for col, th in arriba.items():
        i = R[8][columnas.index(col)]
        m.v[i] = c + dir_brazo(th) * rh
        m.w[i] = {H + 'LeftShoulder': 0.6, H + 'LeftArm': 0.4}
    for col, th in abajo.items():
        i = R[7][columnas.index(col)]
        m.v[i] = c + dir_brazo(th) * rh
        m.w[i] = {H + 'Spine2': 0.5, H + 'LeftArm': 0.5}

    for k in range(len(R) - 1):
        for a in range(len(columnas) - 1):
            if k == 7 and columnas[a] in (60, 90):
                continue  # el hueco del brazo
            m.cara(R[k][a], R[k][a + 1], R[k + 1][a + 1], R[k + 1][a])

    # El trapecio: de lo alto del hombro a la base del cuello, siete columnas
    # como el tronco, así no queda una cremallera sobre el hombro.
    z_trapecio = B('Neck').z + 0.012
    o = Vector((0, y_columna(z_trapecio), z_trapecio))
    trapecio = []
    for th in columnas:
        d = dir_tronco(th)
        p = o + d * rayo(o, d, 0.035, 0.09, 0.006)
        if th in (0, 180):
            p.x = 0.0
        trapecio.append(m.vert(p, {H + 'Spine2': 0.4, H + 'Neck': 0.6}))
    for a in range(len(columnas) - 1):
        m.cara(R[8][a], R[8][a + 1], trapecio[a + 1], trapecio[a])
    R.append(trapecio)

    # ── Brazo ──
    brazo_ids = [None]
    x_manga = hombro.x + 0.10
    pasos = [
        (hombro.x + 0.045, dict(rmin=0.04, rmax=0.10, extra=0.006)),
        (x_manga, dict(rmin=0.04, rmax=0.10, extra=0.012)),                       # borde de la manga
        (x_manga, dict(rmin=0.025, rmax=0.07, extra=0.003, radio_de=x_manga + 0.03)),
        (hombro.x + 0.18, dict(rmin=0.025, rmax=0.07, extra=0.003)),
        (codo.x - 0.045, dict(rmin=0.022, rmax=0.06, extra=0.003)),
        (codo.x, dict(rmin=0.022, rmax=0.06, extra=0.003)),
        (codo.x + 0.045, dict(rmin=0.022, rmax=0.06, extra=0.003)),
        ((codo.x + muneca.x) / 2, dict(rmin=0.02, rmax=0.055, extra=0.003)),
        (muneca.x - 0.02, dict(rmin=0.016, rmax=0.045, extra=0.002)),
    ]
    if PUESTO['manga'] == 'ninguna':
        # Musculosa: el brazo es piel desde el hombro, sin el escalón de la manga.
        pasos = [(hombro.x + 0.045, dict(rmin=0.04, rmax=0.10, extra=0.004)),
                 (x_manga, dict(rmin=0.03, rmax=0.08, extra=0.003))] + pasos[3:]
    if PUESTO['manga'] == 'larga':
        # Tela hasta la muñeca: sin el escalón de la manga y con lugar para la tela.
        pasos = [(hombro.x + 0.045, dict(rmin=0.04, rmax=0.11, extra=0.006)),
                 (x_manga, dict(rmin=0.035, rmax=0.11, extra=0.006))]
        pasos += [(x, dict(rmin=0.03, rmax=0.10, extra=0.005)) for x in
                  (hombro.x + 0.18, codo.x - 0.045, codo.x, codo.x + 0.045, (codo.x + muneca.x) / 2)]
        pasos.append((muneca.x - 0.02, dict(rmin=0.02, rmax=0.07, extra=0.004)))
    for x, kw in pasos:
        brazo_ids.append(anillo_brazo(x, **kw))
    # El hueco se recorre en el mismo orden que el hexágono: 0, 60, 120, 180, 240, 300.
    hueco_hex = [R[8][3], R[8][2], R[7][2], R[7][3], R[7][4], R[8][4]]
    brazo_ids[0] = hueco_hex
    for a, b in zip(brazo_ids, brazo_ids[1:]):
        m.puente(a, b)
    m.costura_lazo(hueco_hex)
    # Costura del brazo por abajo (lado 180).
    for a, b in zip(brazo_ids, brazo_ids[1:]):
        m.costura(a[3], b[3])

    # ── Mano ──
    construir_mano(m, B, brazo_ids[-1], centro_brazo, dir_brazo)

    # ── Pierna ──
    construir_pierna(m, B, bvh, R[0], columnas, z_entrepierna, y_columna, rayo)

    # ── Cuello y cabeza ──
    construir_cabeza(m, B, bvh, R[-1], columnas, rayo)

    return m


def construir_mano(m, B, muneca_ids, centro_brazo, dir_brazo):
    """La palma es una caja de 10 de contorno; los dedos, prismas de 4 lados.

    Hueso por hueso: los anillos de cada dedo caen en sus articulaciones.
    """
    lado = 'Left'
    dedos = ['Index', 'Middle', 'Ring', 'Pinky']
    mano = B(f'{lado}Hand')
    base = [B(f'{lado}Hand{d}1') for d in dedos]
    # Bordes entre dedo y dedo, de índice a meñique (en y).
    ys = [b.y for b in base]
    bordes = [ys[0] - 0.011] + [(ys[i] + ys[i + 1]) / 2 for i in range(3)] + [ys[3] + 0.010]
    xs_n = [base[0].x] + [(base[i].x + base[i + 1].x) / 2 for i in range(3)] + [base[3].x]
    zs_n = [base[0].z] + [(base[i].z + base[i + 1].z) / 2 for i in range(3)] + [base[3].z]
    ARR, ABA = 0.011, 0.012

    def pesos_nudillo(k):
        p = {f'{H}{lado}Hand': 0.6}
        vecinos = [i for i in (k - 1, k) if 0 <= i < 4]
        for i in vecinos:
            p[f'{H}{lado}Hand{dedos[i]}1'] = 0.4 / len(vecinos)
        return p

    def contorno(x_de, angosto, pesos, extra_arr=0.0):
        """Arriba de índice a meñique, abajo de vuelta: 10 vértices."""
        cy = sum(bordes) / len(bordes)
        arr, aba = [], []
        for k in range(5):
            y = cy + (bordes[k] - cy) * angosto
            x = x_de(k)
            z = zs_n[k] if angosto == 1 else mano.z + (zs_n[k] - mano.z) * 0.5
            canto = 0.004 if k in (0, 4) else 0.0
            arr.append(m.vert((x, y, z + ARR + extra_arr - canto), pesos(k)))
            aba.append(m.vert((x, y, z - ABA + canto), pesos(k)))
        return arr, aba

    mano_p = {f'{H}{lado}Hand': 1.0}
    pb_arr, pb_aba = contorno(lambda k: mano.x + 0.012, 0.78, lambda k: mano_p, 0.002)
    pm_arr, pm_aba = contorno(lambda k: (mano.x + 0.012 + xs_n[k]) / 2 - 0.004, 0.93, lambda k: mano_p, 0.001)
    kn_arr, kn_aba = contorno(lambda k: xs_n[k] - 0.004, 1.0, pesos_nudillo)

    def lazo(arr, aba):
        return arr + aba[::-1]

    pb, pm, kn = lazo(pb_arr, pb_aba), lazo(pm_arr, pm_aba), lazo(kn_arr, kn_aba)
    eje_a, eje_b = Vector((0, 0, 1)), Vector((0, -1, 0))
    c = centro_brazo(mano.x)
    c.x = mano.x
    m.cremallera_cerrada(muneca_ids, pb, c, eje_a, eje_b)
    m.costura_lazo(pb)

    # Palma: de la base al medio dejando el hueco del pulgar (lado del índice,
    # entre la base y el medio); del medio a los nudillos, entera.
    n = len(pb)
    for i in range(n):
        j = (i + 1) % n
        # El costado del índice es la arista entre arr[0] (i=0) y aba[0] (i=n-1).
        if i == n - 1:
            continue
        m.cara(pb[i], pb[j], pm[j], pm[i])
    m.puente(pm, kn)
    m.costura_lazo(kn)
    # Para desplegarla: la palma se abre por el canto del meñique, y entre dedo
    # y dedo se corta para que cada uno sea su propia isla.
    m.costura(pb_aba[4], pm_aba[4])
    m.costura(pm_aba[4], kn_aba[4])
    for k in range(1, 4):
        m.costura(kn_arr[k], kn_aba[k])

    # Pulgar: del hueco (pb_arr0, pm_arr0, pm_aba0, pb_aba0).
    hueco = [pb_arr[0], pm_arr[0], pm_aba[0], pb_aba[0]]
    t2, t3, t4 = (B(f'{lado}HandThumb{i}') for i in (2, 3, 4))
    previo = hueco
    pul = [(t2, 0.0095, 0.0085, {f'{H}{lado}HandThumb1': 0.5, f'{H}{lado}HandThumb2': 0.5}),
           (t3, 0.0085, 0.0075, {f'{H}{lado}HandThumb2': 0.5, f'{H}{lado}HandThumb3': 0.5}),
           (t4 - (t4 - t3).normalized() * 0.004, 0.0065, 0.006, {f'{H}{lado}HandThumb3': 1.0})]
    for k, (cen, ancho, alto, pesos) in enumerate(pul):
        sig = pul[k + 1][0] if k + 1 < len(pul) else t4
        t = (sig - cen).normalized() if k + 1 < len(pul) else (t4 - t3).normalized()
        U = (Vector((0, 0, 1)) - t * t.z).normalized()
        P = Vector((-1, 0, 0))
        P = (P - t * P.dot(t) - U * P.dot(U)).normalized()
        anillo = [m.vert(cen + U * alto + P * ancho, pesos), m.vert(cen + U * alto - P * ancho, pesos),
                  m.vert(cen - U * alto - P * ancho, pesos), m.vert(cen - U * alto + P * ancho, pesos)]
        m.puente(previo, anillo)
        m.costura(previo[2], anillo[2])
        previo = anillo
    m.cara(*previo)
    m.costura_lazo(hueco)

    # Dedos: del cuadrado de su nudillo a la punta.
    medidas = {'Index': (0.0085, 0.0078), 'Middle': (0.0088, 0.008), 'Ring': (0.0083, 0.0076), 'Pinky': (0.0072, 0.0068)}
    for k, d in enumerate(dedos):
        previo = [kn_arr[k], kn_arr[k + 1], kn_aba[k + 1], kn_aba[k]]
        j2, j3, j4 = (B(f'{lado}Hand{d}{i}') for i in (2, 3, 4))
        ancho, alto = medidas[d]
        anillos = [(j2, 1.0, {f'{H}{lado}Hand{d}1': 0.5, f'{H}{lado}Hand{d}2': 0.5}),
                   (j3, 0.88, {f'{H}{lado}Hand{d}2': 0.5, f'{H}{lado}Hand{d}3': 0.5}),
                   (j4 - (j4 - j3).normalized() * 0.003, 0.72, {f'{H}{lado}Hand{d}3': 1.0})]
        for cen, f, pesos in anillos:
            # La sección: ancho en y, alto en z (la palma mira abajo en pose T).
            a, h = ancho * f, alto * f
            anillo = [m.vert((cen.x, cen.y - a, cen.z + h), pesos), m.vert((cen.x, cen.y + a, cen.z + h), pesos),
                      m.vert((cen.x, cen.y + a, cen.z - h), pesos), m.vert((cen.x, cen.y - a, cen.z - h), pesos)]
            m.puente(previo, anillo)
            m.costura(previo[3], anillo[3])
            previo = anillo
        # La yema: un poco más adelante y achicada, cerrada con un quad.
        punta = (j4 - j3).normalized() * 0.004
        for i in previo:
            m.v[i] = m.v[i] + punta
        m.cara(*previo)


def construir_pierna(m, B, bvh, pelvis, columnas, z_entrepierna, y_columna, rayo):
    """Ocho lados, de la ingle al tobillo, y el pie abajo: su color lo decide la textura."""
    cadera, rodilla, tobillo = B('LeftUpLeg'), B('LeftLeg'), B('LeftFoot')
    cadena = [(H + 'Hips', cadera.z + 0.06), (H + 'LeftUpLeg', cadera.z), (H + 'LeftLeg', rodilla.z),
              (H + 'LeftFoot', tobillo.z), ('fin', tobillo.z - 0.2)]
    cadena = [(h, -z) for h, z in cadena]  # que crezca hacia abajo

    def centro(z):
        if z >= rodilla.z:
            return cadera.lerp(rodilla, (cadera.z - z) / (cadera.z - rodilla.z))
        return rodilla.lerp(tobillo, (rodilla.z - z) / (rodilla.z - tobillo.z))

    lados = [0, 45, 90, 135, 180, 225, 270, 315]

    def d(th):
        r = math.radians(th)
        return Vector((math.sin(r), -math.cos(r), 0))

    def anillo(z, rmin, rmax, extra=0.004, radio_de=None, sumar=0.0, achicar_adentro=1.0):
        o = centro(z)
        oo = centro(radio_de) if radio_de else o
        ids = []
        for th in lados:
            r = rayo(oo, d(th), rmin, rmax, extra) + sumar
            if th in (225, 270, 315):
                r *= achicar_adentro
            ids.append(m.vert(o + d(th) * r, carpa(-z, cadena)))
        return ids

    entrepierna = m.vert((0, y_columna(z_entrepierna), z_entrepierna), {H + 'Hips': 0.5, H + 'LeftUpLeg': 0.5})
    p = pelvis
    # El primer anillo va en el orden de `lados`: frente, frente-afuera, afuera,
    # atrás-afuera, atrás, atrás-adentro, adentro, frente-adentro.
    arriba = [p[1], p[2], p[3], p[4], p[5], p[6], entrepierna, p[0]]
    z_short = rodilla.z + 0.11
    anillos = [
        arriba,
        anillo(cadera.z - 0.12, 0.05, 0.14, 0.006, achicar_adentro=0.85),
        anillo(z_short, 0.05, 0.14, 0.012),                                    # borde del short
        anillo(z_short, 0.035, 0.10, 0.003, radio_de=z_short - 0.05),          # adentro del short
        anillo(rodilla.z + 0.045, 0.035, 0.09, 0.003),
        anillo(rodilla.z, 0.035, 0.09, 0.003),
        anillo(rodilla.z - 0.045, 0.035, 0.09, 0.003),
        anillo((rodilla.z + tobillo.z) / 2 + 0.06, 0.03, 0.09, 0.003),         # pantorrilla
        anillo(tobillo.z + 0.07, 0.025, 0.07, 0.003),                          # tobillo
    ]
    if PUESTO['pierna'] == 'largo':
        # Pantalón hasta el tobillo: sin el borde del short, y ancho si es ancho.
        anillos = [arriba, anillo(cadera.z - 0.12, 0.05, 0.16, 0.006, achicar_adentro=0.85)]
        anillos += [anillo(z, 0.04, 0.15, 0.005) for z in
                    (z_short, rodilla.z + 0.045, rodilla.z, rodilla.z - 0.045, (rodilla.z + tobillo.z) / 2 + 0.06)]
        anillos.append(anillo(tobillo.z + 0.07, 0.035, 0.12, 0.004))
    for a, b in zip(anillos, anillos[1:]):
        m.puente(a, b)
    m.costura_lazo(arriba)
    for a, b in zip(anillos, anillos[1:]):
        m.costura(a[6], b[6])
    construir_zapatilla(m, B, anillos[-1])


def construir_zapatilla(m, B, tobillo_ids):
    """Una zapatilla baja: el cuello, la capellada y la suela, cada uno su anillo."""
    pie, punta = B('LeftFoot'), B('LeftToe_End')
    cx = (pie.x + punta.x) / 2
    talon_y = pie.y + 0.055
    punta_y = punta.y - 0.018
    largo = talon_y - punta_y
    # La huella, en el orden de los lados de la pierna (frente, frente-afuera, ...).
    huella = [(0.0, 0.0), (0.042, 0.14), (0.047, 0.50), (0.037, 0.86), (0.0, 1.0),
              (-0.034, 0.86), (-0.040, 0.50), (-0.036, 0.14)]

    def anillo(z_frente, z_atras, escala, encoger_frente, pesos_frente, pesos_atras):
        ids = []
        for k, (dx, t) in enumerate(huella):
            t = t if not encoger_frente else encoger_frente + (1 - encoger_frente) * t
            y = punta_y + largo * t
            z = z_frente + (z_atras - z_frente) * min(1.0, t * 1.4)
            pesos = pesos_frente if t < 0.45 else pesos_atras
            ids.append(m.vert((cx + dx * escala, y, z), pesos))
        return ids

    PIE = {H + 'LeftFoot': 1.0}
    DEDOS = {H + 'LeftToeBase': 0.6, H + 'LeftFoot': 0.4}
    cuello = anillo(0.085, 0.115, 0.85, 0.42, PIE, {H + 'LeftFoot': 0.7, H + 'LeftLeg': 0.3})
    capellada = anillo(0.055, 0.075, 1.0, 0.0, DEDOS, PIE)
    suela_arriba = anillo(0.024, 0.026, 1.06, 0.0, DEDOS, PIE)
    suela = anillo(0.0, 0.0, 1.04, 0.0, DEDOS, PIE)
    for a, b in zip([tobillo_ids, cuello, capellada, suela_arriba], [cuello, capellada, suela_arriba, suela]):
        m.puente(a, b)
    # La planta: un abanico de quads de la punta al talón.
    s = suela
    m.cara(s[0], s[1], s[7])
    m.cara(s[1], s[2], s[6], s[7])
    m.cara(s[2], s[3], s[5], s[6])
    m.cara(s[3], s[4], s[5])
    m.costura_lazo(tobillo_ids)
    m.costura_lazo(suela_arriba)
    m.costura(tobillo_ids[6], cuello[6])
    m.costura(cuello[6], capellada[6])
    m.costura(capellada[6], suela_arriba[6])


def construir_cabeza(m, B, bvh, hombro_ids, columnas, rayo):
    """Cuello y cabeza de 12 lados. La cara la da la textura, no la malla."""
    cuello_b, cabeza_b, tope = B('Neck'), B('Head'), B('HeadTop_End')

    def eje(z):
        s = (z - cabeza_b.z) / (tope.z - cabeza_b.z)
        return Vector((0, cabeza_b.y + (tope.y - cabeza_b.y) * s, z))

    def d(th):
        r = math.radians(th)
        return Vector((math.sin(r), -math.cos(r), 0))

    def medio(z_frente, z_atras, cols, origen, rmin, rmax, extra, pesos, afuera=True):
        """Medio anillo, inclinado si las dos alturas difieren (el contorno de la mandíbula)."""
        ids = []
        for th in cols:
            z = z_frente + (z_atras - z_frente) * (1 - math.cos(math.radians(th))) / 2
            o = origen(z)
            p = o + d(th) * rayo(o, d(th), rmin, rmax, extra, afuera=afuera)
            p.z = z
            if th in (0, 180):
                p.x = 0.0
            ids.append(m.vert(p, pesos))
        return ids

    def eje_cuello(z):
        s = (z - cuello_b.z) / (cabeza_b.z - cuello_b.z)
        return Vector((0, cuello_b.y + (cabeza_b.y - cuello_b.y) * s, z))

    c12 = [0, 30, 60, 90, 120, 150, 180]
    CABEZA = {H + 'Head': 1.0}
    # El cuello: la base, y arriba un anillo que por delante pasa bajo el mentón
    # y por detrás llega a la nuca.
    cuello = [
        medio(cabeza_b.z - 0.028, cabeza_b.z + 0.03, c12, eje_cuello, 0.03, 0.075, 0.003,
              {H + 'Neck': 0.5, H + 'Head': 0.5}, afuera=False),
    ]
    m.puente(hombro_ids, cuello[0], cerrado=False)

    # La cabeza: la mandíbula inclinada, y de la boca para arriba anillos
    # parejos, más juntos donde está la cara.
    h = cabeza_b.z
    # Lo más alto del pelo, buscado con rayos de arriba: el eje de la cabeza no pasa por ahí.
    tope_z, tope_y = max(((loc.z, y) for y in [i * 0.01 for i in range(-10, 12)]
                          for loc, *_ in [bvh.ray_cast(Vector((0, y, 2.3)), Vector((0, 0, -1)), 1.0)] if loc),
                         default=(tope.z, tope.y))
    alturas = [(h - 0.006, h + 0.055), (h + 0.034, h + 0.075), (h + 0.062, h + 0.085), (h + 0.086, h + 0.092),
               (h + 0.104, h + 0.104), (h + 0.127, h + 0.127), (h + 0.15, h + 0.15), (h + 0.18, h + 0.18),
               (tope_z - 0.045, tope_z - 0.045), (tope_z - 0.018, tope_z - 0.018)]
    anillos = [medio(zf, za, c12, eje, 0.04, 0.2, 0.003, CABEZA) for zf, za in alturas]
    m.puente(cuello[0], anillos[0], cerrado=False)
    for a, b in zip(anillos, anillos[1:]):
        m.puente(a, b, cerrado=False)
    polo = m.vert((0, tope_y, tope_z + 0.003), CABEZA)
    ult = anillos[-1]
    for a in range(len(ult) - 1):
        m.cara(ult[a], ult[a + 1], polo)
    m.costura_lazo(cuello[0], cerrado=False)


def construir_pelo(B, bvh):
    """Los mechones: lo que hace que la cabeza no sea un huevo.

    La forma grande del pelo ya está en la cabeza (los anillos se apoyan sobre
    el pelo del v3). Esto agrega lo que la recorta: el flequillo que cae sobre
    la frente, las puntas que se abren arriba de las orejas, la nuca y el
    remolino de arriba. Cada mechón es un prisma de tres lados que nace
    hundido en la cabeza, cae pegado a ella y termina en un canto: once triángulos.
    Va sin espejo, a propósito: un pelo simétrico se ve de muñeco.
    """
    cabeza, tope = B('Head'), B('HeadTop_End')
    m = Malla()
    CABEZA = {H + 'Head': 1.0}

    def eje(z):
        s = (z - cabeza.z) / (tope.z - cabeza.z)
        return Vector((0, cabeza.y + (tope.y - cabeza.y) * s, z))

    def mechon(th, z, crecer, largo, ancho, rulo=0.0, grosor=0.3):
        r = math.radians(th)
        d = Vector((math.sin(r), -math.cos(r), 0))
        o = eje(z)
        loc, normal, _, _ = bvh.ray_cast(o + d * 0.25, -d, 0.25)
        if loc is None:
            return
        n = normal if normal.dot(d) > 0 else -normal
        # Cae pegado a la cabeza: la dirección se proyecta sobre la superficie.
        g = Vector(crecer).normalized()
        g = (g - n * g.dot(n)).normalized()
        t = g.cross(n).normalized()
        b = loc - n * 0.005 - g * 0.008
        base = [b + t * ancho, b - t * ancho, b + n * ancho * grosor * 2]
        mc = loc + g * largo * 0.5 + n * (0.005 + rulo * 0.4)
        medio = [mc + t * ancho * 0.85, mc - t * ancho * 0.85, mc + n * ancho * grosor * 1.6]
        # La punta es un canto, no una púa: un mechón ondulado termina romo.
        pc = loc + g * largo + n * (0.003 + rulo)
        punta = [pc + t * ancho * 0.3, pc - t * ancho * 0.3]
        ib = [m.vert(p, CABEZA) for p in base]
        im = [m.vert(p, CABEZA) for p in medio]
        ip = [m.vert(p, CABEZA) for p in punta]
        m.puente(ib, im)
        m.cara(im[0], ip[0], ip[1], im[1])
        m.cara(im[1], ip[1], im[2])
        m.cara(im[2], ip[0], im[0])
        m.cara(im[2], ip[1], ip[0])
        m.costura_lazo(ib)
        m.costura(ib[0], im[0])
        m.costura(im[0], ip[0])

    for th, dz, crecer, largo, ancho, rulo, grosor in PUESTO['pelo']:
        mechon(th, cabeza.z + dz, crecer, largo, ancho, rulo=rulo, grosor=grosor)
    return m


# ── A Blender ──────────────────────────────────────────────────────────────

def construir_estampados(m):
    """Lo que no es simétrico y va sobre la ropa: el número de la camiseta.

    El cuerpo es medio cuerpo espejado, así que un "23" en su textura saldría
    "Ɛ3". Va en un parche aparte, sin espejo: una grilla de 6 × 4 apoyada sobre
    el pecho o la espalda, 7 mm afuera, con los pesos del vértice más cercano.
    Lo que dibuja cada parche lo decide `textura-ps1.py` (`ps1_ropa.py`).
    """
    bvh = BVHTree.FromPolygons(m.v, m.f)
    kd = KDTree(len(m.v))
    for i, v in enumerate(m.v):
        kd.insert(v, i)
    kd.balance()
    e = Malla()
    for est in PUESTO.get('estampados', []):
        sig = -1 if est['lado'] == 'frente' else 1   # de qué lado se mira, en y
        filas = []
        for k in range(5):
            z = est['z'][0] + (est['z'][1] - est['z'][0]) * k / 4
            fila = []
            for j in range(7):
                x = est['ancho'] * (j / 6 - 0.5)
                # El medio cuerpo está en +x: del otro lado se mira el espejo.
                o = Vector((abs(x), sig * 0.6, z))
                loc, nor, _, _ = bvh.ray_cast(o, Vector((0, -sig, 0)), 1.0)
                if loc is None:
                    raise RuntimeError(f'el estampado {est["lado"]} no encontró el cuerpo en x={x:.2f} z={z:.2f}')
                n = nor if nor.y * sig > 0 else -nor
                p = loc + n * 0.007
                p.x = x
                _, i, _ = kd.find(loc)
                pesos = m.w[i]
                if x < 0:
                    # Del otro lado sigue al hueso de ese lado, como el cuerpo al espejarse.
                    pesos = {n.replace('Left', 'Right'): w for n, w in pesos.items()}
                fila.append(e.vert(p, pesos))
            filas.append(fila)
        for a, b in zip(filas, filas[1:]):
            e.puente(a, b, cerrado=False)  # las normales las endereza recalc_face_normals
    return e


def ordenar(arm, ref, cuerpo, pelo, *otros):
    """Dos colecciones: la persona, y el v3 escondido para comparar."""
    esc = bpy.context.scene
    persona = bpy.data.collections.new(QUIEN.capitalize())
    referencia = bpy.data.collections.new('Referencia v3')
    esc.collection.children.link(persona)
    esc.collection.children.link(referencia)
    for o, col in [(arm, persona), (cuerpo, persona), (pelo, persona), (ref, referencia)] + [(o, persona) for o in otros]:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
    ref.hide_render = True
    ref.hide_set(True)
    arm.show_in_front = True
    arm.data.display_type = 'STICK'
    arm.data.pose_position = 'POSE'

def a_objeto(m, nombre, arm, ref):
    usados = sorted({i for f in m.f for i in f})
    nuevo = {v: k for k, v in enumerate(usados)}
    malla = bpy.data.meshes.new(nombre)
    bm = bmesh.new()
    vs = [bm.verts.new(m.v[i]) for i in usados]
    bm.verts.ensure_lookup_table()
    for f in m.f:
        try:
            bm.faces.new([vs[nuevo[i]] for i in f])
        except ValueError:
            pass
    bm.verts.index_update()
    bm.edges.ensure_lookup_table()
    for e in bm.edges:
        a, b = (usados[v.index] for v in e.verts)
        if (min(a, b), max(a, b)) in m.costuras:
            e.seam = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(malla)
    bm.free()

    obj = bpy.data.objects.new(nombre, malla)
    bpy.context.scene.collection.objects.link(obj)
    # Igual que el v3 con su esqueleto: la malla en el espacio del rig.
    obj.parent = arm
    obj.matrix_parent_inverse = ref.matrix_parent_inverse.copy()
    obj.matrix_basis = ref.matrix_basis.copy()
    inv = obj.matrix_world.inverted()
    for v in malla.vertices:
        v.co = inv @ v.co

    for k, i in enumerate(usados):
        for hueso, peso in m.w[i].items():
            if hueso == 'fin' or peso <= 0:
                continue
            g = obj.vertex_groups.get(hueso) or obj.vertex_groups.new(name=hueso)
            g.add([k], peso, 'ADD')
    return obj


#: Cuánto más textura que el promedio se lleva cada parte. La cara es lo que
#: se mira y sale de la foto: como en basement, se lleva casi un tercio del atlas.
DENSIDAD = {'cabeza': 7.0, 'mano': 0.7, 'zapatilla': 0.5, 'pelo': 1.6, 'estampado': 2.5}


def parte_de(obj, cara):
    if obj.name.endswith('_pelo'):
        return 'pelo'
    if obj.name.endswith('_estampado'):
        return 'estampado'
    nombres = {g.index: g.name for g in obj.vertex_groups}
    pesos = {}
    for vi in cara.vertices:
        for g in obj.data.vertices[vi].groups:
            n = nombres[g.group]
            pesos[n] = pesos.get(n, 0) + g.weight
    hueso = max(pesos, key=pesos.get) if pesos else ''
    if hueso.endswith('Head'):
        return 'cabeza'
    if 'Hand' in hueso:
        return 'mano'
    if hueso.endswith(('Foot', 'ToeBase')):
        return 'zapatilla'
    return 'cuerpo'


def desplegar(objs):
    """UV de las dos mallas en un mismo atlas, por las costuras que dejó el modelado.

    Se despliega medio cuerpo: el espejo pone la otra mitad sobre la misma
    textura, como en la consola. Cada isla se agranda o achica según su parte
    (`DENSIDAD`) antes de acomodarlas.
    """
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')

    for o in objs:
        me = o.data
        uv = me.uv_layers.active.data
        # Islas: caras unidas por aristas que no son costura.
        costura = {e.key for e in me.edges if e.use_seam}
        padre = list(range(len(me.polygons)))

        def raiz(i):
            while padre[i] != i:
                padre[i] = padre[padre[i]]
                i = padre[i]
            return i

        dueño = {}
        for p in me.polygons:
            for k in p.edge_keys:
                if k in costura:
                    continue
                if k in dueño:
                    padre[raiz(p.index)] = raiz(dueño[k])
                else:
                    dueño[k] = p.index
        islas = {}
        for p in me.polygons:
            islas.setdefault(raiz(p.index), []).append(p)
        for caras in islas.values():
            partes = [parte_de(o, c) for c in caras]
            parte = max(set(partes), key=partes.count)
            f = DENSIDAD.get(parte, 1.0) ** 0.5
            lazos = [li for c in caras for li in c.loop_indices]
            cu = sum(uv[li].uv.x for li in lazos) / len(lazos)
            cv = sum(uv[li].uv.y for li in lazos) / len(lazos)
            for li in lazos:
                u = uv[li].uv
                uv[li].uv = ((u.x - cu) * f + cu, (u.y - cv) * f + cv)

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    # Cada isla parada con el alto del cuerpo hacia arriba, y al acomodar sólo
    # giros de 90°: una ceja o una boca a 20° se pintan en escalones.
    bpy.ops.uv.align_rotation(method='GEOMETRY', axis='Z')
    ancho, alto = PUESTO['textura']
    if ancho == alto:
        bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', margin_method='FRACTION', margin=0.006)
    else:
        # Una textura apaisada: las islas se estiran en v antes de acomodarlas,
        # así el téxel queda cuadrado. Sin giros de 90°, que deshacen el estiramiento.
        bpy.ops.object.mode_set(mode='OBJECT')
        for o in objs:
            for d in o.data.uv_layers.active.data:
                d.uv.y *= ancho / alto
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.pack_islands(rotate=False, margin_method='FRACTION', margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')


def material(objs):
    """Un material, una textura: la consola no tenía más, y es una llamada de dibujo."""

    img = bpy.data.images.get(f'{QUIEN}-textura') or bpy.data.images.new(f'{QUIEN}-textura', *PUESTO['textura'])
    mat = bpy.data.materials.new(f'{QUIEN}_ps1')
    mat.use_nodes = True
    nodos = mat.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1.0
    tex = nodos.new('ShaderNodeTexImage')
    tex.image = img
    # Filtrada, como en basement: la cara es una foto. ?ps1 la pixela en el sitio.
    tex.interpolation = 'Linear'
    tex.location = (-400, 200)
    mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(mat)
    return img


def espejar(cuerpo):
    """Aplica el espejo y le da a la mitad derecha los huesos de su lado.

    Se aplica en lugar de dejarlo vivo porque Blender da vuelta los grupos sólo
    si el lado está al principio o al final del nombre (`Hand.L`), y los de
    Mixamo lo llevan en el medio (`mixamorig:LeftHand`): la mitad derecha
    seguía a los huesos izquierdos. Para seguir modelando en espejo, la malla
    queda con la simetría en X de edición prendida. Las UV de las dos mitades
    caen en el mismo lugar: medio cuerpo de textura, como en la consola.
    """
    espejo = cuerpo.modifiers.new('Espejo', 'MIRROR')
    espejo.use_clip = True
    espejo.use_mirror_merge = True
    espejo.merge_threshold = 0.0005
    bpy.ops.object.select_all(action='DESELECT')
    cuerpo.select_set(True)
    bpy.context.view_layer.objects.active = cuerpo
    bpy.ops.object.modifier_apply(modifier=espejo.name)
    grupos = cuerpo.vertex_groups
    gemelo = {}
    for g in list(grupos):
        if 'Left' in g.name:
            otro = g.name.replace('Left', 'Right')
            gemelo[g.index] = (grupos.get(otro) or grupos.new(name=otro)).index
    mw = cuerpo.matrix_world
    for v in cuerpo.data.vertices:
        x = (mw @ v.co).x
        if x > 1e-5:
            continue
        # En el medio, mitad de cada lado: si no, el esternón sigue al hombro izquierdo.
        parte = 0.5 if x > -1e-5 else 1.0
        for gi, peso in [(g.group, g.weight) for g in v.groups if g.group in gemelo]:
            grupos[gi].add([v.index], peso * (1 - parte), 'REPLACE')
            if parte == 1.0:
                grupos[gi].remove([v.index])
            grupos[gemelo[gi]].add([v.index], peso * parte, 'ADD')
    cuerpo.data.use_mirror_x = True


def main():
    arm, ref = importar()
    bvh = arbol(ref)
    m = construir(arm, bvh)
    cuerpo = a_objeto(m, f'{QUIEN}_cuerpo', arm, ref)
    pelo = a_objeto(construir_pelo(lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local, bvh),
                    f'{QUIEN}_pelo', arm, ref)
    pelo.modifiers.new('Esqueleto', 'ARMATURE').object = arm
    sueltos = [pelo]
    if PUESTO.get('estampados'):
        est = a_objeto(construir_estampados(m), f'{QUIEN}_estampado', arm, ref)
        est.modifiers.new('Esqueleto', 'ARMATURE').object = arm
        sueltos.append(est)
    for o in [cuerpo] + sueltos:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.shade_smooth()
    desplegar([cuerpo] + sueltos)
    material([cuerpo] + sueltos)
    espejar(cuerpo)
    defo = cuerpo.modifiers.new('Esqueleto', 'ARMATURE')
    defo.object = arm
    ordenar(arm, ref, cuerpo, *sueltos)
    tris = sum(len(p.vertices) - 2 for o in [cuerpo] + sueltos for p in o.data.polygons)
    print(f'[ps1] {QUIEN}: {sum(len(o.data.vertices) for o in [cuerpo] + sueltos)} vértices, {tris} triángulos')
    os.makedirs(os.path.dirname(SALIDA), exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0  # sin .blend1 al lado
    bpy.ops.wm.save_as_mainfile(filepath=SALIDA)
    print('[ps1] guardado', SALIDA)


main()
