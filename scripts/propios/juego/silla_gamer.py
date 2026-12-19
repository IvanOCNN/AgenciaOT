"""
La silla gamer: una butaca de carreras de diseño propio, de cuero negro con
vivos rojos, sobre una estrella de cinco patas con ruedas dobles.

Mira a -Y, hacia la mesa, y la columna queda en el origen. Manda quien se
sienta, medido en `cuarto.blend` con los cuatro en la pose `tipeando`:

- Caja: 0,830 de ancho × 0,884 de fondo × 1,435 de alto, ±2 cm.
- El asiento, donde apoya la cola: z 0,523, plano bajo la persona.
- La cadera queda en (0, CADERA) y la espalda más atrasada en y = +0,052: el
  almohadón lumbar se queda 2 cm atrás.
- Las pantorrillas llegan a y = -0,40: el asiento termina ahí.
- El apoyapiés (`gamer_apoyapies`) ocupa y < -0,35 con |x| < 0,23 y z < 0,208.
  Por eso una pata apunta derecho atrás y las dos ruedas de adelante miran
  hacia atrás.
"""

import math

import numpy as np

from .comun import Pieza, T, piel, rect_redondo

#: Dónde queda la cadera de quien se sienta, respecto del centro de la silla.
CADERA = -0.13
ASIENTO = 0.523
ALTO = 1.435
#: Cuánto cede el cuero bajo el cuerpo, en metros.
BLANDO = 0.03
#: Cuánto agranda sus islas en el atlas: lo que tenía la silla de hoy.
RESOLUCION = 1.6
#: El color de las franjas, los vivos y los detalles: se cambia acá.
ACENTO = (0.33, 0.024, 0.03)

PREVIA = {
    'nombre': 'silla_gamer',
    'titulo': 'SILLA GAMER',
    'actual': 'silla_gamer_',
    'tris': 7000,
    'puesto': 'puesto_gamer',
    'sola': [((-1.5, -1.9, 1.35), (0, 0, 0.68), 35), ((1.7, 1.6, 1.3), (0, 0, 0.68), 35), ((-2.4, 0.05, 0.9), (0, 0, 0.68), 35)],
    'contexto': [((-2.3, -4.35, 1.45), (0.0, -3.9, 0.72), 45), ((-1.5, -2.3, 1.5), (0.0, -3.85, 0.75), 45)],
}


def ubicar(lo, hi):
    """Donde la pone hoy `rincon_gamer`: (gx, ry + 0.13), sin giro."""
    return (0.0, -3.844, 0.0), 0.0


def _cuero(nombre, color):
    """El cuero con su grano (`cuero`, en `texturas.py`) si ya está cargado; si no, liso."""
    if 'cuero' in T.IMAGENES:
        # La textura es clarita (0,74 de media): el tinte la lleva al color de la pieza.
        return T.sup(nombre, 'cuero', tuple(min(1.0, c / 0.74) for c in color), 0.5)
    return T.mat(nombre, color, 0.5)


def materiales():
    return {
        # Las franjas van con el mismo grano: el horneado parte por material y comparten azulejo.
        'cuero': _cuero('silla_cuero', (0.04, 0.038, 0.04)),
        'rojo': _cuero('silla_franja', ACENTO),
        'correa': T.mat('correa', (0.075, 0.075, 0.08), 0.85),
        'plastico': T.mat('plastico', (0.025, 0.025, 0.028), 0.5),
        'esmalte': T.mat('esmalte', (0.03, 0.03, 0.034), 0.4),
        'cromo': T.mat('cromo', (0.55, 0.56, 0.58), 0.3),
        'goma': T.mat('goma', (0.016, 0.016, 0.018), 0.85),
        'acento': T.mat('silla_detalle', tuple(min(1.0, c * 1.15) for c in ACENTO), 0.4),
        'hueco': T.mat('hueco', (0.004, 0.004, 0.005), 0.9),
    }


# ---------------------------------------------------------------------------
# Mallas a mano


def _juntar(*partes):
    """Varias (vértices, caras) en una sola malla."""
    vs, cs = [], []
    for v, c in partes:
        base = len(vs)
        vs += list(v)
        cs += [tuple(i + base for i in cara) for cara in c]
    return vs, cs


def _orientar(vs, cs, afuera):
    """Da vuelta las caras de una malla abierta que no miran hacia `afuera(centro)`."""
    salida = []
    for c in cs:
        pts = [np.asarray(vs[i], float) for i in c]
        normal = sum(np.cross(a, b) for a, b in zip(pts, pts[1:] + pts[:1]))
        salida.append(tuple(c) if normal.dot(afuera(sum(pts) / len(pts))) >= 0 else tuple(reversed(c)))
    return vs, salida


