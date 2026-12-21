"""Peluche de Ken Kaneki del estante. Desde la raíz del proyecto:

    node scripts/peluche-kaneki.mjs
    blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/peluche-kaneki.py -- --fotos
    node scripts/propios/cafe/empacar-objeto.mjs blender/salida/kaneki/estante-kaneki.glb public/models/objetos/estante-kaneki.glb

Las medidas del patrón están en mm. El crudo conserva el atlas en PNG para
que Blender lo pueda usar al preparar la versión pequeña de la biblioteca.
"""
import json
import sys
from math import acos, cos, pi, radians, sin, sqrt
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

RAIZ = Path(__file__).resolve().parents[1]
TEMP = RAIZ / 'blender/salida/kaneki'
ID = 'estante-kaneki'
NOMBRE = 'estante_kaneki'
PUNTOS, CARAS, COORDS = [], [], []

# Cuatro píxeles de guarda entre las costuras para los mipmaps.
TELAS = {
    'pelo': (6, 277, 102, 410), 'nuca': (113, 277, 179, 410),
    'traje': (190, 278, 374, 410), 'manga': (384, 278, 508, 410),
    'pantalon': (5, 421, 123, 507), 'bota': (133, 421, 219, 507),
    'piel': (229, 421, 307, 507), 'tira': (317, 420, 459, 456),
    'cuello': (317, 465, 459, 507), 'metal': (471, 423, 505, 441),
    'negro': (471, 455, 505, 473), 'oreja': (471, 487, 505, 505),
}


def uv(tela, u, v):
    x, y, x2, y2 = TELAS[tela]
    return x + u*(x2-x), y + v*(y2-y)


def cara(indices, coordenadas):
    CARAS.append(indices)
    COORDS.extend((x / 512, 1 - y / 512) for x, y in coordenadas)


def coser(n, filas, patron, tela, mapa=None):
    """Tubo de paños cerrados. Se comparte el vértice en el cierre pero no el UV."""
    def punto(i, fila):
        return inicio + n*fila + i % n

    def coord(i, fila):
        u, v = i / n, filas[fila]
        if mapa:
            return mapa(PUNTOS[punto(i, fila)], u, v)
        return uv(tela, u, v)

    inicio = len(PUNTOS)
    for k in range(len(filas)):
        for i in range(n):
            PUNTOS.append(Vector(patron(2*pi*i/n, k)))
        if k:
            for i in range(n):
                pares = [(i, k-1), (i+1, k-1), (i+1, k), (i, k)]
                cara([punto(j, l) for j, l in pares], [coord(j, l) for j, l in pares])
    for k in (0, len(filas)-1):
        centro = len(PUNTOS)
        PUNTOS.append(sum((PUNTOS[punto(i, k)] for i in range(n)), Vector()) / n)
        coord_centro = mapa(PUNTOS[centro], .5, filas[k]) if mapa else uv(tela, .5, filas[k])
        for i in range(n):
            a, b = coord(i, k), coord(i+1, k)
            cara([punto(i, k), punto(i+1, k), centro], [a, b, coord_centro])


def ovoide(centro, radios, tela, n=14, m=9, giro=0):
    def forma(a, k):
        t = pi * (k+1) / m
        x, y = radios[0]*sin(t)*sin(a), radios[1]*sin(t)*cos(a)
        return (centro[0]+x*cos(giro)-y*sin(giro), centro[1]+y*cos(giro)+x*sin(giro),
                centro[2]+radios[2]*cos(t))
    coser(n, [(k+1)/m for k in range(m-1)], forma, tela)


def radios_cara(z):
    # Mejillas rellenas y la costura del mentón casi plana.
    h = (z-240) / 97
    r = max(.0001, 1 - abs(h)**2.26)**(1/2.26)
    return 96*r*(1-.032*h), 87*r, 2 + 4*h


def frente(x, z):
    rx, ry, y = radios_cara(z)
    return y - ry*sqrt(max(0, 1-(x/rx)**2))


def bordado(p, u, v):
    return 256+2.56*p.x, min(267, max(5, (256-p.z)*272/120))


