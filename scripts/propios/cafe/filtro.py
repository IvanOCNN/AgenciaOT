"""
La cafetera de filtro: dos puestos, cada uno con su canasto y su jarra sobre la
plancha. Reemplaza a `cafetera.glb`. Es de la misma familia que la máquina de
espresso: cuerpo de acero en C entre dos laterales esmaltados.

El vidrio de las jarras va opaco —el horneado no sabe de transparencias—: el
color del café hasta donde llega y un gris verdoso arriba.

Mira a -Y.
"""

import math

import cafe_comun as C

#: La caja de `cafetera.glb`: 38,4 × 49,3 × 45 cm.
ANCHO, FONDO, ALTO = 0.3843, 0.4931, 0.4502
X, F = ANCHO / 2, FONDO / 2
LATERAL = 0.018
XI = X - LATERAL
#: Los dos puestos: dónde cae el eje de cada jarra.
PUESTOS = (-0.087, 0.087)
Y_PUESTO = -0.100
#: La plancha, y el frente de la cabeza, por donde sube el tablero en el perfil (y, z).
PLANCHA = 0.0575
TABLERO = ((-0.200, 0.312), (-0.180, 0.420))
TAPA = 0.420


def _cuerpo(nombre):
    perfil = [(-0.236, 0.030), (-0.236, 0.052), (0.035, 0.052), (0.035, 0.300), (-0.190, 0.300), TABLERO[0], TABLERO[1], (F - 0.004, TAPA),
              (F - 0.004, 0.030)]
    radios = [0.006, 0.006, 0.020, 0.020, 0.004, 0.008, 0.012, 0.008, 0.006]
    cuerpo = C.prisma(f'{nombre}_cuerpo', C.redondo(perfil, radios), 'x', -XI, XI, C.mat('acero'), ot_quitar='+x-x')

    costado = [(-F, 0.012), (-F, 0.066), (0.012, 0.066), (0.024, 0.292), (-0.198, 0.292), (-0.212, 0.310), (-0.190, 0.432), (F, 0.432),
               (F, 0.012)]
    costado = C.redondo(costado, [0.010, 0.016, 0.030, 0.030, 0.008, 0.012, 0.040, 0.016, 0.010])
    laterales = [C.placa(f'{nombre}_lateral_{lado}', costado, 'x', s * XI, s * X, C.mat('esmalte'), canto=0.005)
                 for lado, s in (('izq', -1), ('der', 1))]

    pata = [(0.0, 0.0), (0.014, 0.0), (0.017, 0.003), (0.017, 0.011), (0.012, 0.032)]
    patas = C.unir(f'{nombre}_patas', [C.torno(f'{nombre}_pata', pata, C.mat('negro'), lados=8, vivos=(1, 3), lugar=(x, y, 0))
                                      for x in (-0.12, 0.12) for y in (-0.19, 0.19)], ot_quitar='-z')

    # La tapa del tanque, con su perilla: es lo más alto.
    tapa = C.caja(f'{nombre}_tapa', (0.30, 0.26, 0.012), (0, 0.085, TAPA + 0.006), C.mat('acero'), b=0.004)
    perilla = [(0.010, TAPA + 0.012), (0.010, TAPA + 0.018), (0.017, TAPA + 0.021), (0.017, ALTO - 0.003), (0.013, ALTO), (0.0, ALTO)]
    perilla = C.torno(f'{nombre}_perilla', perilla, C.mat('negro'), lados=10, vivos=(2, 3), lugar=(0, 0.085, 0))
    return [cuerpo, *laterales, patas, tapa, perilla]