def _de_un_lado(vs, cs, afuera):
    """Una malla abierta de caras parejas, dada vuelta entera si la mayoría no mira hacia `afuera(centro)`.
    Donde la forma tiene entrantes, cara por cara se equivoca; todas juntas, no."""
    voto = 0.0
    for c in cs:
        pts = [np.asarray(vs[i], float) for i in c]
        normal = sum(np.cross(a, b) for a, b in zip(pts, pts[1:] + pts[:1]))
        voto += normal.dot(afuera(sum(pts) / len(pts)))
    return vs, [tuple(c) if voto >= 0 else tuple(reversed(c)) for c in cs]


def _convexa(vs, cs):
    """Las caras hacia afuera del centro: sirve para lo que no tiene entrantes."""
    medio = np.mean(np.asarray(vs, float), axis=0)
    return _orientar(vs, cs, lambda c: c - medio)


def _achicar(pts, d):
    """Un contorno antihorario corrido `d` hacia adentro."""
    n, salida = len(pts), []
    for i in range(n):
        a, b, c = (np.asarray(pts[k % n], float) for k in (i - 1, i, i + 1))
        u, w = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n1, n2 = np.array((-u[1], u[0])), np.array((-w[1], w[0]))
        medio = n1 + n2
        medio = n1 if np.linalg.norm(medio) < 1e-6 else medio / np.linalg.norm(medio)
        salida.append(tuple(b + medio * d / max(0.5, medio.dot(n1))))
    return salida


def _antihorario(pts):
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    return list(pts) if area > 0 else list(pts)[::-1]


def _torno(perfil, lados, centro, eje):
    """Un torno alrededor de cualquier eje: gira `perfil`, [(radio, largo)]. Radio 0 cierra en el eje."""
    eje = np.asarray(eje, float) / np.linalg.norm(eje)
    a = np.cross(eje, (0.0, 0.0, 1.0))
    a = np.array((1.0, 0.0, 0.0)) if np.linalg.norm(a) < 1e-6 else a / np.linalg.norm(a)
    b = np.cross(eje, a)
    centro = np.asarray(centro, float)
    vs, anillos = [], []
    for r, h in perfil:
        base = len(vs)
        if r <= 1e-6:
            vs.append(tuple(centro + h * eje))
            anillos.append([base])
            continue
        for k in range(lados):
            f = 2 * math.pi * k / lados
            vs.append(tuple(centro + h * eje + r * (math.cos(f) * a + math.sin(f) * b)))
        anillos.append(list(range(base, base + lados)))
    cs = []
    for p, q in zip(anillos, anillos[1:]):
        for i in range(lados):
            j = (i + 1) % lados
            if len(p) == 1:
                cs.append((p[0], q[i], q[j]))
            elif len(q) == 1:
                cs.append((p[i], p[j], q[0]))
            else:
                cs.append((p[i], p[j], q[j], q[i]))
    return _convexa(vs, cs)


def _bloque(tramos, centro=(0.0, 0.0), pasos=1):
    """Una pieza de planta redondeada: `tramos` es [(z, ancho, fondo, radio)], de abajo arriba."""
    return piel([[(centro[0] + x, centro[1] + y, z) for x, y in rect_redondo(a, f, r, pasos)] for z, a, f, r in tramos])


def _placa(contorno, x0, x1, chaflan=0.004):
    """Un contorno (y, z) con espesor de x0 a x1, con la arista de afuera matada."""
    contorno = _antihorario(contorno)
    s = 1 if x1 > x0 else -1
    return piel([[(x0, y, z) for y, z in contorno], [(x1 - s * chaflan, y, z) for y, z in contorno],
                 [(x1, y, z) for y, z in _achicar(contorno, chaflan)]])


def _grilla(filas):
    n = len(filas[0])
    vs = [pt for f in filas for pt in f]
    cs = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(filas) - 1) for i in range(n - 1)]
    return vs, cs


def _pintar(o, indices):
    """El material de cada cara, por su orden."""
    if len(indices) != len(o.data.polygons):
        raise ValueError(f'{o.name}: {len(indices)} materiales para {len(o.data.polygons)} caras')
    o.data.polygons.foreach_set('material_index', indices)
    o.data.update()
    return o


# ---------------------------------------------------------------------------
# La estrella, las ruedas y la columna

#: Del eje de la columna al de giro de cada rueda.
RADIO = 0.376
#: Hacia dónde apunta cada pata, en grados desde atrás (+Y) y girando hacia +X.
PATAS = (0, 72, 144, 216, 288)
#: Hacia dónde quedó mirando cada rueda. Las de adelante, hacia atrás: no pisan el apoyapiés.
RUEDAS = (8, 90, 15, -15, 270)


