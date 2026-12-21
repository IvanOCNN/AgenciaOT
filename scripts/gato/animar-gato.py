"""
Los clips del gato, sobre `origen/gato/gato.blend`.

    blender --background origen/gato/gato.blend --python scripts/gato/animar-gato.py

Arma controles de IK para las cuatro patas, pone cada clip cuadro a cuadro con
funciones del tiempo (las patas que pisan quedan clavadas en el piso), los
hornea a los huesos que deforman y guarda el `.blend`. Los clips en bucle
terminan en el mismo cuadro en que empiezan; las transiciones empiezan y
terminan en una de las tres posturas (`PARADO`, `SENTADO`, `ECHADO`), así el
sitio las encadena sin saltos. Ver specs/gato.md.

| clip | segundos | bucle | de → a |
|---|---|---|---|
| caminar | 1,0 | sí | parado, en el lugar: avanza `PASO` por ciclo |
| parado | 3,0 | sí | parado |
| sentarse | 1,4 | no | parado → sentado (al revés, levantarse) |
| sentado | 4,0 | sí | sentado |
| lamerse | 4,4 | sí | sentado: sube la mano, la lame, se pasa la mano por la cara |
| acostarse | 1,6 | no | sentado → echado (al revés, se incorpora) |
| durmiendo | 6,0 | sí | echado, la cabeza sobre las manos |
| estirarse | 2,8 | no | parado → parado |
"""

import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Euler, Vector  # pyright: ignore[reportMissingImports]

FPS = 30
# Lo que avanza el cuerpo en un ciclo de caminar: el sitio lo mueve a PASO / DURACION m/s.
PASO, DURACION_PASO = 0.30, 1.0
APOYO = 0.6  # parte del ciclo que cada pata pisa
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

FK = ['cadera', 'lomo', 'pecho', 'cuello', 'cabeza', 'cola1', 'cola2', 'cola3', 'cola4', 'cola5', 'oreja.L', 'oreja.R']
LADOS = ('L', 'R')


def V(*a):
    return Vector(a)


def lerp(a, b, t):
    if isinstance(a, Vector):
        return a.lerp(b, t)
    if isinstance(a, tuple):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return a + (b - a) * t


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def mezclar(p, q, t):
    return {k: lerp(p[k], q[k], t) for k in p}


def espejar(lado, v):
    return Vector((v.x if lado == 'L' else -v.x, v.y, v.z))


# --------------------------------------------------------------------------
# Las tres posturas. Rotaciones en grados, con ejes del mundo en el marco de
# cada hueso: +X baja la nariz (o sube la cola), +Z gira a la izquierda del gato.
# Las posiciones de las patas son del lado izquierdo (+X); el derecho se espeja.
# --------------------------------------------------------------------------

def postura(**k):
    base = {
        'cadera_loc': V(0, 0, 0), 'cadera': (0, 0, 0), 'lomo': (0, 0, 0), 'pecho': (0, 0, 0),
        'cuello': (0, 0, 0), 'cabeza': (0, 0, 0),
        'cola1': (0, 0, 0), 'cola2': (0, 0, 0), 'cola3': (0, 0, 0), 'cola4': (0, 0, 0), 'cola5': (0, 0, 0),
        'oreja.L': (0, 0, 0), 'oreja.R': (0, 0, 0),
    }
    for lado in LADOS:
        base.update({
            f'ik_mano.{lado}': espejar(lado, V(0.040, -0.115, 0.031)),
            f'ik_dedo.{lado}': espejar(lado, V(0.040, -0.138, 0.008)),
            f'polo_del.{lado}': espejar(lado, V(0.05, 0.10, 0.10)),
            f'ik_talon.{lado}': espejar(lado, V(0.045, 0.152, 0.048)),
            f'ik_pata.{lado}': espejar(lado, V(0.045, 0.131, 0.012)),
            f'polo_tras.{lado}': espejar(lado, V(0.05, -0.10, 0.12)),
        })
    for clave, valor in k.items():
        clave = clave.replace('__', '.')
        if clave.endswith('.X'):  # las dos patas a la vez, con el espejo
            for lado in LADOS:
                base[clave[:-1] + lado] = espejar(lado, valor)
        else:
            base[clave] = valor
    return base