def cabeza():
    alturas = [144, 146, 150, 155, 161, 168, 176, 185, 195, 205, 215, 225,
               235, 245, 255, 265, 284, 302, 322, 335]

    def forma(a, k):
        z = alturas[k]
        rx, ry, y = radios_cara(z)
        return rx*sin(a), y+ry*cos(a), z

    def paño(p, u, v):
        # El dorso de la cabeza no vuelve a estampar la cara.
        if u <= .225 or u >= .775:
            return (7 if u >= .775 else 505), bordado(p, u, v)[1]
        return bordado(p, u, v)

    coser(40, alturas, forma, None, paño)
    for s in (-1, 1):
        # La tela se levanta un par de milímetros en el bordado del ojo.
        radios = [.12, .31, .48, .64, .79, .93, 1, 1.025]
        realce = [2.6, 2.5, 2.4, 2.2, 1.95, 1.6, .98, -2.3]

        def ojo(a, k):
            x = s*(40 + 18.9*cos(a)*radios[k])
            z = 207 + 18.6*sin(a)*radios[k]
            return x, frente(x, z)-realce[k], z

        coser(28, radios, ojo, None, bordado)
        ovoide((s*91, -11, 208), (13, 12, 21), 'piel', giro=s*.5)
        ovoide((s*95, -19, 209), (6.1, 4.8, 12.8), 'oreja', n=12, m=7, giro=s*.6)


def cupula(a, t, extra=0):
    return Vector(((105+extra)*sin(t)*sin(a), 6-(97+extra)*sin(t)*cos(a),
                   251+(105+extra)*cos(t)))


def gorro():
    # El remate se esconde bajo los picos de la nuca y del flequillo.
    def forma(a, k):
        d = min(a, 2*pi-a)
        z = 266 - 12*min(1, d/.78)**2 - 88*min(1, max(0, (d-.72)/1.38))
        t = acos((z-251)/105)
        if k == 12:
            return cupula(a, t+.04, -4)
        if k == 13:
            return cupula(a, t+.08, -19)
        return cupula(a, t*(k+1)/12, .8*sin(a*6)*sin(pi*k/13))

    coser(32, [k/13 for k in range(14)], forma, 'nuca',
          lambda p, u, v: uv('nuca', (u*4) % 2 if (u*4) % 2 < 1 else 2-(u*4) % 2, v))


def mechon(origen, destino, alto, ancho, inicio, relieve, vuelo=0, curva=0):
    """Gajo de fieltro cortado al sesgo. La raíz entra en el casquete.
    El último tramo se despega de la cabeza y termina en un filo redondeado."""
    fin = acos((alto-251)/105)
    largo = [.0, .2, .42, .62, .78, .93, 1]
    anchos = [.55, .9, 1, .96, .78, .32, .045]
    lomo = [-4, .31, .83, 1, 1, .78, .62]
    # Perfil transversal ancho de cinta, con cantos curvos y envés chato.
    perfil = [(-1, .24), (-.87, .67), (-.46, .93), (0, 1), (.46, .93),
              (.87, .67), (1, .24), (.86, -.22), (0, -.32), (-.86, -.22)]

    def forma(a, k):
        x, b = perfil[round(a*len(perfil)/(2*pi))]
        u = largo[k]
        eje = origen + (destino-origen)*u + curva*sin(u*pi)
        t = inicio+(fin-inicio)*u
        angulo = radians(eje + x*ancho*anchos[k])
        grosor = min(7 if abs(destino) <= 62 else 10, 2+10*anchos[k])
        r = (lomo[k] if k == 0 else lomo[k]*relieve) - (1-b)*grosor
        p = cupula(angulo, t, r)
        p += Vector((sin(angulo), -cos(angulo), 0))*vuelo*u**3
        return p

    def color(p, u, v):
        x = perfil[round(u*len(perfil)) % len(perfil)][0]
        return uv('pelo', .5+x*.48 if u <= .6 else .05, v)

    coser(len(perfil), largo, forma, 'pelo', color)


def pelo():
    gorro()
    for i, (a, b, z, ancho) in enumerate([
            (-43, -62, 194, 13), (-31, -51, 214, 13), (-19, -42, 226, 15),
            (-21, -33, 236, 11), (-16, -26, 229, 9), (-7, -18, 244, 11),
            (5, -7, 232, 14), (18, 4, 241, 13), (23, 14, 238, 10),
            (27, 23, 257, 10), (38, 31, 246, 10), (44, 42, 238, 11),
            (51, 47, 210, 12), (55, 61, 218, 15)]):
        mechon(a, b, z, ancho, .27+.08*(i % 3), 5+3.8*(i % 2), 1.2, -4)
    for s in (-1, 1):
        for i, (a, z) in enumerate([(78, 199), (92, 174), (109, 164), (127, 154),
                                     (143, 159), (162, 152), (177, 156)]):
            if s == -1 and a == 177:
                continue
            mechon(s*(a-7), s*a, z+i%2*2*s, 17, .67, 6.5, 13+i%2*6, 3*s)
        for i, (a, z) in enumerate([(72, 226), (91, 212), (114, 196), (141, 188), (167, 190)]):
            mechon(s*(a-17), s*a, z+6*s, 19, .37, 11-i%2*2, 18, -5*s)
        mechon(36*s, 94*s, 278-13*s, 24, .12, 11, 21, -2*s)
        mechon(88*s, 125*s, 252+7*s, 27, .21, 13, 18, 2*s)
        mechon(135*s, 159*s, 225+8*s, 23, .26, 15, 18, -4*s)
    mechon(178, 189, 214, 22, .17, 17, 17, -6)


