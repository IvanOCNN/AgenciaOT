"""
El gato del estudio: malla PS1, rig propio y textura pintada.

    blender --background --factory-startup --python scripts/gato/modelar-gato.py

Arma `origen/gato/gato.blend` y `origen/gato/gato-textura.png` de cero. Como
`modelar-ps1.py`, **pisa los dos**: una vez que alguien los toca a mano, no se
corre más. Los clips los hace `animar-gato.py`, sobre ese `.blend`.

El gato mira a -Y (al exportar, +Z de three), parado en z = 0, en metros. Se
arma por anillos, como la gente: del anca a la nariz, una oreja y una
pata de cada par, y el espejo pone la otra mitad, que comparte la textura. La
cola va en el medio y no se espeja.

Pelaje: atigrado beige, con hocico y medias blancas. Ver
specs/gato.md.
"""

import math
import os

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ORIGEN = os.path.join(RAIZ, 'origen', 'gato')
LADO = 256

# --------------------------------------------------------------------------
# Las piezas
# --------------------------------------------------------------------------


class Pieza:
    """Vértices con su UV (en el rectángulo de la pieza), sus pesos y lo que pinta la textura."""

    def __init__(self, nombre, rect, espejo=True):
        self.nombre, self.rect, self.espejo = nombre, rect, espejo
        self.v, self.uv, self.a, self.t, self.w, self.f, self.planas = [], [], [], [], [], [], set()

    def vert(self, p, uv, a, t, w):
        u0, v0, u1, v1 = self.rect
        self.v.append(Vector(p))
        self.uv.append((u0 + (u1 - u0) * uv[0], v0 + (v1 - v0) * uv[1]))
        self.a.append(a)
        self.t.append(t)
        self.w.append(w)
        return len(self.v) - 1

    def cara(self, idx, adentro, plana=False):
        """Una cara, girada para que mire afuera de `adentro`."""
        ps = [self.v[i] for i in idx]
        n = (ps[1] - ps[0]).cross(ps[2] - ps[0])
        if len(ps) == 4:
            n += (ps[2] - ps[0]).cross(ps[3] - ps[0])
        c = sum(ps, Vector()) / len(ps)
        if n.dot(c - Vector(adentro)) < 0:
            idx = list(reversed(idx))
        self.f.append(tuple(idx))
        if plana:
            self.planas.add(len(self.f) - 1)


# Escala original del rig y de las extremidades. El tronco ya está en metros.
LARGO = 0.92
CABEZA, CENTRO_CABEZA = 1.13, Vector((0, -0.237, 0.316))
BAJA = 0.025  # el cuerpo baja y las patas se acortan: de patas largas parecía un galgo
CENTRO_NUEVO = Vector((0, -0.237 * LARGO - 0.006, 0.322 - BAJA))


def bajar(z):
    s = min(1.0, max(0.0, (z - 0.02) / 0.10))
    return z - BAJA * s * s * (3 - 2 * s)


def forma(parte, p):
    p = Vector(p)
    if parte == 'tronco':
        return p
    if parte == 'parpado':
        # Se despega 3 mm sobre el iris y vuelve a la piel en el borde.
        t = suave(.0, .012, p.x) * suave(-.291, -.279, p.y) * suave(-.237, -.254, p.y)
        return p + Vector((.0018 * t, -.0005 - .0019 * t, .0003 * t))
    if parte in ('cabeza', 'oreja'):
        return CENTRO_NUEVO + (p - CENTRO_CABEZA) * CABEZA
    return Vector((p.x, p.y * LARGO, bajar(p.z)))


