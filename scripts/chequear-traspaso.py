"""
Avisa si algún personaje atraviesa un mueble, a sí mismo o al de al lado, en
cualquier cuadro de su pose, y si un mueble de un puesto se mete en una pared.

Abre un .blend con gente y muebles y prueba **cada personaje en cada puesto**,
porque en el sitio quién va a cada uno se sortea:

    blender blender/salida/cuarto/cuarto.blend --background --python scripts/chequear-traspaso.py

Son cuatro pruebas: contra los muebles (`chequear`), cada cuerpo contra sí mismo
y contra lo que lleva en la mano (`chequear_cuerpos`), que desde un puesto no
se llegue al otro (`chequear_vecinos`) y los muebles de cada puesto contra las
paredes (`chequear_paredes`): las otras tres no miran paredes.

Qué es cada cosa en el .blend:

- **personaje**: una armadura con una malla hija que tiene modificador Armature.
- **puesto**: un Empty que se llama `puesto_<algo>`. Para probarlos todos, el
  personaje se cuelga de cada uno sin tocar su transformación local.
- **obstáculo**: toda otra malla visible. Con la propiedad `ot_sin_choque` no
  cuenta (vidrios, pantallas, carteles). Con `ot_tolerancia`, en metros, se le
  permite hundirse eso: un almohadón cede, una tapa de madera no.

Una malla está "adentro" si su punto más cercano en el mueble tiene la normal
mirando hacia afuera del vértice. Vale para mallas cerradas, que es como hay que
modelar los muebles de todos modos.
"""

import json

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Quaternion, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

#: Lo que se le perdona a cualquier mueble sin `ot_tolerancia`: el error de
#: redondeo de la deformación, no un traspaso que se vea.
TOLERANCIA = 0.004


def personajes():
    """(armadura, malla) de cada personaje de la escena."""
    pares = []
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.parent or o.parent.type != 'ARMATURE':
            continue
        if any(m.type == 'ARMATURE' for m in o.modifiers):
            pares.append((o.parent, o))
    return pares


def curvas(accion):
    for capa in accion.layers:
        for tira in capa.strips:
            for bolsa in tira.channelbags:
                yield from bolsa.fcurves


def poner_accion(armadura, accion):
    """
    Le pone la acción a la armadura. Las poses no le corren el lugar a todos los
    huesos (`pistaDePose`): el que ésta no mueve vuelve al suyo, o se queda
    donde lo dejó la acción anterior.
    """
    ad = armadura.animation_data_create()
    ad.action = accion
    if len(accion.slots):
        ad.action_slot = accion.slots[0]
    movidos = {fc.data_path.split('"')[1] for fc in curvas(accion) if fc.data_path.endswith('.location')}
    for h in armadura.pose.bones:
        if h.name not in movidos:
            h.location = (0, 0, 0)


def usar_pose(armadura, pose):
    """Le pone a la armadura la acción de `pose`, si la tiene (ver `ot_acciones`)."""
    nombre = dict(armadura.get('ot_acciones', {})).get(pose)
    accion = bpy.data.actions.get(nombre) if nombre else None
    if not accion:
        return False
    poner_accion(armadura, accion)
    return True


def puestos():
    return sorted((o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith('puesto_')), key=lambda o: o.name)


def parte_del_cuerpo(grupo):
    g = grupo.split(':')[-1]
    lado = ' izq' if g.startswith('Left') else ' der' if g.startswith('Right') else ''
    if 'Hand' in g:
        return 'mano' + lado
    if 'ForeArm' in g:
        return 'antebrazo' + lado
    if g.endswith('Arm') or 'Shoulder' in g:
        return 'brazo' + lado
    if 'UpLeg' in g:
        return 'muslo' + lado
    if g.endswith('Leg'):
        return 'pierna' + lado
    if 'Foot' in g or 'Toe' in g:
        return 'pie' + lado
    if 'Spine' in g:
        return 'torso'
    if g == 'Hips':
        return 'cadera'
    return 'cabeza'


def partes(malla):
    """La parte del cuerpo de cada vértice, por el grupo que más pesa."""
    nombres = [parte_del_cuerpo(g.name) for g in malla.vertex_groups]
    salida = []
    for v in malla.data.vertices:
        mejor = max(v.groups, key=lambda g: g.weight, default=None)
        salida.append(nombres[mejor.group] if mejor else 'cuerpo')
    return salida


