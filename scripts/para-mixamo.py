"""
Pasa un personaje generado (.glb, en pose T) a un FBX que Mixamo acepta.

    blender --background --factory-startup --python scripts/para-mixamo.py -- <entrada.glb> <salida.fbx>

Mixamo no lee glTF. El FBX sale con la textura adentro, la escala aplicada y
parado en el piso mirando al frente: es lo que el auto-rig de Mixamo espera
para ubicar el mentón, las muñecas, los codos, las rodillas y la ingle.
"""

import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

entrada, salida = sys.argv[sys.argv.index('--') + 1:sys.argv.index('--') + 3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=entrada)

mallas = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in mallas:
    o.select_set(True)
bpy.context.view_layer.objects.active = mallas[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Al piso y centrado: Mixamo coloca los marcadores sobre la silueta.
puntos = [o.matrix_world @ v.co for o in mallas for v in o.data.vertices]
lo = Vector([min(p[i] for p in puntos) for i in range(3)])
hi = Vector([max(p[i] for p in puntos) for i in range(3)])
for o in mallas:
    o.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
print(f'[mixamo] alto {hi.z - lo.z:.3f} m, ancho {hi.x - lo.x:.3f} m')

bpy.ops.export_scene.fbx(filepath=salida, use_selection=True, path_mode='COPY', embed_textures=True,
                         apply_scale_options='FBX_SCALE_ALL', add_leaf_bones=False)
print(f'[mixamo] listo: {salida}')
