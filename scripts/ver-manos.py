"""Mirar las manos de un personaje, en reposo y cerrando el puño.

**Por qué existe.** El conteo de huesos no distingue una mano de un guante:
`verificar-rig.mjs` puede decir 65 huesos y los cinco dedos, y la malla tener
los dedos pegados igual. Su número —cuánta malla se llevan los dedos— avisa,
pero lo que decide es mirarlos. Y todas las poses del sitio son de manos.

**Cierra el puño a propósito.** En reposo una mano fusionada y una buena se
parecen bastante: las dos son una palma con bultos. Recién al curvar los dedos
se ve cuál tiene dedos y cuál tiene una masa. Es la misma flexión que les pide
el clip de tipeo.

    node scripts/preparar-cuarto.mjs
    blender --background --factory-startup --python scripts/ver-manos.py
    blender --background --factory-startup --python scripts/ver-manos.py -- <archivo> [...]

Deja los PNG en `blender/salida/manos/`. Acepta .fbx y .glb.
"""

import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, "blender", "salida", "manos")

#: Los cuatro dedos largos. El pulgar se mueve en otro plano y se mira aparte.
LARGOS = ("Index", "Middle", "Ring", "Pinky")

#: Cuánto curva cada falange al cerrar, en radianes. Suma unos 125°, un puño.
CURVA = (("1", 0.55), ("2", 0.90), ("3", 0.70))

POR_DEFECTO = [
    os.path.join(RAIZ, "blender", "salida", "cuarto", "personajes", n + ".glb")
    for n in ("fabricio", "ivan", "joaquin", "nilo")
]


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    esc = bpy.context.scene
    # **Workbench y no EEVEE.** Con luces de área a veinte centímetros de una
    # mano, cualquier energía razonable la quema a blanco puro y se pierde justo
    # el relieve que se vino a mirar. Workbench ilumina parejo y su `cavity`
    # dibuja los pliegues entre dedo y dedo, que es la señal que importa.
    esc.render.engine = "BLENDER_WORKBENCH"
    s = esc.display.shading
    s.light = "STUDIO"
    s.color_type = "SINGLE"
    s.single_color = (0.76, 0.74, 0.72)
    s.show_cavity = True
    s.cavity_type = "BOTH"
    s.curvature_ridge_factor = 1.8
    s.cavity_valley_factor = 1.5
    esc.render.image_settings.file_format = "PNG"
    esc.render.resolution_x = 700
    esc.render.resolution_y = 700


def importar(ruta):
    ext = os.path.splitext(ruta)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=ruta)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=ruta, automatic_bone_orientation=True)
    else:
        raise SystemExit("no sé abrir " + ext)


def dejar_la_fina():
    """Deja una sola malla: la de mejor calidad.

    El pack LOD de Rodin trae el cuerpo cinco veces, `model_LOD0` a `LOD4`. Si
    se dejan todas, las siluetas de las gruesas asoman al lado de la fina y en
    las manos se leen como dedos de más.
    """
    mallas = [o for o in bpy.data.objects if o.type == "MESH"]
    if not mallas:
        raise SystemExit("el archivo no trae ninguna malla")
    fina = max(mallas, key=lambda o: len(o.data.vertices))
    for o in mallas:
        if o is not fina:
            bpy.data.objects.remove(o, do_unlink=True)
    return fina


def eje_que_curva(arm, hueso, lado):
    """Sobre qué eje local girar para que el dedo vaya hacia la palma.

    No se deduce: depende de cómo orientó los huesos quien exportó el rig, y
    entre Mixamo, AccuRig y el ida y vuelta por glTF no siempre coincide. Se
    prueban los seis sentidos y gana el que acerca la punta a la palma.
    """
    pb = arm.pose.bones[hueso(lado + "HandMiddle1")]
    punta = arm.pose.bones[hueso(lado + "HandMiddle3")]
    palma = arm.pose.bones[hueso(lado + "Hand")]
    pb.rotation_mode = "XYZ"
    mejor = None
    for eje in range(3):
        for signo in (1, -1):
            v = [0.0, 0.0, 0.0]
            v[eje] = signo * 0.8
            pb.rotation_euler = v
            bpy.context.view_layer.update()
            d = (punta.head - palma.head).length
            if mejor is None or d < mejor[0]:
                mejor = (d, eje, signo)
    pb.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    return mejor[1], mejor[2]


