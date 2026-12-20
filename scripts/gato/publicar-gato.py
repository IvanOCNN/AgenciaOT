"""
Publica el gato en `public/models/gato-ps1/`.

    blender --background origen/gato/gato.blend --python scripts/gato/publicar-gato.py

Deja `gato.glb` (malla con Draco y esqueleto, sin imágenes), `gato-clips.glb`
(los clips de `animar-gato.py`, con meshopt) y `gato-textura.webp`, y la pasa a KTX2 (UASTC) con
`texturas-gente-ktx2.mjs`. El `.blend` no se guarda. Ver specs/gato.md.
"""

import os
import shutil
import subprocess

import bpy  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, 'public', 'models', 'gato-ps1')
CLIPS = ['caminar', 'parado', 'sentarse', 'sentado', 'lamerse', 'acostarse', 'durmiendo', 'estirarse']


def main():
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    malla = next(o for o in bpy.data.objects if o.type == 'MESH')
    faltan = [c for c in CLIPS if c not in bpy.data.actions]
    if faltan:
        raise SystemExit(f'[gato] faltan clips: {faltan}; correr animar-gato.py')
    # Las acciones de control no viajan: sólo los clips horneados.
    for a in list(bpy.data.actions):
        if a.name not in CLIPS:
            bpy.data.actions.remove(a)
    for pb in arm.pose.bones:
        for c in pb.constraints:
            c.mute = True
    arm.animation_data_create()
    arm.animation_data.action = None
    arm.data.pose_position = 'POSE'
    bpy.context.scene.render.fps = 30
    os.makedirs(SALIDA, exist_ok=True)
    glb = os.path.join(SALIDA, 'gato.glb')
    comun = dict(export_format='GLB', use_selection=True, export_apply=False, export_image_format='NONE',
                 export_def_bones=False, export_morph=False)
    # Con todos los huesos en los dos archivos: si el cuerpo pierde `raiz`, las pistas de
    # `cadera` (que son relativas a `raiz`) lo dejan tirado de costado.
    # El cuerpo, con Draco y sin clips; los clips, aparte y con meshopt, como los de la gente.
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    malla.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb, **comun, export_skins=True, export_animations=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )
    clips = os.path.join(SALIDA, 'gato-clips.glb')
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=clips, **comun, export_skins=False, export_animations=True,
        export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_anim_slide_to_zero=True, export_optimize_animation_size=True,
    )
    tris = sum(len(p.vertices) - 2 for p in malla.data.polygons)
    print(f'[gato] {glb}: {tris} triángulos, {os.path.getsize(glb) / 1024:.0f} KB')

    png = os.path.join(RAIZ, 'origen', 'gato', 'gato-textura.png')
    webp = os.path.join(SALIDA, 'gato-textura.webp')
    node = shutil.which('node')
    convertir = "require('sharp')(process.argv[1]).webp({ lossless: true }).toFile(process.argv[2])"
    if node is None or subprocess.run([node, '-e', convertir, png, webp], cwd=RAIZ).returncode != 0:
        raise SystemExit(f'[gato] no se pudo pasar {png} a WebP')
    # Dos pasadas: ya cuantizadas, el resample encuentra más claves de sobra (198 → 157 KB).
    for _ in range(2):
        if subprocess.run([node, 'scripts/gato/comprimir-clips.mjs', clips], cwd=RAIZ).returncode != 0:
            raise SystemExit('[gato] no se pudieron comprimir los clips')
    paso = ['scripts/texturas-gente-ktx2.mjs', 'gato-ps1/gato']
    if subprocess.run([node, *paso], cwd=RAIZ).returncode != 0:
        print(f'[gato] FALTA EL KTX2: node {" ".join(paso)}')


main()
