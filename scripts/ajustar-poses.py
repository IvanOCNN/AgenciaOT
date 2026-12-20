"""
El ajuste que cada cuerpo le suma a cada pose compartida: un giro fijo en cada
brazo y cada pierna (tres huesos por miembro) y cuánto se corre la cadera.
De la pose cada uno toma los giros y se queda con su esqueleto: las manos y los
pies caen en otro lugar que en la pose. El giro los devuelve, y corre lo que
haya quedado hundido en el cuerpo.

    node scripts/preparar-cuarto.mjs
    blender --background --factory-startup --python scripts/ajustar-poses.py [-- ivan nilo]
    node scripts/preparar-cuarto.mjs        # otra vez, ahora con el ajuste adentro
    blender --background --factory-startup --python scripts/ajustar-poses.py -- --comprobar

Lo escribe en `src/data/ajustes-de-pose.json`, que leen el sitio y
`preparar-cuarto.mjs`. Sale de cero cada vez, de `personajes/sin-ajuste` y
`personajes/referencia`: corrido dos veces da la misma tabla. Se vuelve a correr
cuando cambia un cuerpo, una pose o un recorte. `--comprobar` no calcula nada:
mira que `personajes/<id>.glb`, armado como lo arma el sitio, quede donde la
tabla promete. `--sin-empujar` sólo devuelve las manos, sin sacar lo hundido.
El porqué está en specs/personajes.md.
"""
import importlib.util
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PERSONAJES = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'personajes')
TABLA = os.path.join(RAIZ, 'src', 'data', 'ajustes-de-pose.json')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

ALTURA = 1.75                       # la de quien no dice la suya (`ALTURA` en team.ts)
POSES = ('tipeando', 'viendo', 'cafe', 'jugando')
#: Las poses de pie: la cadera sube lo que haga falta para pisar el piso. En las
#: demás la cadera es del asiento, y son los pies los que vuelven a su lugar.
DE_PIE = ('cafe',)
LADOS = {'Left': 'izq', 'Right': 'der'}
BRAZO = ('Arm', 'ForeArm', 'Hand')
PIERNA = ('UpLeg', 'Leg', 'Foot')
CADENA = BRAZO + PIERNA
HUESOS = {lado + h for lado in LADOS for h in CADENA}
#: La postura de un cuerpo en una pose, antes de ajustar brazos y piernas: por
#: modelo y por pose, un giro por hueso (eje del hueso, grados) y cuánto se corre
#: la cadera (m, en el mundo: +y es hacia atrás). Va a la tabla con lo demás.
#: Recostarse es sentarse más atrás, echar atrás la espalda baja y encorvar la
#: alta; teclear con los hombros bajos, bajar las clavículas. Con
#: `codo_en_el_muslo`, el codo se pide atrás de la muñeca. Ver specs/personajes.md.
#: Hoy ninguno: las poses de `poses-mpfb.py` se hicieron sobre el cuerpo MPFB de
#: Fabricio, y la de antes era para su cuerpo de Rodin (está en el historial).
POSTURA = {}
HUESOS_POSTURA = {h for por_pose in POSTURA.values() for p in por_pose.values() for h in p.get('giros', {})}
FRENO = 0.01                        # m por radián: entre dos giros que llegan igual, el más chico
PESO_CODO = 0.1                     # el codo acompaña al de la pose, sin quitarle la muñeca de su lugar
PESO_CODO_CORRIDO = 0.3             # y cuando hubo que correrlo pesa más, o no se corre
#: Sentado, por eje (x: al costado, y: adelante, z: arriba): el pie pisa a la
#: altura del de la pose, la rodilla queda a la suya —es la que pasa bajo la
#: mesa— y nada se va al costado, o las piernas se cruzan. Con otro largo de
#: pierna lo que cede es dónde pisa, hacia adelante. Con pesos parejos hay dos
#: salidas igual de buenas y cada pierna elige la suya.
PESO_RODILLA = (1.0, 0.3, 1.0)
PESO_TOBILLO = (1.0, 0.05, 1.0)
PESO_ATRAS = 1.0                    # y hacia atrás no cede: abajo del asiento está la silla
VUELTAS_DE_APOYO = 3                # el tobillo y la muñeca se corrigen hasta que la suela y la mano apoyan
#: Donde hay un teclado abajo: las manos vuelven a donde la pose las pone, con
#: lo más bajo de cada una a la misma altura en los cuatro —el que la tiene más
#: arriba teclea en el aire; en `A_SU_MEDIDA`, cada mano a la del autor—, y el que no llega con sus brazos se arrima. En las
#: demás las manos se quedan donde caen, y sólo se corre lo hundido.
CON_TECLADO = ('tipeando', 'jugando')
#: Quien posa en `poses-mpfb.py`.
AUTOR = 'fabricio'
#: Las poses cuyo mueble se arma después de la pose, a la medida del autor: el set
#: gamer y su apoyapiés. Ahí las manos y las suelas de los cuatro van a la altura
#: de las suyas, y no a la del medio, o el que pisa más abajo se mete en el
#: apoyapiés y el mouse se hunde en el pad.
A_SU_MEDIDA = ('jugando',)
#: Donde una mano descansa en la pierna, y cuál: baja hasta apoyarse en la suya.
#: Hoy ninguna: en el `viendo` de `poses-mpfb.py` la derecha ya apoya, y con los
#: dedos caídos por el costado del muslo esto la levantaba 5 cm. Era para los
#: clips de Mixamo, con las dos manos en las rodillas: {'viendo': ('Left', 'Right')}.
SOBRE_LA_PIERNA = {}
ESTIRA = 0.12                       # cuánto más que en la pose puede estirar el brazo, de su largo
ESTIRA_MAXIMO = 0.97
AVANCE_MAXIMO = 0.15                # m: lo más que se arrima
APOYO = 0.002                       # m: el aire que queda entre la mano y la pierna
MUSLO_LIBRE = 0.3                   # de ahí hacia la cadera no se apoya: es la ingle
APOYO_MAXIMO = 0.40                 # m: lo más que se corre una mano para apoyarse
#: Si para apoyarse la mano tiene que irse hacia la cadera más que esto, el brazo
#: no llega al muslo: las dos manos van a la panza, con los codos al costado.
PANZA_ATRAS = 0.15                  # m
#: Quien se recuesta lleva los hombros atrás: la mano apoya más cerca de la cadera
#: antes de irse a la panza (nunca en la ingle: eso lo cuida MUSLO_LIBRE).
PANZA_ATRAS_RECOSTADO = 0.30
CODO_AFUERA = 0.03                  # m: con el codo en el muslo, lo que se abre hacia afuera
MANO_ADENTRO = 0.05                 # m: y lo que la mano se corre del eje del muslo hacia el medio
PANZA_ALTO = 0.85                   # la muñeca, de Spine a Spine1; los dedos bajan al ombligo
PANZA_ANCHO = 0.16                  # m del medio a cada muñeca
PANZA_AIRE = 0.04                   # m de la panza a la muñeca: el grueso de la mano
PANZA_DEDOS = 0.8                   # cuánto bajan los dedos por cada uno que van hacia el medio
VUELTAS = 0 if '--sin-empujar' in ARGS else 16      # cuántas veces se corre lo que quedó hundido
EMPUJE_MAXIMO = 0.15                # m: lo más que se corre un codo o una muñeca
GIRO_MINIMO = np.radians(0.05)      # menos que esto no se escribe
CADA = 3

