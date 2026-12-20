"""
Los muebles y las lámparas del estudio, modelados en Blender con las
herramientas de `taller.py`: tornos, tubos sobre curvas, cáscaras con espesor,
subdivisión y biseles. Los usa `armar-cuarto.py`.

Cada mueble cuelga de un Empty que se puede mover o girar entero desde Blender.
La base va en z 0 y el frente mira a +Y, salvo la silla, que vive en el espacio
de su puesto: la persona en el origen, mirando a -Y.
"""

import math

import numpy as np

import taller as T

# ---------------------------------------------------------------------------
# Sillas


def _respaldo(nombre, ancho, alto, radio, y0, z0, material, padre, grosor, inclina=0.10, lumbar=0.012, nx=6, nz=5):
    """Una placa curva: abraza la espalda, empuja en la zona lumbar y se reclina
    hacia arriba. Es una grilla con espesor y subdivisión."""
    vs, cs = [], []
    for j in range(nz + 1):
        t = j / nz
        for i in range(nx + 1):
            x = (i / nx - 0.5) * ancho
            y = y0 - x * x / (2 * radio) - lumbar * math.sin(math.pi * min(1.0, t * 1.5)) + inclina * t ** 1.6
            vs.append((x, y, z0 + t * alto))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            cs.append((a, a + 1, a + nx + 2, a + nx + 1))
    o = T.malla(nombre, vs, cs, material, padre)
    T.solidificar(o, grosor, -1.0)
    return T.subdividir(o, 1)


def silla_oficina(nombre, padre, asiento, respaldo, mats, estrella=math.pi / 5):
    """
    Una silla de trabajo sin apoyabrazos: almohadón, respaldo curvo, pistón y
    estrella de cinco ruedas dobles.

    `asiento` es la altura de arriba del almohadón; `respaldo`, cuánto hacia
    adelante (negativo: detrás de la cadera) llega lo más saliente del respaldo.
    Las dos medidas salen de la pose: ver `medida_del_puesto`.

    `estrella` gira la base: con 36°, una pata apunta derecho adelante, entre
    los pies. Sin eso, el pie derecho de Nilo la pisaba.
    """
    tela, negro, cromo = mats['tela_silla'], mats['plastico'], mats['cromo']
    fondo = 0.45
    ya = -(respaldo + 0.02 + fondo / 2)
    almohadon = T.caja(f'{nombre}_asiento', (0.47, fondo, 0.065), (0, ya, asiento - 0.0325), tela, padre, ot_tolerancia=0.025)
    T.alisar(T.bisel(almohadon, 0.022, 3), 180)
    T.caja(f'{nombre}_casco', (0.43, fondo - 0.04, 0.022), (0, ya, asiento - 0.076), negro, padre, b=0.008)

    # El respaldo se cierra 2,5 cm hacia adelante en los costados: va 3 atrás.
    yr = -respaldo + 0.03
    _respaldo(f'{nombre}_respaldo', 0.40, 0.50, 0.8, yr, asiento + 0.14, tela, padre, 0.03)
    _respaldo(f'{nombre}_carcasa', 0.43, 0.53, 0.8, yr + 0.034, asiento + 0.125, negro, padre, 0.012)
    for lado in (-1, 1):
        x = lado * 0.07
        T.tubo(f'{nombre}_brazo_{lado}', [(x, ya + 0.08, asiento - 0.10), (x, yr + 0.06, asiento - 0.098),
                                         (x, yr + 0.10, asiento + 0.03), (x, yr + 0.074, asiento + 0.337)],
               0.013, negro, padre, lados=8)

    T.caja(f'{nombre}_mecanismo', (0.2, 0.24, 0.045), (0, ya, asiento - 0.108), negro, padre, b=0.008)
    T.tubo(f'{nombre}_palanca', [(0.1, ya - 0.03, asiento - 0.11), (0.2, ya - 0.03, asiento - 0.115),
                                 (0.24, ya - 0.03, asiento - 0.135)], 0.006, negro, padre, lados=6)
    cubo = 0.105
    T.cilindro(f'{nombre}_piston', 0.02, asiento - 0.13 - cubo, (0, ya, (asiento - 0.13 + cubo) / 2), cromo, padre, lados=12)
    T.cilindro(f'{nombre}_funda', 0.03, 0.14, (0, ya, cubo + 0.1), negro, padre, lados=12)
    T.cilindro(f'{nombre}_cubo', 0.045, 0.055, (0, ya, cubo), negro, padre, lados=14)
    for k in range(5):
        a = k * 2 * math.pi / 5 + estrella
        u, s = (-math.sin(a), math.cos(a)), (math.cos(a), math.sin(a))
        vs = []
        # Cada pata: gruesa en el cubo, fina y más baja en la punta.
        for r, w, h, zc in ((0.03, 0.05, 0.04, cubo), (0.30, 0.032, 0.026, 0.068)):
            cx, cy = u[0] * r, ya + u[1] * r
            for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                vs.append((cx + s[0] * sx * w / 2, cy + s[1] * sx * w / 2, zc + sz * h / 2))
        caras = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        T.bisel(T.malla(f'{nombre}_rayo_{k}', vs, caras, negro, padre, liso=False, cerrada=True), 0.005)
        rx, ry = u[0] * 0.29, ya + u[1] * 0.29
        T.cilindro(f'{nombre}_horquilla_{k}', 0.011, 0.04, (rx, ry, 0.052), negro, padre, lados=8)
        for lado in (-1, 1):
            T.cilindro(f'{nombre}_rueda_{k}_{lado}', 0.027, 0.016, (rx + s[0] * lado * 0.013, ry + s[1] * lado * 0.013, 0.027),
                       negro, padre, lados=10, rot=(math.pi / 2, 0, a - math.pi / 2))


