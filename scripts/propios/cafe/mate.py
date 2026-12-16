"""
El mate con su termo. Reemplaza a `mate.glb`, que trae las dos cosas juntas.

El termo queda del lado de -Y, con el asa hacia afuera; el mate, del de +Y,
forrado en cuero y con virola de alpaca, la yerba en montañita y la bombilla
apoyada en el borde, del lado bajo de la yerba.
"""

import math

import cafe_comun as C

#: La caja de `mate.glb`: 12,1 × 31 × 39,6 cm.
FONDO = 0.3097
ALTO = 0.396
#: El eje del termo y el del mate, sobre Y.
Y_TERMO = -0.062
RADIO_MATE = 0.0602
Y_MATE = FONDO / 2 - RADIO_MATE
#: El mate es lo que más cerca se ve.
LADOS_TERMO, LADOS_MATE = 24, 28


def termo(nombre):
    """Acero, con la bota, la abrazadera y el cuello negros y la tapa-vaso
    esmaltada. El asa nace del cuello y muere en la abrazadera."""
    negro, acero, tapa = 0, 1, 2
    perfil = [
        (0.0505, 0.0, negro),       # sin fondo: apoya en la mesa
        (0.0545, 0.0040),
        (0.0545, 0.0270),           # la bota de goma
        (0.0530, 0.0290, acero),
        (0.0530, 0.1430),
        (0.0546, 0.1440, negro),    # la abrazadera
        (0.0546, 0.1680),
        (0.0530, 0.1690, acero),
        (0.0530, 0.2560),
        (0.0518, 0.2740),           # el hombro
        (0.0478, 0.2890),
        (0.0420, 0.2990, negro),    # el cuello
        (0.0420, 0.3140),
        (0.0462, 0.3160, tapa),     # la tapa-vaso
        (0.0462, 0.3720),
        (0.0448, 0.3850),
        (0.0405, 0.3930),
        (0.0330, ALTO),
        (0.0, ALTO),
    ]
    cuerpo = C.pesar(C.torno(f'{nombre}_termo', perfil, [C.mat('negro'), C.mat('acero'), C.mat('verde')], lados=LADOS_TERMO,
                             vivos=(2, 3, 4, 5, 6, 7, 11, 12, 13), lugar=(0, Y_TERMO, 0)))
    # El asa, en el plano YZ: `r` es la distancia al eje del termo. Los dos codos van redondeados.
    f = FONDO / 2 + Y_TERMO - 0.0045
    camino = C.redondo([(0.034, 0.3085), (f, 0.3045), (f, 0.1500), (0.046, 0.1560)], [0, 0.030, 0.026, 0], pasos=4)
    asa = C.barrido(f'{nombre}_termo_asa', [(0, Y_TERMO - r, z) for r, z in camino], C.circulo(0.0045, 8, ancho=2.2), C.mat('negro'),
                    escalas=[1.15] + [1.0] * (len(camino) - 2) + [1.2], tapas=False, arriba=(1, 0, 0), suave=True)
    return [cuerpo, asa]


def mate(nombre):
    cuero, oscuro, alpaca = 0, 1, 2
    perfil = [
        (0.0310, 0.0, oscuro),      # sin fondo
        (0.0400, 0.0045, cuero),
        (0.0505, 0.0190),
        (0.0575, 0.0390),
        (RADIO_MATE, 0.0600),       # la panza
        (0.0585, 0.0800),
        (0.0535, 0.0965),
        (0.0482, 0.1085, oscuro),   # el ribete del cuero
        (0.0472, 0.1138),
        (0.0484, 0.1144, alpaca),   # la virola, montada sobre el cuero
        (0.0478, 0.1285),
        (0.0460, 0.1318),           # el labio, vuelto hacia adentro
        (0.0438, 0.1292),
        (0.0422, 0.1050),           # la pared de adentro sigue hasta debajo de la yerba
    ]
    cuerpo = C.pesar(C.torno(f'{nombre}_mate', perfil, [C.mat('cuero'), C.mat('cuero_osc'), C.mat('alpaca')], lados=LADOS_MATE,
                             vivos=(7, 8, 9), lugar=(0, Y_MATE, 0)))

    # La costura del cuero: una tira que sube por la panza, del lado de +X.
    giro = math.radians(-30)
    cx, cy = math.cos(giro), math.sin(giro)
    tira = [(0.003, 0.0008), (-0.003, 0.0008), (-0.003, -0.0008), (0.003, -0.0008)]
    costura = C.barrido(f'{nombre}_costura', [(cx * (r + 0.0004), Y_MATE + cy * (r + 0.0004), z) for r, z, *_ in perfil[1:8]], tira,
                        C.mat('cuero_osc'), arriba=(-cy, cx, 0))

    # La bombilla sale hacia el termo y un poco al costado.
    rumbo = math.radians(245)
    dx, dy = math.cos(rumbo), math.sin(rumbo)

    # La yerba: una montañita contra el lado opuesto a la bombilla, con el borde metido en la pared.
    radio = 0.0452
    yerba = C.torno(f'{nombre}_yerba', [(radio, 0.1195), (0.0310, 0.1205), (0.0160, 0.1210), (0.0, 0.1205)], C.mat('yerba'), lados=16,
                    vivos=(), lugar=(0, Y_MATE, 0))
    for v in yerba.data.vertices:
        r = math.hypot(v.co.x, v.co.y)
        lado = -(v.co.x * dx + v.co.y * dy) / radio      # 1 del lado alto, -1 donde entra la bombilla
        grano = math.sin(v.co.x * 913.0 + v.co.y * 577.0) * 0.0015 * min(1.0, r / 0.02)
        v.co.z += 0.0045 * lado + 0.0100 * max(0.0, lado * radio / max(r, 1e-6)) * math.sin(math.pi * min(1.0, r / radio)) + grano

    # La bombilla: recta, apoyada en el labio, con la curva arriba y el pico chato.
    camino = [(0.0240, 0.0940), (0.0470, 0.1375), (0.0750, 0.1905), (0.0940, 0.2265), (0.1040, 0.2430), (0.1150, 0.2550),
              (0.1270, 0.2620)]
    bombilla = C.barrido(f'{nombre}_bombilla', [(dx * r, Y_MATE + dy * r, z) for r, z in camino], C.circulo(0.0034, 6), C.mat('alpaca'),
                         escalas=[1.0, 1.0, 1.0, 1.0, 1.0, (0.8, 1.4), (0.55, 1.8)], arriba=(0, 0, 1), suave=True)
    return [cuerpo, costura, yerba, bombilla]


def construir(nombre):
    """El termo y el mate en la colección activa, apoyados en z 0 y centrados."""
    return C.asentar(termo(nombre) + mate(nombre))