COLA_ARRIBA = dict(cola1=(38, 0, 0), cola2=(8, 0, 0), cola3=(-8, 0, 0), cola4=(-14, 0, 0), cola5=(-18, 0, 0))

PARADO = postura(cuello=(4, 0, 0), cabeza=(-2, 0, 0), **COLA_ARRIBA)

# La muñeca tiene que quedar al alcance de los dos huesos del brazo.
# El lomo se curva sobre el anca y es el cuello el que levanta la cabeza.
SENTADO = postura(
    cadera_loc=V(0, 0.012, -0.072), cadera=(-48, 0, 0), lomo=(25, 0, 0), pecho=(17, 0, 0),
    cuello=(-32, 0, 0), cabeza=(36, 0, 0),
    # La cola baja al piso y da la vuelta por la derecha hasta las manos.
    cola1=(40, 0, -12), cola2=(27, 0, -38), cola3=(0, 0, -44), cola4=(0, 0, -40), cola5=(0, 0, -30),
    ik_mano__X=V(0.036, -0.115, 0.031), ik_dedo__X=V(0.036, -0.138, 0.008),
    ik_pata__X=V(0.062, 0.004, 0.012), ik_talon__X=V(0.062, 0.025, 0.048),
    polo_tras__X=V(0.09, -0.12, 0.14),
)

# Echado en bollo: las manos dobladas debajo del pecho, que descansa sobre ellas. Con
# las manos estiradas adelante parecía al acecho, no echado.
ECHADO = postura(
    cadera_loc=V(0, 0.01, -0.088), cadera=(1, 0, 0), lomo=(0, 0, 0), pecho=(-4, 0, 0),
    cuello=(10, 0, 0), cabeza=(-6, 0, 0),
    cola1=(-8, 0, -30), cola2=(0, 0, -40), cola3=(0, 0, -40), cola4=(0, 0, -36), cola5=(0, 0, -25),
    ik_mano__X=V(0.034, -0.111, 0.045), ik_dedo__X=V(0.034, -0.101, 0.026), polo_del__X=V(0.06, 0.10, 0.0),
    ik_pata__X=V(0.072, 0.036, 0.012), ik_talon__X=V(0.072, 0.057, 0.048), polo_tras__X=V(0.14, -0.10, 0.10),
)


# --------------------------------------------------------------------------
# Los clips: una función del tiempo que devuelve la postura de ese instante
# --------------------------------------------------------------------------