def tubo(pz, anillos, nseg=6, inicio=math.pi, horizontal=False):
    """
    Un tubo cerrado. Cada anillo: (centro, eje, radio x, radio y, pesos). La costura va del
    lado de `inicio` (por omisión, -X: la cara de adentro de la pata).
    """
    largo = [0.0]
    for a0, a1 in zip(anillos, anillos[1:]):
        largo.append(largo[-1] + (Vector(a1[0]) - Vector(a0[0])).length)
    total = largo[-1] or 1
    margen = 0.04
    filas = []

    def uv(u, v):
        return (v, u) if horizontal else (u, v)

    for i, (c, eje, rx, ry, pesos) in enumerate(anillos):
        c, eje = Vector(c), Vector(eje).normalized()
        lado = Vector((1, 0, 0))
        lado = (lado - eje * lado.dot(eje)).normalized()
        otro = eje.cross(lado).normalized()
        fila = []
        for k in range(nseg + 1):
            th = inicio + 2 * math.pi * k / nseg
            p = c + lado * (rx * math.cos(th)) + otro * (ry * math.sin(th))
            v = margen + (1 - 2 * margen) * largo[i] / total
            fila.append(pz.vert(p, uv(margen + (1 - 2 * margen) * k / nseg, v),
                                360 * k / nseg, largo[i] / total, pesos))
        filas.append(fila)
    for i in range(len(filas) - 1):
        eje = (Vector(anillos[i][0]) + Vector(anillos[i + 1][0])) / 2
        for k in range(nseg):
            pz.cara([filas[i][k], filas[i][k + 1], filas[i + 1][k + 1], filas[i + 1][k]], eje)
    for i, signo, v in ((0, -1, .015), (-1, 1, .985)):
        c, eje, _rx, _ry, pesos = anillos[i]
        c, eje = Vector(c), Vector(eje).normalized() * signo
        if i == -1 and pz.nombre.startswith('pata'):
            # La planta tiene proyección propia. Al soldar los bordes,
            # Blender conserva las coordenadas UV de cada cara.
            planta = Pieza('planta', atlas(146 if pz.nombre == 'pata_del' else 202, 141, 52, 46))
            for k in range(nseg):
                u = -math.cos(2 * math.pi * k / nseg)
                h = math.sin(2 * math.pi * k / nseg)
                planta.vert(pz.v[filas[i][k]], (.5 + .45 * u, .5 + .48 * h), u, h, pesos)
            centro = planta.vert(c + eje * .004, (.5, .5), 0, 0, pesos)
            for k in range(nseg):
                planta.cara([k, (k + 1) % nseg, centro], c - eje * .02, plana=True)
            return planta
        centro = pz.vert(c + eje * 0.004, uv(0.5, v), 0, abs(i), pesos)
        for k in range(nseg):
            pz.cara([filas[i][k], filas[i][k + 1], centro], c - eje * 0.02, plana=True)


# Los huesos: (nombre, cabeza, cola, padre, deforma).
HUESOS = [
    ('raiz', (0, 0, 0), (0, -0.1, 0), None, False),
    ('cadera', (0, 0.06, 0.205), (0, 0.18, 0.215), 'raiz', True),
    ('lomo', (0, 0.06, 0.205), (0, -0.04, 0.205), 'cadera', True),
    ('pecho', (0, -0.04, 0.205), (0, -0.14, 0.222), 'lomo', True),
    ('cuello', (0, -0.14, 0.222), (0, -0.195, 0.29), 'pecho', True),
    ('cabeza', (0, -0.195, 0.29), (0, -0.29, 0.3), 'cuello', True),
    ('oreja.L', (0.033, -0.222, 0.35), (0.04, -0.219, 0.392), 'cabeza', True),
    # Los párpados se escalan desde adentro de la cabeza: en cero no se ven, en uno tapan los ojos.
    ('parpados', (0, -0.232, 0.316), (0, -0.262, 0.316), 'cabeza', True),
    ('brazo.L', (0.045, -0.13, 0.19), (0.045, -0.118, 0.115), 'pecho', True),
    ('antebrazo.L', (0.045, -0.118, 0.115), (0.045, -0.128, 0.032), 'brazo.L', True),
    ('mano.L', (0.045, -0.128, 0.032), (0.045, -0.152, 0.008), 'antebrazo.L', True),
    ('muslo.L', (0.045, 0.135, 0.2), (0.05, 0.095, 0.12), 'cadera', True),
    ('pierna.L', (0.05, 0.095, 0.12), (0.045, 0.165, 0.055), 'muslo.L', True),
    ('tarso.L', (0.045, 0.165, 0.055), (0.045, 0.142, 0.012), 'pierna.L', True),
]

# La cola, en reposo: sale del anca hacia atrás y cae en una curva suave.
COLA_SEGMENTOS, COLA_LARGO = 8, 0.30


