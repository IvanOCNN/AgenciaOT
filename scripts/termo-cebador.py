"""Modelo común de mesa, inspección y mano. Ejecutar con node scripts/termo-cebador.mjs."""
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent / 'propios' / 'cafe'))
from cafe_comun import circulo, redondo


# Milímetros de Blender. El agua apunta a +X, el asa a -Y y el apoyo es Z=0.
LADOS = 48
SALIDA = (32.052419, -0.190616, 356.306750)
ALTO = 357.1641
vertices, caras, tintas = [], [], []


def anillo(puntos, luces):
    inicio = len(vertices)
    vertices.extend(puntos)
    tintas.extend(luces)
    return list(range(inicio, len(vertices)))


def barrer(filas):
    """Un sólido cerrado, incluso donde entra en otra pieza."""
    inicio = len(caras)
    caras.append(filas[0][::-1])
    for a, b in zip(filas, filas[1:]):
        for i in range(len(a)):
            caras.append([a[i-1], a[i], b[i], b[i-1]])
    caras.append(filas[-1])
    # Las piezas encastran entre sí. Dentro de cada una la pared exterior
    # debe despejar la interior, especialmente bajo el surco del pico.
    tramo = caras[inicio:]
    arbol = BVHTree.FromPolygons(vertices, tramo)
    for i, j in arbol.overlap(arbol):
        assert set(tramo[i]).intersection(tramo[j]), (i, j)


def torno(perfil, x=0, lados=LADOS):
    filas = []
    for radio, z, luz in perfil:
        xy = circulo(radio, lados)
        # Luz suave en el esmalte. El shader de los sueltos la multiplica por cuatro.
        filas.append(anillo([(x + u, v, z) for u, v in xy],
                            [luz * (1 + .19 * (u - v) / radio) for u, v in xy]))
    barrer(filas)


def cuerpo():
    # Pared en una sola tira para las UV de stickersTermo. La sección intermedia
    # queda entre la apotema y los vértices del cuerpo de 24 lados que agarran.
    torno([
        (39, 0, .0024), (41.5, 1.1, .003), (43, 3.5, .004),
        (43, 24.5, .004), (42.84, 26, .0044), (42.84, 266, .0062),
        (41.3, 273.6, .0048), (38, 279, .0045), (37.6, 280.5, .0023),
        # Cuello, junta bajo la tapa y faldón de cierre con un solo bisel.
        (37.6, 286, .003), (36.8, 287, .0022), (36.8, 289, .0022),
        (39, 289.6, .003), (39.6, 291, .005), (39.6, 316, .005),
        (39.1, 319, .009), (36.5, 321.8, .010), (34.5, 322.5, .007),
        (33.5, 322.5, .004), (32.9, 321.6, .0023), (32, 321.6, .0035),
        (31, 323.5, .008), (30, 325, .004),
    ])
    # Asiento del pico y pulsador trasero.
    torno([(20.5, 321, .003), (20.5, 328, .004), (19.4, 329.5, .009),
           (18.5, 330, .004)], x=9, lados=32)
    torno([(8.5, 320, .0023), (8.5, 327, .003), (7.6, 328.3, .007),
           (6.6, 328.3, .0025), (6.6, 332, .005), (5.4, 333, .011),
           (4, 333, .007)], x=-21, lados=24)


def asa():
    # El tramo recto queda a 69 mm del eje. Se cierran los dos arranques
    # por dentro de la pared, con la misma sección oval que rodea Fabricio.
    guia = redondo([(39, 270), (69, 270), (69, 170), (41, 164)],
                   [0, 12, 10, 0], pasos=6)
    camino = [Vector((0, -d, z)) for d, z in guia]
    filas = []
    for i, p in enumerate(camino):
        t = (camino[min(i + 1, len(camino) - 1)] - camino[max(i - 1, 0)]).normalized()
        lado = t.cross(Vector((1, 0, 0)))
        escala = 1.2 if i == 0 else 1.15 if i == len(camino) - 1 else 1
        xy = circulo(4.2, 8, ancho=2)
        filas.append(anillo([p + escala * (Vector((x, 0, 0)) + y * lado) for x, y in xy],
                            [.0048 + .0024 * y / 4.2 + .0009 * x / 8.4 for x, y in xy]))
    barrer(filas)


