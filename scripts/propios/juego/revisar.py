"""
Lo que la vista previa no muestra. Cycles dibuja las dos caras de todo; el sitio,
sólo la de adelante: una cara con la normal al revés ahí es un agujero, y en el
render no se nota.

    blender --background --factory-startup --python scripts/propios/juego/revisar.py -- [pool] [silla] [setup] [--cpu]

Por cada pieza:

- **Las mallas**: triángulos, si cierra, y dos cosas que rompen el horneado sin
  avisar: un material con textura (`sup`) en una malla sin UV, y una malla que
  mezcla materiales con textura y lisos (el horneado la parte por material, pero
  el UV de la textura se arma sólo cuando el primero es `sup`).
- **Las caras de atrás**, pintadas de rojo, desde seis puntos alrededor. Deja
  `<pieza>-reves-N.png` sólo de las vistas donde se ve rojo.

Todo va también a `blender/salida/propios/juego/<pieza>-revision.txt`.
"""

import importlib
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from propios.juego import comun  # noqa: E402
from propios.juego import vista_previa as V  # noqa: E402

#: Cuántos píxeles rojos juntos, en un cuadro de LADO px de los 640 × 360, hacen
#: falta para avisar. Sueltos son el ruido de un canto fino, no un agujero.
UMBRAL, LADO = 8, 20


def grupo(material):
    """A qué malla del sitio va un material: lo mismo que decide `hornear-cuarto.py`."""
    if material is None:
        return 'props'
    if material.name == 'brilla' or material.name == 'vidrio':
        return material.name
    return f"sup_{material['ot_tile']}" if material.get('ot_tile') else 'props'


def mallas(objs):
    """La tabla y los avisos."""
    dg = bpy.context.evaluated_depsgraph_get()
    lineas, avisos = [f'{"malla":34} {"tris":>5} {"cierra":>6} {"uv":>3}  materiales'], []
    for o in comun.mallas(objs):
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        bm = bmesh.new()
        bm.from_mesh(me)
        cierra = all(len(e.link_faces) == 2 for e in bm.edges)
        tris = sum(len(f.verts) - 2 for f in bm.faces)
        sin_area = sum(1 for f in bm.faces if f.calc_area() < 1e-10)
        tiene_uv = me.uv_layers.get('UVMap') is not None
        bm.free()
        ev.to_mesh_clear()
        grupos = {grupo(m) for m in o.data.materials}
        con_tile = [g for g in grupos if g.startswith('sup_')]
        nombres = ', '.join(m.name if m else '(ninguno)' for m in o.data.materials)
        lineas.append(f'{o.name:34} {tris:5d} {"sí" if cierra else "no":>6} {"sí" if tiene_uv else "no":>3}  {nombres}')
        if con_tile and not tiene_uv:
            avisos.append(f'{o.name}: lleva textura ({con_tile[0]}) y no tiene UV')
        if con_tile and len(grupos) > 1:
            avisos.append(f'{o.name}: mezcla textura y liso ({", ".join(sorted(grupos))})')
        if not o.data.materials:
            avisos.append(f'{o.name}: sin material')
        if sin_area:
            avisos.append(f'{o.name}: {sin_area} caras sin área')
    return lineas, avisos