def _rumbo(grados):
    a = math.radians(grados)
    return np.array((math.sin(a), math.cos(a), 0.0)), np.array((math.cos(a), -math.sin(a), 0.0))


def _pata(grados):
    """Una pata: un perfil con lomo que se afina hacia la punta, abierto por abajo."""
    d, q = _rumbo(grados)
    tramos = [(0.040, 0.074, 0.132, 0.086, 0.012, 0.030), (0.150, 0.060, 0.122, 0.084, 0.010, 0.024),
              (0.280, 0.050, 0.108, 0.078, 0.008, 0.020), (RADIO - 0.008, 0.046, 0.098, 0.073, 0.007, 0.018),
              (RADIO + 0.018, 0.042, 0.095, 0.073, 0.005, 0.016), (RADIO + 0.028, 0.026, 0.091, 0.076, 0.002, 0.010)]
    c = 0.006
    anillos = []
    for r, w, zt, zb, hl, wl in tramos:
        sec = [(-w / 2, zb), (-w / 2, zt - c), (-w / 2 + c, zt), (-wl / 2, zt + hl), (wl / 2, zt + hl), (w / 2 - c, zt), (w / 2, zt - c), (w / 2, zb)]
        anillos.append([tuple(r * d + s * q + np.array((0.0, 0.0, z))) for s, z in sec])
    vs, cs = piel(anillos, cerrado=False, tapas=False)
    cs.append(tuple(range(len(vs) - 8, len(vs))))
    return _orientar(vs, cs, lambda p: p - (min(p.dot(d), RADIO) * d + np.array((0.0, 0.0, 0.08))))


def _base(p, m):
    cubo = _torno([(0.066, 0.080), (0.070, 0.092), (0.066, 0.140), (0.052, 0.150), (0.040, 0.152)], 12, (0, 0, 0), (0, 0, 1))
    p.malla('base', *_juntar(cubo, *[_pata(g) for g in PATAS]), m['plastico'])

    # Cada rueda doble: dos discos con la cara roja y un guardabarros que los tapa.
    ruedas, pintura, horquillas = [], [], []
    guarda = [(-0.018, 0.060), (-0.018, 0.070), (0.004, 0.0725), (0.030, 0.068), (0.050, 0.052), (0.056, 0.034),
              (0.052, 0.033), (0.045, 0.050), (0.026, 0.0605), (0.004, 0.064)]
    for pata, giro in zip(PATAS, RUEDAS):
        eje = RADIO * _rumbo(pata)[0]
        t, n = _rumbo(giro)
        centro = eje + 0.022 * t + np.array((0.0, 0.0, 0.029))
        for lado in (1, -1):
            ruedas.append(_torno([(0.0, 0.008), (0.029, 0.008), (0.029, 0.025), (0.025, 0.029), (0.0, 0.029)], 10, centro, lado * n))
            pintura += [0] * 30 + [1] * 10
        horquillas.append(piel([[tuple(eje + a * t + s * n + np.array((0.0, 0.0, z))) for a, z in guarda] for s in (-0.031, 0.031)]))
    _pintar(p.malla('ruedas', *_juntar(*ruedas), [m['goma'], m['acento']]), pintura)
    p.malla('ruedas_horquillas', *_juntar(*horquillas), m['plastico'], cerrada=True)

    # La columna: tres tramos de funda telescópica y el vástago cromado que asoma arriba.
    p.revolucion('columna', [(0.036, 0.152), (0.036, 0.228), (0.031, 0.232), (0.031, 0.300), (0.026, 0.304), (0.026, 0.366), (0.016, 0.369)],
                 m['plastico'], lados=12)
    p.cilindro('columna_vastago', 0.014, 0.044, (0, 0, 0.386), m['cromo'], lados=10, tapas=False)