spec = importlib.util.spec_from_file_location('chequeo', os.path.join(RAIZ, 'scripts', 'chequear-traspaso.py'))
chequeo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(chequeo)


def altura_de(id_):
    """Lo que mide cada uno en el sitio (`altura` en team.ts); lo deja `preparar-cuarto.mjs`."""
    ruta = os.path.join(PERSONAJES, 'alturas.json')
    if not os.path.exists(ruta):
        return ALTURA
    with open(ruta, encoding='utf-8') as f:
        return json.load(f).get(id_.split('_')[0], ALTURA)


def traer(ruta, nombre):
    """Un personaje con sus poses, a su altura y apoyado en el piso como en el sitio."""
    antes_obj, antes_acc = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=ruta)
    nuevos = set(bpy.data.objects) - antes_obj
    arm = next(o for o in nuevos if o.type == 'ARMATURE')
    malla = next(o for o in nuevos if o.type == 'MESH' and o.parent == arm)
    for o in nuevos - {arm, malla}:
        bpy.data.objects.remove(o)
    arm.name, malla.name = nombre, f'{nombre}_cuerpo'
    acciones = {a.name.split('.')[0]: a for a in set(bpy.data.actions) - antes_acc}
    arm['ot_acciones'] = {k: a.name for k, a in acciones.items()}
    ad = arm.animation_data_create()
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    co = chequeo.vertices_mundo(malla, bpy.context.evaluated_depsgraph_get())
    s = altura_de(nombre) / (co[:, 2].max() - co[:, 2].min())
    arm.data.pose_position = 'POSE'
    arm.scale = arm.scale * s
    arm.location = (0, 0, -co[:, 2].min() * s)
    bpy.context.view_layer.update()
    return arm, malla, acciones


def sacar(arm, malla, acciones):
    for o in (malla, arm):
        bpy.data.objects.remove(o)
    for a in acciones.values():
        bpy.data.actions.remove(a)


def hueso(arm, nombre):
    return arm.pose.bones[f'mixamorig:{nombre}']


def muestras(arm, pose):
    """Por lado, cuadro por cuadro y en el mundo: las matrices de los tres huesos del brazo y de la pierna."""
    chequeo.usar_pose(arm, pose)
    mw = np.array(arm.matrix_world)
    salida = {lado: {h: [] for h in CADENA} for lado in LADOS}
    for f in chequeo.cuadros(arm, CADA):
        bpy.context.scene.frame_set(f)
        for lado in LADOS:
            for h in CADENA:
                salida[lado][h].append(mw @ np.array(hueso(arm, lado + h).matrix))
    return {lado: {h: np.array(m) for h, m in de.items()} for lado, de in salida.items()}


def giro(v):
    """La matriz 4×4 del giro `v`: eje por ángulo, en radianes."""
    m = np.eye(4)
    ang = np.linalg.norm(v)
    if ang > 1e-12:
        k = v / ang
        K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
        m[:3, :3] = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * (K @ K)
    return m


def cuaternion(v):
    ang = np.linalg.norm(v)
    return Quaternion((v / ang).tolist(), ang) if ang > 1e-12 else Quaternion()


def angulo(q):
    return q.angle if q.angle <= np.pi else 2 * np.pi - q.angle


def lo_mas_bajo(arm, malla, dg, vertices, resumen=np.median):
    """Por lado, la altura de lo más bajo de esos vértices en la pose puesta: la mediana del clip, o lo que diga `resumen`."""
    alturas = {lado: [] for lado in LADOS}
    for f in chequeo.cuadros(arm, CADA):
        bpy.context.scene.frame_set(f)
        co = chequeo.vertices_mundo(malla, dg)
        for lado in LADOS:
            alturas[lado].append(co[vertices[lado], 2].min())
    return {lado: float(resumen(z)) for lado, z in alturas.items()}


def vertices_de(malla, parte):
    """Por lado, los vértices de una parte del cuerpo: 'pie', 'mano'."""
    partes = chequeo.partes(malla)
    return {lado: np.array([i for i, p in enumerate(partes) if p == f'{parte} {corto}']) for lado, corto in LADOS.items()}


def altura_de_pies(id_, pose):
    """Por lado, a qué altura pisa `id_` en la pose sin tocar."""
    dg = bpy.context.evaluated_depsgraph_get()
    arm, malla, acciones = traer(os.path.join(PERSONAJES, 'referencia', f'{id_}.glb'), f'{id_}_pies')
    chequeo.usar_pose(arm, pose)
    pisa = lo_mas_bajo(arm, malla, dg, vertices_de(malla, 'pie'))
    sacar(arm, malla, acciones)
    return pisa


