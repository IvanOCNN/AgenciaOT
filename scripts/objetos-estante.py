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
"""

import argparse
import json
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, 'scripts'))

import mobiliario  # noqa: E402
import taller as T  # noqa: E402
import utileria  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'objetos')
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


def juntar(nombre, raiz):
    """La raíz y todo lo que cuelga de ella en una sola malla, con sus modificadores aplicados,
    girada para que el frente quede a -Y (el +Z del glTF), centrada y apoyada en z 0."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    partes = [o for o in [raiz, *raiz.children_recursive] if o.type in ('MESH', 'META', 'CURVE', 'FONT')]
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
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi, 3, 'Z'))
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
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    for q in partes + [raiz]:
        if q.name in bpy.data.objects:
            bpy.data.objects.remove(q)
    return o, hi - lo


def desplegar(o, lado):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # Un UV nuevo y solo: el que traen las primitivas se pisa entre piezas.
    for uv in list(o.data.uv_layers):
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
    ruta_png = os.path.join(SALIDA, f'estante-{id_}.png')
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
    ruta = os.path.join(SALIDA, f'estante-{id_}-crudo.glb')
    bpy.ops.export_scene.gltf(filepath=ruta, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_image_format='AUTO', export_attributes=False, export_extras=False, export_cameras=False,
                              export_lights=False, export_animations=False)
    return ruta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo', default=','.join(OBJETOS))
    ap.add_argument('--lado', type=int, default=512)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    os.makedirs(SALIDA, exist_ok=True)
    os.makedirs(PUBLICO, exist_ok=True)
    for id_ in args.solo.split(','):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        T.IMAGENES.clear()
        col = bpy.context.scene.collection
        raiz = OBJETOS[id_](col)
        o, caja = juntar(f'estante_{id_}', raiz)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        desplegar(o, args.lado)
        exportar(o, id_, pintar(hornear(o, args.lado)))
        # La caja en los ejes del glTF: ancho (x), alto (y) y profundidad (z).
        datos = {'id': id_, 'caja': [round(float(caja[0]), 4), round(float(caja[2]), 4), round(float(caja[1]), 4)], 'triangulos': tris,
                 'textura': args.lado}
        with open(os.path.join(PUBLICO, f'estante-{id_}.json'), 'w', encoding='utf-8') as f:
            json.dump(datos, f, indent=1)
        print(f'[estante] {id_}: {tris} triángulos, caja {datos["caja"]} m', flush=True)


if __name__ == '__main__':
    main()