def camara(foco, direccion, escala):
    c = bpy.data.cameras.new("c")
    c.type = "ORTHO"
    c.ortho_scale = escala
    # Sin esto el plano cercano corta la mano, que está a centímetros.
    c.clip_start = 0.001
    o = bpy.data.objects.new("c", c)
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    d = Vector(direccion).normalized()
    o.location = foco - d * max(escala * 3, 0.6)
    arriba = "Y" if abs(d.z) < 0.9 else "Z"
    o.rotation_euler = d.to_track_quat("-Z", arriba).to_euler()


def render(ruta):
    bpy.context.scene.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
    print("    " + os.path.relpath(ruta, RAIZ))


def ver(archivo):
    nombre = os.path.splitext(os.path.basename(archivo))[0]
    print("\n" + os.path.relpath(archivo, RAIZ))
    limpiar()
    importar(archivo)
    dejar_la_fina()
    arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    if not arms:
        print("  sin esqueleto: no hay manos que encuadrar")
        return
    arm = arms[0]
    # El GLB preparado para el cuarto trae acciones. Al renderizar se evalúan
    # de nuevo y llevan los dedos fuera del encuadre calculado en reposo.
    arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()

    def hueso(sufijo):
        for b in arm.data.bones:
            if b.name.endswith(sufijo):
                return b.name
        raise SystemExit("falta el hueso " + sufijo)

    def en_mundo(sufijo):
        # **La cabeza del hueso, nunca la cola.** Los huesos hoja de Mixamo —los
        # `...4`, las puntas— traen la cola apuntando a cualquier lado, y
        # encuadrar con ellas manda la cámara a metros de la mano.
        return arm.matrix_world @ arm.data.bones[hueso(sufijo)].head_local

    for lado in ("Left", "Right"):
        nudillo = en_mundo(lado + "HandMiddle1")
        punta = en_mundo(lado + "HandMiddle3")
        largo = punta - nudillo
        ancho = en_mundo(lado + "HandPinky1") - en_mundo(lado + "HandIndex1")
        normal = largo.cross(ancho).normalized()
        # Mirar desde el lado exterior para que el torso no tape la otra mano.
        if normal.x * nudillo.x < 0:
            normal.negate()
        centro = nudillo
        escala = max((en_mundo(lado + "Hand" + f + "3") - centro).length for f in LARGOS) * 3.8

        camara(centro, -normal, escala)
        render(os.path.join(SALIDA, nombre + "-" + lado.lower() + "-reposo.png"))

        eje, signo = eje_que_curva(arm, hueso, lado)
        for f in LARGOS:
            for seg, ang in CURVA:
                pb = arm.pose.bones[hueso(lado + "Hand" + f + seg)]
                pb.rotation_mode = "XYZ"
                v = [0.0, 0.0, 0.0]
                v[eje] = signo * ang
                pb.rotation_euler = v
        bpy.context.view_layer.update()

        centro = arm.matrix_world @ arm.pose.bones[hueso(lado + "HandMiddle1")].head
        # De costado y desde afuera del cuerpo: de frente, el torso tapa la mano.
        afuera = 1.0 if centro.x < 0 else -1.0
        camara(centro, Vector((afuera, 0.0, 0.0)), escala)
        render(os.path.join(SALIDA, nombre + "-" + lado.lower() + "-puno.png"))

        for pb in arm.pose.bones:
            pb.rotation_euler = (0.0, 0.0, 0.0)
        bpy.context.view_layer.update()


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    archivos = argv or POR_DEFECTO
    os.makedirs(SALIDA, exist_ok=True)
    for a in archivos:
        if not os.path.exists(a):
            print("\n" + a + "\n  no existe")
            continue
        ver(a)
    print("\nlisto. Las imágenes están en " + os.path.relpath(SALIDA, RAIZ))


main()