def _mecanismo(p, m):
    """Bajo el asiento: la caja del basculante con su perilla y las dos palancas."""
    caja = _convexa(*_bloque([(0.402, 0.11, 0.17, 0.02), (0.440, 0.19, 0.27, 0.03)], (0, -0.02)))
    cuello = _torno([(0.016, 0.386), (0.025, 0.390), (0.025, 0.404)], 10, (0, 0, 0), (0, 0, 1))
    perilla = _torno([(0.022, 0.0), (0.022, 0.030), (0.0, 0.030)], 10, (0, -0.105, 0.418), (0, -0.94, -0.34))
    p.malla('mecanismo', *_juntar(caja, cuello, perilla), m['esmalte'])

    paletas = []
    for lado, puntos, centro, ancho in ((-1, [(-0.08, -0.03, 0.424), (-0.19, -0.045, 0.426), (-0.262, -0.06, 0.430)], (-0.296, -0.064), 0.075),
                                        (1, [(0.08, -0.03, 0.424), (0.20, -0.02, 0.428), (0.25, -0.02, 0.430)], (0.280, -0.02), 0.06)):
        p.tubo(f'palanca_{"der" if lado < 0 else "izq"}', puntos, 0.005, m['cromo'], lados=6, curva=False)
        paletas.append(_convexa(*_bloque([(0.426, ancho, 0.034, 0.012), (0.434, ancho, 0.034, 0.012)], centro)))
    p.malla('palancas', *_juntar(*paletas), m['plastico'])


# ---------------------------------------------------------------------------
# El asiento

#: Cuánto sube el lomo de los costados sobre el plano del asiento.
LOMO = 0.055
#: El asiento de adelante atrás: y, cuánto conserva de alto, de ancho, de lomo, y el rebaje donde entra el paño del centro.
CORTES = [(-0.400, 0.45, 0.94, 0.60, 0.0), (-0.394, 0.72, 0.97, 0.70, 0.0), (-0.378, 0.90, 0.99, 0.85, 0.0), (-0.352, 0.98, 1.0, 1.0, 0.0),
          (-0.335, 1.0, 1.0, 1.0, 0.012), (-0.25, 1.0, 1.0, 1.0, 0.012), (-0.12, 1.0, 1.0, 1.0, 0.012), (-0.04, 1.0, 1.0, 0.9, 0.012),
          (0.02, 1.0, 1.0, 0.5, 0.012), (0.040, 0.9, 1.0, 0.3, 0.0), (0.045, 0.7, 0.99, 0.25, 0.0)]


def _corte_asiento(y, alto, ancho, lomo, rebaje):
    """Una sección del almohadón, de costado a costado: el plano, los dos lomos y el fondo."""
    t, h = ASIENTO, LOMO * lomo
    medio = [(0.0, t - rebaje), (0.150, t - rebaje), (0.163, t), (0.200, t),
             (0.2168, t + 0.163 * h), (0.2353, t + 0.557 * h), (0.2521, t + 0.891 * h), (0.2590, t + 0.97 * h), (0.2655, t + h),
             (0.2720, t + 0.95 * h), (0.2774, t + 0.789 * h), (0.2829, t + 0.408 * h), (0.2840, t + 0.1 * h),
             (0.2810, 0.488), (0.2660, 0.458), (0.0, 0.448)]
    medio = [(x * ancho, 0.49 + (z - 0.49) * alto) for x, z in medio]
    return [(x, y, z) for x, z in medio] + [(-x, y, z) for x, z in medio[-2:0:-1]]


