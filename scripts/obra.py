"""
La obra del estudio: un loft de esquina, de ladrillo y hormigón, con ventanales
de fábrica sobre dos frentes. Lo usa `armar-cuarto.py`.

El piso es z 0; el interior va de -X a X y de -Y a Y. El fondo (+Y) y la derecha
(+X) son los frentes vidriados: por ahí se ve la ciudad. La izquierda y el
frente son de ladrillo ciego.
"""

import math

import numpy as np

import taller as T

#: Hasta dónde llega el vidrio; arriba queda el dintel de hormigón.
DINTEL = 3.4
#: Los ventanales del fondo: (centro en x, ancho, antepecho). El primero es el
#: de la cocina y arranca arriba de la mesada.
VANOS_FONDO = [(-6.4, 2.5, 1.12), (-3.2, 2.6, 0.5), (0.0, 2.6, 0.5), (3.2, 2.6, 0.5), (6.4, 2.6, 0.5)]
#: Los de la derecha, detrás del sillón y del pool: (centro en y, ancho, antepecho).
VANOS_DERECHA = [(-3.3, 2.6, 0.5), (0.0, 2.6, 0.5), (3.3, 2.6, 0.5)]
#: A qué profundidad de la pared va el vidrio, desde la cara de adentro.
PROF_VIDRIO = 0.12


def _en_pared(eje, fijo, a, prof, z, da, dprof, dz):
    """Una caja dada en coordenadas de pared —a lo largo, hacia afuera, alto—
    pasada al mundo. `eje` 'x' es el fondo; 'y', la derecha."""
    if eje == 'x':
        return (da, dprof, dz), (a, fijo + prof, z)
    return (dprof, da, dz), (fijo + prof, a, z)


def _frente(eje, desde, hasta, fijo, vanos, alto, grosor, saliente, mats, nombre):
    """Una pared con ventanales: machones de ladrillo, antepechos, dintel de
    hormigón, pilares, marcos de hierro y los vidrios."""
    afuera = '+y' if eje == 'x' else '+x'
    largo = '+x-x' if eje == 'x' else '+y-y'

    def caja(n, a0, a1, z0, z1, material, quitar, prof0=0.0, prof1=None, **kw):
        prof1 = grosor if prof1 is None else prof1
        dims, centro = _en_pared(eje, fijo, (a0 + a1) / 2, (prof0 + prof1) / 2, (z0 + z1) / 2, a1 - a0, prof1 - prof0, z1 - z0)
        return T.caja(n, dims, centro, material, quitar=quitar, **kw)

    huecos = [(c - w / 2, c + w / 2, antepecho) for c, w, antepecho in vanos]
    bordes = [desde] + [v for h in huecos for v in h[:2]] + [hasta]
    for k in range(0, len(bordes), 2):
        a0, a1 = bordes[k], bordes[k + 1]
        caja(f'{nombre}_machon_{k // 2}', a0, a1, 0, DINTEL, mats['ladrillo'], afuera + '+z-z', ot_resolucion=0.8)
        # El pilar de hormigón, que asoma del machón y sostiene la viga.
        if 0 < k < len(bordes) - 2:
            medio = (a0 + a1) / 2
            caja(f'{nombre}_pilar_{k // 2}', medio - 0.225, medio + 0.225, 0, alto, mats['hormigon'],
                 afuera + '+z-z', prof0=-saliente, prof1=0.0)
    caja(f'{nombre}_dintel', desde, hasta, DINTEL, alto, mats['hormigon'], afuera + '+z' + largo, ot_resolucion=0.6)

    vidrios = []
    for k, (a0, a1, antepecho) in enumerate(huecos):
        caja(f'{nombre}_antepecho_{k}', a0, a1, 0, antepecho, mats['ladrillo'], afuera + '-z' + largo, ot_resolucion=0.8)
        caja(f'{nombre}_alfeizar_{k}', a0 - 0.02, a1 + 0.02, antepecho - 0.035, antepecho + 0.005, mats['hormigon'],
             afuera + '-z', prof0=-0.05, prof1=PROF_VIDRIO)

        # El marco: un perfil de hierro de 7 cm y, adentro, la cuadrícula de paños de 5.
        # Más gruesos que los de verdad: con PS1, a 360 de alto, los de 3 cm se cortaban en guiones.
        columnas, filas = 4, (3 if DINTEL - antepecho > 2.5 else 2)
        z0, z1 = antepecho, DINTEL
        p0, p1 = PROF_VIDRIO - 0.035, PROF_VIDRIO + 0.025
        piezas = []

        def perfil(a, z, da, dz, hondo=(p0, p1)):
            piezas.append(_en_pared(eje, fijo, a, (hondo[0] + hondo[1]) / 2, z, da, hondo[1] - hondo[0], dz))

        perfil(a0 + 0.035, (z0 + z1) / 2, 0.07, z1 - z0)
        perfil(a1 - 0.035, (z0 + z1) / 2, 0.07, z1 - z0)
        perfil((a0 + a1) / 2, z0 + 0.035, a1 - a0, 0.07)
        perfil((a0 + a1) / 2, z1 - 0.035, a1 - a0, 0.07)
        fino = (PROF_VIDRIO - 0.025, PROF_VIDRIO + 0.012)
        for c in range(1, columnas):
            perfil(a0 + (a1 - a0) * c / columnas, (z0 + z1) / 2, 0.05, z1 - z0 - 0.14, fino)
        for f in range(1, filas):
            perfil((a0 + a1) / 2, z0 + (z1 - z0) * f / filas, a1 - a0 - 0.14, 0.05, fino)
        T.cajas(f'{nombre}_marco_{k}', piezas, mats['acero'], quitar=afuera, ot_resolucion=0.7)

        centro = _en_pared(eje, fijo, (a0 + a1) / 2, PROF_VIDRIO, (z0 + z1) / 2, 0, 0, 0)[1]
        giro = math.pi if eje == 'x' else math.pi / 2
        v = T.plano(f'{nombre}_vidrio_{k}', a1 - a0, z1 - z0, centro, T.vidrio(), rot=(0, 0, giro), ot_sin_choque=True)
        vidrios.append({'eje': eje, 'centro': centro, 'ancho': a1 - a0, 'alto': z1 - z0, 'objeto': v})
    return vidrios


