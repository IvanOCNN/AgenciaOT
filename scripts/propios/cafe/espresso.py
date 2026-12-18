"""
La máquina de espresso: tres grupos, de diseño propio y sin marca. Reemplaza a
`cafetera-sanremo.glb`.

De costado es una C: la base con la bandeja adelante, el respaldo, y la cabeza
que vuela sobre los grupos con el tablero inclinado. Dos laterales esmaltados
la cierran, un poco más salidos que el cuerpo de acero. Arriba, un pozo con
baranda donde se calientan las tazas.

Mira a -Y. La espalda de la base queda 3 cm más adentro que la de arriba: ahí
pasa el alféizar de la ventana.
"""

import math

import cafe_comun as C

#: La caja de `cafetera-sanremo.glb`, medida vértice a vértice: 105,1 × 59,7 × 47,2 cm.
ANCHO, FONDO, ALTO = 1.0511, 0.5972, 0.4721
X, F = ANCHO / 2, FONDO / 2
#: El grosor de los laterales y la cara de adentro.
LATERAL = 0.028
XI = X - LATERAL
#: Hasta dónde llega la espalda por debajo del alféizar, y entre qué alturas
#: vuelve, en chaflán, a la de arriba. El alféizar termina a 20,5 cm de la mesada.
ESPALDA_BAJA, ESCALON = 0.266, (0.205, 0.255)
#: Los tres grupos, y a qué distancia del frente cuelgan.
GRUPOS = (-0.27, 0.0, 0.27)
Y_GRUPO = -0.125
#: El tablero: de dónde a dónde sube en el perfil (y, z).
TABLERO = ((-0.224, 0.314), (-0.176, 0.434))
#: El piso del pozo de las tazas.
POZO = 0.412


def _cuerpo(nombre):
    perfil = [(-0.262, 0.046), (-0.262, 0.100), (-0.040, 0.100), (-0.030, 0.300), (-0.214, 0.300), TABLERO[0], TABLERO[1],
              (-0.150, 0.434), (-0.146, POZO), (0.280, POZO), (0.284, 0.434), (F, 0.434), (F, ESCALON[1] + 0.007),
              (ESPALDA_BAJA, ESCALON[0] + 0.007), (ESPALDA_BAJA, 0.046)]
    radios = [0.008, 0, 0.020, 0.020, 0.004, 0.010, 0.012, 0.004, 0, 0, 0.004, 0.010, 0, 0, 0.008]
    cuerpo = C.prisma(f'{nombre}_cuerpo', C.redondo(perfil, radios), 'x', -XI, XI, C.mat('acero'), ot_quitar='+x-x')

    # Los radios del costado no bajan del canto de la placa: si no, el redondeo se pliega.
    costado = [(-0.272, 0.030), (-0.272, 0.130), (-0.075, 0.130), (-0.055, 0.292), (-0.224, 0.292), (-0.238, 0.312), (-0.188, 0.446),
               (F, 0.446), (F, ESCALON[1]), (ESPALDA_BAJA, ESCALON[0]), (ESPALDA_BAJA, 0.030)]
    radios = [0.012, 0.012, 0.035, 0.035, 0.008, 0.014, 0.045, 0.014, 0.020, 0.020, 0.012]
    costado = C.redondo(costado, radios, pasos=4)
    laterales = [C.placa(f'{nombre}_lateral_{lado}', costado, 'x', s * XI, s * X, C.mat('esmalte'), canto=0.005)
                 for lado, s in (('izq', -1), ('der', 1))]
    return [cuerpo, *laterales]


def _patas(nombre):
    perfil = [(0.0, 0.0, 0), (0.022, 0.0), (0.026, 0.004), (0.026, 0.012), (0.017, 0.017, 1), (0.017, 0.048)]
    patas = [C.torno(f'{nombre}_pata', perfil, [C.mat('negro'), C.mat('cromo')], lados=10, vivos=(1, 3, 4), lugar=(x, y, 0))
             for x in (-0.43, 0.43) for y in (-0.205, 0.19)]
    return [C.unir(f'{nombre}_patas', patas, ot_quitar='-z')]