def torso():
    def levantar(tela, aros, largo=1):
        def forma(a, k):
            z, rx, ry = aros[k]
            return rx*sin(a), ry*cos(a), z
        coser(20, [largo*(aros[0][0]-z)/(aros[0][0]-aros[-1][0]) for z, _, _ in aros],
              forma, tela)

    levantar('pantalon', [(68, 46, 35), (52, 56, 43), (33, 61, 46), (18, 57, 44),
                          (6, 48, 35), (0, 33, 26)], .71)
    levantar('traje', [(148, 38, 32), (140, 58, 40), (124, 71, 44), (110, 66, 46),
                       (92, 59, 44), (71, 55, 42), (59, 57, 44), (52, 49, 40)])
    levantar('cuello', [(71, 55, 41), (69, 58, 44), (58, 59, 45), (55, 56, 42)])
    levantar('cuello', [(160, 40, 34), (155, 52, 40), (149, 54, 43),
                        (131, 52, 42), (124, 47, 40)])
    for s in (-1, 1):
        # Las cintas ceden sobre el pecho, asoman en los dos costados.
        def tira(a, k):
            t = k/12
            ang = 2.88*t-1.44
            ajuste = 13*max(0, 1-4*t)**2
            return (s*(64-ajuste+4*cos(a))*sin(ang),
                    -(47 + 3*cos(a) + (2 if s > 0 else 0))*cos(ang),
                    104 + 22*sin(ang) + 8.2*sin(a))
        coser(8, [k/12 for k in range(13)], tira, 'tira',
              lambda p, u, v: uv('tira', v, .5+.48*sin(u*2*pi)))

        # Ojal con arandela y broche del cuello.
        for y, r, tela in [(-39.4, 7, 'negro'), (-41.8, 5.5, 'metal'), (-43.2, 3.5, 'negro')]:
            ovoide((s*19, y, 132), (r, 2.6, r), tela, n=10, m=5)
    def cordon(a, k):
        u = k/10 - .5
        return 38*u, -45.2 + 12*u*u + 1.15*cos(a), 126 + 22*u*u + 1.15*sin(a)
    coser(6, [i/10 for i in range(11)], cordon, 'tira')

    def presilla(a, k):
        return 4.3*cos(a), -43.4-5.5*k/5+4.2*sin(a), 126-5.2*k
    coser(8, [i/5 for i in range(6)], presilla, 'negro')
    for i in range(5):
        ovoide((0, -47.8-.9*i, 121-4*i), (1.6, 2.2, 1.3), 'metal', n=7, m=4)


def brazos(s):
    aros = [(43, 25, 120), (56, 29, 118), (72, 26, 116), (78, 23, 114),
            (80, 19, 114), (96, 18, 111), (99, 17, 110), (100, 18, 110),
            (113, 17.5, 107), (115, 15, 107)]

    def manga(a, k):
        x, r, z = aros[k]
        return s*(x+2*sin(a)), 1+r*cos(a), z+r*sin(a)
    coser(14, [0, .11, .31, .41, .46, .61, .65, .68, .95, 1], manga, 'manga')
    def mano(a, k):
        x, radio = [(109, 13), (114, 15), (125, 16), (133, 15.5),
                    (138, 13), (141, 9), (142, 4)][k]
        return s*(x+1.6*sin(a)), radio*cos(a), 106-.11*(x-114)+radio*sin(a)
    coser(16, [.1, .24, .39, .5, .58, .67, .73], mano, 'piel')


def piernas(s):
    def vestir(patron, tela):
        def forma(a, k):
            d, z, rx, rz = patron[k]
            r = cos(a)*rx
            return (s*(29+.62*d+.7846*r), -7-.7846*d+.62*r, z+rz*sin(a))
        coser(16, [k/(len(patron)-1) for k in range(len(patron))], forma, tela)

    vestir([(0, 32, 25, 26), (22, 32, 30, 29), (49, 31, 30, 31),
            (65, 30, 28, 30), (70, 29, 28, 29), (76, 28, 29, 28),
            (84, 28, 28, 28), (86, 28, 26, 26)], 'pantalon')
    vestir([(78, 27, 22, 24), (88, 26, 26, 26), (97, 26, 27, 26),
            (106, 26, 28, 26), (115, 25, 26, 25), (124, 24, 21, 21),
            (129, 23, 14, 13), (131, 23, 7, 6)], 'bota')