def vertices_mundo(malla, dg):
    ev = malla.evaluated_get(dg)
    m = ev.to_mesh()
    co = np.empty(len(m.vertices) * 3, dtype=np.float64)
    m.vertices.foreach_get('co', co)
    mw = np.array(ev.matrix_world)
    ev.to_mesh_clear()
    co = co.reshape(-1, 3)
    return co @ mw[:3, :3].T + mw[:3, 3]


def obstaculos(dg, excluir):
    """BVH en coordenadas del mundo y caja de cada malla que cuenta."""
    lista = []
    for o in bpy.data.objects:
        if o.type != 'MESH' or o in excluir or not o.visible_get() or o.hide_render:
            continue
        if o.get('ot_sin_choque') or o.get('ot_suelto_mano'):
            continue  # lo que lleva una mano se mide con la mano: `EN_LA_MANO`
        ev = o.evaluated_get(dg)
        m = ev.to_mesh()
        mw = ev.matrix_world
        verts = [mw @ v.co for v in m.vertices]
        polys = [tuple(p.vertices) for p in m.polygons]
        ev.to_mesh_clear()
        if not polys:
            continue
        arr = np.array([tuple(v) for v in verts])
        lista.append({
            'obj': o,
            'bvh': BVHTree.FromPolygons(verts, polys),
            'min': arr.min(axis=0),
            'max': arr.max(axis=0),
            'tol': float(o.get('ot_tolerancia', TOLERANCIA)),
        })
    return lista


#: Seis rayos, uno por eje y sentido.
DIRECCIONES = [Vector(d) for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]


def encerrado(bvh, v, alcance=1.5):
    """
    La segunda opinión, para las mallas que no cierran.

    Un mueble armado por piezas —el sillón, la silla gamer— no es una malla cerrada:
    almohadones abiertos por abajo, piezas encimadas. Ahí "la normal de la cara
    más cercana mira hacia afuera" se equivoca, y marcaba pies que estaban
    delante del sillón como metidos veinte centímetros. Adentro de verdad es
    estar rodeado: al menos cinco de los seis rayos chocan con el mueble.
    """
    return sum(bvh.ray_cast(v, d, alcance)[0] is not None for d in DIRECCIONES) >= 5


def cuadros(armadura, cada):
    ad = armadura.animation_data
    if not ad or not ad.action:
        return [bpy.context.scene.frame_current]
    a, b = ad.action.frame_range
    return list(range(int(a + 0.999), int(b) + 1, cada)) or [int(a)]


#: Lo que el sitio le cuelga de la mano en cada pose: hueso, centro y medidas en
#: metros, en los ejes del hueso, y si sus ejes no son los del hueso, el giro
#: (x, y, z, w). Son las constantes de `src/scene/enLaMano.ts`, la caja de cada
#: `.glb`; `enLaMano.test.ts` avisa si dejan de decir lo mismo.
EN_LA_MANO = {'cafe': ('taza', 'LeftHand', (-0.0161, 0.138, 0.0966), (0.0706, 0.064, 0.07)), 'viendo': ('mate', 'LeftHand', (0.0226, 0.0672, 0.0651), (0.097, 0.096, 0.1314)), 'jugando': ('raton', 'RightHand', (-0.0256, 0.148, 0.0375), (0.0677, 0.124, 0.038), (0.838, -0.0774, 0.5364, 0.0641))}


def en_la_mano(armadura, pose, paso=0.008):
    """
    El objeto que lleva en esa pose, en el cuadro actual y en el mundo: nombre,
    centro, ejes (en columnas), media medida y puntos de sus dos caras. Sin
    objeto, None. En Blender no existe: el sitio lo cuelga del hueso al dibujar.
    """
    # Un clip propio trae sus cosas y las chequea `secuencias-mpfb.py`: acá no lleva la de la pose compartida.
    if pose not in EN_LA_MANO or pose in list(armadura.get('ot_propias', [])):
        return None
    nombre, hueso, centro, medidas, *giro = EN_LA_MANO[pose]
    h = next((b for b in armadura.pose.bones if b.name.split(':')[-1] == hueso), None)
    if h is None:
        return None
    m = armadura.matrix_world @ h.matrix
    # Sin la escala del hueso: el sitio la deshace (`Sostenido`) y el objeto mide metros.
    ejes = np.array(m.to_3x3().normalized())
    if giro:
        x, y, z, w = giro[0]
        ejes = ejes @ np.array(Quaternion((w, x, y, z)).to_matrix())
    medio = np.array(medidas) / 2
    c = np.array(m.translation) + ejes @ np.array(centro)
    xs = np.linspace(-medio[0], medio[0], max(2, round(medidas[0] / paso) + 1))
    ys = np.linspace(-medio[1], medio[1], max(2, round(medidas[1] / paso) + 1))
    x, y = (g.ravel() for g in np.meshgrid(xs, ys))
    caras = np.concatenate([np.column_stack([x, y, np.full(len(x), z)]) for z in (-medio[2], medio[2])])
    return {'nombre': nombre, 'hueso': hueso, 'centro': c, 'ejes': ejes, 'medio': medio, 'puntos': c + caras @ ejes.T}


