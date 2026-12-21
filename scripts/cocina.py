"""
La cocina del estudio, en la esquina del fondo a la izquierda: una L de
muebles verdes con mesada de terrazo, la bacha bajo la ventana, anafe y
campana, torre de horno, heladera y una isla con banquetas.

La máquina de espresso va en el tramo del fondo: ahí se para el que se está
haciendo un café, de espaldas al cuarto y mirando la ciudad. Las dos
cafeteras y la taza son las de `propios/cafe/`.

Todo en coordenadas del mundo, colgado del Empty `cocina`.
"""

import math

import os
import sys

import numpy as np

# Los módulos del café se importan entre sí por su nombre pelado.
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'propios', 'cafe'))

import mobiliario
import plantas
import taller as T
from propios.cafe import espresso, filtro, taza

PROF = 0.62
ALTO = 0.92
TAPA = 0.04
ZOCALO = 0.09
#: Hasta dónde llega el tramo del fondo: ahí arranca el pilar.
FIN_FONDO = -5.06
#: Dónde arranca el tramo de la izquierda; más acá van la torre y la heladera.
INICIO_IZQ = 2.42
#: El centro de la isla.
ISLA = (-5.45, 2.72)

#: El vidrio del anafe, de los hornos y de la mesa gamer. Más claro que el negro
#: de verdad: con la luz PS1, lo de menos de 0,03 se leía como un agujero.
VIDRIO_NEGRO = (0.045, 0.046, 0.05)


def _frentes(nombre, eje, fijo, desde, hasta, modulos, mats, e):
    """Puertas y cajones de un tramo, con la ranura para abrirlos en vez de tiradores.
    `eje` 'x': el tramo corre en x y el frente está en y = `fijo`, mirando a -Y.
    `eje` 'y': corre en y, con el frente en x = `fijo`, mirando a +X."""
    laca = mats['laca']
    paso = (hasta - desde) / modulos
    cuerpo = ALTO - TAPA
    piezas = []
    for k in range(modulos):
        a = desde + (k + 0.5) * paso
        for alto, z in ((0.596, ZOCALO + 0.298), (0.156, ZOCALO + 0.6 + 0.078)):
            piezas.append(((paso - 0.004, 0.02, alto), (a, fijo, z)) if eje == 'x' else ((0.02, paso - 0.004, alto), (fijo, a, z)))
    T.cajas(f'{nombre}_frentes', piezas, laca, e, b=0.002, quitar='+y' if eje == 'x' else '-x')
    largo, medio = hasta - desde, (desde + hasta) / 2
    ranura = ((largo, 0.02, 0.03), (medio, fijo + 0.02, cuerpo - 0.015)) if eje == 'x' else ((0.02, largo, 0.03), (fijo - 0.02, medio, cuerpo - 0.015))
    pie = ((largo, 0.02, ZOCALO), (medio, fijo + 0.06, ZOCALO / 2)) if eje == 'x' else ((0.02, largo, ZOCALO), (fijo - 0.06, medio, ZOCALO / 2))
    T.cajas(f'{nombre}_ranura', [ranura, pie], mats['acero'], e, ot_sin_choque=True)