def caminar(t):
    """Andar lateral: pata trasera, delantera del mismo lado, y después el otro lado."""
    f = (t / DURACION_PASO) % 1.0
    w = 2 * math.pi * f
    p = dict(PARADO)
    p['cadera_loc'] = V(0, 0.003 * math.sin(2 * w), -0.012 + 0.004 * math.cos(2 * w))
    p['cadera'] = (0, 2.5 * math.sin(w + 1.2), 3.0 * math.sin(w))
    # En el doble apoyo delantero se abren más los brazos. Bajar los hombros
    # durante ese tramo permite alcanzar las dos huellas sin acortar el paso.
    baja = 5.5 + 3.5 * math.cos(2 * w - 1.2 * math.pi)
    p['lomo'] = (baja, 0, -2.0 * math.sin(w))
    p['pecho'] = (0, -1.5 * math.sin(w + 1.2), -2.0 * math.sin(w))
    # La cabeza casi quieta: el cuello devuelve lo que se mueve el cuerpo.
    p['cuello'] = (8 - baja, 0, 3.5 * math.sin(w))
    p['cabeza'] = (-6 + 1.5 * math.sin(2 * w), 0, 0)
    for i in range(5):
        base = COLA_ARRIBA[f'cola{i + 1}']
        p[f'cola{i + 1}'] = (base[0] + 3 * math.sin(2 * w - i * 0.5), 0, (6 + 2 * i) * math.sin(w - 0.6 * i))
    largo = APOYO * PASO
    for lado, (fase_tras, fase_del) in {'L': (0.0, 0.25), 'R': (0.5, 0.75)}.items():
        for parte, fase, centro, alto in (('tras', fase_tras, 0.130, 0.032), ('del', fase_del, -0.136, 0.038)):
            q = (f - fase) % 1.0
            if q < APOYO:  # pisando: la pata va para atrás a la velocidad del cuerpo y no patina
                y, z, s = centro - largo / 2 + PASO * q / DURACION_PASO * DURACION_PASO, 0.0, 0.0
            else:
                s = (q - APOYO) / (1 - APOYO)
                y = centro + largo / 2 - largo * suave(s)
                z = alto * math.sin(math.pi * s)
            x = 0.036 if parte == 'del' else 0.042
            if parte == 'del':
                dedo = espejar(lado, V(x, y, 0.008 + z))
                # En el aire la mano cuelga doblada; pisando, la muñeca va arriba del dedo.
                muneca = dedo + V(0, 0.022, 0.023) + V(0, -0.006, 0.010) * math.sin(math.pi * s)
                if s > 0:
                    dedo = muneca + V(0, 0.010, -0.030).lerp(V(0, -0.022, -0.023), 1 - math.sin(math.pi * s))
                p[f'ik_dedo.{lado}'], p[f'ik_mano.{lado}'] = dedo, muneca
            else:
                pata = espejar(lado, V(x, y, 0.012 + z))
                # Al despegar se levanta el talón.
                talon = pata + V(0, 0.021, 0.036) + V(0, -0.004, 0.010) * math.sin(math.pi * s)
                p[f'ik_pata.{lado}'], p[f'ik_talon.{lado}'] = pata, talon
    return p


def parado(t):
    """Quieto, respirando; mira a un lado y mueve la cola despacio."""
    w = 2 * math.pi * t / 3.0
    p = dict(PARADO)
    p['lomo'] = (0.8 * math.sin(2 * w), 0, 0)
    p['cadera_loc'] = V(0, 0, min(0, .002 * math.sin(2 * w)))
    p['cuello'] = (4, 0, 6 * math.sin(w))
    p['cabeza'] = (-2 + 1.5 * math.sin(w + 0.7), 0, 3 * math.sin(w))
    for i in range(5):
        base = COLA_ARRIBA[f'cola{i + 1}']
        p[f'cola{i + 1}'] = (base[0], 0, (4 + 3 * i) * math.sin(w - 0.7 * i))
    p['oreja.L'] = (0, 0, 10 * max(0.0, math.sin(2 * w)) ** 8)
    return p


def sentarse(t):
    """De parado a sentado. Las traseras dan un paso corto adelante mientras baja el anca."""
    d = 1.4
    p = mezclar(PARADO, SENTADO, suave(t / d))
    for lado in LADOS:
        s = suave(min(1.0, t / (d * 0.65)))
        a, b = PARADO[f'ik_pata.{lado}'], SENTADO[f'ik_pata.{lado}']
        arco = V(0, 0, 0.018 * math.sin(math.pi * s))
        p[f'ik_pata.{lado}'] = a.lerp(b, s) + arco
        p[f'ik_talon.{lado}'] = PARADO[f'ik_talon.{lado}'].lerp(SENTADO[f'ik_talon.{lado}'], s) + arco
    return p


def sentado(t):
    """Sentado, mirando: la cola marca el tiempo con la punta y una oreja se va hacia atrás."""
    w = 2 * math.pi * t / 4.0
    p = dict(SENTADO)
    p['pecho'] = (SENTADO['pecho'][0] + 0.8 * math.sin(2 * w), 0, 0)
    p['cuello'] = (SENTADO['cuello'][0], 0, 8 * math.sin(w))
    p['cabeza'] = (SENTADO['cabeza'][0] + 2 * math.sin(w + 1), 0, 4 * math.sin(w + 0.3))
    p['cola5'] = (0, 0, -30 + 14 * math.sin(2 * w))
    p['cola4'] = (0, 0, -40 + 6 * math.sin(2 * w - 0.6))
    p['oreja.R'] = (0, 0, -18 * max(0.0, math.sin(w + 2.0)) ** 10)
    return p