def puntos_cola():
    p, d, pts = Vector((0, 0.205, 0.232)), -0.10, []
    pts.append(p.copy())
    for i in range(COLA_SEGMENTOS):
        ang = d - 0.55 * i / COLA_SEGMENTOS
        p = p + Vector((0, math.cos(ang), math.sin(ang))) * (COLA_LARGO / COLA_SEGMENTOS)
        pts.append(p.copy())
    return pts


def huesos_cola():
    pts = puntos_cola()
    idx = [0, 2, 4, 6, 7, 8]
    out, padre = [], 'cadera'
    for n in range(5):
        nombre = f'cola{n + 1}'
        out.append((nombre, tuple(pts[idx[n]]), tuple(pts[idx[n + 1]]), padre, True))
        padre = nombre
    return out


def atlas(x, y, ancho, alto):
    return tuple(v / LADO for v in (x, y, x + ancho, y + alto))


def tronco():
    """Un solo paño del anca a la nariz. Los anillos se inclinan en el cuello.

    Cada fila marca en mm el costado (Y, Z, semiancho), la cruz (Y, Z) y
    la garganta (Y, Z). La primera columna reparte el atlas en píxeles.
    """
    piel = Pieza('tronco', atlas(0, 0, 144, 256))
    cad, lom, pec, cab = ({h: 1} for h in ('cadera', 'lomo', 'pecho', 'cabeza'))
    perfil = [
        (6, 209, 209, 32, 209, 243, 209, 175, cad),
        (15, 190, 204, 60, 190, 263, 190, 143, cad),
        (27, 154, 196, 76, 154, 268, 154, 112, cad),
        (42, 107, 187, 80, 107, 259, 107, 99, cad),
        (60, 50, 179, 74, 50, 247, 50, 88, {'cadera': .53, 'lomo': .47}),
        (78, -11, 180, 76, -11, 245, -11, 91, lom),
        (94, -66, 186, 75, -66, 250, -66, 101, {'lomo': .46, 'pecho': .54}),
        (109, -113, 193, 74, -108, 255, -121, 113, pec),
        (120, -144, 207, 69, -128, 266, -164, 140, {'pecho': .78, 'cuello': .22}),
        (131, -165, 231, 61, -141, 287, -196, 178, {'pecho': .32, 'cuello': .68}),
        (143, -183, 259, 55, -154, 311, -210, 211, {'cuello': .76, 'cabeza': .24}),
        (155, -200, 279, 58, -176, 335, -222, 234, {'cuello': .35, 'cabeza': .65}),
        (169, -220, 292, 62, -204, 351, -235, 241, cab),
        (185, -240, 294, 59, -231, 349, -249, 242, cab),
        (202, -256, 292, 50, -252, 337, -261, 242, cab),
        (217, -269, 285, 37, -268, 314, -272, 244, cab),
        (230, -281, 277, 30, -281, 294, -281, 249, cab),
        (241, -291, 275, 20, -291, 286, -291, 261, cab),
        (248, -296, 276, 10, -296, 282, -296, 269, cab),
    ]
    filas = []
    # Bajo el mentón el giro se reparte en más anillos que sobre la nuca.
    # Así la mejilla no atraviesa la garganta al girar hacia la pata.
    garganta = {
        120: (.65, 0), 131: (.48, .10), 143: (.32, .26),
        155: (.18, .46), 169: (.08, .66),
    }
    for v, y, z, ancho, nuca, alto, menton, bajo, pesos in perfil:
        fila = []
        for k in range(9):
            ang = math.pi * k / 8
            h = math.cos(ang)
            borde, altura = (nuca, alto) if h > 0 else (menton, bajo)
            x = ancho * math.sin(ang) if 0 < k < 8 else 0
            # El puente de la nariz nace entre los ojos. Los carrillos
            # se ensanchan por debajo del arco de las cejas.
            if 185 <= v <= 230:
                x *= (1, .94, .94, .95, 1, 1.06, 1, 1, 1)[k]
            p = Vector((x, y + abs(h) * (borde - y), z + abs(h) * (altura - z)))
            w = pesos
            if v in garganta and k >= 3:
                pecho, cabeza = garganta[v]
                t = (.1, .35, .62, .85, 1, 1)[k - 3]
                objetivo = {'pecho': pecho, 'cuello': 1 - pecho - cabeza, 'cabeza': cabeza}
                w = {g: mezclar(pesos.get(g, 0), peso, t) for g, peso in objetivo.items()}
            fila.append(piel.vert(p / 1000, ((4 + 17 * k) / 144, v / 256), 90 - k * 22.5, v, w))
        filas.append(fila)
    for anterior, actual in zip(filas, filas[1:]):
        for k in range(8):
            piel.f.append((anterior[k], actual[k], actual[k + 1], anterior[k + 1]))
    for fila, y, z, v, pesos in ((filas[0], 216, 209, 2, cad), (filas[-1], -299, 276, 253, cab)):
        centro = piel.vert((0, y / 1000, z / 1000), (.5, v / 256), 0, v, pesos)
        for k in range(8):
            indices = (fila[k], fila[k + 1], centro)
            piel.f.append(indices if y > 0 else indices[::-1])
    return piel