def altura_de_manos(modelos, pose, por_lado=False):
    """
    A qué altura queda lo más bajo de las manos en la pose sin tocar: la media
    de los que vienen. Con `por_lado`, la de cada mano: en la gamer una está en
    el teclado y la otra en el mouse, más abajo.
    """
    dg = bpy.context.evaluated_depsgraph_get()
    alturas = {lado: [] for lado in LADOS}
    for id_ in sorted(modelos):
        arm, malla, acciones = traer(os.path.join(PERSONAJES, 'referencia', f'{id_}.glb'), f'{id_}_manos')
        chequeo.usar_pose(arm, pose)
        for lado, z in lo_mas_bajo(arm, malla, dg, vertices_de(malla, 'mano'), min).items():
            alturas[lado].append(z)
        sacar(arm, malla, acciones)
    if por_lado:
        return {lado: float(np.mean(z)) for lado, z in alturas.items()}
    return float(np.mean(sum(alturas.values(), [])))


class Brazo:
    """
    Un miembro en una pose —brazo o pierna—: dónde quedan el codo y la muñeca (la
    rodilla y el tobillo) si se le suma un giro al primer hueso y otro al segundo.
    """

    def __init__(self, m, cadena=BRAZO):
        self.brazo = m[cadena[0]]
        self.al_antebrazo = np.linalg.inv(m[cadena[0]]) @ m[cadena[1]]
        self.a_la_mano = np.linalg.inv(m[cadena[1]]) @ m[cadena[2]]

    def con(self, p):
        antebrazo = self.brazo @ giro(p[:3]) @ self.al_antebrazo @ giro(p[3:])
        mano = antebrazo @ self.a_la_mano
        return antebrazo[:, :3, 3], mano[:, :3, 3], mano

    def resolver(self, muneca, codo, peso_codo, peso_muneca=1.0, peso_atras=0.0, desde=None):
        """
        El giro más chico que lleva la muñeca a donde se quiere en todos los
        cuadros, con el codo lo más cerca que pueda del suyo. Los pesos, uno solo
        o uno por eje del mundo; `peso_atras` cobra aparte lo que la muñeca
        quede detrás (+Y) de donde se la quiere. Deja en `self.resto` lo que no
        pudo cumplir.
        """
        cuadros = len(self.brazo)
        pm, pc = np.broadcast_to(peso_muneca, 3), np.broadcast_to(peso_codo, 3)

        def resto(p):
            c, m, _ = self.con(p)
            atras = peso_atras * np.maximum(m[:, 1] - muneca[:, 1], 0.0)
            return np.concatenate([((m - muneca) * pm).ravel(), ((c - codo) * pc).ravel(), atras, FRENO * np.sqrt(cuadros) * p])

        p, mu = np.zeros(6) if desde is None else np.array(desde, dtype=float), 1e-3
        r = resto(p)
        for _ in range(80):
            J = np.empty((len(r), 6))
            for i in range(6):
                d = np.zeros(6)
                d[i] = 1e-5
                J[:, i] = (resto(p + d) - r) / 1e-5
            paso = np.linalg.solve(J.T @ J + mu * np.eye(6), -J.T @ r)
            nuevo = resto(p + paso)
            if nuevo @ nuevo < r @ r:
                p, r, mu = p + paso, nuevo, mu * 0.3
                if np.linalg.norm(paso) < 1e-8:
                    break
            else:
                mu *= 10
                if mu > 1e12:
                    break
        self.resto = float(r @ r)
        return p

    def resolver_desde_varios(self, *args):
        """
        Como `resolver`, arrancando también con la rodilla más y menos doblada:
        con otro largo de pierna hay más de una salida y desde cero no siempre
        cae en la mejor.
        """
        mejor, resto = None, np.inf
        for desde in [np.zeros(6)] + [np.concatenate([np.zeros(3), paso * eje]) for eje in np.eye(3) for paso in (-0.5, 0.5)]:
            p = self.resolver(*args, desde=desde)
            if self.resto < resto - 1e-9:
                mejor, resto = p, self.resto
        return mejor

    def giro_de_mano(self, p, referencia):
        """Lo que hay que girar la mano para que mire como en la referencia, promediado en el clip."""
        _, _, mano = self.con(p)
        suma = np.zeros(4)
        for actual, quiere in zip(mano, referencia):
            q = (Matrix(actual[:3, :3].tolist()).normalized().inverted() @ Matrix(quiere[:3, :3].tolist()).normalized()).to_quaternion()
            v = np.array(q)
            suma += v if v @ suma >= 0 else -v
        return Quaternion((suma / np.linalg.norm(suma)).tolist())


class Giros:
    """Las claves de giro de los huesos del brazo, para sumarles el ajuste siempre desde las de fábrica."""

    def __init__(self, accion):
        self.curvas, self.base = {}, {}
        for fc in chequeo.curvas(accion):
            if not fc.data_path.endswith('.rotation_quaternion'):
                continue
            nombre = fc.data_path.split('"')[1].split(':')[-1]
            if nombre in HUESOS or nombre in HUESOS_POSTURA:
                self.curvas.setdefault(nombre, [None] * 4)[fc.array_index] = fc
        for nombre, cuatro in self.curvas.items():
            claves = []
            for fc in cuatro:
                co = np.empty(len(fc.keyframe_points) * 2)
                fc.keyframe_points.foreach_get('co', co)
                claves.append(co.reshape(-1, 2))
            self.base[nombre] = claves

    def poner(self, ajuste):
        """`ajuste`: {hueso: Quaternion} que se suma después del giro de cada clave."""
        for nombre, cuatro in self.curvas.items():
            q = ajuste.get(nombre, Quaternion())
            base = self.base[nombre]
            w, x, y, z = (b[:, 1] for b in base)
            nuevo = (
                w * q.w - x * q.x - y * q.y - z * q.z,
                w * q.x + x * q.w + y * q.z - z * q.y,
                w * q.y - x * q.z + y * q.w + z * q.x,
                w * q.z + x * q.y - y * q.x + z * q.w,
            )
            for fc, b, valores in zip(cuatro, base, nuevo):
                co = b.copy()
                co[:, 1] = valores
                for donde in ('co', 'handle_left', 'handle_right'):
                    fc.keyframe_points.foreach_set(donde, co.ravel())
                fc.update()
        bpy.context.view_layer.update()


