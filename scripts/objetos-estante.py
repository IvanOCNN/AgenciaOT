"""
Los objetos de la biblioteca de *pool*, sueltos, para mirarlos de cerca en la
inspección: cada uno sale del mismo constructor que usa `biblioteca()` en
`armar-cuarto.py`, con el mismo nombre —el rubik saca su patrón de
`len(nombre)`—, y con UNA textura de color de 512² pintada encima: el color de
cada material, la oclusión y una luz suave de arriba para que se lea el volumen.

    blender --background --factory-startup --python scripts/objetos-estante.py -- [--solo pato,rubik] [--lado 512]
    node scripts/propios/cafe/empacar-objeto.mjs blender/salida/objetos/estante-<id>-crudo.glb public/models/objetos/estante-<id>.glb

Como la espresso: metros, la base en y 0, centrado en x y z y el frente —el +Y
del constructor, lo que mira al cuarto— hacia +Z del glTF. El metal va a 0: un
metálico se hornea negro. Deja también `estante-<id>.json` con la caja y los
triángulos.

Los de `GRANDES` —el mate de Equipo, la cafetera de goteo y la taza de latte—
van igual pero a 1024², con su id de nombre (`--solo taza-latte`), y su `.json`
dice además dónde van en el estudio: `posicion` en three ((x, z, -y) de
Blender) y `rotacionY`. Ese lugar se lee de `blender/salida/cuarto/cuarto.blend`.
"""

import argparse
import json
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, 'scripts'))
sys.path.append(os.path.join(RAIZ, 'scripts', 'propios', 'cafe'))

import mobiliario  # noqa: E402
import taller as T  # noqa: E402
import utileria  # noqa: E402
from propios.cafe import filtro, mate as mate_termo, taza_latte  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'objetos')
CUARTO = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'cuarto.blend')
PUBLICO = os.path.join(RAIZ, 'public', 'models', 'objetos')


def _mats():
    return {'cromo': T.mat('cromo', (0.55, 0.56, 0.58), 0.3)}


#: id: cómo se arma, con el nombre de `biblioteca()`.
OBJETOS = {
    'tocadiscos': lambda col: utileria.tocadiscos('tocadiscos', (0, 0, 0), 0, None, col),
    'pato': lambda col: utileria.pato('pato', (0, 0, 0), 0, None, col, escala=1.5),
    'consola': lambda col: utileria.consola_portatil('consola', (0, 0, 0), 0, None, col),
    'camara': lambda col: mobiliario.camara('camara', (0, 0, 0), 0, None, _mats()),
    'suzanne': lambda col: utileria.busto_suzanne('suzanne', (0, 0, 0), 0, None, col),
    'rubik': lambda col: utileria.cubo_rubik('rubik', (0, 0, 0), 0, None, col),
}