def parpados(piel):
    """La misma piel sobre los ojos, con la línea del párpado en lugar del iris."""
    tapa = Pieza('parpado', atlas(148, 191, 60, 61))
    copia = {}
    for i, p in enumerate(piel.v):
        if 185 <= piel.t[i] <= 241 and -22.5 <= piel.a[i] <= 90:
            u, v = piel.uv[i]
            uv = ((u * LADO - 4) / 85, (v * LADO - 185) / 56)
            copia[i] = tapa.vert(p, uv, piel.a[i], piel.t[i], {'parpados': 1})
    for f in piel.f:
        if all(i in copia for i in f):
            tapa.f.append(tuple(copia[i] for i in f))
    return tapa


def armar_piezas():
    piel = tronco()
    piezas = [piel, parpados(piel)]


    cad, pec = {'cadera': 1}, {'pecho': 1}
    # La oreja: una pirámide de tres caras, la de adelante hundida.
    oreja = Pieza('oreja', atlas(211, 189, 44, 66))
    oj = {'oreja.L': 1}
    bi = oreja.vert((0.013, -0.248, 0.348), (0.08, 0.1), 1, 0, oj)
    bo = oreja.vert((0.052, -0.238, 0.331), (0.46, 0.1), 1, 0, oj)
    pu = oreja.vert((0.043, -0.222, 0.398), (0.30, 0.95), 1, 1, oj)
    hu = oreja.vert((0.036, -0.228, 0.360), (0.29, 0.38), 1, 0.4, oj)
    bi2 = oreja.vert((0.013, -0.248, 0.348), (0.54, 0.1), 0, 0, oj)
    bo2 = oreja.vert((0.052, -0.238, 0.331), (0.96, 0.1), 0, 0, oj)
    pu2 = oreja.vert((0.043, -0.222, 0.398), (0.74, 0.95), 0, 1, oj)
    bb = oreja.vert((0.034, -0.198, 0.340), (0.75, 0.05), 0, 0, oj)
    dentro = (0.034, -0.214, 0.352)
    for tri in ((bi, bo, hu), (bo, pu, hu), (pu, bi, hu)):
        oreja.cara(list(tri), (0.034, -0.205, 0.36), plana=True)
    for tri in ((bo2, bb, pu2), (bb, bi2, pu2), (bi2, bb, bo2)):
        oreja.cara(list(tri), dentro, plana=True)
    piezas.append(oreja)

    # Las patas: anillos horizontales, de seis lados.
    def anillos(lista):
        out = []
        for i, (x, y, z, rx, ry, pesos) in enumerate(lista):
            arriba = lista[max(0, i - 1)]
            abajo = lista[min(len(lista) - 1, i + 1)]
            eje = Vector((arriba[0] - abajo[0], arriba[1] - abajo[1], arriba[2] - abajo[2]))
            eje = Vector((eje.x * 0.3, eje.y * 0.3, eje.z)).normalized()
            out.append(((x, y, z), -eje, rx * 1.1, ry * 1.1, pesos))
        return out

    br, ab, ma = {'brazo.L': 1}, {'antebrazo.L': 1}, {'mano.L': 1}
    pata_del = Pieza('pata_del', atlas(144, 0, 56, 98))
    # El antebrazo, más grueso que el de un gato de verdad: con el codo doblado, como al
    # lamerse, el tubo fino se leía como un palito pegado al pecho.
    planta_del = tubo(pata_del, anillos([
        (0.037, -0.125, 0.228, 0.027, 0.036, pec),
        (0.045, -0.134, 0.172, 0.031, 0.037, br),
        (0.046, -0.121, 0.116, 0.023, 0.025, {'brazo.L': 0.5, 'antebrazo.L': 0.5}),
        (0.046, -0.124, 0.072, 0.017, 0.019, ab),
        (0.046, -0.129, 0.033, 0.015, 0.017, {'antebrazo.L': 0.5, 'mano.L': 0.5}),
        (0.046, -0.140, 0.016, 0.021, 0.030, ma),
        (0.046, -0.143, 0.004, 0.019, 0.028, ma),
    ]))
    piezas.extend((pata_del, planta_del))

    mu, pi, ta = {'muslo.L': 1}, {'pierna.L': 1}, {'tarso.L': 1}
    pata_tras = Pieza('pata_tras', atlas(200, 0, 56, 98))
    planta_tras = tubo(pata_tras, anillos([
        (0.036, 0.140, 0.228, 0.032, 0.044, cad),
        (0.047, 0.127, 0.172, 0.036, 0.052, mu),
        (0.050, 0.100, 0.121, 0.029, 0.034, {'muslo.L': 0.5, 'pierna.L': 0.5}),
        (0.048, 0.134, 0.086, 0.019, 0.021, pi),
        (0.046, 0.163, 0.056, 0.015, 0.017, {'pierna.L': 0.5, 'tarso.L': 0.5}),
        (0.046, 0.156, 0.031, 0.014, 0.015, ta),
        (0.046, 0.141, 0.015, 0.019, 0.025, ta),
        (0.046, 0.139, 0.004, 0.018, 0.023, ta),
    ]))
    piezas.extend((pata_tras, planta_tras))

    # La cola: en el medio, sin espejo. Se afina y termina en punta redonda.
    cola = Pieza('cola', atlas(144, 98, 112, 42), espejo=False)
    pts = puntos_cola()
    huesos = [h[0] for h in huesos_cola()]
    filas = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        r = 0.018 - 0.008 * i / COLA_SEGMENTOS
        # Peso: el hueso del tramo, mitad y mitad en las uniones.
        f = i * 5 / COLA_SEGMENTOS
        b0 = min(int(f), 4)
        frac = f - b0 if b0 < 4 else 0
        pesos = {huesos[b0]: 1 - frac * 0.5}
        if frac > 0 and b0 + 1 < 5:
            pesos[huesos[b0 + 1]] = frac * 0.5
        if i == 0:
            pesos = {'cadera': 0.5, 'cola1': 0.5}
        filas.append((tuple(p), d, r, r, pesos))
    tubo(cola, filas, inicio=math.pi / 2, horizontal=True)
    piezas.append(cola)
    return piezas


