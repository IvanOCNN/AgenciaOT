"""
El mate con su termo, copiados de los de Fabri.

El termo es de acero negro mate, alto y recto, con asa lateral negra, cuello
roscado y tapa cebadora con el pico rojo; queda del lado de -Y, con el asa
hacia afuera. El mate, del de +Y: negro, de copa con pie, y la virola de alpaca
cincelada con una greca. La yerba en montañita y la bombilla apoyada en el
labio, del lado bajo de la yerba. Sin los stickers del termo de verdad.
"""

import math

import cafe_comun as C

#: El eje del termo y el del mate, sobre Y: 2 cm de aire entre los dos.
Y_TERMO = -0.060
Y_MATE = 0.056
#: El cuerpo del termo: 8,6 cm de diámetro.
RADIO_TERMO = 0.043
#: El mate es lo que más cerca se ve.
LADOS_TERMO, LADOS_MATE = 24, 28


def termo(nombre):
    """Cuerpo recto, hombro corto, cuello roscado y la cebadora con tres anillos
    de agarre. El pico rojo sale de costado, inclinado hacia afuera."""
    cuerpo, rosca = 0, 1
    r = RADIO_TERMO
    perfil = [
        (r - 0.003, 0.0, cuerpo),   # sin fondo: apoya en la mesa
        (r, 0.0035),
        (r, 0.2660),
        (r - 0.0015, 0.2740),       # el hombro
        (r - 0.0045, 0.2790),
        (r - 0.0050, 0.2805, rosca),  # el cuello roscado y la cebadora
    ]
    z = 0.2830
    for _ in range(3):
        perfil += [(r - 0.0030, z), (r - 0.0030, z + 0.0070), (r - 0.0044, z + 0.0080), (r - 0.0044, z + 0.0090)]
        z += 0.0090
    perfil += [(r - 0.0030, z + 0.0010), (r - 0.0030, z + 0.0050), (r - 0.0048, z + 0.0075), (0.012, z + 0.0080), (0.0, z + 0.0080)]
    tope = z + 0.0080
    vivos = tuple(range(3, len(perfil) - 1))
    o = C.pesar(C.torno(f'{nombre}_termo', perfil, [C.mat('negro_mate'), C.mat('negro')], lados=LADOS_TERMO, vivos=vivos,
                        lugar=(0, Y_TERMO, 0)))

    # La cebadora: un botón chato corrido del centro y el pico, inclinado 35° hacia +X.
    base = C.cilindro(f'{nombre}_termo_boton', 0.010, 0.006, (0.014, Y_TERMO, tope + 0.003), C.mat('negro'), lados=12)
    a = math.radians(35)
    pico = C.barrido(f'{nombre}_termo_pico', [(0.014, Y_TERMO, tope + 0.002), (0.014 + 0.026 * math.sin(a), Y_TERMO, tope + 0.026 * math.cos(a))],
                     C.circulo(0.0052, 10), C.mat('rojo'))

    # El asa, en el plano YZ, del lado de -Y: `d` es la distancia al eje. Nace en el
    # hombro, baja recta un tercio del termo y vuelve a tocarlo.
    afuera = r + 0.026
    camino = C.redondo([(r - 0.004, 0.2700), (afuera, 0.2700), (afuera, 0.1700), (r - 0.002, 0.1640)], [0, 0.012, 0.010, 0], pasos=4)
    asa = C.barrido(f'{nombre}_termo_asa', [(0, Y_TERMO - d, zz) for d, zz in camino], C.circulo(0.0042, 8, ancho=2.0), C.mat('negro'),
                    escalas=[1.2] + [1.0] * (len(camino) - 2) + [1.15], tapas=False, arriba=(1, 0, 0), suave=True)
    return [o, base, pico, asa]