def _yerba(objs):
    """La yerba de cerca: subdividida, con relieve de hojitas y palos, y su color moteado."""
    for o in [o for o in objs if o.name.endswith('_yerba')]:
        sub = o.modifiers.new('sub', 'SUBSURF')
        sub.subdivision_type, sub.levels, sub.render_levels = 'SIMPLE', 3, 3
        tex = bpy.data.textures.new('yerba_grano', 'VORONOI')
        tex.noise_scale = 0.0016
        relieve = o.modifiers.new('relieve', 'DISPLACE')
        relieve.texture, relieve.texture_coords, relieve.strength, relieve.mid_level = tex, 'LOCAL', 0.0012, 0.5
        m = T.mat('yerba_de_cerca', (0.13, 0.17, 0.05), 0.9)
        t, n = m.node_tree, m.node_tree.nodes
        coord = n.new('ShaderNodeTexCoord')
        celdas = n.new('ShaderNodeTexVoronoi')
        celdas.inputs['Scale'].default_value = 520.0
        rampa = n.new('ShaderNodeValToRGB')
        e = rampa.color_ramp.elements
        e[0].position, e[0].color = 0.0, (0.055, 0.075, 0.022, 1)
        e[1].position, e[1].color = 0.55, (0.16, 0.20, 0.06, 1)
        palo = e.new(0.82)
        palo.color = (0.20, 0.23, 0.08, 1)
        claro = e.new(0.93)
        claro.color = (0.42, 0.38, 0.17, 1)
        t.links.new(coord.outputs['Object'], celdas.inputs['Vector'])
        t.links.new(celdas.outputs['Color'], rampa.inputs['Fac'])
        t.links.new(rampa.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
        o.data.materials.clear()
        o.data.materials.append(m)


#: Los que van a 1024: cómo se arman, qué piezas quedan, un retoque para verlos de cerca y
#: de qué pieza del estudio (`cuarto.blend`) sale su lugar. Los del café salen de
#: `asentar` sin giro, así que la matriz de esa pieza en el estudio es la de su lugar.
GRANDES = {
    'mate-equipo': dict(arma=lambda col: mate_termo.construir('mate_2'), deja=lambda n: '_termo' not in n, retoque=_yerba,
                        lugar='mate_2_mate'),
    # La cafetera es la única con el frente a su -Y: no lleva la media vuelta.
    'cafetera-filtro': dict(arma=lambda col: filtro.construir('cafetera'), lugar='cafetera_cuerpo', vuelta=0.0),
    # Va donde está la taza suelta de la barra, que es otra: la roja de `taza.py`.
    'taza-latte': dict(arma=lambda col: taza_latte.construir('taza_latte'), lugar='taza_barra_cuerpo'),
}


def lugares_del_estudio(nombres):
    """La matriz de cada pieza en el estudio armado. Se lee una vez: después cada objeto arranca de cero."""
    with bpy.data.libraries.load(CUARTO, link=False) as (desde, hacia):
        hacia.objects = [n for n in nombres if n in desde.objects]

    # Fuera de una escena la matriz del mundo no se calcula: se arma con la cadena de padres.
    def mundo(o):
        return mundo(o.parent) @ o.matrix_parent_inverse @ o.matrix_basis if o.parent else o.matrix_basis.copy()
    return {o.name: mundo(o) for o in hacia.objects if o}


def en_el_estudio(matriz, origen, vuelta=math.pi):
    """Dónde va el origen del .glb en three ((x, z, -y) de Blender) y su giro sobre la vertical,
    con la `vuelta` que se le dio al constructor para que su frente quede a +Z."""
    p = matriz @ Vector(origen)
    giro = (matriz.to_euler().z + vuelta) % (2 * math.pi)
    return {'posicion': [round(p.x, 4), round(p.z, 4), round(-p.y, 4)], 'rotacionY': round(giro, 4)}


def juntar(nombre, raiz, vuelta=math.pi):
    """La raíz y todo lo que cuelga de ella (o una lista de piezas) en una sola malla, con sus
    modificadores aplicados, girada para que el frente quede a -Y (el +Z del glTF), centrada y
    apoyada en z 0. Devuelve también la caja y dónde quedó el origen en los ejes de antes."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    todas = list(raiz) if isinstance(raiz, (list, tuple)) else [raiz, *raiz.children_recursive]
    partes = [o for o in todas if o.type in ('MESH', 'META', 'CURVE', 'FONT')]
    bm, mats = bmesh.new(), []
    for o in partes:
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        if not len(me.polygons):
            bpy.data.meshes.remove(me)
            continue
        me.transform(o.matrix_world)
        indice = []
        for m in me.materials:
            if m not in mats:
                mats.append(m)
            indice.append(mats.index(m))
        antes = len(bm.faces)
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[antes:]:
            f.material_index = indice[f.material_index] if indice else 0
        bpy.data.meshes.remove(me)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(vuelta, 3, 'Z'))
    co = np.array([v.co[:] for v in bm.verts])
    lo, hi = co.min(axis=0), co.max(axis=0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    if nombre in ('estante_pato', 'estante_consola', 'estante_camara'):
        # Conservar planos el frente de la portátil y los cantos de los mandos.
        me.set_sharp_from_angle(angle=math.radians(48))
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    for q in todas:
        if q.name in bpy.data.objects:
            bpy.data.objects.remove(q)
    # El medio de la base, de vuelta en los ejes del constructor.
    medio = Matrix.Rotation(-vuelta, 3, 'Z') @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0.0))
    origen = (medio.x, medio.y, float(lo[2]))
    return o, hi - lo, origen


def desplegar(o, lado):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # Un UV nuevo y solo: el que traen las primitivas se pisa entre piezas. Queda `arte`, el de
    # una imagen que lee un material (la rosetta de la taza).
    for uv in [u for u in o.data.uv_layers if u.name != 'arte']:
        o.data.uv_layers.remove(uv)
    uv = o.data.uv_layers.new(name='textura')
    o.data.uv_layers.active, uv.active_render = uv, True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=4 / lado)
    bpy.ops.object.mode_set(mode='OBJECT')


def hornear(o, lado):
    """Tres pases, cada uno (lado, lado, 3) con la fila 0 abajo: color, oclusión y normal."""
    esc = bpy.context.scene
    esc.render.engine, esc.cycles.device = 'CYCLES', 'CPU'
    esc.cycles.use_denoising = False
    esc.render.bake.margin, esc.render.bake.use_selected_to_active = 8, False
    if not esc.world:
        esc.world = bpy.data.worlds.new('mundo')
    esc.world.light_settings.distance = 0.08
    # El estante: sin él, el objeto no se oscurece donde apoya.
    T.malla('estante_del_horno', [(-2, -2, -0.0005), (2, -2, -0.0005), (2, 2, -0.0005), (-2, 2, -0.0005)], [(0, 1, 2, 3)],
            T.mat('estante_del_horno', (0.5, 0.5, 0.5)), col=esc.collection, liso=False)
    for m in o.data.materials:
        b = m.node_tree.nodes.get('Principled BSDF')
        if b:
            b.inputs['Metallic'].default_value = 0.0
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    pases = {}
    for nombre, tipo, muestras in (('color', 'DIFFUSE', 4), ('ao', 'AO', 128), ('normal', 'NORMAL', 4)):
        destino = bpy.data.images.new(f'pase_{nombre}', lado, lado, alpha=True, float_buffer=True)
        destino.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials:
            t = m.node_tree
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = destino
            t.nodes.active = n
        esc.cycles.samples = muestras
        opciones = {'type': tipo}
        if tipo == 'DIFFUSE':
            opciones['pass_filter'] = {'COLOR'}
        if tipo == 'NORMAL':
            opciones['normal_space'] = 'OBJECT'
        bpy.ops.object.bake(**opciones)
        px = np.empty(lado * lado * 4, np.float32)
        destino.pixels.foreach_get(px)
        pases[nombre] = px.reshape(lado, lado, 4)[..., :3].copy()
        for m in o.data.materials:
            t = m.node_tree
            for n in [n for n in t.nodes if n.type == 'TEX_IMAGE' and n.image == destino]:
                t.nodes.remove(n)
        bpy.data.images.remove(destino)
    return pases


def pintar(p):
    """Color por la oclusión y una luz suave de arriba y de adelante (el -Y de Blender)."""
    n = p['normal'] * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    luz = np.array((-0.3, -0.55, 0.78), np.float32)
    forma = 1 + 0.14 * (n @ (luz / np.linalg.norm(luz)))
    ao = np.clip(p['ao'][..., 0], 0, 1)
    return np.clip(p['color'] * ((0.22 + 0.78 * np.power(ao, 1.4)) * forma)[..., None], 0, 1)


def a_srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)


def exportar(o, id_, lineal):
    lado = lineal.shape[0]
    ruta_png = os.path.join(SALIDA, f'{id_}.png')
    px = np.ones((lado, lado, 4), np.float32)
    px[..., :3] = a_srgb(lineal)
    img = bpy.data.images.new(f'estante_{id_}', lado, lado, alpha=False)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = ruta_png, 'PNG'
    img.save()
    me = o.data
    for uv in [u for u in me.uv_layers if u.name != 'textura']:
        me.uv_layers.remove(uv)
    m = bpy.data.materials.new(f'estante_{id_}')
    b = m.node_tree.nodes['Principled BSDF']
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = img
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = 0.0, 0.55
    me.materials.clear()
    me.materials.append(m)
    for q in list(bpy.data.objects):
        q.select_set(q == o)
    bpy.context.view_layer.objects.active = o
    ruta = os.path.join(SALIDA, f'{id_}-crudo.glb')
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_image_format='AUTO', export_attributes=False, export_extras=False, export_cameras=False,
                              export_lights=False, export_animations=False)
    return ruta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo', default=','.join(OBJETOS))  # también los de GRANDES, por su id
    ap.add_argument('--lado', type=int, default=512)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    os.makedirs(SALIDA, exist_ok=True)
    os.makedirs(PUBLICO, exist_ok=True)
    pedidos = args.solo.split(',')
    anclas = [GRANDES[i]['lugar'] for i in pedidos if i in GRANDES]
    lugares = lugares_del_estudio(anclas) if anclas else {}
    for id_ in pedidos:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        T.IMAGENES.clear()
        col = bpy.context.scene.collection
        grande = GRANDES.get(id_)
        if grande:
            piezas = grande['arma'](col)
            deja = grande.get('deja')
            if deja:
                sobran = [q for q in piezas if not deja(q.name)]
                piezas = [q for q in piezas if deja(q.name)]
                for q in sobran:
                    bpy.data.objects.remove(q)
            if grande.get('retoque'):
                grande['retoque'](piezas)
            raiz, salida, lado, vuelta = piezas, id_, 1024, grande.get('vuelta', math.pi)
        else:
            raiz, salida, lado, vuelta = OBJETOS[id_](col), f'estante-{id_}', args.lado, math.pi
        o, caja, origen = juntar(salida.replace('-', '_'), raiz, vuelta)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        desplegar(o, lado)
        exportar(o, salida, pintar(hornear(o, lado)))
        # La caja en los ejes del glTF: ancho (x), alto (y) y profundidad (z).
        datos = {'id': salida, 'caja': [round(float(caja[0]), 4), round(float(caja[2]), 4), round(float(caja[1]), 4)], 'triangulos': tris,
                 'textura': lado}
        if grande:
            datos |= en_el_estudio(lugares[grande['lugar']], origen, vuelta)
        with open(os.path.join(PUBLICO, f'{salida}.json'), 'w', encoding='utf-8') as f:
            json.dump(datos, f, indent=1)
        print(f'[objeto] {salida}: {tris} triángulos, caja {datos["caja"]} m, {datos.get("posicion", "")}', flush=True)


if __name__ == '__main__':
    main()