def reemplazados(armadura, pose):
    """
    Lo suelto del cuarto (`ot_suelto`) que el clip propio de esa pose lleva él:
    en el sitio se esconde (`REEMPLAZA`, en `cosasDeClip.ts`), y la mano que
    agarra el portafiltro no lo atraviesa. Lo anota `armar-cuarto.py`.
    """
    try:
        return set(json.loads(armadura.get('ot_reemplaza', '{}')).get(pose, []))
    except (TypeError, ValueError):
        return set()


def probar(armadura, malla, obs, dg, cada, nombres_partes, pose=None):
    """El peor traspaso contra cada mueble: {nombre: (cm, parte, cuadro)}."""
    escena = bpy.context.scene
    peor = {}
    llevado = reemplazados(armadura, pose)
    if llevado:
        obs = [ob for ob in obs if ob['obj'].get('ot_suelto') not in llevado]
    for f in cuadros(armadura, cada):
        escena.frame_set(f)
        co = vertices_mundo(malla, dg)
        nombres = nombres_partes
        # Lo que lleva en la mano también choca: llega más lejos que los dedos.
        cosa = en_la_mano(armadura, pose)
        if cosa:
            co = np.vstack([co, cosa['puntos']])
            nombres = list(nombres_partes) + [cosa['nombre']] * len(cosa['puntos'])
        lo, hi = co.min(axis=0), co.max(axis=0)
        for ob in obs:
            if np.any(ob['max'] + 0.01 < lo) or np.any(ob['min'] - 0.01 > hi):
                continue
            dentro = np.all((co >= ob['min'] - 1e-4) & (co <= ob['max'] + 1e-4), axis=1)
            for i in np.nonzero(dentro)[0]:
                v = Vector(co[i])
                hit = ob['bvh'].find_nearest(v, 0.5)
                if hit[0] is None:
                    continue
                punto, normal, _, dist = hit
                if dist <= ob['tol'] or (v - punto).dot(normal) >= 0:
                    continue
                if not encerrado(ob['bvh'], v):
                    continue
                nombre = ob['obj'].name
                if nombre not in peor or dist > peor[nombre][0]:
                    peor[nombre] = (dist, nombres[i], f)
    return peor


# ---------------------------------------------------------------------------
# El cuerpo contra sí mismo
#
# Las poses se grabaron con un cuerpo flaco; puestas en uno más ancho, la mano
# que descansaba sobre el muslo queda adentro. El cuerpo se parte en cinco
# bultos —tronco, brazos, piernas— y se busca cada vértice adentro de un bulto
# que no es el suyo.

#: Piel contra piel: lo que se hunde una mano apoyada sin que se note.
TOLERANCIA_CUERPO = 0.012
#: Un muslo contra el otro: la cara de adentro se aprieta al cruzar las piernas, y un short suelto más.
#: Lo mismo que el resto desde que el short de Fabricio va ceñido por adentro (antes, 2,5 cm).
TOLERANCIA_ENTRE_MUSLOS = 0.012
#: Lo que lleva en la mano contra el cuerpo: más que esto y un dedo lo cruza de lado a lado.
TOLERANCIA_EN_MANO = 0.006
#: A esta distancia de la axila o de la ingle hay un pliegue, no un traspaso.
PLIEGUE = 0.10
#: El primer tramo de cada miembro, y en qué parte de su hueso se mira el eje.
RAICES = ('brazo', 'muslo')
MEDIO_MIEMBRO = (0.5, 0.625, 0.75, 0.875, 1.0)


def tramo(grupo):
    """Como `parte_del_cuerpo`, pero con la clavícula aparte del brazo."""
    g = grupo.split(':')[-1]
    if 'Shoulder' in g:
        return 'hombro' + (' izq' if g.startswith('Left') else ' der')
    return parte_del_cuerpo(grupo)


