"""Relieve y luz pintada sobre los retratos y el pelo de los cuatro PS1."""
import bpy
import numpy as np

import cabello_ps1


def mancha(x, z, ancho, alto):
    return np.exp(-((x / ancho) ** 2 + (z / alto) ** 2))


def facciones(x, z, pupila):
    """En metros desde la línea de los ojos. No desplazar párpados ni labios."""
    a = np.abs(x)
    ceja = z - .016 + .34 * np.abs(a - .037)
    pomulo = z + .021 - .28 * (a - .043)
    arco = mancha(a - .034, ceja, .022, .006)
    mejilla = mancha(a - .044, pomulo, .019, .011)
    nariz = mancha(x, z + .019, .006, .021)
    menton = mancha(x, z + .088, .022, .01)
    relieve = .0024 * arco + .0027 * mejilla + .0013 * nariz + .0018 * menton

    # Planos cortos de luz en la frente, el pómulo y el caballete. La sombra
    # se corta en dos tonos para que se lea aun en el búfer chico.
    luz = 1 + .1 * mejilla + .13 * nariz + .064 * menton
    luz += .09 * mancha(x, z - .028, .042, .022)
    luz -= .13 * arco + .075 * mancha(a - .045, pomulo + .019, .017, .015)
    luz -= .18 * mancha(a - .012, z + .039, .008, .004)
    luz -= .09 * mancha(x, z + .073, .024, .005)
    luz -= .12 * mancha(a - .068, z + .025, .013, .057)
    luz = .55 * luz + .45 * np.round(luz * 14) / 14

    # Conservar el iris de la foto. Luz en el blanco, borde del párpado
    # y un reflejo pequeño del mismo lado en ambos ojos.
    d = a - pupila
    luz += .08 * mancha(d, z + .004, .02, .011)
    luz += .25 * mancha(np.abs(d) - .009, z, .005, .004)
    luz -= .29 * mancha(d, z - .004 + 22 * d*d, .014, .002)
    luz += .73 * mancha(np.abs(x + .002) - pupila, z - .001, .0016, .0016)
    return relieve, np.clip(luz, .48, 2.5)


# Profundidad del caballete según el perfil. La punta de Nilo y la de
# Iván salían igual de adelantadas, a pesar de la diferencia en las fotos.
PERFIL = {
    'fabricio': (.18, .0015),
    'ivan': (.24, .0016),
    'joaquin': (.35, .0025),
    'nilo': (.48, .003),
}


def afinar_perfil(quien, v, fondo, altura):
    x, y, z = v.co
    h = z - altura
    if not (-.05 < h < .055 and abs(x) < .071 and y < fondo + .04):
        return
    recorte, mejilla = PERFIL[quien]
    # Sólo lo que sobresale de la base de la nariz. La boca, el mentón
    # y el apoyo de la bombilla conservan sus posiciones exactas.
    profundidad = max(0, fondo - y - .023)
    punta = mancha(x, h + .037, .017, .034)
    v.co.y += float(recorte * profundidad * punta)
    v.co.y -= float(mejilla * mancha(abs(x) - .034, h + .026, .021, .014))


def limpiar_costura(quien, m, fondo, altura):
    """El interior rojo de la boca se horneó también bajo la sonrisa.
    Apartar las UV del borde de esa costura sin desplazar la boca real.
    """
    if quien == 'fabricio':
        return
    # Eje UV y límites de la costura en el atlas 1024 de cada retrato.
    eje, bajo, alto = {
        'ivan': (0, 281, 286),
        'joaquin': (1, 1024-620, 1024-615),
        'nilo': (1, 1024-599, 1024-593),
    }[quien]
    uv = m.uv_layers.active.data
    for cara in m.polygons:
        x, y, z = cara.center
        if abs(x) > .028 or y > fondo + .005 or abs(z - altura + .073) > .012:
            continue
        puntos = [uv[i].uv for i in cara.loop_indices]
        arriba = sum(p[eje] for p in puntos)*1024 > len(puntos)*(bajo + alto)*.5
        for p in puntos:
            if bajo-1 <= p[eje]*1024 <= alto+1:
                p[eje] = (alto if arriba else bajo) / 1024


def aplicar(quien, mascara, pintar):
    def pieza(nombre):
        return bpy.data.objects[quien + '_' + nombre]

    ojos = pieza('ojos')
    pupila, fondo, altura = np.mean([v.co[:] for v in ojos.data.vertices if v.co.x > 0], axis=0)
    cuerpo = pieza('cuerpo')

    def piel(x, y, z):
        luz = facciones(x, z - altura, pupila)[1]
        # La iluminación de la foto dejó una cuenca más oscura del lado derecho.
        luz += .12 * mancha(x + .032, z - altura, .025, .019)
        frente = np.clip((fondo + .073 - y) / .04, 0, 1)
        cuello = mancha(x, z - altura + .124, .065, .018)
        # Levantar la luz de la oreja de Fabricio, tapada por la sombra
        # del corte anterior, sin aclarar el tatuaje de atrás.
        oreja = 0
        if quien == 'fabricio':
            oreja = .52 * mancha(y - fondo - .087, z - altura + .021, .020, .024)
            oreja *= np.clip((np.abs(x) - .064) / .013, 0, 1)
        return 1 + (luz - 1) * frente - .23 * cuello + oreja

    for obj in (cuerpo, ojos):
        pintar(obj, mascara, piel)
    for v in cuerpo.data.vertices:
        x, y, z = v.co
        if y < fondo + .06 and abs(z - altura) < .11 and abs(x) < .075:
            delta = facciones(x, z - altura, pupila)[0]
            v.co.y -= float(delta)
            afinar_perfil(quien, v, fondo, altura)
    limpiar_costura(quien, cuerpo.data, fondo, altura)
    cuerpo.data.update()

    cabello_ps1.aplicar(quien, pieza('pelo'), fondo, altura, mascara, pintar)
    if quien + '_anteojos' in bpy.data.objects:
        marco = pieza('anteojos')
        # En Fabricio el travesaño superior cruzaba las pupilas.
        if quien == 'fabricio':
            for v in marco.data.vertices:
                v.co.z += .008 * np.clip((-.035 - v.co.y) / .11, 0, 1)
            marco.data.update()
        pintar(marco, mascara, lambda x, y, z:
               .87 + 1.32 * mancha(np.abs(x) - .059, z - altura, .008, .03))
