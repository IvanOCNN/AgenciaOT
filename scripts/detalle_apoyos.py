"""Detalles de extremidades en reposo, sin desplazar la planta ni las yemas."""
import bpy
import numpy as np


def fijar_suelas(zapato, tobillo):
    """Cada zapatilla y la parte baja de su media viajan con el pie.

    La transferencia desde el cuerpo daba hasta un 72 % del talón a la
    canilla. Separar por islas evita doblar la lengüeta junto con la media.
    """
    vertices = zapato.data.vertices
    vecinos = [set() for _ in vertices]
    for arista in zapato.data.edges:
        a, b = arista.vertices
        vecinos[a].add(b)
        vecinos[b].add(a)
    pendientes = set(range(len(vertices)))
    while pendientes:
        isla = []
        pila = [pendientes.pop()]
        while pila:
            i = pila.pop()
            isla.append(i)
            nuevos = vecinos[i] & pendientes
            pendientes -= nuevos
            pila.extend(nuevos)
        lado = 'Left' if vertices[isla[0]].co.x > 0 else 'Right'
        pie = zapato.vertex_groups['mixamorig:' + lado + 'Foot']
        pierna = zapato.vertex_groups['mixamorig:' + lado + 'Leg']
        media = min(vertices[i].co.z for i in isla) > .04
        for grupo in zapato.vertex_groups:
            grupo.remove(isla)
        pie.add(isla, 1, 'REPLACE')
        if media:
            for i in isla:
                t = min(1., max(0., (vertices[i].co.z - tobillo.z) / .055))
                peso = t*t*(3 - 2*t)
                if peso > 0:
                    pie.add([i], 1 - peso, 'REPLACE')
                    pierna.add([i], peso, 'REPLACE')


def aplicar(quien, mascara, pintar):
    cuerpo = bpy.data.objects[quien + '_cuerpo']
    huesos = cuerpo.parent.data.bones
    sandalia = quien == 'joaquin'
    zapato = bpy.data.objects[quien + ('_ojotas' if sandalia else '_zapatillas')]
    rodilla = huesos['mixamorig:LeftLeg'].head_local
    tobillo = huesos['mixamorig:LeftFoot'].head_local
    codo = huesos['mixamorig:LeftForeArm'].head_local

    if quien == 'fabricio':
        fijar_suelas(zapato, tobillo)

    def perfil(d, ancho):
        return np.exp(-(d / ancho)**2)

    def piel(x, y, z):
        # Rótula, hueco de la rodilla y pliegue interno del codo. Los centros
        # salen del rig individual, no de una altura común a los cuatro.
        a = np.abs(x)
        r = perfil(a - rodilla.x, .05)
        frente = y < rodilla.y
        luz = 1 + r * frente * (.14 * perfil(z-rodilla.z, .024) - .18 * perfil(z-rodilla.z+.033, .012))
        luz -= r * ~frente * .18 * perfil(z-rodilla.z, .015)
        luz -= .14 * perfil(a-codo.x, .045) * perfil(z-codo.z-(a-codo.x)*.6, .009) * (y < codo.y)
        if sandalia:
            # La tira apoya sobre el empeine. La sombra se estrecha hacia la punta.
            centro = tobillo.x - .01
            tira = y + .169 - 1.36 * np.abs(a - centro)
            luz -= .24 * perfil(tira, .01) * (z < .077) * (y < -.07)
            luz -= .15 * perfil(z-.019, .008)
            luz += .12 * perfil(z-tobillo.z, .018) * (a > tobillo.x+.019)
        return luz

    def calzado(x, y, z):
        if sandalia:
            return 1.0 + .54 * perfil(z-.012, .0035) - .25 * perfil(z-.004, .003) + .42 * (z > .03)
        # Ribete de goma, costura curva de la puntera y contrafuerte del talón.
        lateral = np.abs(np.abs(x) - tobillo.x)
        luz = 1.0 - .27 * perfil(z-.032, .004) + .15 * perfil(z-.024, .004)
        pala = (z > .035) & (z < .105)
        arco = y + .164 - 8 * lateral**2
        luz += pala * (.23 * perfil(arco, .005) - .31 * perfil(arco-.009, .004))
        luz += pala * (lateral > .035) * (.16 * perfil(y+.025, .009) - .2 * perfil(y+.013, .005))
        luz -= .24 * perfil(z-.106, .009) * (y > -.064)
        # Media tejida, borde superior y sombra de contacto en el tobillo.
        luz += (z > .135) * (.06 * np.cos(22*np.arctan2(y-tobillo.y, np.abs(x)-tobillo.x)))
        return luz

    detalle = np.ones_like(mascara)
    pintar(cuerpo, detalle, piel)
    pintar(zapato, detalle, calzado)
    mascara *= detalle