def banqueta(nombre, lugar, giro, mats, alto=0.66):
    """Una banqueta de barra: asiento torneado de roble, cuatro patas de hierro y el aro para los pies."""
    e = T.vacio(nombre, lugar, giro)
    madera, acero = mats['roble'], mats['acero']
    T.revolucion(f'{nombre}_asiento', [(0, alto - 0.04), (0.15, alto - 0.04), (0.168, alto - 0.034), (0.172, alto - 0.02),
                                       (0.168, alto - 0.006), (0.15, alto), (0, alto)], madera, e, lados=24)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        T.tubo(f'{nombre}_pata_{k}', [(c * 0.11, s * 0.11, alto - 0.04), (c * 0.2, s * 0.2, 0)], 0.011, acero, e, lados=8, curva=False)
    r = 0.11 + 0.09 * (1 - 0.24 / (alto - 0.04))
    T.tubo(f'{nombre}_aro', [(r * math.cos(k * math.pi / 2), r * math.sin(k * math.pi / 2), 0.24) for k in range(4)],
           0.007, acero, e, lados=6, cerrado=True)
    return e


# ---------------------------------------------------------------------------
# Lámparas. Cada una lleva su luz de verdad: es la que hornea.


CALIDA = (1.0, 0.62, 0.34)
FOCO = (1.0, 0.8, 0.6)


#: Cuánto se abre un cono de luz por metro que baja.
ABRE = 0.55


def colgante(nombre, lugar, techo, mats, estilo='campana', energia=70, color=FOCO, brillo='foco', cono=None, corta=None):
    """Una lámpara colgante. `lugar` es el punto más bajo de la pantalla; `techo`, la altura del
    cielorraso; `cono`, la altura a la que llega su cono de luz: la de la mesa que alumbra.
    Con `corta`, el cono se esfuma a esa altura sin llegar a la mesa: el charco lo pone el
    atlas, y el cono entero pasaba por delante de la cara de quien se sienta."""
    x, y, z = lugar
    e = T.vacio(nombre, (x, y, z))
    negro = mats['acero']
    if estilo == 'campana':
        perfil = [(0.03, 0.27), (0.045, 0.262), (0.09, 0.235), (0.15, 0.16), (0.2, 0.06), (0.215, 0.0)]
        T.revolucion(f'{nombre}_pantalla', perfil, [mats['esmalte'], mats['esmalte_blanco']], e, lados=28, grosor=0.004)
        T.cilindro(f'{nombre}_portalampara', 0.028, 0.07, (0, 0, 0.3), negro, e, lados=12)
        T.brillar(T.esfera(f'{nombre}_foco', 0.045, (0, 0, 0.13), negro, e, u=12, v=8), brillo)
        T.luz(f'{nombre}_luz', 'POINT', (0, 0, 0.11), energia, color, padre=e, shadow_soft_size=0.045)
        if cono is not None:
            fin = cono if corta is None else corta
            # Cortado, el punteado se espesa igual hasta casi el final y se apaga en el último cuarto.
            T.cono_de_luz(f'{nombre}_cono', e, 0.0, fin - z, 0.21, 0.21 + (z - fin) * ABRE, brillo, esfuma=0.0 if corta is None else 0.25)
        alto = 0.335
    else:  # un globo de vidrio opalino
        T.brillar(T.esfera(f'{nombre}_globo', 0.12, (0, 0, 0.12), negro, e), brillo)
        T.cilindro(f'{nombre}_portalampara', 0.03, 0.06, (0, 0, 0.26), mats['laton'], e, lados=12)
        T.luz(f'{nombre}_luz', 'POINT', (0, 0, 0.12), energia, color, padre=e, shadow_soft_size=0.12)
        alto = 0.29
    largo = techo - z - alto
    T.cilindro(f'{nombre}_cable', 0.004, largo, (0, 0, alto + largo / 2), negro, e, lados=5, ot_sin_choque=True)
    T.cilindro(f'{nombre}_floron', 0.045, 0.025, (0, 0, techo - z - 0.0125), negro, e, lados=14, ot_sin_choque=True)
    return e