#: Lo que el sitio cuelga de una mano, y de cuál: {'taza': 'Left', 'mate': 'Left'}.
EN_QUE_MANO = {nombre: next(l for l in LADOS if h.startswith(l)) for nombre, h, *_ in chequeo.EN_LA_MANO.values()}
#: El hueso que hace de eje de cada tramo del cuerpo, de dónde a dónde. La
#: cabeza va hasta la punta de `Head`: MPFB no tiene `HeadTop_End`.
EJE_DE = {
    'muslo': ('{}UpLeg', '{}Leg'), 'pierna': ('{}Leg', '{}Foot'), 'pie': ('{}Foot', '{}ToeBase'),
    'cadera': ('Hips', 'Neck'), 'torso': ('Hips', 'Neck'), 'hombro': ('Hips', 'Neck'), 'cabeza': ('Neck', 'Head.tail'),
}


def lado_de(tramo):
    """De qué brazo es un tramo del chequeo ('Left' o 'Right'); del resto del cuerpo, None."""
    if tramo in EN_QUE_MANO:
        return EN_QUE_MANO[tramo]
    if tramo.startswith(('mano', 'antebrazo', 'brazo')):
        return next((k for k, corto in LADOS.items() if tramo.endswith(' ' + corto)), None)
    return None


def pieza(tramo):
    """Qué mueve un tramo del brazo: 'brazo', 'antebrazo' o 'mano' (con lo que lleva)."""
    return tramo.split(' ')[0] if tramo.startswith(('antebrazo', 'brazo')) else 'mano'


def hacia_afuera(arm, tramo, punto, afuera):
    """
    Hacia dónde sale `punto` de un tramo del cuerpo: alejándose del eje de su
    hueso. La cara más cercana, que es lo que da el chequeo, cambia de una vuelta
    a la otra y el brazo termina yendo y viniendo.
    """
    nombre, _, corto = tramo.partition(' ')
    if nombre not in EJE_DE:
        return afuera
    lado = next((k for k, c in LADOS.items() if c == corto), '')
    a, b = (np.array(arm.matrix_world @ (hueso(arm, h[:-5]).tail if h.endswith('.tail') else hueso(arm, h.format(lado)).head))
            for h in EJE_DE[nombre])
    eje = b - a
    t = np.clip((punto - a) @ eje / (eje @ eje), 0.0, 1.0)
    radial = punto - (a + t * eje)
    largo = np.linalg.norm(radial)
    return radial / largo if largo > 0.01 else afuera


def reparto(que, punto, codo, muneca):
    """Cuánto de un empuje en `punto` le toca al codo y cuánto a la muñeca: (codo, muñeca)."""
    if que == 'antebrazo':
        eje = muneca - codo
        t = float(np.clip((punto - codo) @ eje / (eje @ eje), 0.0, 1.0))
        n = (1 - t) ** 2 + t ** 2
        return (1 - t) / n, t / n
    return (1.0, 0.0) if que == 'brazo' else (0.0, 1.0)


def mayor(a, b):
    return a if np.linalg.norm(a) >= np.linalg.norm(b) else b


def empujes(arm, peor, cuadros, donde):
    """
    De lo que quedó hundido, cuánto hay que correr el codo y la muñeca de cada
    lado: {lado: {'codo', 'cuerpo', 'otra'}}, donde las dos últimas son de la
    muñeca: contra el cuerpo y contra la otra mano. De cada pieza del brazo, sólo
    su peor caso; y de un brazo contra el otro, el peor, mitad cada uno.
    `donde[lado]` son el codo y la muñeca de ahora, cuadro por cuadro.
    """
    escena = bpy.context.scene
    salida = {lado: {k: np.zeros(3) for k in ('codo', 'cuerpo', 'otra')} for lado in LADOS}
    visto, entre_brazos = set(), False
    for dist, f, punto, a, b, afuera in sorted(peor.values(), key=lambda c: -c[0]):
        tolerancia = chequeo.TOLERANCIA_EN_MANO if a in EN_QUE_MANO else chequeo.TOLERANCIA_CUERPO
        falta = dist - tolerancia / 2
        la, lb = lado_de(a), lado_de(b)
        if la and lb and la != lb:
            if entre_brazos:
                continue
            entre_brazos = True
            partes = ((la, a, afuera * falta / 2, 'otra'), (lb, b, -afuera * falta / 2, 'otra'))
        elif la and lb:
            continue                # la mano contra su propio brazo: no hay hacia dónde correrla
        elif la or lb:
            lado, tramo, del_cuerpo = (la, a, b) if la else (lb, b, a)
            if (lado, pieza(tramo)) in visto:
                continue
            visto.add((lado, pieza(tramo)))
            escena.frame_set(f)
            partes = ((lado, tramo, hacia_afuera(arm, del_cuerpo, punto, afuera if la else -afuera) * falta, 'cuerpo'),)
        else:
            continue
        i = cuadros.index(f)
        for lado, tramo, vector, contra in partes:
            al_codo, a_la_muneca = reparto(pieza(tramo), punto, donde[lado][0][i], donde[lado][1][i])
            salida[lado]['codo'] = mayor(salida[lado]['codo'], al_codo * vector)
            salida[lado][contra] = mayor(salida[lado][contra], a_la_muneca * vector)
    return salida


def tope(v, maximo=EMPUJE_MAXIMO):
    n = np.linalg.norm(v)
    return v if n <= maximo else v * (maximo / n)


def lugar(m):
    return m[:, :3, 3]


def largo_de(miembro, cadena=BRAZO):
    """El largo de un brazo: del hombro al codo más del codo a la muñeca."""
    a, b, c = (lugar(miembro[h]) for h in cadena)
    return float(np.linalg.norm(b - a, axis=1).mean() + np.linalg.norm(c - b, axis=1).mean())


def alcance(ref, propio):
    """Cuadro por cuadro, hasta dónde llega la muñeca de este cuerpo desde su hombro: estirado como en la pose, y un poco más."""
    estirado = np.linalg.norm(lugar(ref['Hand']) - lugar(ref['Arm']), axis=1) / largo_de(ref)
    return np.minimum(estirado + ESTIRA, ESTIRA_MAXIMO) * largo_de(propio)