def conducto(nombre, y, z, x0, x1, radio, mats):
    """El conducto de aire a la vista: tramos con bridas, flejes al techo y rejas."""
    chapa = mats['chapa']
    e = T.vacio(nombre, (0, 0, 0))
    largo = x1 - x0
    T.cilindro(f'{nombre}_tubo', radio, largo, ((x0 + x1) / 2, y, z), chapa, e, lados=18, rot=(0, math.pi / 2, 0),
               ot_resolucion=0.6, ot_sin_choque=True)
    for k, x in enumerate(np.arange(x0 + 0.6, x1 - 0.3, 1.2)):
        T.cilindro(f'{nombre}_brida_{k}', radio + 0.012, 0.03, (float(x), y, z), chapa, e, lados=18, rot=(0, math.pi / 2, 0),
                   ot_sin_choque=True)
    return e


def fleje(nombre, x, y, z0, z1, mats):
    return T.caja(nombre, (0.02, 0.003, z1 - z0), (x, y, (z0 + z1) / 2), mats['acero'], ot_sin_choque=True)


def riel(nombre, desde, hasta, objetivos, alto_techo, mats, energia=220, abre=58):
    """Un riel de focos colgado del techo. Cada `objetivo` es el punto que baña
    un foco: van repartidos a lo largo del riel."""
    e = T.vacio(nombre, (0, 0, 0))
    a, b = np.array(desde, float), np.array(hasta, float)
    medio, largo = (a + b) / 2, float(np.linalg.norm(b - a))
    giro = math.atan2(b[1] - a[1], b[0] - a[0])
    T.caja(f'{nombre}_riel', (largo, 0.035, 0.03), tuple(medio), mats['acero'], e, rot=(0, 0, giro), ot_sin_choque=True)
    for t in (0.08, 0.5, 0.92):
        p = a + (b - a) * t
        T.caja(f'{nombre}_varilla_{t}', (0.012, 0.012, alto_techo - p[2]), (p[0], p[1], (alto_techo + p[2]) / 2), mats['acero'], e,
               ot_sin_choque=True)
    for k, objetivo in enumerate(objetivos):
        p = a + (b - a) * ((k + 0.5) / len(objetivos))
        cuerpo = np.array([p[0], p[1], p[2] - 0.1])
        mira = T.apuntar(cuerpo, objetivo)
        T.cilindro(f'{nombre}_foco_{k}', 0.042, 0.12, tuple(cuerpo), mats['acero'], e, lados=12, rot=mira, ot_sin_choque=True)
        T.caja(f'{nombre}_brazo_{k}', (0.012, 0.012, 0.06), (p[0], p[1], p[2] - 0.045), mats['acero'], e, ot_sin_choque=True)
        boca = cuerpo + (np.array(objetivo) - cuerpo) / np.linalg.norm(np.array(objetivo) - cuerpo) * 0.062
        T.brillar(T.cilindro(f'{nombre}_boca_{k}', 0.034, 0.004, tuple(boca), mats['acero'], e, lados=12, rot=mira), 'foco')
        T.luz(f'{nombre}_luz_{k}', 'SPOT', tuple(boca), energia, (1.0, 0.8, 0.6), rot=mira,
              spot_size=math.radians(abre), spot_blend=0.55, shadow_soft_size=0.03, relleno=True)
    return e


