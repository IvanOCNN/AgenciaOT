"""
El reloj de pared: aro negro, garganta de latón, esfera crema hundida, doce
marcas en relieve y tres agujas. Reemplaza a `reloj.glb`.

Se modela acostado —la esfera mirando a +Z, las 12 hacia +Y— y al final se
para: queda mirando a -Y, plano por detrás, que es como cuelga.
"""

import math

from mathutils import Matrix  # pyright: ignore[reportMissingImports]

import cafe_comun as C

#: La caja de `reloj.glb`: 29,9 cm de diámetro y 3,3 cm de fondo.
RADIO = 0.1494
FONDO = 0.0327
#: A qué altura sobre la pared queda la esfera.
ESFERA = 0.0125
LADOS = 32
#: La hora que marca: las diez y diez, de noche.
HORA, MINUTO, SEGUNDO = 10, 9, 37


def _aguja(ancho_cola, cola, ancho, largo, punta):
    """Una lanza: la cola corta, el ancho mayor cerca del eje y la punta fina."""
    return [(-ancho_cola, -cola), (ancho_cola, -cola), (ancho, largo * 0.12), (punta, largo), (-punta, largo), (-ancho, largo * 0.12)]


def construir(nombre):
    """El reloj en la colección activa, centrado, con su punto más bajo en z 0."""
    aro, laton, esfera = 0, 1, 2
    perfil = [
        (0.0, 0.0, aro),                # la espalda, contra la pared
        (RADIO - 0.0030, 0.0),
        (RADIO, 0.0030),
        (RADIO, 0.0245),
        (RADIO - 0.0035, 0.0305),       # el lomo del aro
        (RADIO - 0.0100, FONDO),
        (RADIO - 0.0150, 0.0300, laton),    # la garganta
        (RADIO - 0.0165, ESFERA, esfera),
        (0.0, ESFERA),
    ]
    caja = C.torno(f'{nombre}_caja', perfil, [C.mat('negro'), C.mat('laton'), C.mat('esfera')], lados=LADOS, vivos=(1, 6, 7),
                   ot_quitar='+y')

    # Las marcas: cuñas que se afinan hacia el centro; las de los cuartos, más largas y gruesas.
    marcas = []
    for h in range(12):
        cuarto = h % 3 == 0
        fuera, dentro = RADIO - 0.0225, RADIO - (0.0475 if cuarto else 0.0385)
        a, b = (0.0050, 0.0036) if cuarto else (0.0030, 0.0022)
        cuna = [(-b, dentro), (b, dentro), (a, fuera), (-a, fuera)]
        marcas.append(C.cuna(cuna, ESFERA - 0.0005, ESFERA + 0.0018, giro=-h * math.pi / 6))
    marcas = C.piezas(f'{nombre}_marcas', marcas, C.mat('negro'))

    def aguja(sufijo, contorno, vueltas, z, grosor, material):
        vs, cs = C.cuna(contorno, z, z + grosor, giro=-vueltas * 2 * math.pi)
        return C.piezas(f'{nombre}_{sufijo}', [(vs, cs)], material)

    minutos = MINUTO + SEGUNDO / 60
    horas = C.mat('negro')
    agujas = [
        aguja('horaria', _aguja(0.0040, 0.020, 0.0062, 0.072, 0.0030), (HORA % 12 + minutos / 60) / 12, ESFERA + 0.0040, 0.0016, horas),
        aguja('minutero', _aguja(0.0032, 0.024, 0.0048, 0.104, 0.0018), minutos / 60, ESFERA + 0.0066, 0.0016, horas),
        aguja('segundero', _aguja(0.0022, 0.032, 0.0011, 0.110, 0.0006), SEGUNDO / 60, ESFERA + 0.0092, 0.0010, C.mat('rojo')),
    ]
    eje = C.torno(f'{nombre}_eje', [(0.0085, ESFERA + 0.0030), (0.0085, ESFERA + 0.0100), (0.0060, ESFERA + 0.0118), (0.0, ESFERA + 0.0118)],
                  C.mat('laton'), lados=10)

    objs = [caja, marcas, *agujas, eje]
    C.girar(objs, Matrix.Rotation(math.pi / 2, 4, 'X'))
    return C.asentar(objs)
