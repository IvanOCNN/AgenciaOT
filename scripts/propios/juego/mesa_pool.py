"""
La mesa de pool: de siete pies, de madera oscura, en tres escalones como las de
verdad —la baranda, el faldón que le cuelga y el mueble más adentro— sobre
cuatro patas torneadas. Las troneras son de cuero: el esquinero arriba y la
bolsa colgando en el hueco que deja el faldón. Va con lo suyo encima: las
quince bolas en el triángulo, la blanca, dos tacos y la tiza, que en la mesa de
terceros venían adentro del mismo archivo.

El largo corre por X. Lo que se conserva de la mesa de hoy: la planta (2,36 ×
1,38) y la altura del paño (PANO).
"""

import math

import numpy as np
from mathutils import Euler, Vector  # pyright: ignore[reportMissingImports]

from .comun import Pieza, T, piel, rect_redondo, uv_torno

PREVIA = {
    'nombre': 'pool',
    'titulo': 'MESA DE POOL',
    'actual': 'pool_',
    'tris': 9000,
    'sola': [((-2.5, -2.7, 1.75), (0, 0, 0.48), 35), ((2.9, 1.9, 1.05), (0, 0, 0.45), 35), ((-0.9, -1.25, 1.55), (0.55, 0.1, 0.8), 35)],
    'contexto': [((2.1, -3.4, 1.6), (5.37, -2.86, 0.65), 50), ((3.6, -0.6, 1.7), (5.37, -2.86, 0.65), 50)],
}

#: Media planta de la mesa.
HX, HY = 1.18, 0.69
#: El paño, arriba de la madera de la baranda y arriba de los esquineros.
PANO, BARANDA, ALTO = 0.795, 0.845, 0.86
#: Media cancha, de nariz a nariz de las bandas: 1,98 × 0,99, la de siete pies.
NX, NY = 0.99, 0.495
#: Cuánto mide la banda de goma, de la nariz a la madera.
BANDA = 0.053
#: Centro y radio del agujero de las troneras: las de esquina y las del medio.
ESQUINA, R_ESQUINA = (1.015, 0.52), 0.0575
MEDIO, R_MEDIO = (0.0, 0.565), 0.06
#: Dónde cortan la baranda y el faldón contra cada tronera, y media boca entre narices.
CORTE_ESQUINA, CORTE_MEDIO = 0.25, 0.105
BOCA_ESQUINA, BOCA_MEDIO = 0.081, 0.064
#: La madera de la baranda queda 4 mm adentro de los esquineros; la cara del faldón, 16.
RETIRO, RETIRO_FALDON = 0.004, 0.016
#: Hasta dónde baja el faldón.
FALDON = 0.667
RADIO_BOLA = 0.0286
#: Cuánto agranda sus islas en el atlas: lo que tenía la mesa de hoy.
RESOLUCION = 2.2

COLORES_BOLAS = [(0.82, 0.52, 0.02), (0.02, 0.07, 0.42), (0.58, 0.02, 0.02), (0.15, 0.03, 0.28),
                 (0.85, 0.2, 0.02), (0.02, 0.2, 0.07), (0.24, 0.02, 0.03), (0.012, 0.012, 0.014)]


def materiales():
    return {
        'madera': T.sup('pool_madera', 'madera', (0.15, 0.072, 0.04), 0.42),
        'pano': T.sup('pool_pano', 'pano', (0.019, 0.18, 0.081), 0.95),
        'cuero': T.mat('cuero_tronera', (0.024, 0.017, 0.013), 0.55),
        'bolsa': T.mat('cuero_bolsa', (0.085, 0.042, 0.022), 0.7),
        'laton': T.mat('laton', (0.55, 0.38, 0.14), 0.4),
        'nacar': T.mat('nacar', (0.78, 0.74, 0.62), 0.3),
        'marfil': T.mat('marfil', (0.8, 0.76, 0.66), 0.25),
        'negro': T.mat('plastico', (0.025, 0.025, 0.028), 0.5),
        'arce': T.mat('arce', (0.62, 0.44, 0.24), 0.4),
        # Liso y no con textura: de cerca no se ve, y no vale otra llamada de dibujo.
        'culata': T.mat('taco_culata', (0.17, 0.06, 0.03), 0.4),
        'tiza': T.mat('tiza', (0.05, 0.16, 0.42), 0.9),
        'bolas': [T.mat(f'bola_{k + 1}', c, 0.2) for k, c in enumerate(COLORES_BOLAS)],
    }