def lampara_pie(nombre, lugar, mats, energia=55):
    """Una lámpara de pie de trípode, de roble, con pantalla de tela."""
    e = T.vacio(nombre, lugar)
    madera, negro = mats['roble'], mats['acero']
    for k in range(3):
        a = math.pi / 2 + k * 2 * math.pi / 3
        T.tubo(f'{nombre}_pata_{k}', [(math.cos(a) * 0.03, math.sin(a) * 0.03, 1.18), (math.cos(a) * 0.3, math.sin(a) * 0.3, 0)],
               0.014, madera, e, lados=8, curva=False)
    T.cilindro(f'{nombre}_nudo', 0.045, 0.05, (0, 0, 1.16), negro, e, lados=12)
    T.cilindro(f'{nombre}_vastago', 0.012, 0.2, (0, 0, 1.28), negro, e, lados=8)
    T.brillar(T.revolucion(f'{nombre}_pantalla', [(0.2, 1.3), (0.2, 1.62)], negro, e, lados=28), 'calido')
    for k, z in enumerate((1.3, 1.62)):
        T.tubo(f'{nombre}_aro_{k}', [(0.2 * math.cos(j * math.pi / 2), 0.2 * math.sin(j * math.pi / 2), z) for j in range(4)],
               0.005, negro, e, lados=6, cerrado=True)
    T.luz(f'{nombre}_luz', 'POINT', (0, 0, 1.46), energia, CALIDA, padre=e, shadow_soft_size=0.16)
    # La pantalla es un cilindro abierto: el cono va al piso. El del techo se probó y tapaba la ventana.
    T.cono_de_luz(f'{nombre}_cono', e, 1.3, 0.0, 0.2, 0.2 + 1.3 * ABRE * 0.7, 'calido')
    return e


def lampara_pool(nombre, centro, alto, techo, mats, energia=60, cono=None):
    """La lámpara de billar: una barra de latón con tres campanas verdes. `alto` es su borde de
    abajo; `cono`, la altura del paño, hasta donde llegan los conos de luz."""
    e = T.vacio(nombre, (centro[0], centro[1], alto))
    laton = mats['laton']
    T.cilindro(f'{nombre}_barra', 0.014, 1.5, (0, 0, 0.42), laton, e, lados=10, rot=(0, math.pi / 2, 0))
    for k, dx in enumerate((-0.55, 0, 0.55)):
        T.revolucion(f'{nombre}_campana_{k}', [(0.03, 0.2), (0.06, 0.185), (0.15, 0.06), (0.17, 0.0)],
                     [mats['esmalte_verde'], mats['esmalte_blanco']], e, lados=24, lugar=(dx, 0, 0), grosor=0.004)
        T.cilindro(f'{nombre}_cano_{k}', 0.01, 0.22, (dx, 0, 0.31), laton, e, lados=8)
        T.brillar(T.esfera(f'{nombre}_foco_{k}', 0.035, (dx, 0, 0.1), laton, e, u=10, v=6), 'foco')
        T.luz(f'{nombre}_luz_{k}', 'POINT', (dx, 0, 0.085), energia, FOCO, padre=e, shadow_soft_size=0.035)
        if cono is not None:
            T.cono_de_luz(f'{nombre}_cono_{k}', e, 0.0, cono - alto, 0.165, 0.165 + (alto - cono) * ABRE, 'foco', centro=(dx, 0))
    largo = techo - alto - 0.42
    for k, dx in enumerate((-0.4, 0.4)):
        T.cilindro(f'{nombre}_cadena_{k}', 0.004, largo, (dx, 0, 0.42 + largo / 2), laton, e, lados=5, ot_sin_choque=True)
    return e