def cebador():
    # Planta oval achatada. La boca se ensancha hacia los costados y se
    # repliega hacia el interior para formar la canaleta de vertido.
    filas = []
    x0, y0, z0 = SALIDA
    for cx, rx, ry, z, caida, surco, rojo in [
        (9, 15, 16, 328, 0, 0, .0053),
        (9, 15, 16, 331, 0, 0, .007),
        (9.5, 14, 15.5, 333, 0, 0, .009),
        (10, 13, 14.5, 337, 0, 0, .0065),
        (12, 13, 13.5, 345, 5, 0, .006),
        (14, 15.5, 14.5, 350, 8, 0, .0053),
        (14, 17, 16.5, 353, 9, 0, .008),
        (14, x0 - 14, 17, ALTO, 10, ALTO - z0, .0105),
        (14, 16, 15.5, ALTO, 10, 2.2, .0105),
        (15, 12.8, 9, 356.5, 10, 4, .008),
        (14.5, 11.6, 8, 354.5, 10, 5, .0052),
        (14, 11, 7.8, 353, 10, 5, 0),
        (12, 8.5, 6, 340, 1, 0, 0),
        (11, 8, 5, 335, 0, 0, 0),
    ]:
        puntos, luces = [], []
        for u, v in circulo(1, 32):
            # Frente ancho y labio rebajado en el eje del agua.
            x = math.copysign(abs(u) ** .72, u)
            y = math.copysign(abs(v) ** .78, v)
            canal = max(0, 1 - abs(y) * 1.8) ** 2 if x > 0 else 0
            h = z - caida * max(0, .68 - x) / 1.68 - surco * canal
            puntos.append((cx + rx * x, y0 + ry * y, h))
            # Signo negativo para el rojo que distingue stickersTermo.
            luces.append(-rojo * (1 + .19 * y) if rojo else .0022)
        filas.append(anillo(puntos, luces))
    barrer(filas)


bpy.ops.wm.read_factory_settings(use_empty=True)
cuerpo()
asa()
cebador()
me = bpy.data.meshes.new('termo')
me.from_pydata([Vector(p) / 1000 for p in vertices], [], caras)
me.update()
assert not me.validate()
bm = bmesh.new()
bm.from_mesh(me)
assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
assert all(f.calc_area() > 1e-10 for f in bm.faces)
assert bm.calc_volume(signed=True) > 0
bm.free()

obj = bpy.data.objects.new('termo_compartido', me)
bpy.context.collection.objects.link(obj)
for nombre in ('suelto', 'termo_acero'):
    mat = bpy.data.materials.new(nombre)
    mat.use_backface_culling = True
    me.materials.append(mat)
color = me.color_attributes.new(name='Luz', type='FLOAT_COLOR', domain='CORNER')
me.color_attributes.active_color = color
for cara in me.polygons:
    cara.use_smooth = len(cara.vertices) == 4
    z = cara.center.z * 1000
    # El pie y el anillo usan el segundo material de pintarHerrajes.
    herraje = z < 25 or 280.5 < z < 286
    cara.material_index = int(herraje)
    for k in cara.loop_indices:
        i = me.loops[k].vertex_index
        l = tintas[i]
        rgb = (1, 1, 1) if herraje else (-l, .0001, .0001) if l < 0 else (l, l, l)
        color.data[k].color = (*rgb, 1)

# Separar los extremos de las UV de la pared y las dos vueltas que la
# delimitan. No puede interpolarse la impresión sobre el hombro ni el pie.
for e in me.edges:
    a, b = (me.vertices[i].co * 1000 for i in e.vertices)
    if (abs(a.z - b.z) < .01 and round(a.z) in (26, 266)) or (
            abs(a.z - b.z) > 230 and abs(a.x) < .01 and a.y < 0):
        e.use_edge_sharp = True

salida = Path(__file__).resolve().parents[1] / 'blender/salida/ter16'
salida.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(salida / 'termo.glb'), export_format='GLB',
                          export_vertex_color='ACTIVE', export_animations=False)