# --------------------------------------------------------------------------
# La textura: se pinta en el espacio del gato y se pasa a su UV
# --------------------------------------------------------------------------

def hx(c):
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def suave(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mezclar(a, b, t):
    return a + (b - a) * t


def ruido(u, v):
    """Ruido interpolado. La dirección larga sigue el crecimiento del pelo."""
    i, j = math.floor(u), math.floor(v)
    a, b = u - i, v - j

    def valor(x, y):
        return (math.sin(x * 157.31 + y * 311.7) * 43758.5453) % 1.0 - .5

    return mezclar(mezclar(valor(i, j), valor(i + 1, j), a),
                   mezclar(valor(i, j + 1), valor(i + 1, j + 1), a), b)


def raya(d, radio):
    return suave(radio, 0, abs(d))


PELO = hx('#bcaa8a')
CREMA = hx('#fff2d3')
BLANCO = hx('#fffaf1')
PARDO = hx('#5b4836')
TINTA = hx('#37251c')


def cara(col, x, y, z, a, r, cerrado):
    """Ojo sobre el plano oblicuo del pómulo y marcas que lo enmarcan."""
    u = .8 * (x - 25) + .6 * (y + 264)
    v = z - 295 - .22 * u
    ojo = math.hypot(u / 15, v / 11.8)
    # Frente atigrada, dos ramas de la M y filete claro sobre el lagrimal.
    if a > 0:
        arco = suave(-275, -240, y) * suave(-162, -213, y)
        centro = 6 + 6 * math.sin((y + 265) * .058) + 1.6 * r
        marca = max(raya(x - centro, 5), raya(x - 23 - 3 * r - .13 * (y + 245), 6))
        col = mezclar(col, PARDO, marca * arco)
        col = mezclar(col, CREMA, raya(x - centro - 7, 6) * arco * .65)
    # Dos trazos del ángulo exterior hacia la oreja y la mandíbula.
    mejilla = suave(-262, -241, y) * suave(-186, -220, y)
    trazo = z - 302 + .37 * (y + 240) + 2.5 * r
    col = mezclar(col, PARDO, mejilla * max(raya(trazo, 6), .78 * raya(trazo + 19, 7)))
    col = mezclar(col, CREMA, mejilla * raya(trazo + 11, 7) * .58)
    # Almohadillas de los bigotes, barbilla y dorso ocre de la nariz.
    morro = suave(-229, -274, y)
    col = mezclar(col, BLANCO, suave(288, 273, z + 3 * r) * morro * .96)
    puente = suave(20, 7, x + r) * suave(316, 282, z) * suave(274, 283, z)
    col = mezclar(col, hx('#c58a53'), puente)
    if y < -245:
        col = mezclar(col, CREMA, raya(ojo - 1.26, .62) * .96)
        linea = raya(v - .30 * u - 1, 3.5) * suave(6, 15, abs(u)) * suave(20, 13, abs(u))
        if cerrado:
            linea *= suave(0, 12, u)
        col = mezclar(col, TINTA, linea)
        if cerrado:
            return mezclar(col, TINTA, raya(v + 3 - .018 * u * u, 3) * suave(19, 13, abs(u)))
        if ojo < 1.18:
            iris = mezclar(hx('#78703b'), hx('#e1c873'), suave(7, -8, v))
            iris = mezclar(iris, hx('#18212c'), suave(.9, .74, math.hypot((u + 1) / 14, v / 12)))
            iris = mezclar(iris, hx('#fffef7'), raya(math.hypot(u + 4, v - 4), 5))
            iris = mezclar(iris, hx('#b4dcf6'), raya(math.hypot(u - 3, v + 5), 2.7) * .65)
            return mezclar(iris, TINTA, suave(.89, 1.06, ojo))
    if y < -274:
        boca = 263 + .009 * (x - 9) ** 2
        col = mezclar(col, TINTA, raya(z - boca, 2.5) * suave(-276, -290, y))
        col = mezclar(col, TINTA, raya(x, 2) * suave(261, 266, z) * suave(276, 270, z))
        if y < -291 and 270 < z < 283 and x < (z - 270) * .78 + 2:
            col = mezclar(TINTA, hx('#d57863'), suave(0, 3, min(282 - z, (z - 270) * .78 - x)))
        for i in range(3):
            punto = math.hypot(x - 14 - 4 * i, z - 273 + 1.8 * i)
            col = mezclar(col, PARDO, raya(punto, 1.8))
    return col


def color_de(parte, p, a, t):
    x, y, z = (c * 1000 for c in p)
    if parte == 'planta':
        # Cuatro dedos y almohadilla central lobulada sobre el pelo blanco.
        d = min(math.hypot((abs(a) - .18) / .14, (t + .54) / .20),
                math.hypot((abs(a) - .51) / .14, (t + .29) / .19),
                math.hypot(a / .34, (t - .11) / .32),
                math.hypot((abs(a) - .24) / .23, (t - .32) / .23))
        return mezclar(BLANCO * .82, hx('#b46e64'), suave(1.08, .8, d))
    tronco = parte in ('tronco', 'parpado')
    # Mechones largos de varias escalas, más cortos en la cara.
    if tronco:
        u, v = t, a + 6 * math.sin(t / 22) + .30 * max(0, 155 - t)
    elif parte == 'oreja':
        u, v = t * 45, x - t * 6
    else:
        u, v = t * 110, a * .33
    r = ruido(u / 10, v / 8)
    pelo = ruido(u / 5, v / 1.65 + 2 * r)
    fino = ruido(u / 2, v / .85 + 3 * r)
    mota = r + .7 * pelo
    luz = .95
    col = PELO
    if tronco:
        luz = .88 + .16 * math.sin(math.radians(a)) + .13 * suave(-197, -252, y)
        vientre = suave(-18, -69, a + 12 * mota)
        col = mezclar(col, CREMA, .65 * vientre)
        # Las rayas se ramifican, se aclaran hacia el vientre y se rompen en el flanco.
        curva = y + 12 * math.sin(a / 23 + y / 34) + 13 * mota
        fuerza = suave(-49, 32, a + 30 * r) * suave(-210, -152, y)
        bandas = (.5 + .5 * math.cos(curva * .128 + .6 * math.sin(y / 19))) ** 2
        lomo = suave(61, 88, a + 6 * mota)
        col = mezclar(col, PARDO, fuerza * (.36 * bandas + .32 * lomo))
        # La sombra bajo la mandíbula y los mechones claros del pecho
        # siguen el cuello cuando la cabeza se vuelca hacia la mano.
        cuello = raya(t - 143, 23)
        luz -= cuello * (.06 + .20 * suave(24, -68, a))
        col = mezclar(col, PARDO, cuello * raya(a + 9 * mota, 8) * .27)
        col = mezclar(col, CREMA, suave(-186, -230, y) * suave(-32, -77, a) * .65)
        if y < -180:
            col = cara(col, x, y, z, a, mota, parte == 'parpado')
    elif parte == 'oreja':
        col = mezclar(PARDO, PELO, .76 - .4 * t)
        if a > .5:
            borde = abs(x - 36 - 5 * t) / max(1, 18 * (1 - t))
            col = mezclar(hx('#c68f80'), BLANCO, suave(.22, .78, borde + mota * .3))
            col = mezclar(col, PARDO, suave(.72, 1, t))
    elif parte == 'cola':
        bandas = (.5 + .5 * math.cos(41 * t + 1.4 * mota)) ** 2
        col = mezclar(col, PARDO, .38 * bandas + .52 * suave(.84, 1, t))
    else:
        tras = parte == 'pata_tras'
        fuera = -math.cos(math.radians(a))
        luz = .84 + .1 * fuera + .1 * suave(100, 172, z)
        bandas = (.5 + .5 * math.cos(.16 * (z + 9 * mota + .32 * y))) ** 2
        col = mezclar(col, PARDO, .34 * bandas * suave(-.7, .85, fuera))
        media = suave(76 if tras else 68, 42, z + 10 * mota + 5 * fuera)
        col = mezclar(col, BLANCO, media)
        luz += .11 * media - .21 * suave(12, 0, z)
        # Los dos surcos entre los dedos, también en la pata de atrás.
        punta = suave(132, 112, y) if tras else suave(-143, -162, y)
        col = mezclar(col, PARDO, .37 * punta * raya(abs(x - 46) - 7, 3))
    grano = (.17 * r + .23 * pelo + .15 * fino) * (.54 if tronco and y < -245 else 1)
    return np.clip(col * (luz + grano), 0, 1)



def pintar(piezas):
    img = np.zeros((LADO, LADO, 3))
    hecho = np.zeros((LADO, LADO), bool)
    for pz in piezas:
        for f in pz.f:
            for tri in ([f[0], f[1], f[2]], [f[0], f[2], f[3]]) if len(f) == 4 else ([f[0], f[1], f[2]],):
                uv = np.array([pz.uv[i] for i in tri]) * LADO - 0.5
                x0, y0 = np.floor(uv.min(0)).astype(int)
                x1, y1 = np.ceil(uv.max(0)).astype(int)
                (ax, ay), (bx, by), (cx, cy) = uv
                den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
                if abs(den) < 1e-12:
                    continue
                for py in range(max(0, y0), min(LADO, y1 + 1)):
                    for px in range(max(0, x0), min(LADO, x1 + 1)):
                        l0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                        l1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                        l2 = 1 - l0 - l1
                        if min(l0, l1, l2) < -0.02:
                            continue
                        ls = (l0, l1, l2)
                        p = sum((pz.v[i] * w for i, w in zip(tri, ls)), Vector())
                        a = sum(pz.a[i] * w for i, w in zip(tri, ls))
                        t = sum(pz.t[i] * w for i, w in zip(tri, ls))
                        img[py, px] = color_de(pz.nombre, p, a, t)
                        hecho[py, px] = True
    # Se estira cada isla tres téxeles: con el téxel más cercano y los mipmaps, el borde no se ve negro.
    for _ in range(3):
        nuevo = hecho.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(hecho, dy, 0), dx, 1)
            llenar = vecino & ~nuevo
            img[llenar] = np.roll(np.roll(img, dy, 0), dx, 1)[llenar]
            nuevo |= llenar
        hecho = nuevo
    img[~hecho] = PELO
    return img


