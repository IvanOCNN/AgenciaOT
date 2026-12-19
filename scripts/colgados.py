"""
Lo que cuelga de las paredes del estudio: los pósters enmarcados y el neón del
logo. Todo se arma mirando a +Y con la espalda en y 0; quien lo cuelga lo gira.

Quien mira algo así tiene el +X local a su izquierda: por eso el logo y el UV
de los pósters van con la x al revés. Ver "Un plano que mira a +Y…" en AGENTS.md.
"""

import math

import numpy as np

import taller as T
from texturas import POSTERS, TODAS

# ---------------------------------------------------------------------------
# Pósters

#: De qué es cada marco: (color, rugosidad).
MARCOS = {
    'nogal': ((0.16, 0.085, 0.045), 0.55),
    'grafito': ((0.06, 0.062, 0.068), 0.45),
    'blanco': ((0.78, 0.76, 0.7), 0.6),
    'laton': ((0.6, 0.42, 0.16), 0.35),
}
#: A cuánto de la pared queda el papel y cuánto sale el marco. Menos de un par
#: de centímetros y, de lejos, la pared le gana el z-buffer al papel.
PAPEL, FRENTE = 0.02, 0.034


def _marco(nombre, ancho, alto, perfil, material, padre):
    """La moldura: cuatro lados a inglete, con el frente volcado hacia el papel."""
    a, h = ancho / 2, alto / 2
    fuera = [(-a - perfil, -h - perfil), (a + perfil, -h - perfil), (a + perfil, h + perfil), (-a - perfil, h + perfil)]
    dentro = [(-a, -h), (a, -h), (a, h), (-a, h)]
    v = ([(x, 0.0, z) for x, z in fuera] + [(x, FRENTE, z) for x, z in fuera]
         + [(x, FRENTE - 0.005, z) for x, z in dentro] + [(x, PAPEL, z) for x, z in dentro])
    caras = []
    for k in range(4):
        s = (k + 1) % 4
        caras += [(k, s, 4 + s, 4 + k), (4 + k, 4 + s, 8 + s, 8 + k), (8 + k, 8 + s, 12 + s, 12 + k)]
    return T.malla(f'{nombre}_marco', v, caras, material, padre, liso=False, cerrada=True, ot_sin_choque=True)


def poster(nombre, lugar, giro, ancho, cual, mats, marco='grafito', perfil=0.022, luz=0.0):
    """
    Un póster de la lámina `posters`, enmarcado. `cual` es su nombre en
    `POSTERS`; el alto sale de la proporción de su recorte. `luz` es la energía
    de la luz de cuadro, de latón, que va arriba: con 0 no lleva.
    """
    x, y, w, h = POSTERS[cual]
    lado_y, lado_x = TODAS['posters'][1]
    alto = ancho * h / w
    e = T.vacio(nombre, lugar, giro)
    color, rug = MARCOS[marco]
    _marco(nombre, ancho, alto, perfil, T.mat(f'marco_{marco}', color, rug), e)
    papel = T.plano(f'{nombre}_papel', ancho, alto, (0, PAPEL, 0), mats['posters'], e, ot_sin_choque=True)
    # Medio píxel adentro del recorte: el póster de al lado no se cuela por el borde.
    u0, u1 = (x + 0.5) / lado_x, (x + w - 0.5) / lado_x
    v0, v1 = 1 - (y + h - 0.5) / lado_y, 1 - (y + 0.5) / lado_y
    capa = papel.data.uv_layers['UVMap']
    for lazo in papel.data.loops:
        c = papel.data.vertices[lazo.vertex_index].co
        capa.data[lazo.index].uv = (u0 + (0.5 - c.x / ancho) * (u1 - u0), v0 + (0.5 + c.z / alto) * (v1 - v0))
    if luz:
        _luz_de_cuadro(nombre, ancho, alto / 2 + perfil, luz, e)
    return e


def _luz_de_cuadro(nombre, ancho, borde, energia, padre):
    """La luz de galería: un caño de latón sobre un brazo, que baña el póster."""
    laton = T.mat('marco_laton', *MARCOS['laton'])
    largo, z, sale = ancho * 0.62, borde + 0.075, 0.115
    T.cilindro(f'{nombre}_luz_base', 0.022, 0.008, (0, 0.004, borde + 0.035), laton, padre, lados=10, rot=(math.pi / 2, 0, 0),
               ot_sin_choque=True)
    T.tubo(f'{nombre}_luz_brazo', [(0, 0.004, borde + 0.035), (0, 0.06, borde + 0.062), (0, sale, z)], 0.0055, laton, padre,
           lados=6, ot_sin_choque=True)
    T.cilindro(f'{nombre}_luz_cano', 0.016, largo, (0, sale, z), laton, padre, lados=10, rot=(0, math.pi / 2, 0), ot_sin_choque=True)
    T.brillar(T.caja(f'{nombre}_luz_tira', (largo - 0.03, 0.012, 0.004), (0, sale - 0.004, z - 0.016), laton, padre, ot_sin_choque=True), 'calido')
    desde = (0, sale + 0.05, z - 0.02)
    T.luz(f'{nombre}_luz', 'AREA', desde, energia, T.BRILLOS['foco'], rot=T.apuntar(desde, (0, PAPEL, -borde * 0.3)), padre=padre,
          shape='RECTANGLE', size=largo, size_y=0.03)