# ---------------------------------------------------------------------------
# La biblioteca de nichos


def estanteria(nombre, lugar, giro, ancho, alto, fondo, columnas, filas, mats, zocalo=0.08, cerradas=1):
    """
    Una biblioteca de nichos de nogal, con una luz cálida escondida arriba de
    cada uno que le lava el fondo. Las `cerradas` filas de abajo llevan puerta.

    Frente a +Y, apoyada en z 0. Devuelve (Empty, nichos), con
    `nichos[(columna, fila)] = (x, z, ancho, alto)`: el piso de cada nicho
    abierto y su espacio libre. Lo que se apoya adentro cuelga del Empty.
    """
    e = T.vacio(nombre, lugar, giro)
    madera, oscura = mats['nogal'], mats['nogal_osc']
    g = 0.035
    paso_x, paso_z = (ancho - g) / columnas, (alto - zocalo - g) / filas
    cuerpo = alto - zocalo
    T.caja(f'{nombre}_fondo', (ancho, 0.02, cuerpo), (0, -fondo + 0.01, zocalo + cuerpo / 2), oscura, e,
           quitar='-y+z-z+x-x', veta=2)
    T.caja(f'{nombre}_zocalo', (ancho - 0.04, fondo - 0.06, zocalo), (0, -fondo / 2 - 0.02, zocalo / 2), mats['acero'], e,
           quitar='-y-z')
    T.cajas(f'{nombre}_parantes', [((g, fondo, cuerpo), (-ancho / 2 + g / 2 + k * paso_x, -fondo / 2, zocalo + cuerpo / 2))
                                   for k in range(columnas + 1)], madera, e, quitar='-y-z', veta=2)
    # Dos milímetros adentro: si no, su canto pelea con el de los parantes donde se cruzan.
    T.cajas(f'{nombre}_estantes', [((ancho - 2 * g, fondo - 0.004, g), (0, -fondo / 2 - 0.002, zocalo + g / 2 + k * paso_z))
                                   for k in range(filas + 1)], madera, e, quitar='-y', veta=0)
    nichos = {}
    libre_x, libre_z = paso_x - g, paso_z - g
    for c in range(columnas):
        x = -ancho / 2 + g + c * paso_x + libre_x / 2
        for f in range(filas):
            z = zocalo + g + f * paso_z
            if f < cerradas:
                T.caja(f'{nombre}_puerta_{c}_{f}', (libre_x - 0.006, 0.02, libre_z - 0.006), (x, -0.012, z + libre_z / 2), oscura, e,
                       b=0.002, quitar='-y', veta=2)
                T.caja(f'{nombre}_tirador_{c}_{f}', (0.012, 0.012, 0.14), (x + libre_x / 2 - 0.05, 0.004, z + libre_z - 0.12),
                       mats['acero'], e)
                continue
            T.brillar(T.caja(f'{nombre}_led_{c}_{f}', (libre_x - 0.06, 0.01, 0.006), (x, -0.045, z + libre_z - 0.004), madera, e), 'calido')
            T.luz(f'{nombre}_luz_{c}_{f}', 'AREA', (x, -0.06, z + libre_z - 0.012), 5.0, CALIDA, rot=(math.radians(-20), 0, 0),
                  padre=e, shape='RECTANGLE', size=libre_x - 0.1, size_y=0.02)
            nichos[(c, f)] = (x, z, libre_x, libre_z)
    return e, nichos