def avance(ref, propio):
    """Cuánto tiene que arrimarse (hacia -Y) para llegar con las dos manos a donde las pone la pose."""
    for a in np.arange(0.0, AVANCE_MAXIMO + 1e-9, 0.005):
        hombro = {lado: lugar(propio[lado]['Arm']) + np.array([0.0, -a, 0.0]) for lado in LADOS}
        if all((np.linalg.norm(lugar(ref[lado]['Hand']) - hombro[lado], axis=1) <= alcance(ref[lado], propio[lado])).all() for lado in LADOS):
            break
    return float(a)


class Muslos:
    """Los muslos de un cuerpo, para apoyarle una mano encima."""

    def __init__(self, malla):
        partes = chequeo.partes(malla)
        es = [p.startswith('muslo') for p in partes]
        self.malla = malla
        self.caras = [tuple(c.vertices) for c in malla.data.polygons if all(es[v] for v in c.vertices)]

    def falta(self, arm, dg, manos):
        """
        Por lado, lo que le falta a la mano para apoyarse en su muslo: cuánto
        correrla al costado para quedar sobre el eje del muslo (la media del
        clip), cuánto aire tiene abajo (lo menos del clip; None si nunca tiene
        el muslo abajo) y cuánto puede ir hacia atrás sin llegar a la ingle.
        """
        costado, aire = {lado: [] for lado in LADOS}, {lado: None for lado in LADOS}
        a_la_ingle = {lado: [] for lado in LADOS}
        for f in chequeo.cuadros(arm, CADA):
            bpy.context.scene.frame_set(f)
            co = chequeo.vertices_mundo(self.malla, dg)
            arbol = BVHTree.FromPolygons(co.tolist(), self.caras)
            for lado in LADOS:
                mano = co[manos[lado]]
                a, b = (np.array(arm.matrix_world @ hueso(arm, lado + h).head) for h in ('UpLeg', 'Leg'))
                medio = mano.mean(axis=0)
                t = float(np.clip((medio[1] - a[1]) / (b[1] - a[1]), 0.0, 1.0)) if abs(b[1] - a[1]) > 1e-6 else 0.5
                costado[lado].append(a[0] + t * (b[0] - a[0]) - medio[0])
                a_la_ingle[lado].append(a[1] + MUSLO_LIBRE * (b[1] - a[1]) - medio[1])
                for x, y, z in mano:
                    toca, _, _, _ = arbol.ray_cast(Vector((x, y, z + 0.5)), Vector((0.0, 0.0, -1.0)))
                    if toca is not None and (aire[lado] is None or z - toca.z < aire[lado]):
                        aire[lado] = z - toca.z
        return {lado: (float(np.mean(costado[lado])), aire[lado], float(np.min(a_la_ingle[lado]))) for lado in LADOS}


class Panza:
    """Dónde descansan las manos del que no llega a sus muslos: sobre la panza."""

    def __init__(self, malla):
        self.malla = malla
        self.torso = np.array([p == 'torso' for p in chequeo.partes(malla)])

    def metas(self, arm, dg, tiene):
        """Por lado, cuadro por cuadro, las matrices de la mano y del codo que se quieren."""
        abajo = np.array([0.0, 0.0, -1.0])
        salida = {lado: {'Hand': tiene[lado]['Hand'].copy(), 'ForeArm': tiene[lado]['ForeArm'].copy()} for lado in LADOS}
        for i, f in enumerate(chequeo.cuadros(arm, CADA)):
            bpy.context.scene.frame_set(f)
            co = chequeo.vertices_mundo(self.malla, dg)[self.torso]
            a, b = (np.array(arm.matrix_world @ hueso(arm, n).head) for n in ('Spine', 'Spine1'))
            z = a[2] + PANZA_ALTO * (b[2] - a[2])
            hombro = {lado: tiene[lado]['Arm'][i, :3, 3] for lado in LADOS}
            medio = (hombro['Left'][0] + hombro['Right'][0]) / 2
            franja = co[(np.abs(co[:, 2] - z) < 0.02) & (np.abs(co[:, 0] - medio) < PANZA_ANCHO)]
            frente = franja[:, 1].min() - PANZA_AIRE        # adelante es -Y
            for lado in LADOS:
                s = np.sign(hombro[lado][0] - medio)
                m = salida[lado]['Hand'][i]
                rot = m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)
                # De la mano de la pose, apoyada en la rodilla, a la palma contra la panza
                # y los dedos hacia el medio y abajo.
                dedos = rot[:, 1]
                palma = abajo - (abajo @ dedos) * dedos
                palma /= np.linalg.norm(palma)
                quiere_dedos = np.array([-s, 0.0, -PANZA_DEDOS]) / np.hypot(1.0, PANZA_DEDOS)
                quiere_palma = np.array([0.0, 1.0, 0.0])
                de = np.column_stack([dedos, palma, np.cross(dedos, palma)])
                a_ = np.column_stack([quiere_dedos, quiere_palma, np.cross(quiere_dedos, quiere_palma)])
                m[:3, :3] = a_ @ de.T @ m[:3, :3]
                m[:3, 3] = (medio + s * PANZA_ANCHO, frente, z)
                # El codo, colgando del hombro y un poco afuera.
                arriba = np.linalg.norm(tiene[lado]['ForeArm'][i, :3, 3] - hombro[lado])
                salida[lado]['ForeArm'][i, :3, 3] = hombro[lado] + np.array([0.03 * s, 0.0, -0.97 * arriba])
        return salida


def escribir(ajuste, cadena, lado, salida):
    """Suma a `salida` los giros de un miembro, si alguno pasa del mínimo."""
    tres = {lado + h: ajuste[lado + h] for h in cadena if lado + h in ajuste}
    if not tres or max(angulo(q) for q in tres.values()) < GIRO_MINIMO:
        return
    for nombre, q in tres.items():
        q = q.normalized()
        if q.w < 0:
            q.negate()
        salida[nombre] = [round(q.x, 5), round(q.y, 5), round(q.z, 5), round(q.w, 5)]