def boca(p):
    """Dónde queda la boca con esta postura, para llevarle la mano."""
    return evaluar_hueso(p, 'cabeza', 0.85) + V(0, 0, -0.016)


BOCA = HOMBRO = None
BRAZO = 0.92 * (0.076 + 0.060)  # hasta dónde llega la muñeca desde el hombro, con un poco de codo


def cabeza_lamiendo(p, inclina, lame):
    """
    La cabeza baja, gira a la mano derecha y se ladea; `lame` es el lengüetazo, de 0 a 1.
    Girada así, la boca sale al costado y la mano con ella: de frente se ven las dos
    al lado del pecho, no una detrás de la otra.
    """
    p['cuello'] = (SENTADO['cuello'][0] + 18 * inclina + 5 * lame, 0, -20 * inclina)
    p['cabeza'] = (SENTADO['cabeza'][0] + 8 * inclina + 9 * lame, 14 * inclina, -26 * inclina)
    p['pecho'] = (SENTADO['pecho'][0] + 6 * inclina, 0, -9 * inclina)
    return p


def alcanzable(punto):
    d = punto - HOMBRO
    return HOMBRO + d * min(1.0, BRAZO / d.length)


def lamerse(t):
    """
    Sentado: sube la mano derecha a la boca, la lame en seis lengüetazos con la
    cabeza que baja y sube, y se la pasa dos veces por la cara. Baja la mano.
    """
    d = 4.4
    p = dict(sentado(t * 4.0 / d))
    sube = suave(t / 0.5) * (1 - suave((t - (d - 0.5)) / 0.5))
    # Los lengüetazos: la cabeza baja hacia la mano y vuelve, rápido al bajar.
    lame = 0.0
    if 0.55 < t < 2.9:
        u = (t - 0.55) / (2.35 / 6) % 1.0
        lame = math.sin(math.pi * u ** 0.7)
    cabeza_lamiendo(p, sube, lame)
    # La mano arriba, con las almohadillas para la boca: la muñeca abajo y el dedo arriba.
    muneca = BOCA + V(0.004, 0.030, -0.030)
    dedo = BOCA + V(0.006, 0.004, 0.000) + V(0, 0, -0.004) * lame
    cara = (t - 3.0) / 0.9  # la pasada por la cara: de la boca a detrás de la oreja, dos veces
    if 0 < cara < 1:
        k = math.sin(math.pi * ((cara * 2) % 1.0))
        muneca = muneca + V(-0.010, 0.018, 0.024) * k
        dedo = dedo + V(-0.018, 0.026, 0.036) * k
        p['cabeza'] = (p['cabeza'][0] - 12 * k, p['cabeza'][1], p['cabeza'][2] - 10 * k)  # sin perder el ladeo
        p['oreja.R'] = (0, 0, -25 * k)
    muneca = alcanzable(muneca)
    dedo = muneca + (dedo - muneca).normalized() * 0.034
    p['ik_mano.R'] = SENTADO['ik_mano.R'].lerp(muneca, sube)
    p['ik_dedo.R'] = SENTADO['ik_dedo.R'].lerp(dedo, sube)
    p['polo_del.R'] = SENTADO['polo_del.R'].lerp(V(-0.16, 0.02, 0.0), sube)
    return p


def acostarse(t):
    """De sentado a echado: recoge las manos bajo el pecho mientras baja."""
    d = 1.6
    s = suave(t / d)
    p = mezclar(SENTADO, ECHADO, s)
    for lado in LADOS:
        k = suave(min(1.0, t / (d * 0.6)))
        arco = V(0, 0, 0.02 * math.sin(math.pi * k))
        p[f'ik_mano.{lado}'] = SENTADO[f'ik_mano.{lado}'].lerp(ECHADO[f'ik_mano.{lado}'], k) + arco
        p[f'ik_dedo.{lado}'] = SENTADO[f'ik_dedo.{lado}'].lerp(ECHADO[f'ik_dedo.{lado}'], k) + arco
    return p


