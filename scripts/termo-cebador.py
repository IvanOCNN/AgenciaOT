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
# Centro del chorro en los dos clips. Construir el tubo desde la boca
# hacia la rótula permite cambiar la inclinación sin mover el agua.
SALIDA = Vector((32.052419, -0.190616, 356.306750))
INCLINACION = math.radians(39)
EJE = Vector((math.cos(INCLINACION), 0, math.sin(INCLINACION)))
CENTRO = SALIDA - 31.9 * EJE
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
    # debe despejar la interior, especialmente dentro del tubo del pico.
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
        # Junta, faldón y dos escalones que reciben el tapón a rosca.
        (37.6, 286, .003), (36.8, 287, .0022), (36.8, 289, .0022),
        (39, 289.6, .003), (39.6, 291, .005), (39.6, 306, .004),
        (39.3, 307.3, .007), (38.3, 308, .008), (37, 308, .003),
        (36.6, 309, .003), (37, 310, .007), (37, 312, .004),
        (36, 313, .008), (34.8, 313, .004), (34.8, 314.4, .0023),
        (35.2, 315, .005), (35.2, 316.7, .004), (34.5, 317.3, .008),
        (32, 317.3, .0023),
    ])


def tapon():
    # Estrías verticales con el valle en sombra y una arista iluminada.
    filas = []
    for z, escala, luz in [(316.5, .948, .55), (318.5, 1, .82),
                           (327.2, 1, 1), (328.1, .967, 1.15)]:
        puntos, luces = [], []
        for i, (x, y) in enumerate(circulo(1, 3 * LADOS)):
            radio, tono = [(32, .0023), (33.1, .0075), (33.1, .0041)][i % 3]
            puntos.append((escala * radio * x, escala * radio * y, z))
            luces.append(luz * tono * (1 + .25 * (x - y)))
        filas.append(anillo(puntos, luces))
    barrer(filas)
    # Borde liso, redondeado por fuera y ahuecado por dentro.
    torno([(31.2, 327.5, .003), (32.3, 328.6, .004), (32.3, 337.9, .0048),
           (32, 338.8, .008), (31.4, 339.2, .011), (29.6, 339.2, .008),
           (29.1, 338.6, .004), (29.1, 333.6, .0024),
           (28.2, 332.2, .0023), (25, 331.8, .003)])
    torno([(13.4, 331, .0023), (13.4, 332.8, .004), (12.8, 333.6, .007),
           (11.8, 333.6, .003)], x=CENTRO.x, lados=32)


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
    # Un solo perfil para la rótula, el caño, el canto de la boca y el
    # conducto interior. Las secciones son circulares en el plano del corte.
    filas = []
    lateral = Vector((0, 1, 0))
    arriba = EJE.cross(lateral)
    for distancia, radio, rojo in [
        (-11.4, 2.2, .002), (-10, 6.1, .003), (-7, 9.3, .0042),
        (-3.6, 11.1, .0065), (0, 11.65, .008), (4, 10.95, .007),
        (7, 9.3, .0053), (9.3, 7.1, .0049), (10.6, 5.8, .0056),
        (12.2, 5.35, .0065), (28.8, 5.15, .0062),
        (30.8, 5.28, .0078), (31.6, 5.15, .0092),
        (31.9, 4.85, .010), (31.9, 3.8, .0073),
        (31.55, 3.5, .0032), (30.3, 3.5, .0016),
        (28, 3.5, 0), (14, 3.5, 0),
    ]:
        puntos, luces = [], []
        for u, v in circulo(1, 24):
            puntos.append(CENTRO + distancia * EJE + radio * (u * lateral + v * arriba))
            # Reflejo angosto del plástico pulido y sombra dentro del caño.
            luz = .88 + .32 * v + .6 * max(0, .6 * u + .8 * v) ** 16
            luces.append(-rojo * luz if rojo else .0022)
        filas.append(anillo(puntos, luces))
    barrer(filas)


bpy.ops.wm.read_factory_settings(use_empty=True)
cuerpo()
tapon()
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