# ---------------------------------------------------------------------------
# El neón del logo

#: Los dos triángulos del logo, en las unidades de `Marca.tsx` (313 × 237, la y
#: hacia abajo): el grande y la astilla.
LOGO = {'a': [(206, 0), (313, 187), (159, 119)], 'b': [(0, 235), (201, 5), (104, 157)]}
LOGO_ALTO = 237.0
LOGO_CENTRO = (156.5, 118.5)
#: El radio del caño de vidrio y a cuánto de la chapa pasa su eje.
CANO, AIRE = 0.011, 0.03
#: El grosor de la chapa y a cuánto de la pared queda.
CHAPA, SEPARA = 0.006, 0.03


def _area(p):
    return sum(p[k][0] * p[(k + 1) % len(p)][1] - p[(k + 1) % len(p)][0] * p[k][1] for k in range(len(p))) / 2


def _adentro(poligono, d):
    """El polígono corrido `d` hacia adentro: cada lado paralelo al suyo."""
    signo = 1.0 if _area(poligono) > 0 else -1.0
    n = len(poligono)
    rectas = []
    for k in range(n):
        a, b = np.array(poligono[k]), np.array(poligono[(k + 1) % n])
        t = (b - a) / np.linalg.norm(b - a)
        normal = signo * np.array([-t[1], t[0]])
        rectas.append((a + normal * d, t))
    puntos = []
    for k in range(n):
        (p, t), (q, s) = rectas[k - 1], rectas[k]
        m = np.array([t, -s]).T
        puntos.append(tuple(p + t * np.linalg.solve(m, q - p)[0]))
    return puntos


def _redondear(poligono, radio, pasos=5):
    """Las esquinas, dobladas en arco como se dobla el vidrio. En una punta muy
    cerrada el radio se achica: lo que entra entre los dos lados."""
    n = len(poligono)
    puntos = []
    for k in range(n):
        v = np.array(poligono[k])
        a, b = np.array(poligono[k - 1]) - v, np.array(poligono[(k + 1) % n]) - v
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        medio = math.acos(float(np.clip(a @ b, -1, 1))) / 2
        tangente = min(radio / math.tan(medio), 0.42 * min(la, lb))
        r = tangente * math.tan(medio)
        centro = v + (a + b) / np.linalg.norm(a + b) * (r / math.sin(medio))
        p0, p1 = v + a * tangente - centro, v + b * tangente - centro
        a0 = math.atan2(p0[1], p0[0])
        barrido = (math.atan2(p1[1], p1[0]) - a0 + math.pi) % (2 * math.pi) - math.pi
        for i in range(pasos + 1):
            ang = a0 + barrido * i / pasos
            puntos.append((centro[0] + r * math.cos(ang), centro[1] + r * math.sin(ang)))
    return puntos


def _largo(p, q):
    return math.hypot(q[0] - p[0], q[1] - p[1])


def _a_lo_largo(camino, cuantos, corrimiento=0.5):
    """`cuantos` puntos repartidos parejo a lo largo de un camino cerrado, y hacia dónde va en cada uno."""
    tramos = [(camino[k], camino[(k + 1) % len(camino)]) for k in range(len(camino))]
    total = sum(_largo(p, q) for p, q in tramos)
    salida = []
    for i in range(cuantos):
        falta = (i + corrimiento) / cuantos * total
        for p, q in tramos:
            tramo = _largo(p, q)
            if falta <= tramo:
                f = falta / tramo
                salida.append(((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f), math.atan2(q[1] - p[1], q[0] - p[0])))
                break
            falta -= tramo
    return salida


def _chapa(nombre, triangulo, material, padre):
    """La chapa de fondo de un triángulo: tiene la forma exacta del logo, puntas incluidas."""
    y0, y1 = SEPARA, SEPARA + CHAPA
    v = [(x, y0, z) for x, z in triangulo] + [(x, y1, z) for x, z in triangulo]
    caras = [(0, 1, 2), (3, 4, 5)] + [(k, (k + 1) % 3, 3 + (k + 1) % 3, 3 + k) for k in range(3)]
    return T.malla(nombre, v, caras, material, padre, liso=False, cerrada=True, ot_sin_choque=True)