def bulto(t):
    if t.startswith(('brazo', 'antebrazo', 'mano')):
        return 'brazo' + t[-4:]
    if t.startswith(('muslo', 'pierna', 'pie')):
        return 'pierna' + t[-4:]
    return 'tronco'


#: El hueso donde nace cada miembro: ahí está su pliegue.
RAIZ_DE = {'brazo izq': 'LeftArm', 'brazo der': 'RightArm', 'pierna izq': 'LeftUpLeg', 'pierna der': 'RightUpLeg'}


def pliegues(a, b):
    """Las articulaciones que comparten dos bultos; entre un brazo y una pierna, ninguna."""
    if a == b:
        return []
    if 'tronco' in (a, b):
        return [a if b == 'tronco' else b]
    if a.startswith('pierna') and b.startswith('pierna'):
        return [a, b]
    return []


def vueltas(puntos, a, b, c):
    """
    Número de vueltas de cada punto contra los triángulos (a, b, c): cerca de 1
    adentro y de 0 afuera. No pide una malla cerrada ni soldada, y las de los
    personajes no lo son: llegan partidas en miles de islas.
    """
    salida = np.empty(len(puntos))
    paso = max(1, 600_000 // max(1, len(a)))
    for i in range(0, len(puntos), paso):
        p = puntos[i:i + paso, None, :]
        A, B, C = a[None] - p, b[None] - p, c[None] - p
        la, lb, lc = (np.linalg.norm(x, axis=2) for x in (A, B, C))
        num = np.einsum('ijk,ijk->ij', A, np.cross(B, C))
        den = (la * lb * lc + np.einsum('ijk,ijk->ij', A, B) * lc
               + np.einsum('ijk,ijk->ij', B, C) * la + np.einsum('ijk,ijk->ij', C, A) * lb)
        salida[i:i + paso] = np.arctan2(num, den).sum(axis=1) / (2 * np.pi)
    return salida


class Cuerpo:
    """Lo que no cambia de un cuadro a otro: qué vértice es de qué tramo y los triángulos de cada bulto."""

    def __init__(self, armadura, malla):
        self.armadura, self.malla = armadura, malla
        m = malla.data
        if hasattr(m, 'calc_loop_triangles'):
            m.calc_loop_triangles()
        tris = np.empty(len(m.loop_triangles) * 3, dtype=np.int64)
        m.loop_triangles.foreach_get('vertices', tris)
        self.tris = tris.reshape(-1, 3)

        nombres = [tramo(g.name) for g in malla.vertex_groups]
        self.tramos = sorted(set(nombres))
        indice = {t: i for i, t in enumerate(self.tramos)}
        self.tramo_v = np.zeros(len(m.vertices), dtype=np.int64)
        for v in m.vertices:
            mejor = max(v.groups, key=lambda g: g.weight, default=None)
            if mejor:
                self.tramo_v[v.index] = indice[nombres[mejor.group]]
        self.bultos = sorted({bulto(t) for t in self.tramos})
        de_tramo = np.array([self.bultos.index(bulto(t)) for t in self.tramos])
        self.bulto_v = de_tramo[self.tramo_v]
        # Un triángulo es del bulto de su primer vértice: sólo importa en el corte.
        self.bulto_t = self.bulto_v[self.tris[:, 0]]
        self.tramo_t = self.tramo_v[self.tris[:, 0]]
        self.huesos = {k: next((h for h in armadura.pose.bones if h.name.split(':')[-1] == v), None)
                       for k, v in RAIZ_DE.items()}
        self._de_fabrica = None

    def blancos(self, tramo_v, bulto_v):
        """Contra qué se prueba: (nombre, triángulos, vértices que no son suyos)."""
        for i, nombre in enumerate(self.bultos):
            yield nombre, np.nonzero(self.bulto_t == i)[0], bulto_v != i
        # Dentro de un mismo miembro: la mano en el brazo, el talón en el muslo.
        for punta, base in (('mano', 'brazo'), ('pie', 'muslo')):
            for lado in (' izq', ' der'):
                if punta + lado in self.tramos and base + lado in self.tramos:
                    a, b = self.tramos.index(punta + lado), self.tramos.index(base + lado)
                    yield base + lado, np.nonzero(self.tramo_t == b)[0], tramo_v == a

    def ejes(self):
        """Puntos sobre el hueso de cada brazo y cada muslo, de la mitad a la punta: {tramo: [punto]}."""
        mw = self.armadura.matrix_world
        salida = {}
        for b, h in self.huesos.items():
            if h and h.children:
                cabeza, cola = np.array(mw @ h.head), np.array(mw @ h.children[0].head)
                salida[('brazo' if b.startswith('brazo') else 'muslo') + b[-4:]] = [cabeza + (cola - cabeza) * f for f in MEDIO_MIEMBRO]
        return salida

    def hundidos(self, dg, saltear=frozenset(), todos=False, pose=None):
        """
        Lo más hundido de cada par de tramos en el cuadro actual:
        {(tramo, tramo que lo tapa): (m, punto, hacia dónde sale)}. Con `todos`,
        el conjunto de vértices hundidos.
        """
        co = vertices_mundo(self.malla, dg)
        cuerpo = len(co)
        tramo_v, bulto_v, nombres = self.tramo_v, self.bulto_v, self.tramos
        # Lo que lleva en la mano va con el brazo que lo sostiene: contra ese no se prueba.
        cosa = en_la_mano(self.armadura, pose)
        if cosa:
            n = len(cosa['puntos'])
            co = np.vstack([co, cosa['puntos']])
            tramo_v = np.concatenate([tramo_v, np.full(n, len(nombres))])
            bulto_v = np.concatenate([bulto_v, np.full(n, self.bultos.index(bulto(tramo(cosa['hueso']))))])
            nombres = nombres + [cosa['nombre']]
        # El eje de cada brazo y cada muslo, como puntos sueltos al final.
        primer_eje = len(co)
        de_eje, sueltos = {}, []
        for nombre_eje, puntos in self.ejes().items():
            for p in puntos:
                de_eje[len(co) + len(sueltos)] = nombre_eje
                sueltos.append(p)
        if sueltos:
            co = np.vstack([co, np.array(sueltos)])
        lista = co.tolist()
        mw = self.armadura.matrix_world
        raiz = {k: np.array(mw @ h.head) for k, h in self.huesos.items() if h}
        peor, conjunto = {}, set()
        for nombre, tris, ajenos in self.blancos(tramo_v, bulto_v):
            if not len(tris):
                continue
            t = self.tris[tris]
            propios = np.unique(t)
            lo, hi = co[propios].min(axis=0), co[propios].max(axis=0)
            adentro_de_la_caja = np.all((co >= lo) & (co <= hi), axis=1)
            cerca = np.nonzero(ajenos & adentro_de_la_caja[:len(ajenos)])[0].tolist()
            if nombre == 'tronco':
                cerca += [i for i in de_eje if adentro_de_la_caja[i]]
            if not cerca:
                continue
            bvh = BVHTree.FromPolygons(lista, t.tolist(), all_triangles=True)
            dudosos = {}
            for i in cerca:
                # `saltear` se midió sin nada en la mano: ahí los ejes van justo después del cuerpo.
                if (i if i < cuerpo else cuerpo + i - primer_eje if i >= primer_eje else None) in saltear:
                    continue
                v = Vector(lista[i])
                punto, normal, cara, dist = bvh.find_nearest(v, 0.3)
                tolerancia = TOLERANCIA_EN_MANO if cuerpo <= i < len(tramo_v) else TOLERANCIA_CUERPO
                if punto is None or dist <= tolerancia or (v - punto).dot(normal) >= 0:
                    continue
                # Adentro de verdad, el rayo que se aleja de esa cara sale por la
                # pared de enfrente. En el borde de un bulto la normal miente.
                hacia = (v - punto).normalized()
                enfrente = bvh.ray_cast(v, hacia, 0.8)[1]
                if enfrente is None or enfrente.dot(hacia) <= 0:
                    continue
                tapa = self.tramos[self.tramo_t[tris[cara]]]
                caso = (dist, i, tuple(-hacia))
                if i in de_eje:
                    dudosos.setdefault((de_eje[i], tapa), []).append(caso)
                    continue
                mio, mi_bulto = nombres[tramo_v[i]], self.bultos[bulto_v[i]]
                if mio.startswith('muslo') and tapa.startswith('muslo') and dist <= TOLERANCIA_ENTRE_MUSLOS:
                    continue
                # Un brazo o un muslo contra el tronco se juzga por el eje: la
                # piel de la axila y de la ingle vive adentro y no se ve.
                if 'tronco' in (mi_bulto, bulto(tapa)) and mi_bulto != bulto(tapa) and (mio[:-4] in RAICES or tapa[:-4] in RAICES):
                    continue
                if any(np.linalg.norm(co[i] - raiz[k]) < PLIEGUE for k in pliegues(mi_bulto, bulto(nombre)) if k in raiz):
                    continue
                dudosos.setdefault((mio, tapa), []).append(caso)
            # La normal de la cara más cercana se equivoca en los bordes: lo
            # confirma el número de vueltas, del más hundido para abajo.
            a, b, c = co[t[:, 0]], co[t[:, 1]], co[t[:, 2]]
            for par, casos in dudosos.items():
                casos.sort(reverse=True)
                for k in range(0, len(casos), 24):
                    lote = casos[k:k + 24]
                    adentro = vueltas(co[[i for _, i, _ in lote]], a, b, c) > 0.5
                    buenos = [caso for caso, si in zip(lote, adentro) if si]
                    if todos:
                        conjunto.update(i for _, i, _ in buenos)
                    elif buenos:
                        dist, i, afuera = buenos[0]
                        if par not in peor or dist > peor[par][0]:
                            peor[par] = (dist, co[i].copy(), np.array(afuera))
                        break
        return conjunto if todos else peor

    def de_fabrica(self, dg):
        """Lo que ya se pisa en reposo: es del modelo, no de la pose."""
        if self._de_fabrica is None:
            self.armadura.data.pose_position = 'REST'
            bpy.context.view_layer.update()
            self._de_fabrica = frozenset(self.hundidos(dg, todos=True))
            self.armadura.data.pose_position = 'POSE'
            bpy.context.view_layer.update()
        return self._de_fabrica


def probar_cuerpo(cuerpo, dg, cada, pose=None):
    """
    El peor traspaso de cada par de tramos en la pose puesta:
    {(tramo, tramo): (m, cuadro, punto, quién, en quién, hacia dónde sale)}.
    """
    escena = bpy.context.scene
    saltear = cuerpo.de_fabrica(dg)
    peor = {}
    for f in cuadros(cuerpo.armadura, cada):
        escena.frame_set(f)
        for (a, b), (dist, punto, afuera) in cuerpo.hundidos(dg, saltear, pose=pose).items():
            par = tuple(sorted((a, b)))
            if par not in peor or dist > peor[par][0]:
                peor[par] = (dist, f, punto, a, b, afuera)
    return peor


def fuera_del_reparto(armadura, lugar):
    """Con el reparto fijo (`ot_puesto`), si ese puesto no es el suyo: sólo se ve con `?reparto=`, y no cuenta."""
    suyo = armadura.get('ot_puesto')
    return bool(suyo) and lugar is not None and lugar.name != suyo


def chequear_cuerpos(cada=6, poses=None):
    """Cada personaje contra sí mismo en cada pose que usa un puesto: (líneas, casos con traspaso, detalle)."""
    dg = bpy.context.evaluated_depsgraph_get()
    poses = poses or sorted({p.get('ot_pose') for p in puestos() if p.get('ot_pose')})
    lineas, malos, detalle = [], 0, {}
    for armadura, malla in personajes():
        cuerpo = Cuerpo(armadura, malla)
        original = armadura.animation_data.action if armadura.animation_data else None
        for pose in poses:
            if not usar_pose(armadura, pose):
                lineas.append(f'  ???  {armadura.name} {pose}: no tiene esa pose')
                malos += 1
                continue
            peor = probar_cuerpo(cuerpo, dg, cada, pose)
            detalle[(armadura.name, pose)] = peor
            if not peor:
                lineas.append(f'  OK   {armadura.name} {pose}')
                continue
            cuenta = any(p.get('ot_pose') == pose and not fuera_del_reparto(armadura, p) for p in puestos())
            malos += cuenta
            lineas.append(f'  {"MAL" if cuenta else "-- "}  {armadura.name} {pose}' + ('' if cuenta else ', fuera del reparto'))
            for dist, f, _, a, b, _ in sorted(peor.values(), key=lambda c: -c[0]):
                lineas.append(f'         {a} {cm(dist)} cm adentro de {b} (cuadro {f})')
        if original:
            poner_accion(armadura, original)
        bpy.context.view_layer.update()
    return lineas, malos, detalle


#: Lo más cerca que pueden quedar dos puestos, de caja a caja.
ENTRE_PUESTOS = 0.10


def chequear_vecinos(cada=6):
    """
    Que desde un puesto no se llegue al de al lado: la caja de cada puesto con
    quien le toca adentro (cualquiera de los cuatro, si no hay reparto fijo), en
    toda su pose y con lo que lleva en la mano, contra las de los demás. Devuelve (líneas, pares que se tocan).
    """
    escena = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    cajas = {}
    for armadura, malla in personajes():
        padre = armadura.parent
        accion = armadura.animation_data.action if armadura.animation_data else None
        for lugar in puestos():
            pose = lugar.get('ot_pose')
            if fuera_del_reparto(armadura, lugar) or (pose and not usar_pose(armadura, pose)):
                continue
            armadura.parent = lugar
            bpy.context.view_layer.update()
            for f in cuadros(armadura, cada):
                escena.frame_set(f)
                co = vertices_mundo(malla, dg)
                cosa = en_la_mano(armadura, pose)
                if cosa:
                    co = np.vstack([co, cosa['puntos']])
                lo, hi = cajas.get(lugar.name, (co.min(axis=0), co.max(axis=0)))
                cajas[lugar.name] = (np.minimum(lo, co.min(axis=0)), np.maximum(hi, co.max(axis=0)))
        armadura.parent = padre
        if accion:
            poner_accion(armadura, accion)
        bpy.context.view_layer.update()
    lineas, malos = [], 0
    nombres = sorted(cajas)
    for i, a in enumerate(nombres):
        for b in nombres[i + 1:]:
            hueco = float(np.max(np.maximum(cajas[b][0] - cajas[a][1], cajas[a][0] - cajas[b][1])))
            mal = hueco < ENTRE_PUESTOS
            malos += mal
            lineas.append(f'  {"MAL" if mal else "OK "}  {a} y {b}: {hueco:.2f} m entre uno y otro')
    return lineas, malos


def cm(x):
    return f'{x * 100:.1f}'.replace('.', ',')


# ---------------------------------------------------------------------------
# Los muebles contra las paredes
#
# Las otras pruebas miran a la gente. Un set gamer metido 2,5 cm en el ladrillo
# las pasaba todas, con la pantalla adentro de la pared.

#: Lo que es pared: el ladrillo, los pilares y los dos frentes vidriados.
PAREDES = ('pared_', 'pilares_frente', 'fondo_', 'derecha_')
#: El resto de la obra, que no es mueble: corre de pared a pared y las toca en todo su borde.
OBRA_SUELTA = ('piso', 'techo', 'vigas', 'zocalos')
#: Hasta dónde llegan los muebles de un puesto, en planta, desde donde se para la persona.
ALCANCE_PUESTO = 1.5


def muestras(o, dg, paso=0.03):
    """Puntos de la malla en el mundo: sus vértices y, en las caras grandes, una
    grilla cada `paso`. Una tapa de dos triángulos cruza un pilar sin meterle un vértice."""
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tri)
    ev.to_mesh_clear()
    mw = np.array(ev.matrix_world)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    if not len(tri):
        return co
    a, b, c = (co[tri.reshape(-1, 3)[:, k]] for k in range(3))
    lado = np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)])
    puntos = [co]
    for k in np.nonzero(lado > paso)[0]:
        n = min(int(np.ceil(lado[k] / paso)), 200)  # 3 cm hasta en lados de 6 m
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        dentro = i + j <= n
        u, v = i[dentro] / n, j[dentro] / n
        puntos.append(a[k] + np.outer(u, b[k] - a[k]) + np.outer(v, c[k] - a[k]))
    return np.vstack(puntos)