def durmiendo(t):
    """Echado, la cabeza baja sobre las manos: respira y cada tanto mueve una oreja."""
    w = 2 * math.pi * t / 6.0
    resp = math.sin(3 * w)  # tres respiraciones en el bucle
    p = dict(ECHADO)
    p['cadera_loc'] = ECHADO['cadera_loc'] + V(0, 0, 0.0015 * resp)
    p['lomo'] = (-1.2 * resp, 0, 0)
    p['pecho'] = (-4 + 1.0 * resp, 0, 0)
    # La cabeza baja hasta casi apoyar el mentón y se tuerce hacia un lado, como enroscado.
    p['cuello'] = (34, 0, 14)
    p['cabeza'] = (30, -10, 16)
    p['oreja.L'] = (0, 0, 16 * max(0.0, math.sin(w + 1.0)) ** 16)
    p['cola5'] = (0, 0, -25 + 8 * math.sin(w))
    return p


def estirarse(t):
    """Las manos bien adelante, el pecho al piso y el anca arriba; se sostiene y vuelve."""
    ida, vuelta = suave(t / 0.9), suave((t - 1.8) / 1.0)
    k = ida * (1 - vuelta)
    estirado = postura(
        cadera_loc=V(0, 0.02, 0.009), cadera=(26, 0, 0), lomo=(10, 0, 0), pecho=(16, 0, 0),
        cuello=(-44, 0, 0), cabeza=(-10, 0, 0),
        cola1=(62, 0, 0), cola2=(10, 0, 0), cola3=(-4, 0, 0), cola4=(-10, 0, 0), cola5=(-16, 0, 0),
        # El pecho baja y los codos quedan cerca del piso: el antebrazo se apoya plano y la
        # mano, más corta que el brazo entero, deja doblar el codo. Estirada del todo parecía un palo.
        ik_mano__X=V(0.042, -0.164, 0.031), ik_dedo__X=V(0.042, -0.187, 0.008), polo_del__X=V(0.06, 0.05, 0.0),
        oreja__L=(0, 0, -12), oreja__R=(0, 0, 12),
    )
    p = mezclar(PARADO, estirado, k)
    # Las manos se adelantan al pecho para que los codos no atraviesen el piso.
    anticipo = 0.024 * math.sin(math.pi * k)
    # Mientras sostiene, amasa: una mano y después la otra empujan y se encogen.
    sostiene = suave((t - 0.7) / 0.3) * (1 - suave((t - 1.7) / 0.3))
    for i, lado in enumerate(LADOS):
        amasa = sostiene * max(0.0, math.sin(2 * math.pi * (t - 0.8) / 0.5 + math.pi * i))
        delta = V(0, -anticipo - 0.010 * amasa, 0.006 * amasa)
        for control in ('ik_mano', 'ik_dedo'):
            n = f'{control}.{lado}'
            p[n] = p[n] + delta
    return p


CLIPS = [
    ('caminar', DURACION_PASO, caminar),
    ('parado', 3.0, parado),
    ('sentarse', 1.4, sentarse),
    ('sentado', 4.0, sentado),
    ('lamerse', 4.4, lamerse),
    ('acostarse', 1.6, acostarse),
    ('durmiendo', 6.0, durmiendo),
    ('estirarse', 2.8, estirarse),
]

# --------------------------------------------------------------------------
# Blender: controles, aplicar una postura, hornear
# --------------------------------------------------------------------------

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
malla = next(o for o in bpy.data.objects if o.type == 'MESH')


