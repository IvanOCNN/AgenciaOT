"""Color de las prendas en coordenadas del patrón, antes de plegarlas en el rig.
Las medidas son milímetros. Los hilos y las piezas atraviesan las islas UV.
"""
import numpy as np


AZUL = (31, 40, 60)
MARFIL = (231, 224, 207)
ORO = (236, 170, 54)
TINTA = (19, 23, 32)


def rampa(t):
    u = np.clip(t, 0, 1)
    return u * u * (3 - 2 * u)


def banda(d, ancho, suavidad=2.5):
    return rampa(.5 + (ancho - np.abs(d)) / suavidad)


def valle(d, ancho):
    return np.exp(-np.square(d / ancho))


def coser(d, escala=1.):
    """La sombra que se forma bajo un doblez y la cresta a contraluz."""
    return escala * (.13 * valle(d + 3.3, 2.5) - .25 * valle(d - 1, 2.7))


def tejido(quien, nombre, puntos, borde, bajo):
    x, y, z = puntos * 1000
    a = np.abs(x)
    h = z - bajo * 1000
    frente = y < -35
    dorso = y > 14
    torso = nombre in ('musculosa', 'camisa', 'remera')
    color = np.zeros((len(x), 3), np.float32)

    def tinta(c, mascara):
        color[:] += (np.asarray(c) - color) * np.asarray(mascara)[..., None]

    def parche(u, v, escala=1):
        # Monograma bordado. Dos trazos anchos siguen legibles en la vista de Equipo.
        u, v = u / escala, v / escala
        marco = banda(u, 24) * banda(v, 16)
        tinta(TINTA, marco)
        tinta(ORO, banda(u, 21) * banda(v + 12, 1.7))
        o = np.maximum(np.abs(u + 9), np.abs(v - 1))
        marca = banda(o - 6, 2.4) + banda(u - 9, 2.5) * banda(v, 7)
        marca += banda(u - 9, 7.5) * banda(v - 7, 2.4)
        tinta(MARFIL, marco * np.minimum(marca, 1))

    # Variación pequeña y determinista de la fibra, en reposo. Evitar
    # motas aisladas de alto contraste que parpadean en los mipmaps.
    s = x + .71 * y
    trama = np.sin(s * 1.15 + z * .031) * np.sin(z * .97 - s * .043)
    hilo = np.sin(.17 * s + .05 * z) * np.sin(.34 * z + .07 * s)
    luz = 1 + .024 * trama + .016 * hilo
    if torso:
        # Tensión de los hombros hacia las axilas y paño suelto en la cintura.
        costado = valle(a - 148, 58)
        luz -= .16 * costado * valle(z - 1283, 67)
        luz += .06 * valle(z - 1435, 79) * valle(a - 161, 82)
        for d, fuerza in [(h - 73 + .35*x + .18*a, .80), (h - 137 - .63*x, .62),
                          (z - 1340 + .48*(155-a) + .1*x, .74)]:
            luz += fuerza * costado * (.081 * valle(d + 9, 12) - .139 * valle(d, 8))
        luz += coser(h - 13, .72) + coser(h - 18, .48)
        luz -= .17 * valle(h, 5)
    if nombre == 'musculosa':
        color[:] = (27, 30, 39)
        # Microperforado deportivo. Los ojales se apagan antes de que
        # se lean como negro en la vista de cuerpo entero.
        fila = np.floor(z / 8)
        ojal = valle((s + 4 * (fila % 2)) % 8 - 4, 1.75) * valle(z % 8 - 4, 2)
        luz += .055 * np.cos(z * .76) - .28 * ojal
        curva = np.abs(y + 33 + 8 * np.sin(h / 97)) - (39 + 6 * np.cos(h / 85))
        lateral = (a > 105) * rampa((1318 - z) / 42)
        tinta((195, 201, 202), lateral * rampa(.5 - curva / 3))
        tinta(MARFIL, lateral * banda(curva + 11, 4))
        tinta((128, 144, 160), lateral * banda(curva - 6, 2))
        luz += lateral * coser(curva)
        # Cuello y sisas de punto acanalado, ribete exterior, vuelta oscura.
        tinta((54, 60, 72), banda(borde, 20))
        tinta(MARFIL, banda(borde - 8, 6))
        tinta((167, 173, 175), banda(borde - 19, 1.8))
        luz += coser(borde - 21, .78) + .064 * banda(borde, 17) * np.sin((s + .45*z) * 1.4)
        # El 23 queda centrado en el esternón y sigue la tela. Dibujar las
        # dos cifras por tramos permite conservar los cortes de la tipografía.
        ancho = np.where(frente, 1., 1.22)
        u = np.where(frente, x, -x) / ancho
        v = (z - np.where(frente, 1190, 1110)) / ancho

        def dorsal(u, v):
            # Perfil escalonado, con biseles en las esquinas.
            lateral = np.abs(u) - 46
            trazo = np.abs(lateral) - 27
            horizontal = np.minimum(np.abs(v), np.abs(np.abs(v) - 54)) - 10
            d = np.maximum(horizontal, trazo - 10)
            arriba = np.maximum(np.abs(lateral - np.sign(u)*27) - 10, np.abs(v - 27) - 27)
            abajo = np.maximum(np.abs(lateral - 27) - 10, np.abs(v + 27) - 27)
            remate = np.maximum(np.abs(lateral + np.sign(u)*27) - 10, np.abs(v - 45) - 9)
            d = np.minimum(np.minimum(d, remate), np.minimum(arriba, abajo))
            return np.maximum(d, (np.abs(lateral) + np.abs(v) - 88) * .707)

        d = dorsal(u, v)
        tinta((129, 145, 159), rampa((6-d)/3))
        tinta(TINTA, rampa((3.5-d)/2))
        tinta(MARFIL, rampa((.8-d)/1.6))
        luz += .07 * valle(d + 3, 1.6)
        parche(x - 100, z - 1336 + 1000 * ~frente, .86)
        parche(-x, z - 1281 + 1000 * ~dorso, 1.75)
        parche(x + 120, h - 45 + 1000 * ~frente, .81)

    elif nombre == 'remera':
        manga = a > 184
        cuello = ~manga
        # Raglán gris jaspeado de Iván. En Joaquín el cuerpo crudo y
        # los puños oscuros comparten el amarillo cálido del estampado.
        if quien == 'ivan':
            color[:] = (158, 165, 175)
            union = a - 73 - .59 * np.clip(1494 - z, 0, 230)
            pieza = rampa((z - 1235) / 76)
            tinta((97, 112, 134), np.maximum(manga, pieza * rampa(.5 + union / 4)))
            luz += pieza * (coser(union) + coser(union + 6, .6))
            luz += .032 * np.sin(z * 1.8 + .035*s) * np.cos(s / 5)
            tinta((52, 65, 88), banda(borde, np.where(manga, 18, 16)))
            tinta((143, 154, 166), manga * banda(borde - 8, 2.6))
            parche(x - 89, z - 1341 + 1000 * ~frente, 1.15)
        else:
            color[:] = (222, 216, 201)
            tinta((39, 45, 55), banda(borde, np.where(manga, 21, 16)))
            tinta(ORO, manga * banda(borde - 10, 3))
            tinta((229, 203, 136), cuello * banda(borde - 14, 1.6))
            # Carita de Joaquín en serigrafía, sin ruido sobre los ojos.
            v = z - 1275
            radio = np.hypot(x, v)
            tinta((35, 30, 24), frente * banda(radio, 102))
            tinta((248, 193, 35), frente * banda(radio, 95))
            ojos = np.hypot((a - 34)*2, v - 25)
            sonrisa = banda(np.hypot(x, v - 16) - 68, 4.7) * rampa((-16-v)/5)
            puntas = banda(np.hypot(a - 57, v + 21), 5)
            tinta((37, 31, 25), frente * np.maximum.reduce([banda(ojos, 18), sonrisa, puntas]))
            parche(x - 133, h - 35 + 1000 * ~frente, .72)
        luz += coser(borde - np.where(manga, 21, 17)) + .046 * banda(borde, 15) * np.cos((s + z*.55)*1.6)
        luz -= .1 * valle(borde, 4)
        # Arruga del puño y costura bajo la manga.
        luz += manga * (.075 * valle(borde - 34, 9) - .11 * valle(borde - 47, 8))
    elif nombre == 'camisa':
        color[:] = (33, 44, 67)
        manga = a > 220
        luz += .05 * np.sin((s - z) * .86) + .025 * np.cos((s + z) * .19)
        # Vuelta del puño, botón y vista interior de algodón más claro.
        tinta((59, 77, 109), manga * banda(borde, 47))
        tinta((101, 121, 144), manga * banda(borde - 40, 1.8))
        tinta((35, 46, 65), manga * banda(borde, 6))
        luz += manga * (coser(borde - 47) + coser(borde - 9, .61))
        tapeta = frente * (z < 1369)
        tinta((43, 56, 81), tapeta * banda(x, 17))
        luz += tapeta * (coser(a - 17) + coser(a - 12, .45))
        boton = np.hypot(x, (z - 1270 + 46) % 92 - 46)
        tinta((13, 22, 37), tapeta * banda(boton, 10))
        tinta((201, 201, 184), tapeta * banda(boton, 7))
        # Canesú, costura del cuello y bolsillo izquierdo con presillas.
        luz += dorso * coser(z - 1378 - .18*a) * (a < 189)
        cuello = (a < 128) * rampa((z - 1350)/45)
        tinta((47, 61, 89), cuello * banda(borde, 28))
        luz += cuello * (coser(borde - 27) + coser(borde - 6, .7))
        v = z - 1235
        u = x - 91
        bolsa = np.maximum.reduce([np.abs(u) - 49, v - 51, -v - 55 + .35*np.abs(u)])
        tinta((40, 54, 78), frente * rampa(.5 - bolsa/4))
        luz += frente * (coser(bolsa) + banda(u, 48) * coser(v - 39, .78))
        tinta((187, 117, 57), frente * banda(u - 44, 5) * banda(v - 35, 10))
    else:
        jean = nombre == 'jean'
        color[:] = {'nilo': (132, 152, 174), 'joaquin': (34, 36, 41),
                    'ivan': (45, 61, 94), 'fabricio': (32, 35, 45)}[quien]
        lateral = a > 120
        costura = y + 29 + 9 * np.sin(h/88)
        if jean:
            luz += .052 * np.sin((s + z) * 1.3)
            luz += .18 * valle(a - 134, 53) * frente
            tinta((166, 181, 194), banda(h, 35))
            tinta((210, 179, 134), lateral * banda(costura + 6, 1.7))
        elif quien == 'fabricio':
            tinta((202, 204, 195), lateral * banda(costura, 21))
            tinta((106, 120, 139), lateral * banda(costura, 13))
            tinta(TINTA, lateral * banda(costura, 9))
            tinta((208, 206, 196), banda(h - 16, 6))
            tinta((128, 144, 158), banda(h - 29, 2))
            parche(x + 137, h - 67 + 1000 * ~frente, .85)
        else:
            tinta((66, 80, 97), lateral * banda(costura, 8))
            tinta((117, 139, 162) if quien == 'ivan' else (91, 89, 82), banda(h - 19, 2))
        luz += coser(h - (35 if jean else 23)) + lateral * coser(costura, .7)
        luz -= .17 * valle(a, 81) * valle(z - 835, 126)
    return np.clip(color * luz[:, None], 7, 249).astype(np.uint8)
