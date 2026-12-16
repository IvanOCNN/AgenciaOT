"""
El puff del living: redondo y tapizado, con la tapa capitoné —ocho gajos que
bajan a un botón—, un vivo en el canto y patas cortas de nogal con regatón de
latón, como las de la mesa ratona. Ocupa la caja del de terceros
(0,98 × 0,96 × 0,45 m).
"""

import math

import numpy as np

if __package__:
    from . import comun
else:  # corrido suelto, con la carpeta en sys.path
    import comun

ANCHO, FONDO, ALTO = 0.9781, 0.9621, 0.4528

GAJOS = 8
#: Dónde caen los meridianos de cada gajo: apretados contra la costura, que es donde la tela se quiebra.
REPARTO = (0.0, 0.08, 0.27, 0.5, 0.73, 0.92)
MERIDIANOS = GAJOS * len(REPARTO)
RADIO = 0.485
#: El costado, de abajo arriba: (cuánto sale del radio, altura). Las filas de VIVO encierran el vivo.
COSTADO = [(-0.040, 0.078), (-0.008, 0.080), (0.000, 0.096), (0.006, 0.170), (0.005, 0.285),
           (-0.002, 0.366), (0.006, 0.374), (-0.006, 0.382)]
VIVO = (5, 7)
#: La tapa, del vivo al botón: (parte del radio, altura).
TAPA = [(0.93, 0.414), (0.80, 0.436), (0.62, 0.449), (0.42, 0.450), (0.24, 0.438), (0.10, 0.414)]
BOTON = 0.402  # la altura del centro, donde tira el botón
#: Las patas, de arriba abajo: (a qué radio va el eje, altura, grosor). La de más abajo es el regatón.
PATA = [(0.372, 0.100, 0.021), (0.4035, 0.028, 0.0125), (0.4155, 0.0, 0.0095)]


def _cuerpo():
    """Los anillos del tapizado, del doblez de abajo al borde del botón."""
    rng = np.random.default_rng(23)
    # A mano ningún gajo sale igual: las costuras se corren un pelo y cada paño se llena distinto.
    bordes = np.arange(GAJOS) * 2 * math.pi / GAJOS + rng.uniform(-0.025, 0.025, GAJOS)
    anchos = np.diff(np.append(bordes, bordes[0] + 2 * math.pi))
    f, gajo = np.tile(REPARTO, GAJOS), np.repeat(np.arange(GAJOS), len(REPARTO))
    phi = bordes[gajo] + f * anchos[gajo]
    lleno = rng.uniform(0.8, 1.2, GAJOS)[gajo] * np.sin(math.pi * f) ** 0.8
    tirar = np.interp(np.minimum(f, 1 - f), (0.0, 0.08, 0.27), (1.0, 0.30, 0.0))
    relieve = comun.ondas(np.cos(phi), np.sin(phi), 31, 0.6, 2)

    radios, alturas = [], []
    for k, (sale, z) in enumerate(COSTADO):
        r = np.full(MERIDIANOS, RADIO + sale)
        if 1 <= k <= 5:
            # La costura del costado tira apenas hacia adentro; entre costuras el paño hace panza.
            panza = math.sin(math.pi * (z - 0.08) / 0.29)
            r += -0.005 * tirar + panza * (0.006 * lleno + 0.0015 * relieve)
        radios.append(r)
        alturas.append(np.full(MERIDIANOS, z))
    tope = RADIO + COSTADO[-1][0]
    for parte, z in TAPA:
        # Las costuras de la tapa se hunden hacia el botón y entre una y otra el gajo se infla.
        hondo, inflado = 0.004 + 0.010 * (1 - parte), 0.007 * math.sin(math.pi * parte)
        radios.append(np.full(MERIDIANOS, tope * parte))
        alturas.append(z - hondo * tirar + inflado * lleno + 0.0015 * parte * relieve)
    r, z = np.array(radios), np.array(alturas)
    return np.stack([r * np.cos(phi), r * np.sin(phi), z], axis=2)


def _patas(nombre, escala, col):
    """Cuatro patas torneadas, abiertas hacia afuera, cada una bajo el medio de un gajo."""
    madera, metal = comun.Malla(), comun.Malla()
    vuelta = np.linspace(0, 2 * math.pi, 6, endpoint=False)
    for k in range(4):
        a = math.pi / 8 + k * math.pi / 2
        anillos = [[((eje * math.cos(a) + grosor * math.cos(t)) * escala[0],
                     (eje * math.sin(a) + grosor * math.sin(t)) * escala[1], z) for t in vuelta]
                   for eje, z, grosor in reversed(PATA)]
        metal.rejilla(anillos[:2], cerrar_u=True)
        madera.rejilla(anillos[1:], cerrar_u=True)
    return [madera.objeto(f'{nombre}_patas', comun.nogal_oscuro(), veta=2, col=col),
            metal.objeto(f'{nombre}_regatones', comun.laton(), col=col)]


def construir(nombre, col=None):
    """Arma el puff en el origen, apoyado en z 0, y devuelve sus objetos."""
    p = _cuerpo()
    # A la caja de la pieza de terceros: el tapizado da el ancho, el fondo y el alto.
    lo, hi = p.reshape(-1, 3).min(axis=0), p.reshape(-1, 3).max(axis=0)
    escala = np.array((ANCHO / (hi[0] - lo[0]), FONDO / (hi[1] - lo[1]), ALTO / hi[2]))
    p = (p - (lo + hi) / 2 * (1, 1, 0)) * escala
    m = comun.Malla()
    costuras = [k * len(REPARTO) for k in range(GAJOS)]
    base = m.rejilla(p, cerrar_u=True, filos_u=costuras, filos_v=VIVO)
    ultimo = base + (len(p) - 1) * MERIDIANOS
    centro = p[-1].mean(axis=0)
    centro[2] = BOTON * escala[2]
    c = m.agregar([centro], [])
    for i in range(MERIDIANOS):
        m.caras.append((ultimo + i, ultimo + (i + 1) % MERIDIANOS, c))
    # El botón: una pastilla forrada, asentada en el hundimiento de la tapa.
    vuelta = np.linspace(0, 2 * math.pi, 8, endpoint=False)
    anillos = [[(centro[0] + r * math.cos(t), centro[1] + r * math.sin(t), centro[2] + dz) for t in vuelta]
               for r, dz in ((0.036, 0.002), (0.031, 0.012))]
    b = m.rejilla(anillos, cerrar_u=True, filos_v=(0,))
    cima = m.agregar([(centro[0], centro[1], centro[2] + 0.019)], [])
    for i in range(8):
        m.caras.append((b + 8 + i, b + 8 + (i + 1) % 8, cima))
    cuerpo = m.objeto(f'{nombre}_cuerpo', comun.tela_ocre(), col=col)
    return [cuerpo] + _patas(nombre, escala, col)
