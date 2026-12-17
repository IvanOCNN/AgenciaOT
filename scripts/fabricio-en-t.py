"""
Pasa el v2 de Fabricio a pose T: la referencia de forma de su PS1.

    blender --background --factory-startup --python scripts/fabricio-en-t.py

El v2 de Rodin está en pose A y sin textura; `modelar-ps1.py` mide los anillos
contra una malla en pose T, como los v3 de Mixamo. Acá se levantan los brazos
hasta la horizontal, se estiran codos y muñecas, se aplica la pose a la malla
y se la deja como reposo. Sale `origen/modelos/fabricio-v2/fabricio-t.fbx`,
con el mismo esqueleto de Mixamo de los otros tres. El color no sale de acá:
sale de sus fotos (ver `textura-ps1.py`).
"""

import os

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = os.path.join(RAIZ, 'origen', 'modelos', 'fabricio-v2', 'fabricio-idle.fbx')
SALIDA = os.path.join(RAIZ, 'origen', 'modelos', 'fabricio-v2', 'fabricio-t.fbx')
H = 'mixamorig:'


def apuntar(arm, nombre, hasta, hacia):
    """Gira un hueso sobre su cabeza para que su cabeza→`hasta` mire `hacia` (en el mundo)."""
    pb = arm.pose.bones[H + nombre]
    bpy.context.view_layer.update()
    mw = arm.matrix_world
    cabeza = mw @ pb.head
    punta = mw @ arm.pose.bones[H + hasta].head
    giro = (punta - cabeza).rotation_difference(hacia).to_matrix().to_4x4()
    alrededor = Matrix.Translation(cabeza) @ giro @ Matrix.Translation(-cabeza)
    pb.matrix = mw.inverted() @ alrededor @ mw @ pb.matrix
    bpy.context.view_layer.update()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=FUENTE, automatic_bone_orientation=True)
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and not o.name.endswith('LOD0'):
            bpy.data.objects.remove(o, do_unlink=True)
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data_clear()
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    malla = next(o for o in bpy.data.objects if o.type == 'MESH')
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    arm.data.pose_position = 'POSE'

    # En las fotos los brazos van derechos y apenas bajo la horizontal.
    for lado, sig in (('Left', 1), ('Right', -1)):
        afuera = Vector((sig, 0, -0.03)).normalized()
        apuntar(arm, f'{lado}Arm', f'{lado}ForeArm', afuera)
        apuntar(arm, f'{lado}ForeArm', f'{lado}Hand', afuera)
        apuntar(arm, f'{lado}Hand', f'{lado}HandMiddle1', afuera)

    # La pose pasa a la malla y queda como reposo.
    bpy.context.view_layer.objects.active = malla
    mod = next(m for m in malla.modifiers if m.type == 'ARMATURE')
    nombre = mod.name
    bpy.ops.object.modifier_apply(modifier=nombre)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    nuevo = malla.modifiers.new(nombre, 'ARMATURE')
    nuevo.object = arm

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.fbx(filepath=SALIDA, use_selection=True, object_types={'ARMATURE', 'MESH'},
                             add_leaf_bones=False, bake_anim=False, path_mode='STRIP')
    mano = arm.matrix_world @ arm.data.bones[H + 'LeftHand'].head_local
    print(f'[en-t] mano izquierda en {tuple(round(v, 3) for v in mano)}; guardado {SALIDA}')


main()