def _jarra(nombre, x, lleno, rumbo):
    """La jarra: panza de vidrio, cuello y vertedor de plástico negro, asa en
    gancho. `lleno` es hasta qué anillo del perfil llega el café; `rumbo`, hacia
    dónde apunta el asa, en grados."""
    cafe, vidrio, negro = 0, 1, 2
    perfil = [(0.0, 0.0), (0.048, 0.0), (0.064, 0.010), (0.0715, 0.040), (0.070, 0.070), (0.060, 0.098), (0.047, 0.118), (0.045, 0.124),
              (0.047, 0.130), (0.055, 0.154), (0.053, 0.158), (0.049, 0.154), (0.043, 0.136)]
    con_color = []
    for k, (r, z) in enumerate(perfil):
        con_color.append((r, z + PLANCHA, negro if k >= 7 else vidrio if k >= lleno else cafe))
    cuerpo = C.torno(f'{nombre}_cuerpo', con_color, [C.mat('cafe'), C.mat('vidrio'), C.mat('negro')], lados=16, vivos=(1, 7, 10),
                     lugar=(x, Y_PUESTO, 0))
    a = math.radians(rumbo)
    dx, dy = math.cos(a), math.sin(a)
    camino = [(0.046, 0.146), (0.078, 0.149), (0.094, 0.140), (0.099, 0.118), (0.098, 0.085), (0.092, 0.060)]
    cinta = [(0.008, 0.0035), (-0.008, 0.0035), (-0.008, -0.0035), (0.008, -0.0035)]
    asa = C.barrido(f'{nombre}_asa', [(x + dx * r, Y_PUESTO + dy * r, PLANCHA + z) for r, z in camino], cinta, C.mat('negro'),
                    arriba=(-dy, dx, 0))
    return [cuerpo, asa]


def _puestos(nombre):
    plancha = [(0.079, 0.050, 0), (0.079, 0.0555), (0.073, PLANCHA, 1), (0.0, PLANCHA)]
    canasto = [(0.0, 0.232), (0.040, 0.236), (0.074, 0.294), (0.076, 0.302)]
    planchas, canastos, jarras, manijas = [], [], [], []
    for k, (x, lleno, rumbo) in enumerate(zip(PUESTOS, (5, 3), (-112, -66))):
        planchas.append(C.torno(f'{nombre}_plancha_{k}', plancha, [C.mat('cromo'), C.mat('grafito')], lados=16, vivos=(1, 2),
                                lugar=(x, Y_PUESTO, 0)))
        canastos.append(C.torno(f'{nombre}_canasto_{k}', canasto, C.mat('negro'), lados=16, vivos=(1,), lugar=(x, Y_PUESTO, 0)))
        manijas.append(((0.034, 0.030, 0.012), (x, Y_PUESTO - 0.086, 0.288)))
        jarras += _jarra(f'{nombre}_jarra_{k}', x, lleno, rumbo)
    return [C.unir(f'{nombre}_planchas', planchas), C.unir(f'{nombre}_canastos', canastos + [C.cajas(f'{nombre}_manijas', manijas, C.mat('negro'))]),
            C.unir(f'{nombre}_jarras', jarras)]


def _tablero(nombre):
    """El frente de la cabeza: por puesto, la llave de la plancha —encendida— y el botón de colar."""
    base, alto = C.plano_inclinado(*TABLERO)
    medio = alto / 2 - 0.014
    marco = C.redondo([(-0.160, -medio), (0.160, -medio), (0.160, medio), (-0.160, medio)], 0.008)
    objs = [C.piezas(f'{nombre}_tablero', [C.cuna(marco, -0.002, 0.003, base=base)], C.mat('grafito'), liso=True)]
    botones = [C.cuna(C.circulo(0.009, 8), 0.003, 0.007, lugar=(x + 0.024, 0.0), fondo=False, base=base) for x in PUESTOS]
    objs.append(C.piezas(f'{nombre}_botones', botones, C.mat('cromo'), liso=50))
    llave = [(-0.012, -0.008), (0.012, -0.008), (0.012, 0.008), (-0.012, 0.008)]
    objs += [C.piloto(f'{nombre}_llave_{k}', 0, 0.006, clave, base, x - 0.018, 0.0, 0.003, contorno=llave)
             for k, (x, clave) in enumerate(zip(PUESTOS, ('ambar', 'ambar')))]
    return objs


def construir(nombre):
    """La cafetera en la colección activa, apoyada en z 0 y centrada, mirando a -Y."""
    return C.asentar(_cuerpo(nombre) + _puestos(nombre) + _tablero(nombre))