def libros(nombre, lugar, giro, padre, cantidad, semilla, acostados=False):
    """Un grupo de libros: parados lomo al frente, o apilados."""
    e = T.vacio(nombre, lugar, giro, padre)
    rng = np.random.default_rng(semilla)
    tonos = [(0.42, 0.1, 0.08), (0.08, 0.14, 0.3), (0.62, 0.5, 0.22), (0.1, 0.25, 0.2), (0.5, 0.48, 0.44),
             (0.05, 0.05, 0.06), (0.7, 0.35, 0.12), (0.55, 0.6, 0.62)]
    faja = T.mat('libro_faja', (0.85, 0.8, 0.7), 0.8)
    x = z = 0.0
    for k in range(cantidad):
        grueso, alto, fondo = float(rng.uniform(0.022, 0.05)), float(rng.uniform(0.19, 0.27)), float(rng.uniform(0.14, 0.19))
        i = int(rng.integers(len(tonos)))
        tapa = T.mat(f'libro_tapa_{i}', tonos[i], 0.75)
        if acostados:
            corrido = float(rng.uniform(-0.012, 0.012))
            T.caja(f'{nombre}_{k}', (alto, fondo, grueso), (corrido, -fondo / 2, z + grueso / 2), tapa, e, b=0.0015)
            T.caja(f'{nombre}_faja_{k}', (0.05, 0.002, grueso * 0.6), (corrido + alto * 0.25, 0.0005, z + grueso / 2), faja, e)
            z += grueso
        else:
            T.caja(f'{nombre}_{k}', (grueso, fondo, alto), (x + grueso / 2, -fondo / 2, alto / 2), tapa, e, b=0.0015)
            T.caja(f'{nombre}_faja_{k}', (grueso * 0.7, 0.002, 0.035), (x + grueso / 2, 0.0005, alto * 0.72), faja, e)
            x += grueso + 0.001
    return e


def parlante(nombre, lugar, giro, padre, mats):
    """Un parlante de estante: caja de nogal, frente negro, woofer y tweeter."""
    e = T.vacio(nombre, lugar, giro, padre)
    cono = T.mat('parlante_cono', (0.06, 0.06, 0.065), 0.5)
    T.caja(f'{nombre}_caja', (0.19, 0.22, 0.32), (0, -0.11, 0.16), mats['nogal'], e, b=0.006, veta=2)
    T.caja(f'{nombre}_frente', (0.17, 0.006, 0.30), (0, 0.002, 0.16), T.mat('parlante_frente', (0.02, 0.02, 0.022), 0.8), e)
    T.revolucion(f'{nombre}_woofer', [(0, 0.004), (0.02, 0.006), (0.055, 0.016), (0.062, 0.016), (0.066, 0.01)], cono, e,
                 lados=20, lugar=(0, 0.004, 0.11), rot=(-math.pi / 2, 0, 0))
    T.revolucion(f'{nombre}_tweeter', [(0, 0.008), (0.014, 0.008), (0.02, 0.004)], cono, e, lados=14,
                 lugar=(0, 0.004, 0.25), rot=(-math.pi / 2, 0, 0))
    return e


def camara(nombre, lugar, giro, padre, mats):
    """Una cámara de rollo, de las de antes."""
    e = T.vacio(nombre, lugar, giro, padre)
    cuero, metal = T.mat('camara_cuero', (0.03, 0.03, 0.03), 0.8), mats['cromo']
    T.caja(f'{nombre}_cuerpo', (0.135, 0.04, 0.075), (0, -0.02, 0.0375), cuero, e, b=0.004)
    T.caja(f'{nombre}_tapa', (0.137, 0.042, 0.018), (0, -0.02, 0.082), metal, e, b=0.003)
    T.cilindro(f'{nombre}_lente', 0.03, 0.045, (0.01, 0.022, 0.04), cuero, e, lados=18, rot=(math.pi / 2, 0, 0))
    T.cilindro(f'{nombre}_aro', 0.032, 0.008, (0.01, 0.044, 0.04), metal, e, lados=18, rot=(math.pi / 2, 0, 0))
    T.cilindro(f'{nombre}_dial', 0.011, 0.012, (-0.045, -0.02, 0.097), metal, e, lados=12)
    return e


# ---------------------------------------------------------------------------
# La tele