def chequear_paredes(alcance=ALCANCE_PUESTO):
    """
    Que ningún mueble de un puesto quede adentro de una pared: todo lo que hay a
    `alcance` del puesto, punto por punto, contra el ladrillo, los pilares y los
    frentes. Apoyado contra la pared está bien; hundido más que `TOLERANCIA`, no.
    Devuelve (líneas, puestos con algo adentro).
    """
    dg = bpy.context.evaluated_depsgraph_get()
    gente = {m for _, m in personajes()}
    paredes = [ob for ob in obstaculos(dg, gente) if ob['obj'].name.startswith(PAREDES)]
    muebles = []
    for o in bpy.data.objects:
        # Lo que no se dibuja —un cono de luz— no es un mueble, como en `obstaculos`.
        if (o.type != 'MESH' or o in gente or not o.visible_get() or o.hide_render or o.get('ot_sin_choque')
                or o.name.startswith(PAREDES + OBRA_SUELTA)):
            continue
        caja = np.array([o.matrix_world @ Vector(c) for c in o.bound_box])
        muebles.append((o, caja.min(axis=0), caja.max(axis=0)))

    puntos = {}
    lineas, malos = [], 0
    for lugar in puestos():
        centro = np.array(lugar.matrix_world.translation)[:2]
        cerca = [(o, lo, hi) for o, lo, hi in muebles if np.linalg.norm(np.maximum(0, np.maximum(lo[:2] - centro, centro - hi[:2]))) < alcance]
        peor = {}
        for o, lo, hi in cerca:
            for pared in paredes:
                if np.any(hi < pared['min'] + TOLERANCIA) or np.any(lo > pared['max'] - TOLERANCIA):
                    continue
                if o.name not in puntos:
                    puntos[o.name] = muestras(o, dg)
                p = puntos[o.name]
                for q in p[np.all((p > pared['min'] + TOLERANCIA) & (p < pared['max'] - TOLERANCIA), axis=1)]:
                    v = Vector(q)
                    punto, normal, _, dist = pared['bvh'].find_nearest(v, 0.5)
                    if punto is None or dist <= TOLERANCIA or (v - punto).dot(normal) >= 0:
                        continue
                    clave = (o.name, pared['obj'].name)
                    peor[clave] = max(peor.get(clave, 0.0), dist)
        if not peor:
            lineas.append(f'  OK   {lugar.name}: {len(cerca)} muebles, ninguno adentro de una pared')
            continue
        malos += 1
        lineas.append(f'  MAL  {lugar.name}')
        for (mueble, pared), dist in sorted(peor.items(), key=lambda kv: -kv[1]):
            lineas.append(f'         {mueble} {cm(dist)} cm adentro de {pared}')
    return lineas, malos