# --------------------------------------------------------------------------
# Blender
# --------------------------------------------------------------------------

def malla_de(piezas, nombre):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    dl = bm.verts.layers.deform.new()
    grupos = []
    for pz in piezas:
        vs = [bm.verts.new(forma(pz.nombre, p)) for p in pz.v]
        for v, w in zip(vs, pz.w):
            for g, peso in w.items():
                if g not in grupos:
                    grupos.append(g)
                v[dl][grupos.index(g)] = peso
        for fi, f in enumerate(pz.f):
            try:
                cara = bm.faces.new([vs[i] for i in f])
            except ValueError:
                continue
            for loop, i in zip(cara.loops, f):
                loop[uvl].uv = pz.uv[i]
            cara.smooth = fi not in pz.planas
    # Soldar la costura longitudinal de los tubos sin perder las UV por esquina.
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    # En el orden de la capa de pesos; los .R, vacíos, al final: el espejo los llena.
    for g in grupos:
        ob.vertex_groups.new(name=g)
    for g in grupos:
        if g.endswith('.L'):
            ob.vertex_groups.new(name=g[:-2] + '.R')
    return ob


def armadura():
    arm_d = bpy.data.armatures.new('gato_rig')
    arm = bpy.data.objects.new('gato_rig', arm_d)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    lista = HUESOS + huesos_cola()
    espejos = [(n.replace('.L', '.R'), (-c[0], c[1], c[2]), (-t[0], t[1], t[2]), p.replace('.L', '.R') if p else p, d)
               for n, c, t, p, d in lista if n.endswith('.L')]
    for n, c, t, p, d in lista + espejos:
        b = arm_d.edit_bones.new(n)
        de = 'cabeza' if n.startswith(('oreja', 'parpados')) else 'cuerpo'
        b.head = forma(de, c)
        b.tail = forma('cabeza' if n.startswith(('oreja', 'cabeza', 'parpados')) else 'cuerpo', t)
        b.roll = 0
        b.use_deform = d
    for n, c, t, p, d in lista + espejos:
        if p:
            arm_d.edit_bones[n].parent = arm_d.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    arm_d.display_type = 'STICK'
    return arm


