"""
Mira el gato desde cinco lados, con la textura tal cual (Workbench, luz plana).

    blender --background origen/gato/gato.blend --python scripts/gato/ver-gato.py [-- clip:segundo ...]

Deja `blender/salida/gato/vista-<lado>[-<clip>-<s>].png`. Con `clip:segundo`
pone ese clip en ese momento (p. ej. `lamerse:1.2`).
"""

import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'gato')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

LADOS = {
    'tres-cuartos': (Vector((0.55, -0.75, 0.42)), 0.62),
    'costado': (Vector((0.95, 0, 0.22)), 0.62),
    'frente': (Vector((0.0, -0.9, 0.32)), 0.5),
    'atras': (Vector((-0.5, 0.8, 0.5)), 0.62),
    'cara': (Vector((0.12, -0.5, 0.36)), 0.2),
}


def camara(desde, mira, ancho):
    cam = bpy.data.objects.get('camara_vista')
    if not cam:
        cam = bpy.data.objects.new('camara_vista', bpy.data.cameras.new('camara_vista'))
        bpy.context.scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = ancho
    cam.location = desde
    cam.rotation_euler = (mira - desde).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam


def main():
    esc = bpy.context.scene
    esc.render.engine = 'BLENDER_WORKBENCH'
    esc.display.shading.light = 'FLAT'
    esc.display.shading.color_type = 'TEXTURE'
    esc.display.shading.background_type = 'VIEWPORT'
    esc.display.shading.background_color = (0.18, 0.17, 0.16)
    esc.render.resolution_x = esc.render.resolution_y = int(os.environ.get('LADO', 640))
    esc.view_settings.view_transform = 'Standard'
    os.makedirs(SALIDA, exist_ok=True)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    momentos = [a.split(':') for a in ARGS] or [None]
    for m in momentos:
        sufijo = ''
        if m:
            clip, seg = m[0], float(m[1])
            accion = bpy.data.actions[clip]
            arm.animation_data_create()
            arm.animation_data.action = accion
            if accion.slots:
                arm.animation_data.action_slot = accion.slots[0]
            esc.render.fps = 30
            esc.frame_set(int(round(seg * 30)))
            sufijo = f'-{clip}-{seg:g}'
        vistas = os.environ.get('VISTAS', ','.join(LADOS)).split(',')
        for nombre, (desde, ancho) in LADOS.items():
            if nombre not in vistas:
                continue
            mira = Vector((0, -0.02, 0.2)) if nombre != 'cara' else Vector((0, -0.27, 0.31))
            if m and nombre == 'cara':
                cab = arm.pose.bones['cabeza']
                mira = arm.matrix_world @ cab.head
                desde = mira + Vector((0.12, -0.5, 0.05))
            camara(desde if nombre == 'cara' and m else desde, mira, ancho)
            esc.render.filepath = os.path.join(SALIDA, f'vista-{nombre}{sufijo}.png')
            bpy.ops.render.render(write_still=True)
    print('[gato] vistas en', SALIDA)


main()