def postura(modelo, pose):
    """Los giros de la postura de ese cuerpo en esa pose, como cuaterniones."""
    return {h: Quaternion(Vector(eje).normalized(), np.radians(g))
            for h, (eje, g) in POSTURA.get(modelo, {}).get(pose, {}).get('giros', {}).items()}


def ajustar(id_, manos, modelo='', pies_comunes=None):
    """
    Devuelve {pose: {'giros': {hueso: [x, y, z, w]}, 'cadera': [x, y, z]}} y lo que
    no pudo arreglar. `manos`: por pose con teclado, la altura común de las manos;
    `pies_comunes`: por pose, dónde pisa cada lado si no es donde lo pone la pose.
    """
    escena = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    referencia = traer(os.path.join(PERSONAJES, 'referencia', f'{id_}.glb'), f'{id_}_ref')
    pies = vertices_de(referencia[1], 'pie')
    quiere, pisa = {}, {}
    for pose in POSES:
        quiere[pose] = muestras(referencia[0], pose)
        pisa[pose] = lo_mas_bajo(referencia[0], referencia[1], dg, pies)
    sacar(*referencia)
    pisa.update(pies_comunes or {})

    arm, malla, acciones = traer(os.path.join(PERSONAJES, 'sin-ajuste', f'{id_}.glb'), id_)
    dg = bpy.context.evaluated_depsgraph_get()
    cuerpo = chequeo.Cuerpo(arm, malla)
    pies, dedos = vertices_de(malla, 'pie'), vertices_de(malla, 'mano')
    muslos, panza = Muslos(malla), Panza(malla)
    parado = arm.location.copy()
    al_hueso = np.linalg.inv(np.array(arm.matrix_world)[:3, :3])       # del mundo, a las unidades y los ejes de la cadera
    nueva, quedan = {}, []
    for pose in POSES:
        giros = Giros(acciones[pose])
        ajuste = postura(modelo, pose)
        giros.poner(ajuste)
        chequeo.usar_pose(arm, pose)

        # De pie, la cadera sube hasta que los pies pisan donde pisan los de la pose;
        # frente a un teclado, se arrima hasta llegar con las manos.
        cadera = np.array(POSTURA.get(modelo, {}).get(pose, {}).get('cadera', (0, 0, 0)), dtype=float)
        if pose in DE_PIE:
            hay = lo_mas_bajo(arm, malla, dg, pies)
            cadera[2] += float(np.mean([pisa[pose][lado] - hay[lado] for lado in LADOS]))
        if pose in CON_TECLADO:
            cadera[1] -= avance(quiere[pose], muestras(arm, pose))
        if cadera.any():
            arm.location = parado + Vector(cadera.tolist())
            bpy.context.view_layer.update()

        tiene = muestras(arm, pose)
        cuadros = chequeo.cuadros(arm, CADA)

        # Sentado, cada pie vuelve a donde lo apoya la pose: el tobillo, y la suela a su altura.
        suela = {}
        if pose not in DE_PIE:
            piernas = {lado: Brazo(tiene[lado], PIERNA) for lado in LADOS}
            sube = {lado: 0.0 for lado in LADOS}
            for _ in range(VUELTAS_DE_APOYO):
                for lado, pierna in piernas.items():
                    q = quiere[pose][lado]
                    tobillo = q['Foot'][:, :3, 3] + np.array([0.0, 0.0, sube[lado]])
                    p = pierna.resolver_desde_varios(tobillo, q['Leg'][:, :3, 3], PESO_RODILLA, PESO_TOBILLO, PESO_ATRAS)
                    ajuste[lado + 'UpLeg'] = cuaternion(p[:3])
                    ajuste[lado + 'Leg'] = cuaternion(p[3:])
                    ajuste[lado + 'Foot'] = pierna.giro_de_mano(p, q['Foot'])
                    suela[lado] = np.linalg.norm(pierna.con(p)[1] - tobillo, axis=1).max()
                giros.poner(ajuste)
                chequeo.usar_pose(arm, pose)
                hay = lo_mas_bajo(arm, malla, dg, pies)
                for lado in LADOS:
                    sube[lado] += pisa[pose][lado] - hay[lado]
            suela = {lado: (suela[lado], pisa[pose][lado] - hay[lado]) for lado in LADOS}

        meta = quiere[pose] if pose in CON_TECLADO else tiene
        brazos = {lado: Brazo(tiene[lado]) for lado in LADOS}
        # Lo que se sostiene con las dos manos se corre entero. Hoy nada: la taza y el
        # mate van en una (la tableta de antes iba en las dos).
        juntas = False
        corrido = {lado: [np.zeros(3), np.zeros(3)] for lado in LADOS}       # codo, muñeca
        peor, donde, lejos = {}, {}, {}
        baja = {lado: np.zeros(3) for lado in LADOS}
        en_la_panza = False
        codo_en_el_muslo = POSTURA.get(modelo, {}).get(pose, {}).get('codo_en_el_muslo', False)

        def poner_brazos():
            for lado, brazo in brazos.items():
                q = meta[lado]
                peso = PESO_CODO_CORRIDO if corrido[lado][0].any() or en_la_panza else PESO_CODO
                p = brazo.resolver(q['Hand'][:, :3, 3] + corrido[lado][1] + baja[lado], q['ForeArm'][:, :3, 3] + corrido[lado][0], peso)
                ajuste[lado + 'Arm'] = cuaternion(p[:3])
                ajuste[lado + 'ForeArm'] = cuaternion(p[3:])
                ajuste[lado + 'Hand'] = brazo.giro_de_mano(p, q['Hand'])
                codo, muneca, _ = brazo.con(p)
                donde[lado] = (codo, muneca)
                lejos[lado] = np.linalg.norm(muneca - q['Hand'][:, :3, 3], axis=1).max()
            giros.poner(ajuste)
            chequeo.usar_pose(arm, pose)

        # Sobre un teclado, las manos de los cuatro a la misma altura.
        if pose in CON_TECLADO:
            for _ in range(VUELTAS_DE_APOYO):
                poner_brazos()
                hay = lo_mas_bajo(arm, malla, dg, dedos, min)
                for lado in LADOS:
                    objetivo = manos[pose][lado] if isinstance(manos[pose], dict) else manos[pose]
                    baja[lado][2] += objetivo - hay[lado]
        # Sobre la pierna, cada mano se pone encima de su muslo y baja hasta apoyarse.
        if pose in SOBRE_LA_PIERNA:
            for _ in range(VUELTAS_DE_APOYO + 2):
                poner_brazos()
                for lado, (costado, aire, a_la_ingle) in muslos.falta(arm, dg, dedos).items():
                    if lado not in SOBRE_LA_PIERNA[pose]:
                        continue
                    baja[lado][0] += costado
                    if aire is not None:
                        baja[lado][2] -= aire - APOYO
                    # Si el brazo no llega tan lejos, la mano apoya más cerca de la cadera; pero no en la ingle.
                    al_hombro = (lugar(meta[lado]['Hand']) - lugar(tiene[lado]['Arm'])).mean(axis=0) + baja[lado]
                    llega = ESTIRA_MAXIMO * largo_de(tiene[lado])
                    if np.linalg.norm(al_hombro) > llega:
                        adelante = np.sqrt(max(llega ** 2 - al_hombro[0] ** 2 - al_hombro[2] ** 2, 0.0))
                        atras = np.sign(al_hombro[1]) * adelante - al_hombro[1]
                        baja[lado][1] += min(atras, max(a_la_ingle, 0.0))
                    baja[lado] = tope(baja[lado], APOYO_MAXIMO)
                    if codo_en_el_muslo:
                        # La mano, del lado de adentro del muslo: en la falda, no en la cadera.
                        baja[lado][0] -= MANO_ADENTRO if lado == 'Left' else -MANO_ADENTRO
                        # El codo, un antebrazo atrás de la muñeca y apenas afuera: no se abre.
                        ante = np.linalg.norm(lugar(tiene[lado]['Hand']) - lugar(tiene[lado]['ForeArm']), axis=1).mean()
                        afuera = CODO_AFUERA if lado == 'Left' else -CODO_AFUERA
                        quiere_codo = lugar(meta[lado]['Hand']) + baja[lado] + np.array((afuera, 0.95 * ante, 0.02))
                        corrido[lado][0] = (quiere_codo - lugar(meta[lado]['ForeArm'])).mean(axis=0)
            hasta = PANZA_ATRAS_RECOSTADO if postura(modelo, pose) else PANZA_ATRAS
            # A la panza van las dos o ninguna: con una sola apoyada, la otra tiene algo.
            if len(SOBRE_LA_PIERNA[pose]) == 2 and max(baja[lado][1] for lado in LADOS) > hasta:
                en_la_panza = True
                meta = panza.metas(arm, dg, tiene)
                baja = {lado: np.zeros(3) for lado in LADOS}
                corrido = {lado: [np.zeros(3), np.zeros(3)] for lado in LADOS}
        for vuelta in range(VUELTAS + 1):
            poner_brazos()
            peor = chequeo.probar_cuerpo(cuerpo, dg, CADA, pose)
            if vuelta == VUELTAS or not any(lado_de(c[3]) or lado_de(c[4]) for c in peor.values()):
                break
            mas = empujes(arm, peor, cuadros, donde)
            comun = max((mas[lado]['cuerpo'] for lado in LADOS), key=np.linalg.norm)
            for lado in LADOS:
                contra_el_cuerpo = comun if juntas else mas[lado]['cuerpo']
                corrido[lado][0] = tope(corrido[lado][0] + mas[lado]['codo'])
                corrido[lado][1] = tope(corrido[lado][1] + contra_el_cuerpo + mas[lado]['otra'])
            d, f, _, a, b, _ = max(peor.values(), key=lambda c: c[0])
            print(f'      {id_} {pose} vuelta {vuelta + 1}: {len(peor)} pares, el peor {a} {chequeo.cm(d)} cm en {b} (cuadro {f})', flush=True)

        de_la_pose = {}
        for h, q in postura(modelo, pose).items():
            q = q.normalized()
            de_la_pose[h] = [round(c, 5) for c in (q.x, q.y, q.z, q.w)]
        for lado in LADOS:
            escribir(ajuste, BRAZO, lado, de_la_pose)
            escribir(ajuste, PIERNA, lado, de_la_pose)
        nueva[pose] = {}
        if de_la_pose:
            nueva[pose]['giros'] = de_la_pose
        if np.linalg.norm(cadera) > 0.0005:
            x, y, z = al_hueso @ cadera
            nueva[pose]['cadera'] = [round(float(v) + 0.0, 3) for v in (x, z, -y)]       # a los ejes del glTF
        if not nueva[pose]:
            del nueva[pose]
        grados = max(np.degrees(angulo(q)) for q in ajuste.values())
        resumen = ', '.join(
            f'{LADOS[lado]} {lejos[lado] * 100:.1f} cm (corrida {np.linalg.norm(corrido[lado][1]) * 100:.1f}, el codo {np.linalg.norm(corrido[lado][0]) * 100:.1f})'
            for lado in LADOS)
        print(f'  {id_} {pose}: gira hasta {grados:.1f}°; la muñeca queda a {resumen} de donde {"la pose la quiere" if pose in CON_TECLADO else "caía"}', flush=True)
        if en_la_panza:
            print('       no llega a los muslos: las manos van a la panza', flush=True)
        elif pose in SOBRE_LA_PIERNA:
            print('       ' + ', '.join(f'la mano {LADOS[lado]} baja {-baja[lado][2] * 100:.1f} cm, va {abs(baja[lado][0]) * 100:.1f} al costado y {baja[lado][1] * 100:.1f} hacia atrás hasta la pierna' for lado in LADOS), flush=True)
        if suela:
            print('       ' + ', '.join(f'el tobillo {LADOS[lado]} a {t * 100:.1f} cm del suyo y la suela a {s * 100:+.1f}' for lado, (t, s) in suela.items()), flush=True)
        if cadera.any():
            print(f'       la cadera sube {cadera[2] * 100:+.1f} cm y se arrima {-cadera[1] * 100:.1f}', flush=True)
        if pose in CON_TECLADO:
            hay = lo_mas_bajo(arm, malla, dg, dedos, min)
            print('       ' + ', '.join(f'la mano {LADOS[lado]} baja hasta {hay[lado] * 100:.1f} cm' for lado in LADOS) + ' (los cuatro, a ' + (', '.join(f'{v * 100:.1f}' for v in manos[pose].values()) if isinstance(manos[pose], dict) else f'{manos[pose] * 100:.1f}') + ')', flush=True)
        for dist, f, _, a, b, _ in sorted(peor.values(), key=lambda c: -c[0]):
            print(f'       queda {a} {chequeo.cm(dist)} cm adentro de {b} (cuadro {f})', flush=True)
            quedan.append((id_, pose, a, b, dist))
        arm.location = parado
        escena.frame_set(1)
    sacar(arm, malla, acciones)
    return nueva, quedan


