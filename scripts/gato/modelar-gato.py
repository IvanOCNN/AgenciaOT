"""
El gato del estudio: malla PS1, rig propio y textura pintada.

    blender --background --factory-startup --python scripts/gato/modelar-gato.py

Arma `origen/gato/gato.blend` y `origen/gato/gato-textura.png` de cero. Como
`modelar-ps1.py`, **pisa los dos**: una vez que alguien los toca a mano, no se
corre más. Los clips los hace `animar-gato.py`, sobre ese `.blend`.

El gato mira a -Y (al exportar, +Z de three), parado en z = 0, en metros. Se
arma por anillos, como la gente: medio cuerpo, media cabeza, una oreja y una
pata de cada par, y el espejo pone la otra mitad, que comparte la textura. La
cola va en el medio y no se espeja.

Pelaje: atigrado gris pardo, con pechera, hocico y medias blancas. Ver
specs/gato.md.
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ORIGEN = os.path.join(RAIZ, 'origen', 'gato')
LADO = 256
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# --------------------------------------------------------------------------
# Las piezas
# --------------------------------------------------------------------------


class Pieza:
    """Vértices con su UV (en el rectángulo de la pieza), sus pesos y lo que pinta la textura."""

    def __init__(self, nombre, rect, espejo=True):
        self.nombre, self.rect, self.espejo = nombre, rect, espejo
        self.v, self.uv, self.a, self.t, self.w, self.f, self.planas = [], [], [], [], [], [], set()
        self.grueso = (1, 1, 1)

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


# La forma final. Las piezas se dibujan con estas medidas de partida y la
# textura se pinta sobre ellas; acá se aprieta el cuerpo y se agranda la cabeza,
# que es lo que se lee de lejos.
LARGO = 0.92
CABEZA, CENTRO_CABEZA = 1.13, Vector((0, -0.237, 0.316))
BAJA = 0.025  # el cuerpo baja y las patas se acortan: de patas largas parecía un galgo
CENTRO_NUEVO = Vector((0, -0.237 * LARGO - 0.006, 0.322 - BAJA))


def bajar(z):
    s = min(1.0, max(0.0, (z - 0.02) / 0.10))
    return z - BAJA * s * s * (3 - 2 * s)


def forma(parte, p):
    p = Vector(p)
    if parte in ('cabeza', 'oreja', 'parpado'):
        return CENTRO_NUEVO + (p - CENTRO_CABEZA) * CABEZA
    return Vector((p.x, p.y * LARGO, bajar(p.z)))


def spow(x, p):
    return math.copysign(abs(x) ** p, x)


def media_vaina(pz, estaciones, nseg=5, exp=0.82, tapa_ini=True, tapa_fin=True):
    """
    Medio tubo de anillos, del lomo (x = 0, arriba) a la panza (x = 0, abajo)
    por el lado +X. Cada estación: (y, z, ancho, alto arriba, alto abajo, pesos).
    La UV: u alrededor, v a lo largo. `a` guarda el ángulo (90 arriba, -90 abajo).
    """
    largo = [0.0]
    for e0, e1 in zip(estaciones, estaciones[1:]):
        largo.append(largo[-1] + math.hypot(e1[0] - e0[0], e1[1] - e0[1]))
    total = largo[-1] or 1
    margen = 0.04
    anillos = []
    for i, (y, z, w, ht, hb, pesos) in enumerate(estaciones):
        w, ht, hb = w * pz.grueso[0], ht * pz.grueso[1], hb * pz.grueso[2]
        anillo = []
        for k in range(nseg + 1):
            ang = math.radians(90 - 180 * k / nseg)
            c, s = math.cos(ang), math.sin(ang)
            x = 0.0 if k in (0, nseg) else w * spow(c, exp)
            pz_ = z + (ht if s >= 0 else hb) * spow(s, exp)
            v = margen + (1 - 2 * margen) * largo[i] / total
            anillo.append(pz.vert((x, y, pz_), (margen + (1 - 2 * margen) * k / nseg, v), math.degrees(ang), largo[i] / total, pesos))
        anillos.append(anillo)
    for i in range(len(anillos) - 1):
        y, z = estaciones[i][0], estaciones[i][1]
        y1, z1 = estaciones[i + 1][0], estaciones[i + 1][1]
        eje = ((y + y1) / 2, (z + z1) / 2)
        for k in range(nseg):
            pz.cara([anillos[i][k], anillos[i][k + 1], anillos[i + 1][k + 1], anillos[i + 1][k]], (0, eje[0], eje[1]))
    for usar, i, j in ((tapa_ini, 0, 1), (tapa_fin, -1, -2)):
        if not usar:
            continue
        y, z, *_r, pesos = estaciones[i]
        dy = math.copysign(0.008, y - estaciones[j][0])
        uv = pz.uv[anillos[i][nseg // 2]]
        u0, v0, u1, v1 = pz.rect
        centro = pz.vert((0, y + dy, z), ((uv[0] - u0) / (u1 - u0) - 0.03, (uv[1] - v0) / (v1 - v0)), 0, 1.0 if i else 0.0, pesos)
        for k in range(nseg):
            pz.cara([anillos[i][k], anillos[i][k + 1], centro], (0, y - dy * 3, z))
    return anillos


def tubo(pz, anillos, nseg=6, tapa=True, inicio=math.pi):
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
            fila.append(pz.vert(p, (margen + (1 - 2 * margen) * k / nseg, v), math.degrees(th - inicio) % 360, largo[i] / total, pesos))
        filas.append(fila)
    for i in range(len(filas) - 1):
        eje = (Vector(anillos[i][0]) + Vector(anillos[i + 1][0])) / 2
        for k in range(nseg):
            pz.cara([filas[i][k], filas[i][k + 1], filas[i + 1][k + 1], filas[i + 1][k]], eje)
    if tapa:
        c, eje, _rx, _ry, pesos = anillos[-1]
        c, eje = Vector(c), Vector(eje).normalized()
        u0, v0, u1, v1 = pz.rect
        centro = pz.vert(c + eje * 0.004, (0.5, 0.985), 0, 1.0, pesos)
        for k in range(nseg):
            pz.cara([filas[-1][k], filas[-1][k + 1], centro], c - eje * 0.02, plana=True)
    return filas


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


def normales_de(pz):
    out = [Vector() for _ in pz.v]
    for f in pz.f:
        n = (pz.v[f[1]] - pz.v[f[0]]).cross(pz.v[f[2]] - pz.v[f[0]])
        for i in f:
            out[i] += n
    return [n.normalized() for n in out]


#: El ojo pintado, en las medidas de partida de la cabeza: centro y semiejes.
OJO = (0.0215, 0.3175, 0.0118, 0.0074)


def parpados(cabeza):
    """
    Las caras de la cabeza que tapan el ojo, copiadas 3 mm hacia afuera y pintadas con
    el ojo cerrado. Cuelgan de `parpados`: escalado a cero quedan adentro de la cabeza.
    A milímetros de la cara, con PS1, se cruzarían de lejos (AGENTS.md): por eso 3 mm.
    """
    pz = Pieza('parpado', (0.76, 0.23, 0.99, 0.41))
    normales = normales_de(cabeza)
    caras = []
    for f in cabeza.f:
        c = sum((cabeza.v[i] for i in f), Vector()) / len(f)
        if c.y < -0.235 and math.hypot(c.x - OJO[0], c.z - OJO[1]) < 0.024:
            caras.append(f)
    usados = sorted({i for f in caras for i in f})
    us = [cabeza.uv[i] for i in usados]
    u0, v0 = min(u for u, _ in us), min(v for _, v in us)
    lado = max(max(u for u, _ in us) - u0, max(v for _, v in us) - v0) or 1
    nuevo = {}
    for i in usados:
        u, v = cabeza.uv[i]
        nuevo[i] = pz.vert(cabeza.v[i] + normales[i] * 0.003, ((u - u0) / lado, (v - v0) / lado), cabeza.a[i], cabeza.t[i], {'parpados': 1})
    centro = Vector((0, -0.237, 0.316))
    for f in caras:
        pz.cara([nuevo[i] for i in f], centro)
    return pz


def armar_piezas():
    piezas = []

    # El cuerpo: del anca al cuello. Panza un poco caída, como un gato de casa.
    cuerpo = Pieza('cuerpo', (0.5, 0.42, 1.0, 1.0))
    cuerpo.grueso = (1.12, 1.14, 1.10)
    cad, lom, pec, cue = {'cadera': 1}, {'lomo': 1}, {'pecho': 1}, {'cuello': 1}
    media_vaina(cuerpo, [
        (0.228, 0.235, 0.036, 0.034, 0.036, cad),
        (0.208, 0.229, 0.063, 0.056, 0.062, cad),
        (0.168, 0.217, 0.079, 0.066, 0.077, cad),
        (0.112, 0.206, 0.083, 0.066, 0.082, cad),
        (0.050, 0.205, 0.075, 0.061, 0.087, {'cadera': 0.5, 'lomo': 0.5}),
        (-0.020, 0.207, 0.077, 0.063, 0.082, lom),
        (-0.088, 0.212, 0.075, 0.065, 0.079, {'lomo': 0.4, 'pecho': 0.6}),
        (-0.138, 0.222, 0.063, 0.062, 0.072, pec),
        (-0.172, 0.244, 0.047, 0.047, 0.054, {'pecho': 0.5, 'cuello': 0.5}),
        (-0.198, 0.276, 0.037, 0.037, 0.041, cue),
    ], nseg=5)
    piezas.append(cuerpo)

    # La cabeza: ancha de cachetes, frente chata, hocico corto.
    cabeza = Pieza('cabeza', (0.0, 0.5, 0.5, 1.0))
    cab = {'cabeza': 1}
    media_vaina(cabeza, [
        (-0.184, 0.313, 0.022, 0.020, 0.020, cab),
        (-0.197, 0.316, 0.043, 0.039, 0.036, cab),
        (-0.219, 0.317, 0.054, 0.045, 0.043, cab),
        (-0.243, 0.315, 0.051, 0.042, 0.039, cab),
        (-0.263, 0.309, 0.041, 0.034, 0.031, cab),
        (-0.279, 0.299, 0.027, 0.023, 0.023, cab),
        (-0.289, 0.295, 0.015, 0.013, 0.015, cab),
    ], nseg=6, exp=0.78)
    piezas.append(cabeza)
    piezas.append(parpados(cabeza))

    # La oreja: una pirámide de tres caras, la de adelante hundida.
    oreja = Pieza('oreja', (0.75, 0.0, 1.0, 0.22))
    oj = {'oreja.L': 1}
    bi = oreja.vert((0.018, -0.231, 0.352), (0.08, 0.1), 1, 0, oj)
    bo = oreja.vert((0.050, -0.226, 0.334), (0.46, 0.1), 1, 0, oj)
    pu = oreja.vert((0.041, -0.215, 0.398), (0.30, 0.95), 1, 1, oj)
    hu = oreja.vert((0.036, -0.222, 0.360), (0.29, 0.38), 1, 0.4, oj)
    bi2 = oreja.vert((0.018, -0.231, 0.352), (0.54, 0.1), 0, 0, oj)
    bo2 = oreja.vert((0.050, -0.226, 0.334), (0.96, 0.1), 0, 0, oj)
    pu2 = oreja.vert((0.041, -0.215, 0.398), (0.74, 0.95), 0, 1, oj)
    bb = oreja.vert((0.034, -0.205, 0.346), (0.75, 0.05), 0, 0, oj)
    dentro = (0.034, -0.214, 0.352)
    for tri in ((bi, bo, hu), (bo, pu, hu), (pu, bi, hu)):
        oreja.cara(list(tri), (0.034, -0.205, 0.36), plana=True)
    for tri in ((bo2, bb, pu2), (bb, bi2, pu2)):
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
    pata_del = Pieza('pata_del', (0.0, 0.0, 0.25, 0.5))
    # El antebrazo, más grueso que el de un gato de verdad: con el codo doblado, como al
    # lamerse, el tubo fino se leía como un palito pegado al pecho.
    tubo(pata_del, anillos([
        (0.043, -0.125, 0.228, 0.028, 0.038, pec),
        (0.046, -0.134, 0.172, 0.027, 0.033, br),
        (0.046, -0.121, 0.116, 0.023, 0.025, {'brazo.L': 0.5, 'antebrazo.L': 0.5}),
        (0.046, -0.124, 0.072, 0.0195, 0.021, ab),
        (0.046, -0.129, 0.033, 0.018, 0.019, {'antebrazo.L': 0.5, 'mano.L': 0.5}),
        (0.046, -0.140, 0.016, 0.020, 0.025, ma),
        (0.046, -0.143, 0.004, 0.019, 0.024, ma),
    ]))
    piezas.append(pata_del)

    mu, pi, ta = {'muslo.L': 1}, {'pierna.L': 1}, {'tarso.L': 1}
    pata_tras = Pieza('pata_tras', (0.25, 0.0, 0.5, 0.5))
    tubo(pata_tras, anillos([
        (0.042, 0.140, 0.228, 0.040, 0.055, cad),
        (0.047, 0.127, 0.172, 0.042, 0.055, mu),
        (0.050, 0.100, 0.121, 0.029, 0.034, {'muslo.L': 0.5, 'pierna.L': 0.5}),
        (0.048, 0.134, 0.086, 0.019, 0.021, pi),
        (0.046, 0.163, 0.056, 0.015, 0.017, {'pierna.L': 0.5, 'tarso.L': 0.5}),
        (0.046, 0.156, 0.031, 0.014, 0.015, ta),
        (0.046, 0.141, 0.015, 0.019, 0.025, ta),
        (0.046, 0.139, 0.004, 0.018, 0.023, ta),
    ]))
    piezas.append(pata_tras)

    # La cola: en el medio, sin espejo. Se afina y termina en punta redonda.
    cola = Pieza('cola', (0.5, 0.0, 0.75, 0.42), espejo=False)
    pts = puntos_cola()
    huesos = [h[0] for h in huesos_cola()]
    filas = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        r = 0.021 - 0.009 * i / COLA_SEGMENTOS
        # Peso: el hueso del tramo, mitad y mitad en las uniones.
        f = i * 5 / COLA_SEGMENTOS
        b0 = min(int(f), 4)
        frac = f - b0
        pesos = {huesos[b0]: 1 - frac * 0.5}
        if frac > 0 and b0 + 1 < 5:
            pesos[huesos[b0 + 1]] = frac * 0.5
        if i == 0:
            pesos = {'cadera': 0.5, 'cola1': 0.5}
        filas.append((tuple(p), d, r, r, pesos))
    tubo(cola, filas, nseg=6, inicio=math.pi / 2)
    piezas.append(cola)
    return piezas


# --------------------------------------------------------------------------
# La textura: se pinta en el espacio del gato y se pasa a su UV
# --------------------------------------------------------------------------

def hx(c):
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# La paleta: pocos colores, como una textura de consola con su CLUT.
PALETA = {
    'pelo': hx('#8c8375'), 'pelo_claro': hx('#ada291'), 'raya': hx('#463e36'), 'raya_media': hx('#625a50'),
    'blanco': hx('#e6e1d6'), 'blanco_sombra': hx('#b9b2a6'), 'nariz': hx('#c0807a'), 'oreja': hx('#b5827d'),
    'iris': hx('#b9b445'), 'pupila': hx('#16150f'), 'contorno': hx('#2b2621'), 'brillo': hx('#f4f1e4'),
}


def ruido(p, escala, semilla=0):
    """Ruido de valor, liso: los mechones no son una grilla."""
    q = np.asarray(p, dtype=float) / escala
    i = np.floor(q)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        n = (i[0] + dx) * 157.31 + (i[1] + dy) * 311.7 + (i[2] + dz) * 74.7 + semilla * 19.19
        return (math.sin(n) * 43758.5453) % 1.0

    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                out += w * h(dx, dy, dz)
    return out


def banda(x, periodo, ancho):
    """1 dentro de una raya de `ancho` (fracción del período), 0 afuera."""
    d = abs((x / periodo) % 1.0 - 0.5)
    return d < ancho / 2


def color_de(parte, p, a, t, n):
    """El color de un punto del gato (de la mitad +X), con la luz ya pintada."""
    x, y, z = p
    r = ruido(p, 0.012) - 0.5
    pal = PALETA
    col = pal['pelo']
    luz = 0.92 + 0.14 * n.z  # de arriba, más claro; la panza, en sombra
    if parte == 'cuerpo':
        blanco = a < -38 + 22 * r or (y < -0.085 and a < 8 + 30 * r) or (y < -0.15 and a < 35)
        if blanco:
            col = pal['blanco'] if a > -70 else pal['blanco_sombra']
        elif a > 74 - 8 * r:
            col = pal['raya']  # la raya del lomo
        else:
            # Atigrado caballa: rayas anchas que se cortan en el flanco de abajo.
            fase = y + 0.010 * math.sin(math.radians(a) * 3) + 0.008 * r
            entera = a > 10 or ruido(p, 0.022, 5) > 0.42
            if a > -30 and entera and banda(fase, 0.052, 0.24 + 0.08 * (a / 90)):
                col = pal['raya']
            elif a > -30 and banda(fase, 0.052, 0.46):
                col = pal['raya_media']
            elif ruido(p, 0.006, 3) > 0.8:
                col = pal['pelo_claro']
    elif parte == 'cabeza':
        ex, ez = x - 0.0215, z - 0.3175
        c, s = math.cos(math.radians(-16)), math.sin(math.radians(-16))
        eu, ev = ex * c - ez * s, ex * s + ez * c
        ojo = (eu / 0.0118) ** 2 + (ev / 0.0074) ** 2
        frente = y < -0.248
        if frente and ojo < 1:
            col = pal['iris']
            if (eu / 0.0034) ** 2 + (ev / 0.0068) ** 2 < 1:
                col = pal['pupila']
            elif ((eu + 0.004) / 0.0022) ** 2 + ((ev - 0.003) / 0.0022) ** 2 < 1:
                col = pal['brillo']
            luz = 1.0
        elif frente and ojo < 1.55:
            col = pal['contorno']
            luz = 1.0
        elif y < -0.283 and 0.289 < z < 0.304 and x < 0.0095 * (z - 0.287) / 0.017 + 0.002:
            col = pal['nariz']
        elif y < -0.258 and z < 0.303 - 0.25 * max(0.0, x - 0.01):
            col = pal['blanco'] if z > 0.283 else pal['blanco_sombra']  # hocico y mentón
            if y < -0.28 and abs(z - 0.287) < 0.0016 and x < 0.012:
                col = pal['contorno']  # la boca
        elif a < -40:
            col = pal['blanco_sombra'] if a < -70 else pal['blanco']  # la garganta
        elif a > 30 and -0.268 < y < -0.2 and x < 0.03 and x > 0.003 and banda(x + 0.0015 * r, 0.0125, 0.3):
            col = pal['raya']  # la M de la frente
        elif -20 < a < 35 and y > -0.255 and 0.3 < z < 0.33 and banda(z - 0.32 + (y + 0.25) * 0.55 + 0.002 * r, 0.015, 0.26):
            col = pal['raya']  # las rayas del cachete
    elif parte == 'parpado':
        ex, ez = x - OJO[0], z - OJO[1]
        c, s = math.cos(math.radians(-16)), math.sin(math.radians(-16))
        eu, ev = ex * c - ez * s, ex * s + ez * c
        ojo = (eu / OJO[2]) ** 2 + (ev / OJO[3]) ** 2
        if ojo >= 1.55:
            return color_de('cabeza', p, a, t, n)
        # Cerrado: pelo, y la raya del párpado en arco, un poco abajo del medio.
        col = pal['pelo_claro'] if ojo < 1.1 else pal['pelo']
        if abs(ev + 0.0012 - 0.003 * (1 - (eu / OJO[2]) ** 2)) < 0.0015 and ojo < 1.25:
            col = pal['contorno']
    elif parte == 'oreja':
        if a > 0.5:
            col = pal['oreja'] if t < 0.75 else pal['raya_media']
            if t < 0.2:
                col = pal['pelo_claro']
        else:
            col = pal['raya_media'] if t > 0.6 else pal['pelo']
    elif parte == 'pata_del':
        afuera = math.cos(math.radians(a)) < -0.1  # 0° es la cara de adentro
        if z < 0.058 + 0.008 * r or (z < 0.09 and math.sin(math.radians(a)) < -0.5):
            col = pal['blanco'] if z > 0.008 else pal['blanco_sombra']
        elif afuera and banda(z + 0.004 * r, 0.042, 0.3):
            col = pal['raya']
        elif not afuera:
            col = pal['pelo_claro']
        luz *= 0.97 if afuera else 0.9
    elif parte == 'pata_tras':
        afuera = math.cos(math.radians(a)) < -0.1
        atras = math.sin(math.radians(a)) > 0.5
        if z < 0.07 + 0.008 * r or (atras and z < 0.13):
            col = pal['blanco'] if z > 0.008 else pal['blanco_sombra']
        elif afuera and banda(z + 0.6 * (y - 0.13) + 0.004 * r, 0.045, 0.3):
            col = pal['raya']
        elif not afuera:
            col = pal['pelo_claro']
        luz *= 0.97 if afuera else 0.9
    elif parte == 'cola':
        largo = t * COLA_LARGO
        if t > 0.87 or banda(largo + 0.01, 0.042, 0.42 + 0.15 * t):
            col = pal['raya']
        elif banda(largo + 0.01, 0.042, 0.6):
            col = pal['raya_media']
    return np.clip(col * luz, 0, 1)


def cuantizar(img, mascara):
    """Cada téxel al color más cercano de la paleta, en tres luces: banda dura, como la consola."""
    base = np.array(list(PALETA.values()))
    paleta = np.concatenate([base * 0.84, base, np.clip(base * 1.06, 0, 1)])
    px = img[mascara]
    d = ((px[:, None, :] - paleta[None, :, :]) ** 2).sum(-1)
    img[mascara] = paleta[d.argmin(1)]
    return img


def pintar(piezas):
    img = np.zeros((LADO, LADO, 3))
    hecho = np.zeros((LADO, LADO), bool)
    for pz in piezas:
        normales = [Vector() for _ in pz.v]
        for f in pz.f:
            n = (pz.v[f[1]] - pz.v[f[0]]).cross(pz.v[f[2]] - pz.v[f[0]])
            for i in f:
                normales[i] += n
        for n in normales:
            n.normalize()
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
                        n = sum((normales[i] * w for i, w in zip(tri, ls)), Vector()).normalized()
                        a = sum(pz.a[i] * w for i, w in zip(tri, ls))
                        t = sum(pz.t[i] * w for i, w in zip(tri, ls))
                        img[py, px] = color_de(pz.nombre, p, a, t, n)
                        hecho[py, px] = True
    img = cuantizar(img, hecho)
    # Se estira cada isla tres téxeles: con el téxel más cercano y los mipmaps, el borde no se ve negro.
    for _ in range(3):
        nuevo = hecho.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(hecho, dy, 0), dx, 1)
            llenar = vecino & ~nuevo
            img[llenar] = np.roll(np.roll(img, dy, 0), dx, 1)[llenar]
            nuevo |= llenar
        hecho = nuevo
    img[~hecho] = PALETA['pelo']
    return img


# --------------------------------------------------------------------------
# Blender
# --------------------------------------------------------------------------

def malla_de(piezas, nombre):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    dl = bm.verts.layers.deform.new()
    grupos = []
    planas = []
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