def chequear(cada=6, todos_los_puestos=True):
    """Devuelve (líneas del informe, cantidad de casos con traspaso)."""
    dg = bpy.context.evaluated_depsgraph_get()
    gente = personajes()
    lugares = puestos() if todos_los_puestos else []
    obs = obstaculos(dg, {m for _, m in gente})
    lineas, malos = [], 0

    for armadura, malla in gente:
        nombres_partes = partes(malla)
        padre_original = armadura.parent
        accion_original = armadura.animation_data.action if armadura.animation_data else None
        for lugar in lugares or [padre_original]:
            if lugar is not None and lugar is not armadura.parent:
                armadura.parent = lugar
                bpy.context.view_layer.update()
            # Cada puesto tiene su pose: sentado en el sillón no se teclea.
            pose = lugar.get('ot_pose') if lugar is not None else None
            if pose and not usar_pose(armadura, pose):
                # Sin la acción se probaría la pose que tenga puesta, y diría OK.
                lineas.append(f'  ???  {armadura.name} en {lugar.name}: no tiene la pose {pose}')
                malos += 1
                continue
            peor = probar(armadura, malla, obs, dg, cada, nombres_partes, pose)
            donde = f'{lugar.name} ({pose})' if lugar and pose else lugar.name if lugar else 'donde está'
            if not peor:
                lineas.append(f'  OK   {armadura.name} en {donde}')
                continue
            cuenta = not fuera_del_reparto(armadura, lugar)
            malos += cuenta
            lineas.append(f'  {"MAL" if cuenta else "-- "}  {armadura.name} en {donde}' + ('' if cuenta else ', fuera del reparto'))
            for nombre, (dist, parte, f) in sorted(peor.items(), key=lambda kv: -kv[1][0]):
                lineas.append(f'         {parte} {cm(dist)} cm adentro de {nombre} (cuadro {f})')
        if armadura.parent is not padre_original:
            armadura.parent = padre_original
        if accion_original:
            poner_accion(armadura, accion_original)
        bpy.context.view_layer.update()
    return lineas, malos


if __name__ == '__main__':
    lineas, malos = chequear()
    de_cuerpo, malos_de_cuerpo, _ = chequear_cuerpos()
    vecinos, malos_vecinos = chequear_vecinos()
    print('\nContra los muebles:')
    print('\n'.join(lineas))
    print('\nCada uno contra sí mismo:')
    print('\n'.join(de_cuerpo))
    print('\nEntre puestos:')
    print('\n'.join(vecinos))
    paredes, malos_paredes = chequear_paredes()
    print('\nLos muebles de cada puesto contra las paredes:')
    print('\n'.join(paredes))
    malos += malos_de_cuerpo + malos_vecinos + malos_paredes
    print(f'\n{malos} casos con traspaso.' if malos else '\nNadie atraviesa nada.')