def controles():
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for lado in LADOS:
        for nombre in ('ik_mano', 'ik_dedo', 'polo_del', 'ik_talon', 'ik_pata', 'polo_tras'):
            n = f'{nombre}.{lado}'
            if n in eb:
                continue
            p = PARADO[n]
            b = eb.new(n)
            b.head, b.tail = p, p + V(0, 0, 0.03)
            b.parent = eb['raiz']
            b.use_deform = False
    bpy.ops.object.mode_set(mode='POSE')
    pb = arm.pose.bones
    for lado in LADOS:
        for hueso, objetivo, polo in ((f'antebrazo.{lado}', f'ik_mano.{lado}', f'polo_del.{lado}'),
                                       (f'pierna.{lado}', f'ik_talon.{lado}', f'polo_tras.{lado}')):
            c = pb[hueso].constraints.get('IK') or pb[hueso].constraints.new('IK')
            c.target, c.subtarget = arm, objetivo
            c.pole_target, c.pole_subtarget = arm, polo
            c.chain_count = 2
            c.mute = False
        for hueso, objetivo in ((f'mano.{lado}', f'ik_dedo.{lado}'), (f'tarso.{lado}', f'ik_pata.{lado}')):
            c = pb[hueso].constraints.get('Damped Track') or pb[hueso].constraints.new('DAMPED_TRACK')
            c.target, c.subtarget = arm, objetivo
            c.mute = False


def poner_rot(pb, grados):
    M = pb.bone.matrix_local.to_3x3()
    R = Euler([math.radians(g) for g in grados], 'XYZ').to_matrix()
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = (M.inverted() @ R @ M).to_quaternion()


def poner_loc(pb, delta):
    pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(delta)


def aplicar(p):
    pbs = arm.pose.bones
    for n in FK:
        poner_rot(pbs[n], p[n])
    poner_loc(pbs['cadera'], p['cadera_loc'])
    for n, v in p.items():
        if n.startswith(('ik_', 'polo_')):
            poner_loc(pbs[n], v - pbs[n].bone.head_local)


def evaluar_hueso(p, hueso, a_lo_largo):
    aplicar(p)
    bpy.context.view_layer.update()
    pb = arm.pose.bones[hueso]
    return (pb.head + (pb.tail - pb.head) * a_lo_largo).copy()


def al_piso(p, grupos, z=0.007):
    """Corre la cadera en z hasta que lo más bajo de esos grupos quede a `z` del piso."""
    nombres = {g.index: g.name for g in malla.vertex_groups}
    elegidos = [v.index for v in malla.data.vertices
                if v.groups and nombres[max(v.groups, key=lambda g: g.weight).group] in grupos]
    q = dict(p)
    for _ in range(3):
        aplicar(q)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        ev = malla.evaluated_get(dg)
        me = ev.to_mesh()
        bajo = min((malla.matrix_world @ me.vertices[i].co).z for i in elegidos)
        ev.to_mesh_clear()
        q['cadera_loc'] = q['cadera_loc'] + V(0, 0, z - bajo)
    print(f'[gato] al piso: cadera z {q["cadera_loc"].z:+.3f}')
    return q


def angulo_de_polo():
    """El ángulo de polo que deja cada pata como en reposo: se prueba, no se adivina."""
    pbs = arm.pose.bones
    for lado in LADOS:
        for hueso in (f'antebrazo.{lado}', f'pierna.{lado}'):
            c = pbs[hueso].constraints['IK']
            mejor = None
            for g in range(-180, 180, 5):
                c.pole_angle = math.radians(g)
                aplicar(PARADO)
                bpy.context.view_layer.update()
                err = sum((arm.pose.bones[b].matrix.col[0].xyz - arm.pose.bones[b].bone.matrix_local.col[0].xyz).length
                          for b in (hueso, pbs[hueso].parent.name))
                if mejor is None or err < mejor[0]:
                    mejor = (err, g)
            c.pole_angle = math.radians(mejor[1])
            print(f'[gato] polo de {hueso}: {mejor[1]}° (error {mejor[0]:.3f})')


def seleccionar_deforman():
    for b in arm.data.bones:
        sel = b.use_deform
        try:
            arm.pose.bones[b.name].select = sel
        except AttributeError:
            b.select = sel