def mate(nombre, bombilla_interior=False):
    """Copa negra con pie y virola alta: dos filetes lisos y, entre ellos, la
    banda oscura del cincelado con su greca en relieve."""
    negro, alpaca, cincel = 0, 1, 2
    perfil = [
        (0.0260, 0.0, negro),       # sin fondo
        (0.0300, 0.0020),
        (0.0310, 0.0100),           # el pie
        (0.0280, 0.0140),           # la cintura
        (0.0300, 0.0220),
        (0.0380, 0.0400),
        (0.0450, 0.0600),
        (0.0490, 0.0780),
        (0.0500, 0.0890),
        (0.0506, 0.0895, alpaca),   # la virola: el filete de abajo
        (0.0512, 0.0925),
        (0.0508, 0.0935, cincel),   # la banda cincelada
        (0.0518, 0.1175),
        (0.0523, 0.1185, alpaca),   # el filete de arriba
        (0.0527, 0.1215),
        (0.0502, 0.1238),           # el labio, vuelto hacia adentro
        (0.0478, 0.1215),
        (0.0466, 0.1000),           # la pared de adentro sigue hasta debajo de la yerba
    ]
    cuerpo = C.pesar(C.torno(f'{nombre}_mate', perfil, [C.mat('cuero_negro'), C.mat('alpaca'), C.mat('alpaca_osc')], lados=LADOS_MATE,
                             vivos=(2, 3, 9, 10, 11, 12, 13), lugar=(0, Y_MATE, 0)))

    # La greca: un zigzag de alpaca sobre la banda, de punta a punta de la vuelta.
    dientes, z0, z1 = 18, 0.0985, 0.1125
    vuelta = []
    for k in range(dientes * 2 + 1):
        t = 2 * math.pi * k / (dientes * 2)
        zz = z0 if k % 2 == 0 else z1
        rr = 0.0508 + (0.0518 - 0.0508) * (zz - 0.0935) / (0.1175 - 0.0935) + 0.0006
        vuelta.append((rr * math.cos(t), Y_MATE + rr * math.sin(t), zz))
    greca = C.barrido(f'{nombre}_greca', vuelta, C.circulo(0.0010, 4), C.mat('alpaca'), tapas=False)

    # La bombilla sale al costado, sin tocar el termo.
    rumbo = math.radians(220)
    dx, dy = math.cos(rumbo), math.sin(rumbo)

    # La yerba: una montañita contra el lado opuesto a la bombilla, con el borde metido en la pared.
    radio = 0.0490
    yerba = C.torno(f'{nombre}_yerba', [(radio, 0.1120), (0.0330, 0.1130), (0.0170, 0.1135), (0.0, 0.1130)], C.mat('yerba'), lados=16,
                    vivos=(), lugar=(0, Y_MATE, 0))
    for v in yerba.data.vertices:
        r = math.hypot(v.co.x, v.co.y)
        lado = -(v.co.x * dx + v.co.y * dy) / radio      # 1 del lado alto, -1 donde entra la bombilla
        grano = math.sin(v.co.x * 913.0 + v.co.y * 577.0) * 0.0015 * min(1.0, r / 0.02)
        v.co.z += 0.0045 * lado + 0.0100 * max(0.0, lado * radio / max(r, 1e-6)) * math.sin(math.pi * min(1.0, r / radio)) + grano

    # La bombilla: recta, con la curva arriba y el pico chato. En la mesa de
    # Equipo pasa por el interior de la boca, lejos de la virola.
    camino = [(0.0240, 0.0770), (0.0505, 0.1275), (0.0780, 0.1795), (0.0970, 0.2155), (0.1070, 0.2320), (0.1180, 0.2440),
              (0.1300, 0.2510)]
    if bombilla_interior:
        # Perfil de mate-inspeccion.py. Tubo recto a 12° hasta la boquilla.
        camino = [(-0.007652, 0.077), (0.003082, 0.1275), (0.014135, 0.1795), (0.021787, 0.2155),
                  (0.025294, 0.232), (0.028301, 0.241834), (0.032970, 0.250999)]
    bombilla = C.barrido(f'{nombre}_bombilla', [(dx * r, Y_MATE + dy * r, z) for r, z in camino], C.circulo(0.0034, 6), C.mat('alpaca'),
                         escalas=[1.0, 1.0, 1.0, 1.0, 1.0, (0.8, 1.4), (0.55, 1.8)], arriba=(0, 0, 1), suave=True)
    return [cuerpo, greca, yerba, bombilla]


def construir(nombre, bombilla_interior=False):
    """El termo y el mate en la colección activa, apoyados en z 0 y centrados."""
    return C.asentar(termo(nombre) + mate(nombre, bombilla_interior=bombilla_interior))