def comprobar(id_, tabla_del_modelo):
    """Lo más que se aparta el personaje como lo arma el sitio de lo que la tabla promete, en metros."""
    # preparar-cuarto usa el clip propio sin ajuste en sus tres salidas.
    # La tabla corresponde sólo a las poses compartidas.
    with open(os.path.join(PERSONAJES, 'propios.json'), encoding='utf-8') as f:
        propios = json.load(f)[id_]
    final = traer(os.path.join(PERSONAJES, f'{id_}.glb'), f'{id_}_final')
    hay = {pose: muestras(final[0], pose) for pose in POSES}
    sacar(*final)
    arm, malla, acciones = traer(os.path.join(PERSONAJES, 'sin-ajuste', f'{id_}.glb'), id_)
    parado = arm.location.copy()
    al_mundo = arm.matrix_world.to_3x3()
    # Un metro de palanca, en las unidades del hueso: así un giro distinto en la mano también se ve en la cuenta.
    m = 1.0 / arm.matrix_world.to_scale().x
    palanca = np.array([[0, 0, 0, 1], [m, 0, 0, 1], [0, m, 0, 1], [0, 0, m, 1]], dtype=float).T
    peor = 0.0
    for pose in POSES:
        de_la_pose = {} if pose in propios else tabla_del_modelo.get(pose, {})
        ajuste = {h: Quaternion((w, x, y, z)) for h, (x, y, z, w) in de_la_pose.get('giros', {}).items()}
        Giros(acciones[pose]).poner(ajuste)
        x, y, z = de_la_pose.get('cadera', (0.0, 0.0, 0.0))
        arm.location = parado + al_mundo @ Vector((x, -z, y))       # de los ejes del glTF
        bpy.context.view_layer.update()
        esperado = muestras(arm, pose)
        d = max(np.abs((esperado[lado][h] - hay[pose][lado][h]) @ palanca).max() for lado in LADOS for h in CADENA)
        print(f'  {id_} {pose}: {d * 1000:.2f} mm', flush=True)
        peor = max(peor, d)
    sacar(arm, malla, acciones)
    return peor


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    with open(os.path.join(PERSONAJES, 'modelos.json'), encoding='utf-8') as f:
        modelos = json.load(f)
    with open(TABLA, encoding='utf-8') as f:
        tabla = json.load(f)
    quienes = [a for a in ARGS if not a.startswith('--')] or list(modelos)
    # Con los PS1 preparados (la omisión), sin nombres se ajustan sólo ellos: los
    # demás se ajustaron antes y Fabricio sigue v2.
    if not [a for a in ARGS if not a.startswith('--')] and '--comprobar' not in ARGS:
        ps1 = [i for i in quienes if '-ps1/' in modelos[i]]
        if ps1:
            print(f'Con cuerpos PS1 preparados, se ajustan sólo {", ".join(ps1)}.')
            quienes = ps1

    if '--comprobar' in ARGS:
        peor = max(comprobar(id_, tabla.get(modelos[id_], {})) for id_ in quienes)
        if peor > 0.001:
            print(f'\nMAL: el sitio y la tabla se apartan {peor * 1000:.1f} mm. ¿Falta volver a correr preparar-cuarto.mjs?')
            sys.exit(1)
        print(f'\nEl sitio arma lo que la tabla promete (se apartan {peor * 1000:.2f} mm como mucho).')
        return

    autor = {AUTOR: modelos[AUTOR]} if AUTOR in modelos else modelos
    manos = {pose: altura_de_manos(autor, pose, por_lado=True) if pose in A_SU_MEDIDA else altura_de_manos(modelos, pose)
             for pose in CON_TECLADO}
    pies = {pose: altura_de_pies(next(iter(autor)), pose) for pose in A_SU_MEDIDA}
    quedan, nuevas = [], {}
    for id_ in quienes:
        nuevas[modelos[id_]], mal = ajustar(id_, manos, modelos[id_], pies)
        quedan += mal
    if '--sin-empujar' in ARGS:
        print('\nCon --sin-empujar no se escribe la tabla: es para mirar.')
        return
    # Se vuelve a leer: otra corrida puede haber escrito a los demás mientras tanto.
    with open(TABLA, encoding='utf-8') as f:
        tabla = {**json.load(f), **nuevas}
    # Sólo los modelos que el equipo usa hoy, y sólo los que necesitan algo. Un
    # cuerpo con dos versiones (PS1 y `?gente=v3`) conserva el ajuste de las dos.
    vigentes = os.path.join(PERSONAJES, 'vigentes.json')
    usados = set(modelos.values())
    if os.path.exists(vigentes):
        with open(vigentes, encoding='utf-8') as f:
            usados |= set(json.load(f))
    tabla = {modelo: tabla[modelo] for modelo in sorted(usados) if tabla.get(modelo)}
    with open(TABLA, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(tabla, f, indent=2)
        f.write('\n')
    print(f'\n{TABLA}')
    print(f'{len(quedan)} traspasos que el ajuste de brazos no saca.' if quedan else 'Nadie se atraviesa.')


if __name__ == '__main__':
    main()