def _vajilla(e, x, y, z):
    """Lo que hay en los estantes: platos, cuencos, vasos y frascos."""
    loza = T.mat('loza', (0.74, 0.72, 0.68), 0.4)
    vaso = T.mat('vidrio_claro', (0.5, 0.62, 0.66), 0.1)
    corcho = T.mat('corcho', (0.45, 0.32, 0.2), 0.9)
    perfil = [(0, 0)]
    for k in range(7):
        perfil += [(0.07, k * 0.011), (0.112, k * 0.011 + 0.014)]
    perfil += [(0, 7 * 0.011 + 0.004)]
    T.revolucion('cocina_platos', perfil, loza, e, lados=24, lugar=(x, y - 0.3, z))
    for k in range(3):
        T.revolucion(f'cocina_cuenco_{k}', [(0, 0), (0.04, 0), (0.075, 0.03), (0.085, 0.065)], loza, e, lados=20,
                     lugar=(x, y - 0.02, z + k * 0.022), grosor=0.005)
    for k in range(4):
        T.revolucion(f'cocina_vaso_{k}', [(0, 0), (0.03, 0), (0.036, 0.11)], vaso, e, lados=14,
                     lugar=(x - 0.04 + 0.08 * (k % 2), y + 0.2 + 0.085 * (k // 2), z), grosor=0.003)
    rellenos = [(0.12, 0.07, 0.03), (0.75, 0.62, 0.3), (0.55, 0.12, 0.08)]
    for k, color in enumerate(rellenos):
        # Los frascos van en el estante de arriba, 38 cm más alto.
        T.cilindro(f'cocina_frasco_{k}', 0.048, 0.15, (x, y - 0.12 + k * 0.13, z + 0.38 + 0.075), T.mat(f'frasco_{k}', color, 0.4), e, lados=16)
        T.cilindro(f'cocina_frasco_tapa_{k}', 0.04, 0.02, (x, y - 0.12 + k * 0.13, z + 0.38 + 0.16), corcho, e, lados=14)


def _mesada_fondo(X, Y, mats, e, puesta):
    """El tramo bajo la ventana: bacha, canilla y la máquina de espresso."""
    piedra, inox, acero = mats['piedra'], mats['inox'], mats['acero']
    xi, x0, x1 = -X, -X + PROF, FIN_FONDO
    cuerpo = ALTO - TAPA
    frente = Y - PROF + 0.03
    T.caja('cocina_bajo_fondo', (x1 - x0, PROF - 0.04, cuerpo - ZOCALO), ((x0 + x1) / 2, Y - (PROF - 0.04) / 2, ZOCALO + (cuerpo - ZOCALO) / 2),
           mats['laca'], e, quitar='+y-y+z-z-x')
    _frentes('cocina_fondo', 'x', frente, x0, x1, 4, mats, e)

    # La mesada, en cuatro piezas alrededor de la bacha.
    xs = x0 + 0.87
    b0, b1 = Y - 0.5, Y - 0.14
    borde = Y - PROF - 0.02
    piezas = [
        ((xs - 0.23 - xi, Y - borde, TAPA), ((xi + xs - 0.23) / 2, (Y + borde) / 2, cuerpo + TAPA / 2)),
        # Hasta el pilar, que arranca a 1 cm del mueble: con 2 de vuelo se metía en el hormigón.
        ((x1 + 0.01 - xs - 0.23, Y - borde, TAPA), ((xs + 0.23 + x1 + 0.01) / 2, (Y + borde) / 2, cuerpo + TAPA / 2)),
        ((0.46, b0 - borde, TAPA), (xs, (b0 + borde) / 2, cuerpo + TAPA / 2)),
        ((0.46, Y - b1, TAPA), (xs, (Y + b1) / 2, cuerpo + TAPA / 2)),
    ]
    T.cajas('cocina_mesada_fondo', piezas, piedra, e, quitar='-z+y', ot_resolucion=1.3)
    fondo_bacha = ALTO - 0.2
    T.cajas('cocina_bacha', [((0.46, 0.36, 0.006), (xs, (b0 + b1) / 2, fondo_bacha)),
                             ((0.006, 0.36, 0.2), (xs - 0.227, (b0 + b1) / 2, fondo_bacha + 0.1)),
                             ((0.006, 0.36, 0.2), (xs + 0.227, (b0 + b1) / 2, fondo_bacha + 0.1)),
                             ((0.46, 0.006, 0.2), (xs, b0 + 0.003, fondo_bacha + 0.1)),
                             ((0.46, 0.006, 0.2), (xs, b1 - 0.003, fondo_bacha + 0.1))], inox, e, ot_sin_choque=True)
    T.cilindro('cocina_canilla_base', 0.022, 0.04, (xs, Y - 0.08, ALTO + 0.02), acero, e, lados=12)
    T.tubo('cocina_canilla', [(xs, Y - 0.08, ALTO + 0.03), (xs, Y - 0.08, ALTO + 0.3), (xs, Y - 0.12, ALTO + 0.37),
                              (xs, Y - 0.22, ALTO + 0.36), (xs, Y - 0.26, ALTO + 0.28)], 0.011, acero, e, lados=8, ot_sin_choque=True)
    T.tubo('cocina_canilla_palanca', [(xs + 0.022, Y - 0.08, ALTO + 0.05), (xs + 0.07, Y - 0.08, ALTO + 0.075)], 0.006, acero, e,
           lados=6, curva=False, ot_sin_choque=True)
    # Azulejos entre la mesada y el alféizar.
    T.caja('cocina_azulejos_fondo', (x1 - xi, 0.012, 0.165), ((xi + x1) / 2, Y - 0.006, ALTO + 0.0825), mats['azulejo'], e,
           quitar='+y+z-z+x-x', ot_sin_choque=True)

    sanremo = puesta(espresso.construir('sanremo', portafiltros_sueltos=True), 'sanremo', (x0 + 1.76, Y - 0.33), ALTO, 0, ot_resolucion=2.0)
    # Los portafiltros no se hornean con la máquina: van aparte, con su luz en los vértices.
    for o in sanremo:
        o['ot_suelto'] = 'espresso'
        if o.name.startswith(('sanremo_canasta_', 'sanremo_pico_', 'sanremo_mango_')):
            o['ot_suelto'] = f"portafiltro_{o.name.rsplit('_', 1)[1]}"
    # La taza, del otro lado de la bacha: entre la bacha y la máquina quedan 13 cm y un plato mide 20.
    # Va suelta: mientras el clip del café trae la suya, el sitio la esconde (`REEMPLAZA`) y no
    # quedan dos tazas en la misma mesada.
    for o in puesta(taza.construir('taza_barra', esmalte='rojo'), 'taza_barra', (x0 + 0.37, Y - 0.39), ALTO, 0.6, ot_resolucion=2.0):
        o['ot_suelto'] = 'taza_barra'
    # En el alféizar, contra el vidrio: la albahaca y un par de cactus.
    alfeizar = 1.125
    plantas.mata('albahaca', (xs - 0.35, Y + 0.03, alfeizar), 0, e, mats, semilla=1)
    plantas.mata('menta', (xs + 0.05, Y + 0.03, alfeizar), 0, e, mats, semilla=2, color='blanca', tam=0.045)
    plantas.cactus('cactus_cocina', (xs + 0.45, Y + 0.03, alfeizar), 0, e, mats, alto=0.17, semilla=1, color='azul')
    return sanremo


def _tramo_izquierdo(X, Y, H, mats, e, puesta):
    """El tramo de la pared de ladrillo: anafe, campana, estantes abiertos."""
    piedra, acero, roble = mats['piedra'], mats['acero'], mats['roble']
    xi = -X
    y0, y1 = INICIO_IZQ, Y - PROF
    cuerpo = ALTO - TAPA
    frente = xi + PROF - 0.03
    T.caja('cocina_bajo_izq', (PROF - 0.04, y1 - y0, cuerpo - ZOCALO), (xi + (PROF - 0.04) / 2, (y0 + y1) / 2, ZOCALO + (cuerpo - ZOCALO) / 2),
           mats['laca'], e, quitar='-x+x+z-z+y-y')
    _frentes('cocina_izq', 'y', frente, y0, y1, 3, mats, e)
    T.caja('cocina_mesada_izq', (PROF + 0.02, y1 - 0.02 - y0, TAPA), (xi + (PROF + 0.02) / 2, (y0 + y1 - 0.02) / 2, cuerpo + TAPA / 2),
           piedra, e, quitar='-z-x+y-y', ot_resolucion=1.3)
    T.caja('cocina_azulejos_izq', (0.012, Y - y0, 0.7), (xi + 0.006, (y0 + Y) / 2, ALTO + 0.35), mats['azulejo'], e,
           quitar='-x+z-z+y-y', ot_sin_choque=True)

    # Anafe: un vidrio negro con cuatro hornallas, y la pava italiana encima.
    ya = (y0 + y1) / 2
    T.caja('cocina_anafe', (0.5, 0.58, 0.006), (xi + 0.31, ya, ALTO + 0.003), T.mat('vidrio_negro', VIDRIO_NEGRO, 0.1), e, b=0.002)
    for k, (dx, dy, r) in enumerate(((-0.11, -0.15, 0.085), (-0.11, 0.15, 0.07), (0.12, -0.15, 0.07), (0.12, 0.15, 0.085))):
        T.cilindro(f'cocina_hornalla_{k}', r, 0.002, (xi + 0.31 + dx, ya + dy, ALTO + 0.007), T.mat('hornalla', (0.2, 0.2, 0.21), 0.5), e, lados=20)
    aluminio = T.mat('aluminio', (0.5, 0.5, 0.52), 0.35)
    T.revolucion('cocina_moka', [(0, 0), (0.05, 0), (0.038, 0.075), (0.05, 0.085), (0.052, 0.16), (0.03, 0.175), (0, 0.18)], aluminio, e,
                 lados=8, lugar=(xi + 0.2, ya + 0.15, ALTO + 0.008))
    T.caja('cocina_moka_asa', (0.016, 0.07, 0.07), (xi + 0.2, ya + 0.235, ALTO + 0.13), mats['plastico'], e, b=0.004)

    # La campana, con su conducto hasta el techo.
    T.caja('cocina_campana', (0.5, 0.9, 0.07), (xi + 0.25, ya, 1.655), acero, e, b=0.004, quitar='-x')
    T.caja('cocina_campana_torre', (0.3, 0.34, 0.9), (xi + 0.15, ya, 2.14), acero, e, quitar='-x+z-z')
    T.cilindro('cocina_campana_cano', 0.1, H - 2.59, (xi + 0.15, ya, (H + 2.59) / 2), mats['chapa'], e, lados=14, ot_sin_choque=True)
    T.brillar(T.caja('cocina_campana_led', (0.3, 0.6, 0.006), (xi + 0.27, ya, 1.617), acero, e), 'foco')
    T.luz('cocina_campana_luz', 'AREA', (xi + 0.27, ya, 1.6), 14, mobiliario.FOCO, shape='RECTANGLE', size=0.3, size_y=0.6)

    # Estantes abiertos en la esquina, con la tira de luz debajo.
    ye = (3.95 + Y - 0.05) / 2
    largo = Y - 0.05 - 3.95
    for k, z in enumerate((1.48, 1.86)):
        T.caja(f'cocina_estante_{k}', (0.26, largo, 0.035), (xi + 0.13, ye, z), roble, e, b=0.003, quitar='-x', veta=1)
        T.cajas(f'cocina_mensulas_{k}', [((0.2, 0.02, 0.02), (xi + 0.1, y, z - 0.027)) for y in (ye - largo / 2 + 0.12, ye + largo / 2 - 0.12)],
                acero, e, ot_sin_choque=True)
    T.brillar(T.caja('cocina_estante_led', (0.012, largo - 0.1, 0.006), (xi + 0.2, ye, 1.459), acero, e), 'calido')
    T.luz('cocina_estante_luz', 'AREA', (xi + 0.2, ye, 1.44), 16, mobiliario.CALIDA, shape='RECTANGLE', size=0.03, size_y=largo - 0.1)
    _vajilla(e, xi + 0.13, ye, 1.4975)
    plantas.potus('potus_cocina', (xi + 0.13, ye + 0.32, 1.8775), -math.pi / 2, e, mats, guias=4, largo=0.55, semilla=4, color='mostaza')
    mobiliario.libros('cocina_recetas', (xi + 0.2, ye - 0.25, 1.8775), -math.pi / 2, e, 4, 31)

    # Un barral con sartenes entre la campana y la torre.
    yb = (y0 + ya - 0.45) / 2
    T.tubo('cocina_barral', [(xi + 0.04, y0 + 0.06, 1.5), (xi + 0.04, ya - 0.5, 1.5)], 0.008, acero, e, lados=6, curva=False, ot_sin_choque=True)
    hierro = T.mat('hierro', (0.03, 0.03, 0.035), 0.6)
    for k, (dy, r) in enumerate(((-0.14, 0.11), (0.1, 0.085))):
        T.revolucion(f'cocina_sarten_{k}', [(0, 0), (r * 0.85, 0), (r, 0.035)], hierro, e, lados=20, lugar=(xi + 0.055, yb + dy, 1.5 - 0.2 - r),
                     rot=(0, math.pi / 2, 0), grosor=0.004, ot_sin_choque=True)
        T.caja(f'cocina_sarten_mango_{k}', (0.012, 0.022, 0.19), (xi + 0.05, yb + dy, 1.5 - 0.1), hierro, e, ot_sin_choque=True)

    # Sobre la mesada: la otra cafetera, el aceite, la tabla, los cuchillos.
    puesta(filtro.construir('cafetera'), 'cafetera', (xi + 0.33, y0 + 0.33), ALTO, math.pi / 2, ot_suelto='cafetera_filtro')
    vidrio_verde = T.mat('vidrio_verde', (0.03, 0.09, 0.04), 0.15)
    for k, dy in enumerate((0.0, 0.085)):
        T.revolucion(f'cocina_botella_{k}', [(0, 0), (0.032, 0), (0.032, 0.17), (0.012, 0.23), (0.012, 0.28), (0.015, 0.285), (0, 0.285)],
                     vidrio_verde, e, lados=14, lugar=(xi + 0.1, y1 - 0.25 + dy, ALTO))
    T.caja('cocina_tabla', (0.014, 0.3, 0.22), (xi + 0.045, y1 - 0.62, ALTO + 0.108), roble, e, rot=(0, math.radians(-9), 0), b=0.003, veta=1)
    T.caja('cocina_taco', (0.1, 0.11, 0.2), (xi + 0.12, ya - 0.5, ALTO + 0.1), mats['nogal'], e, rot=(0, math.radians(-12), 0), b=0.004)
    for k in range(4):
        T.caja(f'cocina_cuchillo_{k}', (0.014, 0.016, 0.07), (xi + 0.095 + 0.02 * (k % 2), ya - 0.535 + 0.024 * k, ALTO + 0.225),
               mats['plastico'], e, rot=(0, math.radians(-12), 0))


def _torre_y_heladera(X, mats, e):
    """La torre del horno y la heladera, que es de las redondeadas de antes."""
    xi = -X
    laca, cromo = mats['laca'], mats['cromo']
    negro = T.mat('vidrio_negro', VIDRIO_NEGRO, 0.1)
    y0, y1 = 1.8, INICIO_IZQ
    ym, ancho = (y0 + y1) / 2, y1 - y0
    T.caja('cocina_torre', (PROF - 0.02, ancho, 2.2), (xi + (PROF - 0.02) / 2, ym, 1.1), laca, e, quitar='-x-z')
    f = xi + PROF - 0.01
    T.cajas('cocina_torre_puertas', [((0.02, ancho - 0.004, 0.72), (f, ym, ZOCALO + 0.36)), ((0.02, ancho - 0.004, 0.3), (f, ym, 2.045))], laca, e,
            b=0.002, quitar='-x')
    T.cajas('cocina_torre_hornos', [((0.02, ancho - 0.004, 0.6), (f, ym, 1.13)), ((0.02, ancho - 0.004, 0.42), (f, ym, 1.66))], negro, e,
            b=0.002, quitar='-x')
    for k, z in enumerate((1.36, 1.8)):
        T.tubo(f'cocina_torre_barral_{k}', [(f + 0.01, ym - ancho / 2 + 0.06, z), (f + 0.04, ym - ancho / 2 + 0.08, z),
                                           (f + 0.04, ym + ancho / 2 - 0.08, z), (f + 0.01, ym + ancho / 2 - 0.06, z)],
               0.008, cromo, e, lados=6, curva=False, ot_sin_choque=True)
    T.brillar(T.caja('cocina_horno_reloj', (0.004, 0.09, 0.02), (f + 0.011, ym + 0.15, 1.47), laca, e), 'ambar')

    crema = T.sup('heladera', 'metal', (0.9, 0.83, 0.66), 0.35)
    yh = 1.43
    cuerpo = T.caja('heladera_cuerpo', (0.62, 0.6, 1.7), (xi + 0.33, yh, 0.07 + 0.85), crema, e, quitar='-x')
    T.alisar(T.bisel(cuerpo, 0.05, 4), 180)
    fx = xi + 0.64 + 0.018
    for nombre, alto, z in (('abajo', 1.18, 0.07 + 0.6), ('arriba', 0.48, 0.07 + 1.2 + 0.25)):
        hoja = T.caja(f'heladera_puerta_{nombre}', (0.04, 0.59, alto), (fx, yh, z), crema, e, quitar='-x')
        T.alisar(T.bisel(hoja, 0.018, 3), 180)
    for k, (z0, z1) in enumerate(((0.9, 1.2), (1.38, 1.6))):
        T.tubo(f'heladera_manija_{k}', [(fx + 0.02, yh + 0.23, z0), (fx + 0.055, yh + 0.23, z0 + 0.03), (fx + 0.055, yh + 0.23, z1 - 0.03),
                                       (fx + 0.02, yh + 0.23, z1)], 0.009, cromo, e, lados=6, curva=False, ot_sin_choque=True)
    T.caja('heladera_chapa', (0.004, 0.12, 0.025), (fx + 0.021, yh - 0.12, 1.62), cromo, e)
    T.cajas('heladera_patas', [((0.05, 0.05, 0.07), (xi + 0.33 + dx, yh + dy, 0.035)) for dx in (-0.24, 0.24) for dy in (-0.23, 0.23)],
            mats['plastico'], e)


#: Cuánto se aleja de la isla la banqueta del medio: medida fija, el clip del café se hace contra ella.
BANQUETA_CORRIDA = 0.40


def _isla(H, mats, e, puesta):
    """La isla: frente de varillas de roble, tapa de roble macizo, tres banquetas y tres globos."""
    ix, iy = ISLA
    roble, acero = mats['roble'], mats['acero']
    T.caja('isla_cuerpo', (2.1, 0.78, 0.78), (ix, iy, ZOCALO + 0.39), mats['laca'], e, quitar='+z-z')
    T.caja('isla_zocalo', (2.0, 0.68, ZOCALO), (ix, iy, ZOCALO / 2), acero, e, quitar='+z-z')
    # Del lado de las banquetas, varillas: una caja lisa de dos metros no dice nada.
    varillas = [((0.034, 0.014, 0.76), (ix - 1.03 + 0.045 * k + 0.02, iy - 0.397, ZOCALO + 0.39)) for k in range(46)]
    T.cajas('isla_varillas', varillas, roble, e, quitar='+y+z-z', veta=2)
    tapa = T.caja('isla_tapa', (2.3, 1.0, 0.05), (ix, iy - 0.06, 0.87 + 0.025), roble, e, veta=0, ot_resolucion=1.3)
    T.bisel(tapa, 0.006, 2)
    for k, dx in enumerate((-0.66, 0.0, 0.66)):
        # La del medio, corrida 40 cm y con una pata al frente: ahí se sienta quien hizo el café.
        fuera, giro = (BANQUETA_CORRIDA, math.pi / 4) if k == 1 else (0.0, 0.3 * k)
        mobiliario.banqueta(f'banqueta_{k}', (ix + dx, iy - 0.74 - fuera, 0), giro, mats)
        mobiliario.colgante(f'globo_isla_{k}', (ix + dx, iy - 0.03, 1.74), H, mats, estilo='globo', energia=26, color=mobiliario.CALIDA)

    # Sobre la tapa: fruta y un florero.
    z = 0.92
    T.revolucion('isla_frutera', [(0, 0), (0.06, 0), (0.13, 0.04), (0.16, 0.085)], mats['nogal'], e, lados=24, lugar=(ix - 0.25, iy, z), grosor=0.008)
    naranja, limon = T.mat('fruta_naranja', (0.8, 0.3, 0.03), 0.5), T.mat('fruta_limon', (0.75, 0.6, 0.06), 0.5)
    for k, (dx, dy, dz, m) in enumerate(((-0.05, 0.0, 0.05, naranja), (0.04, 0.045, 0.05, naranja), (0.03, -0.05, 0.05, limon),
                                         (-0.01, 0.0, 0.105, naranja), (-0.06, -0.06, 0.055, limon))):
        T.esfera(f'isla_fruta_{k}', 0.037, (ix - 0.25 + dx, iy + dy, z + dz), m, e, u=10, v=7)
    plantas.florero('florero_isla', (ix + 0.72, iy + 0.02, z), 0.4, e, mats, semilla=3)


def construir(X, Y, H, mats, puesta):
    """Arma la cocina entera. `puesta` lleva a su lugar una pieza propia. Devuelve los
    objetos de la máquina de espresso: de ahí sale dónde se para el del café."""
    e = T.vacio('cocina', (0, 0, 0))
    sanremo = _mesada_fondo(X, Y, mats, e, puesta)
    _tramo_izquierdo(X, Y, H, mats, e, puesta)
    _torre_y_heladera(X, mats, e)
    _isla(H, mats, e, puesta)
    return sanremo