def _bandeja(nombre):
    """La bandeja de goteo: sale 2,7 cm por delante de los laterales y lleva la rejilla."""
    frente, fondo = -F, -0.045
    bandeja = C.caja(f'{nombre}_bandeja', (2 * XI - 0.004, fondo - frente, 0.028), (0, (frente + fondo) / 2, 0.104), C.mat('acero'), b=0.004)
    hueco = C.caja(f'{nombre}_bandeja_hueco', (0.955, 0.216, 0.002), (0, -0.1755, 0.1185), C.mat('grafito'))
    barras = C.cajas(f'{nombre}_rejilla', [((0.955, 0.011, 0.004), (0, -0.276 + 0.0286 * k, 0.1205)) for k in range(8)], C.mat('acero'))
    return [bandeja, hueco, barras]


def _grupos(nombre, sueltos=False):
    """Cada grupo con su portafiltro puesto: la campana, el cuerpo del portafiltro,
    el pico doble y el mango de madera, que no quedan los tres en el mismo ángulo.

    Con `sueltos`, cada portafiltro va aparte —`<nombre>_canasta_<k>`,
    `_pico_<k>` y `_mango_<k>`—, para que una pose lo pueda sacar y poner."""
    if sueltos:
        return _grupos_y_portafiltros(nombre)
    cromo, nogal = C.mat('cromo'), C.mat('nogal')
    campana = [(0.0, 0.206), (0.027, 0.206), (0.0385, 0.215), (0.040, 0.248), (0.049, 0.252), (0.049, 0.274), (0.042, 0.278),
               (0.042, 0.302)]
    mango = [(0.009, 0.030, 0), (0.009, 0.062), (0.0140, 0.066), (0.0150, 0.076, 1), (0.0170, 0.115), (0.0190, 0.150), (0.0175, 0.166),
             (0.0105, 0.174), (0.0, 0.175)]
    grupos, picos, mangos = [], [], []
    for k, (x, giro) in enumerate(zip(GRUPOS, (-7, 0, 5))):
        grupos.append(C.torno(f'{nombre}_grupo_{k}', campana, cromo, lados=16, vivos=(1, 3, 4, 5, 6), lugar=(x, Y_GRUPO, 0)))
        picos += [((0.054, 0.018, 0.010), (x, Y_GRUPO, 0.202)), ((0.012, 0.014, 0.016), (x - 0.020, Y_GRUPO, 0.190)),
                  ((0.012, 0.014, 0.016), (x + 0.020, Y_GRUPO, 0.190))]
        # El mango baja 12° hacia el frente.
        mangos.append(C.torno(f'{nombre}_mango_{k}', mango, [cromo, nogal], lados=10, vivos=(2, 3), lugar=(x, Y_GRUPO, 0.233),
                              rot=(math.radians(102), 0, math.radians(giro))))
    return [C.unir(f'{nombre}_grupos', grupos), C.cajas(f'{nombre}_picos', picos, cromo), C.unir(f'{nombre}_mangos', mangos)]