def material_reves():
    """Gris por delante, rojo por detrás. El rojo se ve y no alumbra: si alumbrara,
    el revés del paño teñiría todo el hueco de la mesa y parecería un agujero."""
    m = bpy.data.materials.new('reves')
    arbol = m.node_tree
    arbol.nodes.clear()
    salida = arbol.nodes.new('ShaderNodeOutputMaterial')
    mezcla = arbol.nodes.new('ShaderNodeMixShader')
    geometria = arbol.nodes.new('ShaderNodeNewGeometry')
    rayo = arbol.nodes.new('ShaderNodeLightPath')
    solo_camara = arbol.nodes.new('ShaderNodeMath')
    solo_camara.operation = 'MULTIPLY'
    frente = arbol.nodes.new('ShaderNodeBsdfDiffuse')
    frente.inputs['Color'].default_value = (0.5, 0.5, 0.5, 1)
    atras = arbol.nodes.new('ShaderNodeEmission')
    atras.inputs['Color'].default_value = (1, 0, 0, 1)
    arbol.links.new(geometria.outputs['Backfacing'], solo_camara.inputs[0])
    arbol.links.new(rayo.outputs['Is Camera Ray'], solo_camara.inputs[1])
    arbol.links.new(solo_camara.outputs[0], mezcla.inputs['Fac'])
    arbol.links.new(frente.outputs['BSDF'], mezcla.inputs[1])
    arbol.links.new(atras.outputs['Emission'], mezcla.inputs[2])
    arbol.links.new(mezcla.outputs['Shader'], salida.inputs['Surface'])
    return m


def reves(clave, P):
    """Seis vistas con las caras de atrás en rojo. Devuelve [(vista, píxeles rojos)]."""
    escena = bpy.context.scene
    V.cycles(4)
    escena.cycles.use_denoising = False
    escena.cycles.max_bounces = 0  # sin rebotes: que el rojo no tiña lo que tiene al lado
    escena.world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
    escena.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    bpy.context.view_layer.material_override = material_reves()
    escena.render.resolution_x, escena.render.resolution_y, escena.render.resolution_percentage = 640, 360, 100
    escena.render.image_settings.file_format = 'PNG'
    vistas = []
    for desde, hacia, fov in P['sola']:
        vistas += [(desde, hacia, fov), ((2 * hacia[0] - desde[0], 2 * hacia[1] - desde[1], desde[2]), hacia, fov)]
    cuenta = []
    for k, (desde, hacia, fov) in enumerate(vistas, 1):
        ruta = os.path.join(V.SALIDA, f'{clave}-reves-{k}.png')
        escena.camera = V.camara(f'reves_{k}', desde, hacia, fov)
        escena.render.filepath = ruta
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(ruta)
        px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        px = px.reshape(360, 640, 4)
        rojo = (px[..., 0] > 0.6) & (px[..., 1] < 0.25) & (px[..., 2] < 0.25)
        # El cuadro con más rojo, en dos grillas corridas medio paso: una mancha no se parte en dos.
        rojos = 0
        for d in (0, LADO // 2):
            zona = rojo[d:, d:]
            filas, columnas = zona.shape[0] // LADO, zona.shape[1] // LADO
            rojos = max(rojos, int(zona[:filas * LADO, :columnas * LADO].reshape(filas, LADO, columnas, LADO).sum(axis=(1, 3)).max()))
        cuenta.append((k, rojos))
        if rojos < UMBRAL:
            os.remove(ruta)
    return cuenta


def main():
    claves = [a for a in V.ARGS if a in V.PIEZAS] or list(V.PIEZAS)
    os.makedirs(V.SALIDA, exist_ok=True)
    with V.candado():
        for clave in claves:
            mod = importlib.import_module(f'propios.juego.{V.PIEZAS[clave]}')
            P = mod.PREVIA
            escena = V.estudio()
            objs = mod.construir(P['nombre'], col=escena.collection)
            bpy.context.view_layer.update()
            lineas, avisos = mallas(objs)
            cuenta = reves(clave, P)
            malas = [(k, n) for k, n in cuenta if n >= UMBRAL]
            texto = [P['titulo'], ''] + lineas + ['']
            texto += [f'AVISO  {a}' for a in avisos] or ['mallas: sin avisos']
            texto += [f'AVISO  caras de atrás a la vista: {n} px juntos en {clave}-reves-{k}.png' for k, n in malas] or \
                     ['caras de atrás: ninguna a la vista desde las seis vistas']
            print('\n' + '\n'.join(texto) + '\n', flush=True)
            with open(os.path.join(V.SALIDA, f'{clave}-revision.txt'), 'w', encoding='utf-8') as fh:
                fh.write('\n'.join(texto) + '\n')


if __name__ == '__main__':
    main()