def _asiento(p, m):
    anillos = [_corte_asiento(*c) for c in CORTES]
    n = len(anillos[0])
    o = p.malla('asiento', *piel(anillos), [m['cuero'], m['rojo']], cerrada=True, ot_tolerancia=BLANDO)
    # La franja roja del costado, entre el frente y la bisagra.
    pintura = [1 if (i if i < n // 2 else n - 1 - i) == 12 and 3 <= j <= 7 else 0 for j in range(len(anillos) - 1) for i in range(n)]
    T.alisar(_pintar(o, pintura + [0, 0]), 55)

    # El paño del centro, cosido en canales: una hoja que entra en el rebaje.
    t = ASIENTO
    bordes = [-0.352, -0.2975, -0.2225, -0.1475, -0.0725, 0.0025, 0.036]
    filas = [(bordes[0], None)]
    for a, b in zip(bordes, bordes[1:]):
        if a != bordes[0]:
            filas.append((a, t - 0.009))
        hombro = min(0.016, (b - a) * 0.3)
        filas += [(a + hombro, t), (b - hombro, t)]
    filas.append((bordes[-1], None))
    columnas = (-0.158, -0.144, -0.072, 0.0, 0.072, 0.144, 0.158)
    puntos = [[(x, y, t - 0.014 if z is None or abs(x) > 0.15 else z) for x in columnas] for y, z in filas]
    arriba = np.array((0.0, 0.0, 1.0))
    T.alisar(p.malla('asiento_pano', *_orientar(*_grilla(puntos), lambda c: arriba), m['cuero'], ot_tolerancia=BLANDO), 60)

    # El vivo de cada lomo.
    for lado, nombre in ((1, 'izq'), (-1, 'der')):
        linea = [(lado * 0.2655 * ancho, y, 0.49 + (ASIENTO + LOMO * lomo + 0.003 - 0.49) * alto) for y, alto, ancho, lomo, _ in CORTES[1:]]
        linea = [(linea[0][0], linea[0][1] + 0.004, linea[0][2] - 0.02)] + linea
        T.alisar(p.tubo(f'asiento_vivo_{nombre}', linea, 0.006, m['rojo'], lados=4, curva=False, ot_tolerancia=BLANDO), 120)

    # La bandeja de plástico que lo sostiene.
    p.malla('asiento_base', *_bloque([(0.440, 0.40, 0.42, 0.05), (0.452, 0.52, 0.525, 0.06), (0.470, 0.545, 0.55, 0.06)], (0, -0.105), pasos=2),
            m['plastico'], cerrada=True)


# ---------------------------------------------------------------------------
# El respaldo

RECLINA = math.radians(19.4)
SEN, COS = math.sin(RECLINA), math.cos(RECLINA)
#: Dónde arranca la línea del frente del respaldo: (y, z).
PIE = (0.065, 0.505)
#: El respaldo de abajo arriba: w (fracción del largo), medio ancho, cuánto avanza el ala, espesor y medio ancho del paño.
TRAMOS = np.array([
    (0.030, 0.250, 0.030, 0.068, 0.115),
    (0.100, 0.270, 0.058, 0.078, 0.125),
    (0.200, 0.276, 0.074, 0.084, 0.128),
    (0.300, 0.266, 0.072, 0.088, 0.130),
    (0.400, 0.250, 0.062, 0.090, 0.134),
    (0.500, 0.254, 0.054, 0.092, 0.140),
    (0.600, 0.272, 0.052, 0.094, 0.148),
    (0.680, 0.284, 0.050, 0.096, 0.150),
    (0.740, 0.270, 0.038, 0.098, 0.140),
    (0.790, 0.228, 0.024, 0.100, 0.115),
    (0.840, 0.196, 0.016, 0.100, 0.095),
    (0.900, 0.182, 0.013, 0.100, 0.088),
    (0.950, 0.172, 0.012, 0.098, 0.082),
])


def _medidas(w):
    return [float(np.interp(w, TRAMOS[:, 0], TRAMOS[:, k])) for k in (1, 2, 3, 4)]


def _seccion(w):
    """Media sección del respaldo en (u, v): del centro del frente, por el ala y el costado, al centro de atrás."""
    ancho, ala, grosor, pano = _medidas(w)
    u0, uc = pano + 0.028, ancho - 0.045
    pts = [(0.0, 0.0), (pano, 0.0), (pano + 0.012, 0.008), (u0, 0.0)]
    pts += [(u0 + k * (uc - u0), -ala * math.sin(k * math.pi / 2) ** 1.3) for k in (0.4, 0.75)]
    pts.append((uc, -ala))
    pts += [(uc + (ancho - uc) * math.sin(math.radians(a)), -ala * math.cos(math.radians(a))) for a in (35, 65, 90)]
    # El costado de cuero, la junta y la carcasa de atrás.
    pts += [(ancho, 0.026), (ancho - 0.007, 0.036), (ancho - 0.001, 0.044), (ancho - 0.010, 0.044 + 0.35 * (grosor - 0.044)),
            (ancho - 0.032, grosor - 0.010), (ancho - 0.075, grosor), (0.0, grosor + 0.004)]
    return pts


def _escalar(sec, ku, kv, medio):
    return [(u * ku, medio + (v - medio) * kv) for u, v in sec]


def _secciones():
    """[(w, media sección)]: los tramos, con las dos puntas redondeadas."""
    abajo, arriba = float(TRAMOS[0, 0]), float(TRAMOS[-1, 0])
    lista = [(0.0, _escalar(_seccion(abajo), 0.84, 0.62, 0.034))]
    lista += [(float(w), _seccion(float(w))) for w in TRAMOS[:, 0]]
    lista += [(w, _escalar(_seccion(arriba), ku, kv, 0.049)) for w, ku, kv in ((0.975, 0.92, 0.90), (0.992, 0.72, 0.66), (1.0, 0.42, 0.34))]
    return lista


#: El largo del respaldo que deja su punto más alto en ALTO.
LARGO = min((ALTO - PIE[1] + min(v for _, v in sec) * SEN) / (w * COS) for w, sec in _secciones() if w > 0.5)


def _r(u, v, w):
    """Del marco del respaldo —u al costado, v hacia atrás, w hacia arriba por el respaldo— al de la silla."""
    return (u, PIE[0] + w * LARGO * SEN + v * COS, PIE[1] + w * LARGO * COS - v * SEN)


def _v_frente(u, w):
    sec = _seccion(w)[:10]
    return float(np.interp(abs(u), [q[0] for q in sec], [q[1] for q in sec]))


def _v_espalda(u, w):
    sec = _seccion(w)[:12:-1]
    return float(np.interp(abs(u), [q[0] for q in sec], [q[1] for q in sec]))


def _capsula(largo, radio):
    """Una ranura de puntas redondas, a lo largo del segundo eje: [(a, b)], antihorario."""
    c = largo / 2 - radio
    return [(radio * math.cos(math.radians(g)), s * c + radio * math.sin(math.radians(g)))
            for s, grados in ((1, (0, 60, 120, 180)), (-1, (180, 240, 300, 360))) for g in grados]


def _ojal(u0, w0, frente):
    """El pasacinto: un marco apoyado sobre el respaldo y, adentro, el hueco."""
    giro = math.radians(20) * (-1 if u0 > 0 else 1) * (1 if frente else -1)
    eje = np.array((0.0, -COS, SEN)) if frente else np.array((0.0, COS, -SEN))

    def anillo(contorno, alto):
        pts = []
        for a, b in contorno:
            u = u0 + a * math.cos(giro) - b * math.sin(giro)
            w = w0 + (a * math.sin(giro) + b * math.cos(giro)) / LARGO
            pts.append(_r(u, _v_frente(u, w) - alto if frente else _v_espalda(u, w) + alto, w))
        return pts

    afuera, adentro = _capsula(0.100, 0.024), _capsula(0.076, 0.0135)
    pie, borde, boca, piso = anillo(_capsula(0.108, 0.028), -0.004), anillo(afuera, 0.005), anillo(adentro, 0.005), anillo(adentro, -0.008)
    n = len(afuera)
    centro = np.mean(np.asarray(borde), axis=0)
    partes = []
    for (a, b), hacia in (((pie, borde), lambda c: c - centro + 0.02 * eje), ((borde, boca), lambda c: eje), ((boca, piso), lambda c: centro - c)):
        vs = list(a) + list(b)
        partes.append(_orientar(vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], hacia))
    partes.append(_orientar(list(piso), [tuple(range(n))], lambda c: eje))
    return _juntar(*partes), [0] * (2 * n) + [1] * (n + 1)


def _cojin(w0, medio_ancho, medio_alto, grosor, fondo, escalas, puntos=10, redondez=2.6):
    """Un almohadón apoyado en el respaldo: anillos en (v, w) tendidos de costado a costado."""
    anillos = []
    for fu, k in escalas:
        anillo = []
        for i in range(puntos):
            c, s = math.cos(2 * math.pi * i / puntos), math.sin(2 * math.pi * i / puntos)
            dv = -math.copysign(abs(c) ** (2 / redondez), c) * grosor / 2 * k
            dw = math.copysign(abs(s) ** (2 / redondez), s) * medio_alto * k
            anillo.append(_r(fu * medio_ancho, fondo - grosor / 2 + dv, w0 + dw / LARGO))
        anillos.append(anillo)
    return piel(anillos)


def _correa(w0, medio=0.011, despegue=0.004):
    """Un elástico que da la vuelta al respaldo, apenas despegado."""
    sec = _seccion(w0)
    mitad = [sec[i] for i in (3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16)]
    contorno = _achicar(_antihorario(mitad + [(-u, v) for u, v in mitad[-2::-1]]), -despegue)
    vs, cs = piel([[_r(u, v, w0 + s * medio / LARGO) for u, v in contorno] for s in (-1, 1)], tapas=False)
    centro = np.array(_r(0.0, 0.045, w0))
    return _de_un_lado(vs, cs, lambda c: c - centro)


def _respaldo(p, m):
    secciones = _secciones()
    anillos = [[_r(u, v, w) for u, v in sec] + [_r(-u, v, w) for u, v in sec[-2:0:-1]] for w, sec in secciones]
    n = len(anillos[0])
    o = p.malla('respaldo', *piel(anillos), [m['cuero'], m['rojo'], m['esmalte']], cerrada=True, ot_tolerancia=BLANDO)
    pintura = []
    for j in range(len(anillos) - 1):
        for i in range(n):
            h = i if i < n // 2 else n - 1 - i
            pintura.append(2 if h >= 11 else 1 if h in (7, 8, 9) and 0.09 < secciones[j][0] < 0.78 else 0)
    T.alisar(_pintar(o, pintura + [0, 0]), 50)

    # El vivo: sube por la cresta de un ala, cruza por arriba y baja por la otra.
    cresta = [_r(sec[6][0], sec[6][1] - 0.003, w) for w, sec in secciones[1:]]
    u, v = secciones[1][1][6]
    linea = [_r(u, v + 0.02, 0.02)] + cresta + [(-x, y, z) for x, y, z in cresta[::-1]] + [_r(-u, v + 0.02, 0.02)]
    T.alisar(p.tubo('respaldo_vivo', linea, 0.006, m['rojo'], lados=4, curva=False, ot_tolerancia=BLANDO), 120)

    # El paño del centro, en canales horizontales: una hoja entre las dos costuras.
    w0, w1, canales = 0.085, 0.735, 8
    paso = (w1 - w0) / canales
    filas = [(w0 - 0.010, None)]
    for k in range(canales):
        if k:
            filas.append((w0 + k * paso, 0.001))
        filas += [(w0 + (k + 0.22) * paso, -0.007), (w0 + (k + 0.78) * paso, -0.007)]
    filas.append((w1 + 0.010, None))
    puntos = []
    for w, v in filas:
        pano = _medidas(w)[3]
        puntos.append([_r(s * a, 0.010 if v is None or b else v - (0.002 if a == 0 else 0), w)
                       for s, a, b in ((-1, pano, True), (-1, pano - 0.014, False), (1, 0, False), (1, pano - 0.014, False), (1, pano, True))])
    frente = np.array((0.0, -COS, SEN))
    T.alisar(p.malla('respaldo_pano', *_orientar(*_grilla(puntos), lambda c: frente), m['cuero'], ot_tolerancia=BLANDO), 60)

    # Los pasacintos, a los lados del cuello: adelante y atrás.
    ojales = [_ojal(s * u0, 0.775, frente_) for frente_, u0 in ((True, 0.166), (False, 0.108)) for s in (1, -1)]
    _pintar(p.malla('respaldo_ojales', *_juntar(*[q[0] for q in ojales]), [m['acento'], m['hueco']]), [i for q in ojales for i in q[1]])

    # La placa de la espalda, con el canto rojo.
    contorno = [(0.0, 0.405), (0.085, 0.43), (0.098, 0.52), (0.112, 0.62), (0.122, 0.705), (0.0, 0.735)]
    contorno = _antihorario([(u, w * LARGO) for u, w in contorno + [(-u, w) for u, w in contorno[-2:0:-1]]])
    capas = [[_r(u, _v_espalda(u, w / LARGO) + alto, w / LARGO) for u, w in c]
             for c, alto in ((contorno, -0.003), (contorno, 0.005), (_achicar(contorno, 0.012), 0.009))]
    placa = p.malla('respaldo_placa', *piel(capas), [m['plastico'], m['acento']], cerrada=True)
    _pintar(placa, [0] * len(contorno) + [1] * len(contorno) + [0, 0])

    # Los dos almohadones, con su franja, y los elásticos que los sujetan.
    for nombre, cojin, cuantos in (
            ('cojin_lumbar', _cojin(0.300, 0.155, 0.082, 0.070, -0.008,
                                    [(-1, 0.3), (-0.955, 0.68), (-0.83, 0.93), (-0.5, 1), (-0.22, 1), (0.22, 1), (0.5, 1), (0.83, 0.93), (0.955, 0.68), (1, 0.3)]), 10),
            ('cojin_cabeza', _cojin(0.872, 0.125, 0.070, 0.066, -0.004,
                                    [(-1, 0.3), (-0.955, 0.7), (-0.82, 0.95), (-0.5, 1), (-0.2, 0.88), (0.2, 0.88), (0.5, 1), (0.82, 0.95), (0.955, 0.7), (1, 0.3)]), 10)):
        o = p.malla(nombre, *cojin, [m['cuero'], m['rojo']], cerrada=True, ot_tolerancia=BLANDO)
        T.alisar(_pintar(o, [1 if j == 4 else 0 for j in range(9) for _ in range(cuantos)] + [0, 0]), 70)
    p.malla('correas', *_juntar(_correa(0.262), _correa(0.338), _correa(0.872)), m['correa'], ot_tolerancia=BLANDO)


# ---------------------------------------------------------------------------
# Las bisagras y los apoyabrazos


def _bisagras(p, m):
    """Las dos escuadras que unen asiento y respaldo, con su perno, y la palanca de reclinar."""
    d, e = np.array((SEN, COS)), np.array((COS, -SEN))
    c = np.array(PIE) + 0.0625 * LARGO * d + 0.020 * e

    def brazo(s, lado):
        return tuple(c + s * d + lado * 0.024 * e)

    def disco(grados):
        return tuple(c + 0.048 * np.array((math.cos(math.radians(grados)), math.sin(math.radians(grados)))))

    contorno = [(-0.070, 0.476), (-0.060, 0.453), (0.070, 0.453), disco(-60), disco(-20), disco(8), brazo(0.05, 1), brazo(0.19, 1),
                tuple(c + 0.212 * d), brazo(0.19, -1), brazo(0.06, -1), disco(150), (0.030, 0.500), (-0.060, 0.500)]
    partes, pintura = [], []
    for lado in (1, -1):
        escuadra = _placa(contorno, lado * 0.268, lado * 0.296)
        perno = _torno([(0.0, 0.0), (0.020, 0.0), (0.016, 0.006), (0.0, 0.006)], 10, (lado * 0.296, c[0], c[1]), (lado, 0, 0))
        partes += [escuadra, perno]
        pintura += [0] * len(escuadra[1]) + [2] * len(perno[1])
    palanca = _placa([(0.090, 0.515), (0.090, 0.533), (-0.045, 0.549), (-0.100, 0.560), (-0.118, 0.548), (-0.108, 0.528), (-0.045, 0.527)],
                     -0.297, -0.309, 0.003)
    partes.append(palanca)
    pintura += [1] * len(palanca[1])
    _pintar(p.malla('bisagras', *_juntar(*partes), [m['esmalte'], m['plastico'], m['cromo']], cerrada=True), pintura)


def _apoyabrazos(p, m, sube=0.0):
    """
    Regulables: la ménsula que sale de abajo del asiento, la funda, la caña que
    sube y la almohadilla. `sube` corre la caña y lo de arriba (negativo, baja).
    """
    duros, pintura, blandos = [], [], []
    z = lambda h: h + sube if h > 0.635 else h  # noqa: E731
    y = -0.205
    for lado in (1, -1):
        x = lado * 0.338
        mensula = _bloque([(0.428, 0.20, 0.066, 0.006), (0.440, 0.20, 0.066, 0.006)], (lado * 0.262, y))
        funda = _bloque([(0.424, 0.052, 0.082, 0.012), (0.618, 0.045, 0.068, 0.010), (0.620, 0.050, 0.073, 0.012),
                         (0.634, 0.050, 0.073, 0.012), (0.637, 0.044, 0.066, 0.010)], (x, y))
        cana = _bloque([(0.630, 0.036, 0.056, 0.008), (z(0.760), 0.036, 0.056, 0.008)], (x, y))
        boton = _bloque([(0.622, 0.010, 0.026, 0.004), (0.632, 0.010, 0.026, 0.004)], (x + lado * 0.027, y))
        platina = _bloque([(z(0.754), 0.070, 0.220, 0.020), (z(0.766), 0.086, 0.250, 0.026)], (x, y))
        for parte, material in ((mensula, 1), (funda, 0), (cana, 1), (boton, 1), (platina, 0)):
            duros.append(parte)
            pintura += [material] * len(parte[1])
        # La almohadilla, más ancha adelante.
        contorno = rect_redondo(0.094, 0.272, 0.030, 2)
        blandos.append(piel([[(x + dx * k * (0.97 - 0.5 * dy), y + dy * k, z) for dx, dy in contorno]
                             for h, k in ((0.764, 0.93), (0.771, 1.0), (0.783, 1.0), (0.790, 0.88)) for z in [h + sube]]))
    _pintar(p.malla('brazos', *_juntar(*duros), [m['plastico'], m['esmalte']], cerrada=True), pintura)
    T.alisar(p.malla('brazos_almohadillas', *_juntar(*blandos), m['goma'], cerrada=True), 50)


# ---------------------------------------------------------------------------


#: Lo que no baja con el pistón: la estrella y las ruedas.
PISO = ('base', 'ruedas', 'ruedas_horquillas')


def construir(nombre='silla_gamer', lugar=(0, 0, 0), giro=0.0, col=None, brazos=0.0, baja=0.0, **props):
    """
    La silla, colgada de un Empty en `lugar`. La cadera de quien se sienta queda
    en (0, CADERA) y el asiento en z = ASIENTO - `baja`: el pistón se mete en la
    estrella, como en una de verdad. `brazos` sube o baja los apoyabrazos.
    `props` se anota en cada malla.
    """
    p = Pieza(nombre, lugar, giro, col)
    m = materiales()
    _base(p, m)
    _mecanismo(p, m)
    _asiento(p, m)
    _bisagras(p, m)
    _apoyabrazos(p, m, brazos)
    _respaldo(p, m)
    for o in p.objetos:
        if baja and o.type == 'MESH' and o.name not in {f'{nombre}_{k}' for k in PISO}:
            o.location.z -= baja
        if o.type == 'MESH':
            o['ot_resolucion'] = RESOLUCION
            for k, v in props.items():
                o[k] = v
    return p.objetos