def _grupos_y_portafiltros(nombre):
    """Las campanas, juntas; y cada portafiltro en sus tres piezas. El torno de la
    campana se parte donde termina el portafiltro, con 1,5 mm entre los dos."""
    cromo, nogal = C.mat('cromo'), C.mat('nogal')
    cabeza = [(0.0, 0.249), (0.040, 0.249), (0.049, 0.252), (0.049, 0.274), (0.042, 0.278), (0.042, 0.302)]
    canasta = [(0.0, 0.206), (0.027, 0.206), (0.0385, 0.215), (0.040, 0.2475), (0.0, 0.2475)]
    mango = [(0.009, 0.030, 0), (0.009, 0.062), (0.0140, 0.066), (0.0150, 0.076, 1), (0.0170, 0.115), (0.0190, 0.150), (0.0175, 0.166),
             (0.0105, 0.174), (0.0, 0.175)]
    cabezas, portafiltros = [], []
    for k, (x, giro) in enumerate(zip(GRUPOS, (-7, 0, 5))):
        cabezas.append(C.torno(f'{nombre}_grupo_{k}', cabeza, cromo, lados=16, vivos=(1, 2, 3, 4), lugar=(x, Y_GRUPO, 0)))
        portafiltros += [C.torno(f'{nombre}_canasta_{k}', canasta, cromo, lados=16, vivos=(1, 3), lugar=(x, Y_GRUPO, 0)),
                  C.cajas(f'{nombre}_pico_{k}', [((0.054, 0.018, 0.010), (x, Y_GRUPO, 0.202)), ((0.012, 0.014, 0.016), (x - 0.020, Y_GRUPO, 0.190)),
                                                 ((0.012, 0.014, 0.016), (x + 0.020, Y_GRUPO, 0.190))], cromo),
                  C.torno(f'{nombre}_mango_{k}', mango, [cromo, nogal], lados=10, vivos=(2, 3), lugar=(x, Y_GRUPO, 0.233),
                          rot=(math.radians(102), 0, math.radians(giro)))]
    return [C.unir(f'{nombre}_grupos', cabezas)] + portafiltros


def _vapor(nombre, base):
    """Las dos lanzas de vapor, cada una con su rótula bajo la cabeza y su perilla
    en el tablero, y la salida de agua caliente."""
    cromo, negro = C.mat('cromo'), C.mat('negro')
    perilla = [(0.011, 0.0), (0.011, 0.010), (0.021, 0.013), (0.0225, 0.030), (0.019, 0.034), (0.0, 0.034)]
    objs = []
    for lado, s in (('izq', -1), ('der', 1)):
        x = s * 0.405
        objs.append(C.esfera(f'{nombre}_rotula_{lado}', 0.014, (x, -0.150, 0.296), cromo))
        camino = [(x, -0.150, 0.296), (x + s * 0.002, -0.156, 0.266), (x + s * 0.008, -0.166, 0.215), (x + s * 0.014, -0.175, 0.170),
                  (x + s * 0.017, -0.180, 0.148)]
        objs.append(C.barrido(f'{nombre}_lanza_{lado}', camino, C.circulo(0.0065, 6), cromo, escalas=[1, 1, 1, 1, 1.25], arriba=(1, 0, 0)))
        objs.append(C.en(C.torno(f'{nombre}_perilla_{lado}', perilla, negro, lados=10, vivos=(1, 2, 4)), base, x, 0.0, 0.002))
    x = 0.135
    objs.append(C.barrido(f'{nombre}_agua', [(x, -0.150, 0.304), (x, -0.156, 0.272), (x, -0.168, 0.244)], C.circulo(0.0058, 6), cromo,
                          arriba=(1, 0, 0)))
    return [C.unir(f'{nombre}_vapor', objs)]


def _tablero(nombre, base, alto):
    """El tablero oscuro: cuatro botones por grupo —el primero, encendido—, dos
    manómetros de aro de latón, la llave y el piloto."""
    medio = alto / 2 - 0.012
    marco = C.redondo([(-0.485, -medio), (0.485, -medio), (0.485, medio), (-0.485, medio)], 0.010)
    objs = [C.piezas(f'{nombre}_tablero', [C.cuna(marco, -0.002, 0.003, base=base)], C.mat('grafito'), liso=True)]

    botones = [C.cuna(C.circulo(0.0095, 8), 0.003, 0.007, lugar=(x + d, 0.020), fondo=False, base=base)
               for x in GRUPOS for d in (-0.014, 0.014, 0.042)]
    llave = C.cuna([(-0.009, -0.013), (0.009, -0.013), (0.009, 0.013), (-0.009, 0.013)], 0.003, 0.008, lugar=(0.458, -0.014), fondo=False,
                   base=base)
    objs.append(C.piezas(f'{nombre}_botones', botones, C.mat('cromo'), liso=50))
    objs.append(C.piezas(f'{nombre}_llave', [llave], C.mat('negro')))

    aro = [(0.0275, 0.0, 0), (0.0285, 0.006), (0.0250, 0.009), (0.0238, 0.0055, 1), (0.0, 0.0055)]
    relojes = []
    for s, giro in ((-1, 0.9), (1, -0.5)):
        relojes.append(C.en(C.torno(f'{nombre}_manometro', aro, [C.mat('laton'), C.mat('esfera')], lados=14, vivos=(1, 2, 3)),
                            base, s * 0.135, -0.010, 0.002))
        aguja = C.cuna([(-0.0013, -0.005), (0.0013, -0.005), (0.0005, 0.019), (-0.0005, 0.019)], 0.0058, 0.0070, giro=giro, fondo=False)
        relojes.append(C.en(C.piezas(f'{nombre}_aguja', [aguja], C.mat('negro')), base, s * 0.135, -0.010, 0.002))
    objs.append(C.unir(f'{nombre}_manometros', relojes))

    luces = [C.piloto(f'{nombre}_luz_{k}', 0.0095, 0.0072, 'neon', base, x - 0.042, 0.020, 0.003) for k, x in enumerate(GRUPOS)]
    luces.append(C.piloto(f'{nombre}_piloto', 0.006, 0.006, 'verde', base, 0.458, 0.024, 0.003))
    return objs + luces