#: Cuándo parpadea despierto, en segundos de cada clip. Caminando no: dura 1 s y
#: parpadearía en cada paso. Lamiéndose, además, los cierra en la pasada por la cara (`parpados`).
PARPADEOS = {
    'parado': [1.1],
    'sentado': [0.7, 2.6, 2.85],
    'lamerse': [0.3],
    'sentarse': [0.9],
}
PARPADEO = 0.17  # lo que dura cerrado, como un gato que no tiene apuro


def parpados(nombre, t):
    """
    Cuánto tapan los párpados: dormido, del todo; al acostarse se cierran al final;
    estirándose, mientras sostiene; lamiéndose, en la pasada por la cara; despierto, en
    los parpadeos. Un valor intermedio no entorna el ojo: la cáscara queda adentro de la
    cabeza hasta casi 1, así que la rampa de `acostarse` sólo la hace aparecer al final.
    """
    if nombre == 'durmiendo':
        return 1.0
    if nombre == 'acostarse':
        return max(0.001, suave((t - 1.0) / 0.5))
    if nombre == 'lamerse' and 3.0 <= t < 3.9:
        return 1.0
    if nombre == 'estirarse':
        return 1.0 if 0.75 < t < 1.75 else 0.001
    for p in PARPADEOS.get(nombre, ()):
        if p <= t < p + PARPADEO:
            return 1.0
    return 0.001


def hornear(nombre, dur, f):
    n = round(dur * FPS)
    viejo = bpy.data.actions.get(nombre)
    if viejo:
        bpy.data.actions.remove(viejo)
    ctl = bpy.data.actions.new(f'ctl_{nombre}')
    arm.animation_data_create()
    arm.animation_data.action = ctl
    # Sin acción sobre las patas, la IK empieza desde el último clip horneado.
    # Dejarla partir siempre del mismo reposo evita que se inviertan las manos.
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    claves = [b for b in arm.pose.bones if b.name in FK or b.name.startswith(('ik_', 'polo_'))]
    for fr in range(n + 1):
        aplicar(f(fr / FPS))
        for pb in claves:
            pb.keyframe_insert('rotation_quaternion', frame=fr)
            pb.keyframe_insert('location', frame=fr)
        ojos = arm.pose.bones['parpados']
        ojos.scale = (parpados(nombre, fr / FPS),) * 3
        ojos.keyframe_insert('scale', frame=fr)
    seleccionar_deforman()
    bpy.ops.nla.bake(frame_start=0, frame_end=n, only_selected=True, visual_keying=True,
                     clear_constraints=False, use_current_action=False, bake_types={'POSE'})
    hecho = arm.animation_data.action
    hecho.name = nombre
    hecho.use_fake_user = True
    bpy.data.actions.remove(ctl)
    print(f'[gato] {nombre}: {n + 1} cuadros')


def main():
    global BOCA
    bpy.context.scene.render.fps = FPS
    controles()
    angulo_de_polo()
    global SENTADO, ECHADO
    SENTADO = al_piso(SENTADO, {'cadera'}, z=0.001)
    ECHADO = al_piso(ECHADO, {'lomo', 'pecho', 'cadera'}, z=0.022)
    global HOMBRO
    lamiendo = cabeza_lamiendo(dict(SENTADO), 1.0, 0.5)
    BOCA = boca(lamiendo)
    HOMBRO = evaluar_hueso(lamiendo, 'brazo.R', 0.0)
    print('[gato] boca lamiendo', tuple(round(v, 3) for v in BOCA), 'a', round((BOCA - HOMBRO).length, 3), 'del hombro')
    solo = set(ARGS)
    for nombre, dur, f in CLIPS:
        if not solo or nombre in solo:
            hornear(nombre, dur, f)
    arm.animation_data.action = None
    # Los clips ya tienen la IK adentro: con los controles prendidos, los pisaría.
    for pb in arm.pose.bones:
        for c in pb.constraints:
            c.mute = True
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.wm.save_mainfile()


main()