def _arco(centro, radio, desde, hasta, pasos):
    return [(centro[0] + radio * math.cos(math.radians(desde + (hasta - desde) * k / pasos)),
             centro[1] + radio * math.sin(math.radians(desde + (hasta - desde) * k / pasos))) for k in range(pasos + 1)]


def _cara(vs, cs, puntos, hacia):
    """Suma una cara con los vértices en el orden que la deja mirando hacia `hacia`."""
    a, b, c = (Vector(vs[i]) for i in puntos[:3])
    cs.append(tuple(puntos) if (b - a).cross(c - a).dot(Vector(hacia)) > 0 else tuple(puntos)[::-1])


# ---------------------------------------------------------------------------
# El paño y las barandas


def _pano(p, m):
    """El paño: un rectángulo que se mete bajo las bandas, mordido por las seis troneras."""
    bx, by = NX + BANDA, NY + BANDA
    ex, ey = ESQUINA
    dx = math.sqrt(R_ESQUINA ** 2 - (by - ey) ** 2)
    dy = math.sqrt(R_ESQUINA ** 2 - (bx - ex) ** 2)
    a0 = math.degrees(math.atan2(-dy, bx - ex)) + 360
    a1 = math.degrees(math.atan2(by - ey, -dx))
    dm = math.sqrt(R_MEDIO ** 2 - (MEDIO[1] - by) ** 2)
    am = math.degrees(math.atan2(by - MEDIO[1], dm))
    # Media vuelta, del medio de la punta derecha al de la izquierda; la otra mitad es la misma girada.
    mitad = [(bx, 0.0)] + _arco((ex, ey), R_ESQUINA, a0, a1, 7) + _arco(MEDIO, R_MEDIO, am, -180 - am, 8)
    mitad += _arco((-ex, ey), R_ESQUINA, 180 - a1, 180 - a0, 7)
    borde = mitad + [(-x, -y) for x, y in mitad]
    return p.malla('pano', [(x, y, PANO) for x, y in borde], [tuple(range(len(borde)))], m['pano'], liso=False)


def _punto(lado, s, v, z):
    """Un punto de la baranda `lado`: `s` a lo largo, `v` hacia afuera desde la nariz de la banda."""
    if lado in 'NS':
        return (s, (NY + v) * (1 if lado == 'N' else -1), z)
    return ((NX + v) * (1 if lado == 'E' else -1), s, z)


def _barra(lado, perfil, s0, s1, k0=0.0, k1=0.0):
    """`perfil` [(v, z)] barrido de s0 a s1. k0 y k1 alargan cada punta hacia afuera: la boca de la tronera."""
    return piel([[_punto(lado, s0 - k0 * v, v, z) for v, z in perfil], [_punto(lado, s1 + k1 * v, v, z) for v, z in perfil]])


def _tramos():
    """(lado, desde, hasta) de los seis tramos de baranda, entre tronera y tronera."""
    tramos = []
    for lado in 'NS':
        tramos += [(lado, -HX + CORTE_ESQUINA, -CORTE_MEDIO), (lado, CORTE_MEDIO, HX - CORTE_ESQUINA)]
    for lado in 'EO':
        tramos.append((lado, -HY + CORTE_ESQUINA, HY - CORTE_ESQUINA))
    return tramos