def peluche():
    cabeza()
    pelo()
    torso()
    for s in (-1, 1):
        brazos(s)
        piernas(s)
    minimo = Vector(min(p[i] for p in PUNTOS) for i in range(3))
    maximo = Vector(max(p[i] for p in PUNTOS) for i in range(3))
    origen = (maximo + minimo)*.5
    origen.z = minimo.z
    escala = .36 / (maximo.z - minimo.z)
    m = bpy.data.meshes.new(NOMBRE)
    m.from_pydata([(p-origen)*escala for p in PUNTOS], [], CARAS)
    capa = m.uv_layers.new()
    capa.data.foreach_set('uv', [x for par in COORDS for x in par])
    bm = bmesh.new()
    bm.from_mesh(m)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method='BEAUTY')
    assert all(e.is_manifold for e in bm.edges)
    bm.to_mesh(m)
    bm.free()
    for f in m.polygons:
        f.use_smooth = True
    m.update()
    o = bpy.data.objects.new(NOMBRE, m)
    bpy.context.collection.objects.link(o)
    material = bpy.data.materials.new('Fieltro y bordado')
    material.use_backface_culling = True
    arbol = material.node_tree
    shader = arbol.nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = 0
    shader.inputs['Roughness'].default_value = .94
    color = arbol.nodes.new('ShaderNodeTexImage')
    color.image = bpy.data.images.load(str(TEMP / 'bordado.png'))
    arbol.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    m.materials.append(material)
    bpy.context.view_layer.update()
    return o


def exportar(o):
    x, y, z = o.dimensions
    datos = dict(id=ID, caja=[round(d, 4) for d in (x, z, y)],
                 triangulos=len(o.data.polygons), textura=512)
    print(datos, flush=True)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(TEMP / (ID+'.glb')), export_format='GLB',
                              use_selection=True, export_yup=True, export_texcoords=True,
                              export_normals=True, export_materials='EXPORT', export_animations=False)
    (RAIZ / 'public/models/objetos' / (ID+'.json')).write_text(
        json.dumps(datos, indent=1)+'\n', encoding='utf-8')


def fotos():
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
    escena.cycles.samples = 5
    escena.cycles.use_denoising = True
    escena.render.resolution_x = 704
    escena.render.resolution_y = 736
    escena.render.resolution_percentage = 100
    escena.view_settings.view_transform = 'Khronos PBR Neutral'
    escena.world = bpy.data.worlds.new('Ambiente')
    escena.world.color = (.24, .26, .32)
    mundo = escena.world.node_tree
    fondo = mundo.nodes.get('Background')
    rayos = mundo.nodes.new('ShaderNodeLightPath')
    mezcla = mundo.nodes.new('ShaderNodeMixRGB')
    mezcla.inputs[1].default_value = (.27, .29, .35, 1)
    mezcla.inputs[2].default_value = (.025, .022, .045, 1)
    mundo.links.new(rayos.outputs['Is Camera Ray'], mezcla.inputs[0])
    mundo.links.new(mezcla.outputs[0], fondo.inputs[0])
    centro = Vector((0, 0, .18))
    bpy.ops.object.camera_add()
    cam = escena.camera = bpy.context.object
    cam.data.lens = 78
    cam.data.clip_start = .01

    def apuntar(obj, lugar):
        obj.location = centro + Vector(lugar)
        obj.rotation_euler = (-Vector(lugar)).to_track_quat('-Z', 'Y').to_euler()

    for lugar, color, fuerza in [((-.48, -.52, .36), (1, .9, .82), 7.2),
                                 ((.6, -.36, -.04), (.56, .65, 1), 1.5),
                                 ((.56, .56, .2), (1, 1, 1), 5.4)]:
        bpy.ops.object.light_add(type='AREA')
        luz = bpy.context.object
        apuntar(luz, lugar)
        luz.data.energy = fuerza
        luz.data.color = color
        luz.data.size = .49
    for nombre, angulo, alto in [('frente', 0, .14), ('tres-cuartos', 42, .21),
                                 ('dorso', 158, .19), ('perfil', -85, .06)]:
        a = radians(angulo)
        apuntar(cam, (1.02*sin(a), -1.02*cos(a), alto))
        escena.render.filepath = str(TEMP / (nombre+'.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    exportar(peluche())
    if '--fotos' in sys.argv:
        fotos()