def construir(X, Y, H, E, mats):
    """Piso, paredes, ventanales, techo. Devuelve los vidrios, para las luces de afuera."""
    T.caja('piso', (2 * X, 2 * Y, 0.1), (0, 0, -0.05), mats['piso'], quitar='-z+x-x+y-y', veta=0, ot_tolerancia=0.015)
    T.caja('techo', (2 * X, 2 * Y, 0.1), (0, 0, H + 0.05), mats['techo'], quitar='+z+x-x+y-y', ot_resolucion=0.35)
    T.caja('pared_izq', (E, 2 * Y, H), (-X - E / 2, 0, H / 2), mats['ladrillo'], quitar='-x+z-z+y-y', ot_resolucion=0.8)
    T.caja('pared_frente', (2 * X, E, H), (0, -Y - E / 2, H / 2), mats['ladrillo'], quitar='-y+z-z+x-x', ot_resolucion=0.8)

    vidrios = _frente('x', -X, X, Y, VANOS_FONDO, H, E, 0.14, mats, 'fondo')
    vidrios += _frente('y', -Y, Y, X, VANOS_DERECHA, H, E, 0.04, mats, 'derecha')

    # Las vigas, de pilar a pilar, y los pilares del frente que las reciben.
    xs = [(VANOS_FONDO[k][0] + VANOS_FONDO[k][1] / 2 + VANOS_FONDO[k + 1][0] - VANOS_FONDO[k + 1][1] / 2) / 2
          for k in range(len(VANOS_FONDO) - 1)]
    T.cajas('vigas', [((0.3, 2 * Y, 0.42), (x, 0, H - 0.21)) for x in xs], mats['techo'], quitar='+z+y-y', ot_resolucion=0.4)
    T.cajas('pilares_frente', [((0.45, 0.14, H), (x, -Y + 0.07, H / 2)) for x in xs], mats['hormigon'], quitar='-y+z-z')

    # Zócalos en las paredes ciegas.
    T.cajas('zocalos', [((2 * X, 0.014, 0.1), (0, -Y + 0.007, 0.05)), ((0.014, 2 * Y, 0.1), (-X + 0.007, 0, 0.05))],
            mats['acero'], quitar='-z', ot_sin_choque=True, ot_resolucion=0.5)

    # El aire acondicionado, a la vista como en cualquier loft: pasa bajo las vigas.
    z_tubo = H - 0.42 - 0.2
    conducto('conducto', -2.6, z_tubo, -X + 0.5, X - 1.0, 0.17, mats)
    for k, x in enumerate(np.arange(-X + 1.4, X - 1.2, 2.4)):
        fleje(f'conducto_fleje_{k}', float(x), -2.6, z_tubo + 0.17, H, mats)
    return vidrios
