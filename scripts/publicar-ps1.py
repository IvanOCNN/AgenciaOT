"""
Publica un integrante PS1 en `public/models/<quien>-ps1/`.

    blender --background origen/personajes/ivan.blend --python scripts/publicar-ps1.py

Deja `<quien>-idle.glb` (malla y esqueleto, sin animaciones ni imágenes) y
`<quien>-textura.webp`, y pasa la textura a KTX2 con `texturas-gente-ktx2.mjs`.
Es lo mismo que hace `pasar-personajes.py` con un v3: centímetros y Draco. El
`.blend` no se guarda: lo de acá pasa sólo en la copia que se exporta.

Ver specs/personajes.md, "El estilo PS1".
"""

import math
import os
import shutil
import subprocess
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUIEN = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
SALIDA = os.path.join(RAIZ, 'public', 'models', f'{QUIEN}-ps1')


def una_malla():
    """Todas las piezas en una sola malla: un material, una llamada de dibujo."""
    for o in [o for o in bpy.data.objects if o.name.endswith('_v3_referencia')]:
        bpy.data.objects.remove(o, do_unlink=True)
    mallas = [o for o in bpy.data.objects if o.type == 'MESH']
    cuerpo = next(o for o in mallas if o.name.endswith('_cuerpo'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in mallas:
        o.hide_set(False)
        o.select_set(True)
        # La UV del v3 sólo sirve para pintar: al sitio va la de la textura.
        if 'v3' in o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers['v3'])
    bpy.context.view_layer.objects.active = cuerpo
    bpy.ops.object.join()
    cuerpo.name = f'{QUIEN}_ps1'
    return cuerpo


def a_centimetros(arm):
    """Como `pasar-personajes.py`: las poses traen el esqueleto en centímetros."""
    arm.data.pose_position = 'REST'
    arm.data.transform(Matrix.Scale(100, 4))
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.parent == arm:
            o.data.transform(Matrix.Scale(100, 4))
            o.location *= 100
    arm.scale = (0.01, 0.01, 0.01)


def raiz_de_mixamo(arm):
    """
    Un esqueleto de MPFB, parado en z, se acuesta como los de Mixamo: la armadura
    girada 90° en x y los huesos -90°. En el mundo no cambia nada, pero la cadera
    queda en los ejes que traen las poses (ver specs/personajes.md, «La raíz de
    Mixamo»). Uno que ya viene girado, de un FBX de Mixamo, no se toca.
    """
    if abs(arm.rotation_euler.x) > 1e-3:
        return
    hijos = {o: o.matrix_world.copy() for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm}
    arm.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))
    arm.rotation_mode = 'XYZ'
    arm.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.view_layer.update()
    for o, antes in hijos.items():
        o.data.transform(o.matrix_world.inverted() @ antes)
    print('[ps1] la raíz, acostada como la de Mixamo')


def main():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import detalle_manos
    import detalle_apoyos
    import detalle_mangas
    import detalle_vestuario
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.animation_data_clear()
    arm.data.pose_position = 'REST'
    png = os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-textura.png')
    detalle_manos.aplicar(QUIEN)
    mascara = detalle_vestuario.aplicar(QUIEN, png, detalle_apoyos.aplicar)
    detalle_mangas.aplicar(QUIEN)
    malla = una_malla()
    arm.data.pose_position = 'REST'
    raiz_de_mixamo(arm)
    a_centimetros(arm)
    os.makedirs(SALIDA, exist_ok=True)
    glb = os.path.join(SALIDA, f'{QUIEN}-idle.glb')
    bpy.ops.export_scene.gltf(
        filepath=glb,
        export_format='GLB',
        export_apply=False,
        export_image_format='NONE',
        export_animations=False,
        export_skins=True,
        export_morph=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    tris = sum(len(p.vertices) - 2 for p in malla.data.polygons)
    print(f'[ps1] {glb}: {tris} triángulos, {os.path.getsize(glb) / 1024:.0f} KB')

    # La textura: el PNG tal cual, a WebP sin pérdida. `save_render` le pasaría
    # la vista de la escena (AgX) y los colores llegaban oscurecidos.
    webp = os.path.join(SALIDA, f'{QUIEN}-textura.webp')
    node = shutil.which('node')
    convertir = """
    const sharp = require('sharp')
    const luz = require('node:fs').readFileSync(process.argv[3])
    sharp(process.argv[1]).ensureAlpha().raw().toBuffer({resolveWithObject:true}).then(({data,info})=>{
      if (luz.length !== info.width * info.height) throw Error('Máscara de otra medida')
      for (let i=0; i<luz.length; i++)
        for (let c=4*i; c<4*i+3; c++) data[c]=Math.min(255, Math.round(data[c]*luz[i]/100))
      return sharp(data, {raw:info}).webp({lossless:true}).toFile(process.argv[2])
    })
    """
    try:
        subprocess.run([node, '-e', convertir, png, webp, mascara], cwd=RAIZ, check=True)
    finally:
        os.remove(mascara)
    print(f'[ps1] {webp}: {os.path.getsize(webp) / 1024:.1f} KB')
    paso = ['scripts/texturas-gente-ktx2.mjs', f'{QUIEN}-ps1/{QUIEN}']
    subprocess.run([node, *paso], cwd=RAIZ, check=True)


main()
