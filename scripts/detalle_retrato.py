"""Relieve y luz pintada sobre los retratos y el pelo de los cuatro PS1."""
from math import sin, cos, pi

import bmesh
import bpy
import numpy as np
from mathutils import Vector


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
    luz -= .19 * arco + .11 * mancha(a - .045, pomulo + .019, .017, .015)
    luz -= .18 * mancha(a - .012, z + .039, .008, .004)
    luz -= .17 * mancha(x, z + .073, .024, .005)
    luz -= .18 * mancha(a - .068, z + .025, .013, .057)
    luz = .55 * luz + .45 * np.round(luz * 14) / 14

    # Conservar el iris de la foto. Luz en el blanco, borde del párpado
    # y un reflejo pequeño del mismo lado en ambos ojos.
    d = a - pupila
    luz += .32 * mancha(np.abs(d) - .009, z, .005, .004)
    luz -= .29 * mancha(d, z - .004 + 22 * d*d, .014, .002)
    luz += 1.12 * mancha(np.abs(x + .002) - pupila, z - .001, .0016, .0016)
    return relieve, np.clip(luz, .48, 2.5)


# Sentido del peinado, caída extra de las puntas, volumen de la segunda capa.
PEINADO = {
    'fabricio': (-.022, .010, .010),
    'ivan': (.024, .008, .009),
    'joaquin': (.018, .008, .011),
    'nilo': (-.008, .008, .008),
}


def mechones(obj, barrido, largo, volumen):
    """Doblar paños del domo original para formar mechones con lomo y punta.

    La grilla de vestir-gente tiene 48 columnas de nueve alturas más un
    retorno interior. Al soldar la copa queda un solo vértice arriba.
    Duplicar las caras conserva UV, orientación y pesos de la cabeza.
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    columnas = [[bm.verts[10*j+i] for i in range(9)] for j in range(48)]
    for j in range(2, 47, 2):
        angulo = (j - 24) * pi / 24
        frente = max(0, cos(angulo))
        radial = Vector((sin(angulo), -cos(angulo), 0))
        lateral = Vector((cos(angulo), sin(angulo), 0))
        alto = 4 + (j // 2) % 3
        centro = columnas[j]
        paño = {v for col in columnas[j-1:j+2] for v in col[:alto+1]}
        caras = {f for v in paño for f in v.link_faces if all(w in paño for w in f.verts)}
        copia = bmesh.ops.duplicate(bm, geom=list(caras))['vert_map']
        giro = barrido * frente + .005 * sin(j * 2.7)
        for k in (-1, 0, 1):
            for i in range(alto + 1):
                original = columnas[j+k][i]
                v = copia[original]
                t = 1 - i / alto
                # La raíz nace bajo el pelo. El centro forma la arista iluminada.
                v.co = original.co.lerp(centro[i].co, .86 * t**4)
                salida = volumen * (1 - .72 * abs(k)) * sin(3.02 * t)
                salida -= .003 * t**4 * (1 - frente)
                v.co += radial * (salida - .004 * (1-t)**3)
                v.co += lateral * (giro * t**2)
                v.co.z -= largo * t**3 * (.75 + .25 * sin(j) - .44 * abs(k))
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def aplicar(quien, mascara, pintar):
    def pieza(nombre):
        return bpy.data.objects[quien + '_' + nombre]

    ojos = pieza('ojos')
    pupila, fondo, altura = np.mean([v.co[:] for v in ojos.data.vertices if v.co.x > 0], axis=0)
    cuerpo = pieza('cuerpo')

    def piel(x, y, z):
        luz = facciones(x, z - altura, pupila)[1]
        frente = np.clip((fondo + .073 - y) / .04, 0, 1)
        cuello = mancha(x, z - altura + .124, .065, .018)
        return 1 + (luz - 1) * frente - .23 * cuello

    for obj in (cuerpo, ojos):
        pintar(obj, mascara, piel)
    for v in cuerpo.data.vertices:
        x, y, z = v.co
        if y < fondo + .06 and abs(z - altura) < .11 and abs(x) < .075:
            delta = facciones(x, z - altura, pupila)[0]
            v.co.y -= float(delta)
    cuerpo.data.update()

    pelo = pieza('pelo')
    barrido, largo, volumen = PEINADO[quien]
    cima = max(v.co.z for v in pelo.data.vertices)

    def vetas(x, y, z):
        # La banda de brillo se quiebra según el recorrido del peine.
        # Cerca de la coronilla la veta se desvanece para evitar una estrella.
        h = z - altura
        a = np.arctan2(x, -.052 - y)
        fase = 21 * a + 450 * barrido * h + 1.3 * np.sin(5 * a + 18 * h)
        brillo = mancha(h - .077 - .012 * np.sin(4*a), x, .027, .24)
        veta = .24 * np.cos(fase) + .14 * np.sin(2 * fase)
        veta += brillo * (.36 + .27 * np.cos(fase - .9))
        luz = 1.10 + np.clip((cima-z) / .044, 0, 1) * veta
        return np.round(luz * 7) / 7

    pintar(pelo, mascara, vetas)
    # Abrir un lado del flequillo sobre la ceja. Subir también el retorno
    # interior para que la mirada no quede tapada al inclinar la cabeza.
    levantar = {'fabricio': .018, 'ivan': .017, 'joaquin': .022, 'nilo': 0}[quien]
    for v in pelo.data.vertices:
        x, y, z = v.co
        lado = -.024 if barrido > 0 else .024
        peso = mancha(x - lado, z - altura - .008, .055, .043)
        v.co.z += levantar * peso * np.clip((fondo + .055 - y) / .036, 0, 1)
    pelo.data.update()
    mechones(pelo, barrido, largo, volumen)
    if quien + '_anteojos' in bpy.data.objects:
        marco = pieza('anteojos')
        # En Fabricio el travesaño superior cruzaba las pupilas.
        if quien == 'fabricio':
            for v in marco.data.vertices:
                v.co.z += .008 * np.clip((-.035 - v.co.y) / .11, 0, 1)
            marco.data.update()
        pintar(marco, mascara, lambda x, y, z:
               .87 + 1.32 * mancha(np.abs(x) - .059, z - altura, .008, .03))