def aparador(nombre, lugar, giro, mats, ancho=1.5, fondo=0.42, alto=0.52):
    """Un aparador bajo de nogal, con frente de varillas y patas finas. Frente a +Y."""
    e = T.vacio(nombre, lugar, giro)
    pata = 0.16
    cuerpo = alto - pata
    T.bisel(T.caja(f'{nombre}_cuerpo', (ancho, fondo, cuerpo), (0, 0, pata + cuerpo / 2), mats['nogal'], e, veta=0, ot_resolucion=1.3), 0.008)
    cuantas = int((ancho - 0.08) / 0.032)
    T.cajas(f'{nombre}_varillas', [((0.022, 0.012, cuerpo - 0.06), (-ancho / 2 + 0.05 + 0.032 * j, fondo / 2 + 0.004, pata + cuerpo / 2))
                                   for j in range(cuantas)], mats['nogal_osc'], e, veta=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            T.tubo(f'{nombre}_pata_{sx}_{sy}', [(sx * (ancho / 2 - 0.1), sy * (fondo / 2 - 0.07), pata),
                                               (sx * (ancho / 2 - 0.05), sy * (fondo / 2 - 0.04), 0)], 0.014, mats['acero'], e,
                   lados=8, curva=False)
    return e


def tele_retro(nombre, lugar, giro, mats, pantalla):
    """
    Una tele de tubo: gabinete de nogal, perillas, la espalda en embudo y la
    antena de conejo. La pantalla mira a +Y y es el plano `<nombre>_pantalla`,
    que el sitio dibuja en vivo.
    """
    e = T.vacio(nombre, lugar, giro)
    negro, cromo = mats['plastico'], mats['cromo']
    ancho, fondo, alto, pie = 0.66, 0.4, 0.48, 0.04
    medio = pie + alto / 2
    T.bisel(T.caja(f'{nombre}_gabinete', (ancho, fondo, alto), (0, -fondo / 2, medio), mats['nogal'], e, veta=0, ot_resolucion=1.5), 0.015, 3)
    T.caja(f'{nombre}_frente', (ancho - 0.05, 0.012, alto - 0.05), (0, 0.004, medio), negro, e, b=0.004)
    px = -0.07
    T.caja(f'{nombre}_marco', (0.45, 0.01, 0.35), (px, 0.011, medio), T.mat('tele_marco', (0.1, 0.1, 0.11), 0.4), e, b=0.012)
    T.plano(f'{nombre}_pantalla', 0.4, 0.3, (px, 0.0175, medio), pantalla, e)
    for k, z in enumerate((medio + 0.12, medio + 0.04)):
        T.cilindro(f'{nombre}_perilla_{k}', 0.024, 0.02, (0.24, 0.02, z), cromo, e, lados=16, rot=(math.pi / 2, 0, 0))
    T.cajas(f'{nombre}_parlante', [((0.09, 0.004, 0.006), (0.24, 0.012, medio - 0.05 - 0.014 * j)) for j in range(8)], cromo, e)
    # La espalda: el cuello del tubo, que se angosta, con sus rejillas.
    vs = [(sx * 0.25, -fondo, medio + sz * 0.18) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    vs += [(sx * 0.13, -fondo - 0.16, medio + sz * 0.1) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    caras = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    T.bisel(T.malla(f'{nombre}_cuello', vs, caras, negro, e, liso=False, cerrada=True), 0.01)
    T.cajas(f'{nombre}_rejilla', [((0.3, 0.004, 0.008), (0, -fondo - 0.002, medio + 0.2 - 0.022 * j)) for j in range(4)],
            T.mat('tele_rejilla', (0.01, 0.01, 0.012), 0.6), e)
    for sx in (-1, 1):
        for sy in (-1, 1):
            T.cilindro(f'{nombre}_pie_{sx}_{sy}', 0.018, pie, (sx * (ancho / 2 - 0.06), -fondo / 2 + sy * (fondo / 2 - 0.06), pie / 2), negro, e, lados=10)
    cima = pie + alto
    T.revolucion(f'{nombre}_antena_base', [(0, 0), (0.05, 0), (0.045, 0.02), (0.02, 0.035), (0, 0.04)], negro, e, lados=14,
                 lugar=(0.05, -fondo / 2, cima))
    for lado in (-1, 1):
        T.tubo(f'{nombre}_antena_{lado}', [(0.05, -fondo / 2, cima + 0.03), (0.05 + lado * 0.32, -fondo / 2 - 0.05, cima + 0.55)],
               0.0035, cromo, e, lados=5, curva=False, ot_sin_choque=True)
    return e


# ---------------------------------------------------------------------------
# Puerta y cuadros


def puerta(nombre, lugar, giro, mats):
    """La puerta de entrada: doble, de chapa, con mirillas y el cartel de salida. La espalda en y 0."""
    e = T.vacio(nombre, lugar, giro)
    acero = mats['acero']
    ancho, alto = 1.7, 2.2
    T.cajas(f'{nombre}_marco', [((0.07, 0.08, alto + 0.07), (-ancho / 2 - 0.035, 0.04, (alto + 0.07) / 2)),
                                ((0.07, 0.08, alto + 0.07), (ancho / 2 + 0.035, 0.04, (alto + 0.07) / 2)),
                                ((ancho + 0.14, 0.08, 0.07), (0, 0.04, alto + 0.035))], acero, e, quitar='-y-z')
    for lado in (-1, 1):
        cx = lado * ancho / 4
        T.caja(f'{nombre}_hoja_{lado}', (ancho / 2 - 0.006, 0.045, alto - 0.008), (cx, 0.03, alto / 2), mats['chapa_pintada'], e,
               b=0.003, quitar='-y')
        T.caja(f'{nombre}_mirilla_{lado}', (0.28, 0.008, 0.5), (cx, 0.0545, 1.55), T.mat('vidrio_oscuro', (0.015, 0.025, 0.035), 0.2), e)
        x = lado * 0.09
        T.tubo(f'{nombre}_barral_{lado}', [(x, 0.05, 0.92), (x, 0.1, 0.95), (x, 0.1, 1.25), (x, 0.05, 1.28)], 0.012, mats['cromo'], e,
               lados=8, curva=False)
    T.caja(f'{nombre}_cartel', (0.42, 0.04, 0.16), (0, 0.05, alto + 0.26), acero, e, b=0.004)
    T.brillar(T.texto(f'{nombre}_salida', 'SALIDA', 0.085, (0, 0.072, alto + 0.26), acero, e, extruir=0.002), 'verde')
    return e


def pintura(semilla, ancho=96, alto=128):
    """Un cuadro abstracto inventado: planos de color, un círculo y un par de líneas."""
    rng = np.random.default_rng(semilla)
    paletas = [[(0.86, 0.82, 0.72), (0.78, 0.32, 0.12), (0.1, 0.16, 0.3), (0.9, 0.68, 0.25), (0.07, 0.07, 0.08)],
               [(0.1, 0.13, 0.2), (0.85, 0.8, 0.7), (0.72, 0.25, 0.2), (0.25, 0.5, 0.5), (0.92, 0.6, 0.3)]]
    p = paletas[semilla % len(paletas)]
    y, x = np.mgrid[0:alto, 0:ancho]
    px = np.ones((alto, ancho, 4), np.float32)
    px[..., :3] = p[0]
    for k in range(4):
        x0, y0 = int(rng.integers(0, int(ancho * 0.6))), int(rng.integers(0, int(alto * 0.6)))
        w, h = int(rng.integers(int(ancho * 0.2), int(ancho * 0.6))), int(rng.integers(int(alto * 0.15), int(alto * 0.5)))
        px[(x >= x0) & (x < x0 + w) & (y >= y0) & (y < y0 + h), :3] = p[1 + k % 4]
    cx, cy, r = rng.uniform(0.3, 0.7) * ancho, rng.uniform(0.3, 0.7) * alto, rng.uniform(0.14, 0.24) * ancho
    px[np.hypot(x - cx, y - cy) < r, :3] = p[int(rng.integers(1, 5))]
    px[np.abs((x - cx) * 0.6 + (y - cy)) < 1.2, :3] = p[4]
    return px


def cuadro(nombre, lugar, giro, ancho, alto, semilla, mats):
    """Un cuadro grande, con su marco de hierro. La espalda en y 0.

    El marco es una moldura con la tela hundida 1,4 cm, como los pósters. Era una
    caja maciza con la tela a 1 mm de su frente: con PS1, desde el pool, el
    hierro le ganaba el z-buffer en manchas y el cuadro salía negro."""
    import colgados
    e = T.vacio(nombre, lugar, giro)
    colgados._marco(nombre, ancho, alto, 0.025, mats['acero'], e)
    T.plano(f'{nombre}_tela', ancho, alto, (0, colgados.PAPEL, 0), T.mat_imagen(f'{nombre}_pintura', pintura(semilla)), e,
            ot_resolucion=2.5)
    return e