def _barandas(p, m):
    """Seis tramos: la madera con su faldón, de una pieza, y la banda con su paño."""
    esquina, medio = math.tan(math.radians(45)), math.tan(math.radians(14))
    for k, (lado, s0, s1) in enumerate(_tramos()):
        e = ((HY - NY) if lado in 'NS' else (HX - NX)) - RETIRO
        f = e - (RETIRO_FALDON - RETIRO)
        madera = [(BANDA, PANO - 0.01), (BANDA, BARANDA), (e - 0.018, BARANDA), (e - 0.006, BARANDA - 0.004), (e, BARANDA - 0.016),
                  (e, 0.803), (e - 0.005, 0.797), (f, 0.793),                          # la tapa y su media caña
                  (f, 0.694), (f + 0.007, 0.689), (f + 0.009, 0.679), (f + 0.004, 0.671), (f - 0.008, FALDON),  # el faldón y su bocel
                  (f - 0.03, FALDON), (f - 0.03, PANO - 0.01)]
        o = p.malla(f'baranda_{k}', *_barra(lado, madera, s0, s1), m['madera'], cerrada=True, ot_quitar='-z')
        T.alisar(o, 50)
        # La nariz de la banda queda a 3,55 cm del paño: el 62% de la bola.
        banda = [(BANDA, BARANDA - 0.0005), (0.014, 0.8385), (0.002, 0.8345), (0.0, 0.8305), (0.004, 0.8245),
                 (0.027, PANO + 0.0005), (BANDA, PANO + 0.0005)]
        tope = (NX if lado in 'NS' else NY) - BOCA_ESQUINA
        b0, k0 = (BOCA_MEDIO, medio) if abs(s0 - CORTE_MEDIO) < 1e-6 and lado in 'NS' else (-tope, esquina)
        b1, k1 = (-BOCA_MEDIO, medio) if abs(s1 + CORTE_MEDIO) < 1e-6 and lado in 'NS' else (tope, esquina)
        o = p.malla(f'banda_{k}', *_barra(lado, banda, b0, b1, k0, k1), m['pano'], cerrada=True)
        T.alisar(o, 50)


def _molduras(p, m):
    """Un tablero marcado en cada tramo del faldón: una moldura de inglete, en una sola malla."""
    vs, cs = [], []
    z0, z1 = 0.709, 0.781
    for lado, s0, s1 in _tramos():
        fuera = (HY if lado in 'NS' else HX) - RETIRO_FALDON
        signo = 1 if lado in 'NE' else -1

        def punto(s, z, sale):
            return (s, signo * (fuera + sale), z) if lado in 'NS' else (signo * (fuera + sale), s, z)

        base = len(vs)
        for d, sale in ((0.0, 0.0006), (0.006, 0.0055), (0.016, 0.0006)):
            vs.extend([punto(s0 + 0.06 + d, z0 + d, sale), punto(s1 - 0.06 - d, z0 + d, sale),
                       punto(s1 - 0.06 - d, z1 - d, sale), punto(s0 + 0.06 + d, z1 - d, sale)])
        hacia = Vector(punto(0, 0, 1)) - Vector(punto(0, 0, 0))
        for j in range(2):
            for i in range(4):
                a, b = base + j * 4 + i, base + j * 4 + (i + 1) % 4
                _cara(vs, cs, (a, b, b + 4, a + 4), hacia)
    return p.malla('molduras', vs, cs, m['madera'], ot_sin_choque=True)


# ---------------------------------------------------------------------------
# Las troneras


def _achicar(pts, d):
    """El contorno corrido `d` hacia adentro (antihorario): el canto redondeado de un esquinero."""
    n, salida = len(pts), []
    for i in range(n):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        u, w = (b - a).normalized(), (c - b).normalized()
        n1, n2 = Vector((-u.y, u.x)), Vector((-w.y, w.x))
        medio = (n1 + n2)
        if medio.length < 1e-6:
            medio = n1
        medio.normalize()
        salida.append(tuple(b + medio * (d / max(0.5, medio.dot(n1)))))
    return salida