def neon_logo(nombre, lugar, giro, alto, mats, energia=30):
    """
    El logo de OT Web en neón, sin letras: los dos triángulos en chapa pintada,
    separados de la pared, y sobre cada uno su caño de vidrio doblado. El grande
    va relleno con tres vueltas, una adentro de la otra; la astilla, con una.

    Cada vuelta es un caño entero, que se cierra bajo un manguito negro: ahí
    van los electrodos, con sus dos pasamuros a la chapa. Lo sostienen grampas,
    y un cable baja al transformador.
    """
    e = T.vacio(nombre, lugar, giro)
    k = alto / LOGO_ALTO
    chapa = T.mat('neon_chapa', (0.05, 0.07, 0.085), 0.55)
    goma = T.mat('neon_goma', (0.05, 0.05, 0.055), 0.7)
    eje = SEPARA + CHAPA + AIRE
    triangulos = {c: [(-(x - LOGO_CENTRO[0]) * k, -(y - LOGO_CENTRO[1]) * k) for x, y in p] for c, p in LOGO.items()}

    for c, tri in triangulos.items():
        _chapa(f'{nombre}_chapa_{c}', tri, chapa, e)
        # Los tres bulones que la separan de la pared, hacia el medio de cada lado.
        centro = np.mean(tri, axis=0)
        for i in range(3):
            p = (np.array(tri[i]) + np.array(tri[(i + 1) % 3])) / 2
            p = p + (centro - p) * 0.45
            T.cilindro(f'{nombre}_bulon_{c}_{i}', 0.009, SEPARA, (p[0], SEPARA / 2, p[1]), mats['cromo'], e, lados=6,
                       rot=(math.pi / 2, 0, 0), ot_sin_choque=True)

        # Las vueltas: la de afuera a un caño del borde, las demás cada 5,5 cm.
        radio_inscrito = 2 * abs(_area(tri)) / sum(_largo(tri[i], tri[(i + 1) % 3]) for i in range(3))
        d, vuelta = CANO + 0.007, 0
        while radio_inscrito - d > 0.04:
            camino = _redondear(_adentro(tri, d), 0.028)
            cano = T.tubo(f'{nombre}_cano_{c}_{vuelta}', [(x, eje, z) for x, z in camino], CANO, chapa, e, lados=8,
                          cerrado=True, curva=False)
            T.brillar(cano, 'neon')
            # El manguito de los electrodos, corrido en cada vuelta, y sus dos pasamuros.
            (p, ang), = _a_lo_largo(camino, 1, corrimiento=0.11 + 0.035 * vuelta)
            T.cilindro(f'{nombre}_manguito_{c}_{vuelta}', CANO + 0.003, 0.07, (p[0], eje, p[1]), goma, e, lados=8,
                       rot=(0, math.pi / 2 - ang, 0), ot_sin_choque=True)
            for lado in (-1, 1):
                q = (p[0] + lado * 0.022 * math.cos(ang), p[1] + lado * 0.022 * math.sin(ang))
                T.cilindro(f'{nombre}_pasamuro_{c}_{vuelta}_{lado}', 0.008, AIRE, (q[0], eje - AIRE / 2, q[1]), goma, e, lados=6,
                           rot=(math.pi / 2, 0, 0), ot_sin_choque=True)
            # Las grampas que tienen el vidrio.
            largo = sum(_largo(camino[i], camino[(i + 1) % len(camino)]) for i in range(len(camino)))
            for i, (p, _) in enumerate(_a_lo_largo(camino, max(3, round(largo / 0.42)), corrimiento=0.62)):
                T.cilindro(f'{nombre}_grampa_{c}_{vuelta}_{i}', 0.005, AIRE - CANO * 0.4, (p[0], eje - AIRE / 2 - CANO * 0.2, p[1]),
                           mats['cromo'], e, lados=5, rot=(math.pi / 2, 0, 0), ot_sin_choque=True)
            d += 0.055
            vuelta += 1

    # El transformador, abajo y a un lado, y el cable que le llega de cada chapa.
    abajo = min(z for tri in triangulos.values() for _, z in tri)
    caja = (-alto * 0.5, 0.03, abajo - 0.02)
    T.caja(f'{nombre}_trafo', (0.2, 0.06, 0.09), caja, goma, e, b=0.006, ot_sin_choque=True)
    for c, tri in triangulos.items():
        sale = min(tri, key=lambda p: p[1])
        sale = (sale[0] + (np.mean(tri, axis=0)[0] - sale[0]) * 0.5, sale[1] + (np.mean(tri, axis=0)[1] - sale[1]) * 0.5)
        medio = ((sale[0] + caja[0]) / 2, SEPARA * 0.5, min(sale[1], caja[2]) - 0.05)
        T.tubo(f'{nombre}_cable_{c}', [(sale[0], SEPARA, sale[1]), medio, (caja[0], 0.03, caja[2] + 0.045)], 0.004, goma, e,
               lados=5, ot_sin_choque=True)

    # La luz que el neón le tira a la pared y al cuarto.
    T.luz(f'{nombre}_luz', 'AREA', (0, 0.3, 0), energia, (1.0, 0.93, 0.85), rot=(-math.pi / 2, 0, 0), padre=e,
          shape='RECTANGLE', size=alto * 1.25, size_y=alto * 0.95)
    return e