def _arriba(nombre):
    """El pozo de las tazas: la chapa, la baranda y unos pocillos boca abajo."""
    cromo = C.mat('cromo')
    chapa = C.caja(f'{nombre}_chapa', (2 * XI - 0.010, 0.416, 0.004), (0, 0.067, POZO + 0.002), C.mat('chapa'))
    z = ALTO - 0.005
    vuelta = C.redondo([(-0.480, -0.132), (0.480, -0.132), (0.480, 0.286), (-0.480, 0.286)], 0.030)
    baranda = C.tubo(f'{nombre}_baranda', [(x, y, z) for x, y in vuelta], 0.005, cromo, lados=6, cerrado=True, curva=False)
    postes = [(x, y) for y in (-0.132, 0.286) for x in (-0.33, 0.0, 0.33)] + [(x, y) for x in (-0.480, 0.480) for y in (0.0, 0.16)]
    postes = C.piezas(f'{nombre}_postes', [C.cuna(C.circulo(0.004, 6), POZO, z, lugar=p, fondo=False) for p in postes], cromo, liso=65)

    # Boca abajo: el labio contra la chapa y el pie, con su aro, arriba.
    piso = POZO + 0.004
    pocillo = [(0.0340, piso), (0.0350, piso + 0.003), (0.0325, piso + 0.022), (0.0245, piso + 0.043), (0.0200, piso + 0.045),
               (0.0200, piso + 0.048), (0.0, piso + 0.048)]
    donde = [(x, y) for y in (0.120, 0.200) for x in (-0.410, -0.332)] + [(-0.254, 0.200), (0.300, 0.200), (0.378, 0.200)]
    pocillos = C.unir(f'{nombre}_pocillos', [C.torno(f'{nombre}_pocillo', pocillo, C.mat('loza'), lados=10, vivos=(4, 5), lugar=(x, y, 0))
                                            for x, y in donde])
    return [chapa, baranda, postes, pocillos]


def construir(nombre, portafiltros_sueltos=False):
    """La máquina en la colección activa, apoyada en z 0 y centrada, mirando a -Y."""
    base, alto = C.plano_inclinado(*TABLERO)
    objs = (_cuerpo(nombre) + _patas(nombre) + _bandeja(nombre) + _grupos(nombre, portafiltros_sueltos) + _vapor(nombre, base)
            + _tablero(nombre, base, alto))
    objs += _arriba(nombre)
    # La luz de trabajo: una tirita bajo la cabeza, sobre cada grupo. Alumbra el portafiltro y la bandeja.
    C.con_brillos()
    luz = C.T.brillar(C.cajas(f'{nombre}_luz_trabajo', [((0.060, 0.005, 0.002), (x, -0.190, 0.2995)) for x in GRUPOS], C.mat('negro')), 'foco')
    return C.asentar(objs + [luz])