def _esquinero(p, nombre, contorno, m):
    """La pieza que cierra la baranda sobre cada tronera, forrada en cuero: sobresale 1,5 cm."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(contorno, contorno[1:] + contorno[:1]))
    if area < 0:
        contorno = contorno[::-1]
    anillos = [[(x, y, PANO - 0.005) for x, y in contorno], [(x, y, ALTO - 0.01) for x, y in contorno],
               [(x, y, ALTO - 0.003) for x, y in _achicar(contorno, 0.004)], [(x, y, ALTO) for x, y in _achicar(contorno, 0.012)]]
    o = p.malla(nombre, *piel(anillos), m['cuero'], cerrada=True, ot_quitar='-z')
    return T.alisar(o, 50)


def _bolsa(p, nombre, cx, cy, r, m, lados=12):
    """El agujero por dentro y la bolsa de cuero que cuelga por fuera, en una malla."""
    vs, cs = [], []

    def anillo(radio, z):
        base = len(vs)
        vs.extend((cx + radio * math.cos(2 * math.pi * k / lados), cy + radio * math.sin(2 * math.pi * k / lados), z) for k in range(lados))
        return base

    def pared(arriba, abajo, hacia_adentro):
        for k in range(lados):
            j = (k + 1) % lados
            cara = (arriba + k, arriba + j, abajo + j, abajo + k)
            cs.append(cara if hacia_adentro else cara[::-1])

    # Por dentro: lo que se ve desde arriba. Las caras miran al eje.
    a, b, c = anillo(r + 0.002, PANO - 0.001), anillo(r + 0.002, PANO - 0.055), anillo(r * 0.72, PANO - 0.1)
    pared(a, b, True)
    pared(b, c, True)
    cs.append(tuple(c + k for k in range(lados)))
    # Por fuera: la bolsa, en el hueco que deja el faldón.
    d, e, f, g = anillo(r + 0.02, PANO - 0.004), anillo(r + 0.024, 0.75), anillo(r + 0.012, 0.7), anillo(r * 0.55, FALDON - 0.004)
    pared(d, e, False)
    pared(e, f, False)
    pared(f, g, False)
    cs.append(tuple(g + k for k in range(lados))[::-1])
    return p.malla(nombre, vs, cs, m['bolsa'], ot_sin_choque=True)


def _troneras(p, m):
    # En (a, b): cuánto falta para el borde de la punta y para el del costado.
    ac, bc = HX - ESQUINA[0], HY - ESQUINA[1]
    mx, my = (HX - NX) - BANDA, (HY - NY) - BANDA  # el ancho de la madera en las puntas y en los costados
    rn, rc = R_ESQUINA + 0.005, 0.075
    q1 = (mx, bc + math.sqrt(rn ** 2 - (mx - ac) ** 2))
    q2 = (ac + math.sqrt(rn ** 2 - (my - bc) ** 2), my)
    t1 = math.degrees(math.atan2(q1[1] - bc, q1[0] - ac))
    t2 = math.degrees(math.atan2(q2[1] - bc, q2[0] - ac)) + 360
    esquina = [(CORTE_ESQUINA, 0.0)] + [(rc - rc * math.sin(math.radians(t)), rc - rc * math.cos(math.radians(t))) for t in (0, 22.5, 45, 67.5, 90)]
    esquina += [(0.0, CORTE_ESQUINA), (mx, CORTE_ESQUINA)] + _arco((ac, bc), rn, t1, t2, 8) + [(CORTE_ESQUINA, my)]
    k = 0
    for sx in (1, -1):
        for sy in (1, -1):
            _esquinero(p, f'esquinero_{k}', [(sx * (HX - a), sy * (HY - b)) for a, b in esquina], m)
            _bolsa(p, f'tronera_{k}', sx * ESQUINA[0], sy * ESQUINA[1], R_ESQUINA, m)
            k += 1
    bm, rm = HY - MEDIO[1], R_MEDIO + 0.005
    tm = math.degrees(math.atan2(my - bm, math.sqrt(rm ** 2 - (my - bm) ** 2)))
    medio = [(-CORTE_MEDIO, 0.0), (CORTE_MEDIO, 0.0), (CORTE_MEDIO, my)] + _arco((0.0, bm), rm, tm, -180 - tm, 8) + [(-CORTE_MEDIO, my)]
    for sy in (1, -1):
        _esquinero(p, f'esquinero_{k}', [(x, sy * (HY - b)) for x, b in medio], m)
        _bolsa(p, f'tronera_{k}', 0.0, sy * MEDIO[1], R_MEDIO, m)
        k += 1


# ---------------------------------------------------------------------------
# El mueble y las patas


def _ochavado(hx, hy, corte):
    """Un rectángulo de esquinas cortadas, antihorario."""
    return [(hx, -hy + corte), (hx, hy - corte), (hx - corte, hy), (-hx + corte, hy),
            (-hx, hy - corte), (-hx, -hy + corte), (-hx + corte, -hy), (hx - corte, -hy)]


#: Media planta del mueble arriba, y de dónde a dónde va: asoma 17 cm bajo el faldón.
MUEBLE = (HX - 0.095, HY - 0.095)
OCHAVA = 0.12
PISO_MUEBLE, TECHO_MUEBLE = 0.5, 0.7
PATAS = (0.93, 0.44)


def _mueble(p, m):
    """Se cierra 2 cm hacia abajo y termina en un zócalo moldurado."""
    def cara(z):
        return 0.02 * (TECHO_MUEBLE - z) / (TECHO_MUEBLE - PISO_MUEBLE)

    # (altura, cuánto sale de la cara)
    molduras = [(0.5, -0.004), (0.503, 0.012), (0.52, 0.016), (0.535, 0.012), (0.541, 0.002), (0.546, 0.0), (0.7, 0.0)]
    anillos = [[(x, y, z) for x, y in _ochavado(MUEBLE[0] - cara(z) + sale, MUEBLE[1] - cara(z) + sale, OCHAVA)] for z, sale in molduras]
    o = p.malla('mueble', *piel(anillos), m['madera'], cerrada=True, veta=0, ot_quitar='-z')
    return T.alisar(o, 42)


def _patas(p, m):
    """Cuatro patas torneadas, con un taco de esquinas redondas arriba y el pie calzado en latón."""
    pie = [(0.0, 0.0), (0.026, 0.0), (0.033, 0.005), (0.036, 0.018), (0.033, 0.034), (0.027, 0.043)]
    fuste = [(0.027, 0.043), (0.0245, 0.051), (0.03, 0.066), (0.042, 0.108), (0.057, 0.17), (0.064, 0.235), (0.061, 0.29),
             (0.05, 0.336), (0.037, 0.368), (0.047, 0.384), (0.052, 0.397), (0.041, 0.418)]
    contorno = rect_redondo(0.13, 0.13, 0.014, 2)
    k = 0
    for sx in (1, -1):
        for sy in (1, -1):
            x, y = sx * PATAS[0], sy * PATAS[1]
            p.revolucion(f'pie_{k}', pie, m['laton'], lados=14, lugar=(x, y, 0))
            uv_torno(p.revolucion(f'pata_{k}', fuste, m['madera'], lados=14, lugar=(x, y, 0)))
            anillos = [[(x + u * 0.94, y + v * 0.94, 0.412) for u, v in contorno], [(x + u, y + v, 0.419) for u, v in contorno],
                       [(x + u, y + v, 0.52) for u, v in contorno]]
            T.alisar(p.malla(f'taco_{k}', *piel(anillos), m['madera'], cerrada=True, veta=2, ot_quitar='+z'), 50)
            k += 1


def _miras(p, m):
    """Los diamantes de nácar de las barandas: tres entre tronera y tronera."""
    vs, cs = [], []
    z = BARANDA + 0.0015

    def rombo(x, y, a_lo_largo_de_x):
        dx, dy = (0.014, 0.0065) if a_lo_largo_de_x else (0.0065, 0.014)
        base = len(vs)
        vs.extend([(x - dx, y, z), (x, y - dy, z), (x + dx, y, z), (x, y + dy, z)])
        cs.append((base, base + 1, base + 2, base + 3))

    yb = NY + BANDA + (HY - NY - BANDA) / 2
    xb = NX + BANDA + (HX - NX - BANDA) / 2
    for sy in (1, -1):
        for k in (1, 2, 3):
            for sx in (1, -1):
                rombo(sx * NX * k / 4, sy * yb, True)
    for sx in (1, -1):
        for k in (-1, 0, 1):
            rombo(sx * xb, k * NY / 2, False)
    return p.malla('miras', vs, cs, m['nacar'], liso=False, ot_sin_choque=True)


# ---------------------------------------------------------------------------
# Lo que va encima


def _bola(vs, cs, indices, centro, color, rayada, rng, u=12, v=6):
    """Una bola en la malla de todas. Las rayadas llevan la franja del medio de color y los casquetes blancos."""
    giro = Euler(tuple(rng.uniform(0, 2 * math.pi, 3))).to_matrix()
    base = len(vs)

    def poner(local):
        vs.append(tuple(giro @ Vector(local) * RADIO_BOLA + Vector(centro)))

    poner((0, 0, 1))
    for j in range(1, v):
        lat = math.pi * j / v
        for i in range(u):
            lon = 2 * math.pi * i / u
            poner((math.sin(lat) * math.cos(lon), math.sin(lat) * math.sin(lon), math.cos(lat)))
    poner((0, 0, -1))
    ultimo = base + 1 + (v - 1) * u
    for i in range(u):
        j = (i + 1) % u
        cs.append((base, base + 1 + i, base + 1 + j))
        indices.append(0 if rayada else color)
    for fila in range(v - 2):
        a = base + 1 + fila * u
        franja = v // 2 - 2 <= fila <= v // 2 - 1
        for i in range(u):
            j = (i + 1) % u
            cs.append((a + i, a + u + i, a + u + j, a + j))
            indices.append(color if (franja or not rayada) else 0)
    a = base + 1 + (v - 2) * u
    for i in range(u):
        j = (i + 1) % u
        cs.append((ultimo, a + j, a + i))
        indices.append(0 if rayada else color)


#: Dónde va la punta del triángulo: el punto de pie, a tres cuartos del largo.
PIE = (NX / 2, 0.0)


def _juego(p, m):
    """Las quince en el triángulo, la blanca, dos tacos y la tiza."""
    rng = np.random.default_rng(8)
    d = RADIO_BOLA * 2
    paso = d * math.sqrt(3) / 2
    z = PANO + RADIO_BOLA
    # El orden de un armado de verdad: la 1 adelante, la 8 en el medio, las esquinas de atrás una lisa y una rayada.
    orden = [1, 10, 3, 14, 8, 7, 5, 11, 2, 13, 9, 4, 15, 6, 12]
    vs, cs, indices = [], [], []
    k = 0
    for fila in range(5):
        for j in range(fila + 1):
            n = orden[k]
            k += 1
            _bola(vs, cs, indices, (PIE[0] + fila * paso, (j - fila / 2) * d, z), (n - 1) % 8 + 1, n > 8, rng)
    _bola(vs, cs, indices, (-0.52, -0.07, z), 0, False, rng)
    bolas = p.malla('bolas', vs, cs, [m['marfil']] + m['bolas'])
    bolas.data.polygons.foreach_set('material_index', indices)

    # El triángulo de madera: por dentro toca a las tres bolas de las puntas.
    puntas = [Vector((PIE[0], 0.0)), Vector((PIE[0] + 4 * paso, -2 * d)), Vector((PIE[0] + 4 * paso, 2 * d))]

    def vuelta(t, alto):
        pts = []
        for i in range(3):
            v, antes, sigue = puntas[i], puntas[i - 1], puntas[(i + 1) % 3]
            n1 = (v - antes).normalized()
            n2 = (sigue - v).normalized()
            a1, a2 = math.atan2(-n1.x, n1.y), math.atan2(-n2.x, n2.y)
            a2 += 2 * math.pi if a2 < a1 else 0
            pts += [(v.x + t * math.cos(a1 + (a2 - a1) * s / 3), v.y + t * math.sin(a1 + (a2 - a1) * s / 3), alto) for s in range(4)]
        return pts

    dentro, fuera = RADIO_BOLA + 0.0015, RADIO_BOLA + 0.012
    anillos = [vuelta(fuera, PANO + 0.001), vuelta(fuera, PANO + 0.034), vuelta(dentro, PANO + 0.034), vuelta(dentro, PANO + 0.001)]
    T.alisar(p.malla('triangulo', *piel(anillos, tapas=False), m['madera'], cerrada=False), 60)

    # Los tacos, de la culata a la suela.
    perfil = [(0.0, 0.0), (0.0135, 0.0), (0.0148, 0.006), (0.0148, 0.022), (0.0146, 0.28), (0.0135, 0.58), (0.0122, 0.74),
              (0.0122, 0.752), (0.0108, 0.756), (0.0066, 1.425), (0.0066, 1.446), (0.0058, 1.453), (0.0, 1.453)]
    #         regatón  regatón  culata   culata  empuñadura  antebrazo  virola  flecha   flecha   casquillo  suela  suela
    colores = [3, 3, 3, 1, 3, 1, 2, 4, 4, 0, 5, 5]
    lados = 8
    largo = perfil[-1][1]
    # (culata, rumbo en grados): la punta cae sola sobre el paño. El segundo se apoya en el canto de la baranda.
    for k, (culata, rumbo) in enumerate((((-0.83, 0.335, PANO + 0.0148), -4.0), ((-1.105, -0.2, BARANDA + 0.018), -5.8))):
        baja = culata[2] - (PANO + 0.0066)
        plano = math.sqrt(largo ** 2 - baja ** 2)
        eje = Vector((plano * math.cos(math.radians(rumbo)), plano * math.sin(math.radians(rumbo)), -baja))
        o = p.revolucion(f'taco_de_juego_{k}', perfil, [m['marfil'], m['culata'], m['laton'], m['negro'], m['arce'], m['tiza']],
                         lados=lados, lugar=culata, rot=eje.to_track_quat('Z', 'Y').to_euler(), ot_sin_choque=True)
        o.data.polygons.foreach_set('material_index', [colores[min(i // lados, len(colores) - 1)] for i in range(len(o.data.polygons))])
    p.caja('tiza', (0.022, 0.022, 0.02), (0.36, -(NY + BANDA + 0.07), BARANDA + 0.01), m['tiza'], rot=(0, 0, 0.5), b=0.0015)


def construir(nombre='pool', lugar=(0, 0, 0), giro=0.0, col=None, juego=True):
    """
    La mesa, apoyada en z = 0 y centrada, con el largo por X. Devuelve sus
    objetos, el Empty primero. Con `juego=False` va pelada: sin bolas, tacos ni tiza.
    """
    p = Pieza(nombre, lugar, giro, col)
    m = materiales()
    _pano(p, m)
    _barandas(p, m)
    _molduras(p, m)
    _troneras(p, m)
    _mueble(p, m)
    _patas(p, m)
    _miras(p, m)
    if juego:
        _juego(p, m)
    for o in p.objetos:
        if o.type == 'MESH':
            o['ot_resolucion'] = RESOLUCION
    return p.objetos