def material(ruta_png):
    m = bpy.data.materials.new('gato')
    m.use_nodes = True
    nodos = m.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1.0
    tex = nodos.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(ruta_png)
    tex.interpolation = 'Closest'
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(ORIGEN, exist_ok=True)
    piezas = armar_piezas()

    png = os.path.join(ORIGEN, 'gato-textura.png')
    img = pintar(piezas)
    im = bpy.data.images.new('gato-textura', LADO, LADO, alpha=False)
    im.colorspace_settings.name = 'sRGB'
    rgba = np.concatenate([img, np.ones((LADO, LADO, 1))], axis=2)  # la fila 0 es v = 0, abajo, como en Blender
    im.pixels = rgba.ravel().tolist()
    im.filepath_raw = png
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)

    mitad = malla_de([p for p in piezas if p.espejo], 'gato')
    espejo = mitad.modifiers.new('espejo', 'MIRROR')
    espejo.use_mirror_merge = True
    espejo.merge_threshold = 0.0005
    espejo.use_mirror_vertex_groups = True
    bpy.context.view_layer.objects.active = mitad
    bpy.ops.object.modifier_apply(modifier='espejo')
    cola = malla_de([p for p in piezas if not p.espejo], 'cola')
    bpy.ops.object.select_all(action='DESELECT')
    mitad.select_set(True)
    cola.select_set(True)
    bpy.context.view_layer.objects.active = mitad
    bpy.ops.object.join()
    gato = mitad
    gato.data.materials.append(material(png))

    arm = armadura()
    gato.parent = arm
    mod = gato.modifiers.new('rig', 'ARMATURE')
    mod.object = arm

    tris = sum(len(p.vertices) - 2 for p in gato.data.polygons)
    print(f'[gato] {tris} triángulos, {len(gato.data.vertices)} vértices, {len(arm.data.bones)} huesos')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ORIGEN, 'gato.blend'))
    print(f'[gato] {ORIGEN}')


main()
