"""Mirar la cara de un personaje: la textura por un lado, la geometría por el otro.

**Por qué existe.** "No se parece" no es un diagnóstico: una cara puede fallar
porque la foto que entró ya era de otra persona, porque la textura se lavó, o
porque la malla perdió las proporciones. Son tres arreglos distintos y desde la
escena se ven igual. Este script separa las dos últimas.

De cada modelo saca dos renders de la cabeza, con el mismo encuadre:

    -textura.png    Workbench plano con el albedo puesto y sin sombreado.
                    Es la cara *pintada*: si acá no se parece, el problema
                    entró con la imagen y no hay geometría que lo arregle.
    -malla.png      Workbench gris con `cavity`, sin ninguna textura. Es la
                    cara *esculpida*: silueta, nariz, pómulos, mentón.

La identidad vive en las dos. Mirarlas juntas dice cuál de las dos falló.

    blender --background --factory-startup --python scripts/ver-caras.py -- <modelo>.fbx [...]

Deja los PNG en `blender/salida/caras/`. Acepta .fbx y .glb.
"""

import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, "blender", "salida", "caras")

#: Qué parte del alto total ocupa la cabeza, de la coronilla para abajo. Un
#: octavo es la proporción de manual y alcanza para encuadrar: lo que importa
#: es que entre la cara entera, no clavar el mentón.
ALTO_CABEZA = 0.135


def limpiar(ancho=760, alto=860):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    esc = bpy.context.scene
    esc.render.engine = "BLENDER_WORKBENCH"
    esc.render.image_settings.file_format = "PNG"
    esc.render.resolution_x = ancho
    esc.render.resolution_y = alto
    esc.render.film_transparent = False
    # **`Standard`, no AgX.** Blender viene con AgX puesto, que es una curva de
    # cine: comprime las luces y **desatura** al subir el brillo. Sobre una cara
    # eso baja la saturación de la piel por sí solo, y entonces el render miente
    # justo en el número que se vino a medir — el lavado quedaría contado dos
    # veces, una de Rodin y otra de Blender. Con `Standard` el píxel que sale es
    # el que tiene la textura.
    esc.view_settings.view_transform = "Standard"
    esc.view_settings.look = "None"


def importar(ruta):
    ext = os.path.splitext(ruta)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=ruta)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=ruta, automatic_bone_orientation=True)
    else:
        raise SystemExit("no sé abrir " + ext)


def dejar_la_fina():
    """Una sola malla, la de más vértices. Ver `ver-manos.py` para el porqué."""
    mallas = [o for o in bpy.data.objects if o.type == "MESH"]
    if not mallas:
        raise SystemExit("el archivo no trae ninguna malla")
    fina = max(mallas, key=lambda o: len(o.data.vertices))
    for o in mallas:
        if o is not fina:
            bpy.data.objects.remove(o, do_unlink=True)
    return fina


def caja(obj):
    """La caja del objeto en coordenadas de mundo."""
    esquinas = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    lo = Vector((min(c.x for c in esquinas), min(c.y for c in esquinas), min(c.z for c in esquinas)))
    hi = Vector((max(c.x for c in esquinas), max(c.y for c in esquinas), max(c.z for c in esquinas)))
    return lo, hi


def centro_de_la_cara(obj, lo, hi):
    """El centro en X e Y de los vértices que están a la altura de la cara.

    Con el centro de la *caja* no alcanza: el pelo y la nuca corren el centro
    hacia atrás y la cámara encuadra media oreja. Se promedia sólo la franja
    que corresponde a la cara, que es lo que se quiere mirar.
    """
    alto = hi.z - lo.z
    desde = hi.z - alto * ALTO_CABEZA
    ps = [obj.matrix_world @ v.co for v in obj.data.vertices]
    cara = [p for p in ps if p.z >= desde]
    if not cara:
        cara = ps
    n = len(cara)
    return Vector((sum(p.x for p in cara) / n, sum(p.y for p in cara) / n, (desde + hi.z) / 2))


def hacia_donde_mira(obj, centro, desde):
    """De qué lado del eje Y está la cara.

    La orientación del FBX no se asume: Rodin, Mixamo y Blender no coinciden en
    el eje de frente, y encuadrar de atrás da una nuca perfectamente renderizada
    que no dice nada. La nariz es el punto de la cabeza más lejos del centro en
    Y, así que gana el signo que más se aleja.
    """
    ps = [obj.matrix_world @ v.co for v in obj.data.vertices]
    cabeza = [p for p in ps if p.z >= desde]
    if not cabeza:
        return -1.0
    adelante = max(p.y for p in cabeza) - centro.y
    atras = centro.y - min(p.y for p in cabeza)
    return 1.0 if adelante > atras else -1.0


def camara(foco, direccion, escala):
    c = bpy.data.cameras.new("c")
    c.type = "ORTHO"
    c.ortho_scale = escala
    c.clip_start = 0.001
    o = bpy.data.objects.new("c", c)
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    d = Vector(direccion).normalized()
    o.location = foco - d * max(escala * 3, 1.0)
    o.rotation_euler = d.to_track_quat("-Z", "Z").to_euler()


def render(ruta):
    bpy.context.scene.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
    print("    " + os.path.relpath(ruta, RAIZ))


def area_uv(poligono, capa):
    """El área que ocupa un polígono en el atlas, en unidades de UV."""
    uvs = [capa[i].uv for i in poligono.loop_indices]
    if len(uvs) < 3:
        return 0.0
    # Fórmula del zapato: sirve para triángulos y para quads.
    a = 0.0
    for i in range(len(uvs)):
        x1, y1 = uvs[i]
        x2, y2 = uvs[(i + 1) % len(uvs)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def texeles_en_la_cara(obj, desde, lado_textura):
    """Cuántos píxeles de textura le tocan de verdad a la cabeza.

    **Por qué importa.** Un atlas de 4096 no quiere decir una cara de 4096: el
    atlas es el cuerpo entero, y la cabeza es poca superficie. Lo que decide si
    la cara se ve nítida o pastosa es qué *porción* del atlas se lleva, y eso no
    se ve mirando el PNG ni el tamaño del archivo.

    Es también el número que decide el paso a la web: si la cara vive en 400
    píxeles, bajar el atlas a 1024 la deja en 200 y la persona se convierte en
    una mancha. Sale de sumar el área UV de los polígonos de la cabeza.
    """
    malla = obj.data
    capa = malla.uv_layers.active
    if capa is None:
        return None
    datos = capa.data
    mundo = obj.matrix_world
    uv_cabeza = 0.0
    uv_total = 0.0
    for p in malla.polygons:
        a = area_uv(p, datos)
        uv_total += a
        alturas = [(mundo @ malla.vertices[v].co).z for v in p.vertices]
        if sum(alturas) / len(alturas) >= desde:
            uv_cabeza += a
    if uv_total <= 0:
        return None
    fraccion = uv_cabeza / uv_total
    # Lado del cuadrado equivalente: la cara repartida en un parche de N×N.
    lado = (uv_cabeza ** 0.5) * lado_textura
    return fraccion, lado


def sombreado_textura():
    """El albedo tal cual, sin una sola luz encima.

    `light = 'FLAT'` apaga el sombreado de Workbench: cada píxel sale con el
    color que tiene la textura. Es lo que hay que mirar para juzgar si la cara
    *pintada* se parece, sin que la iluminación agregue ni tape nada.
    """
    s = bpy.context.scene.display.shading
    s.light = "FLAT"
    s.color_type = "TEXTURE"
    s.show_cavity = False


def sombreado_malla():
    """Gris parejo con `cavity`: se ve la forma y nada más."""
    s = bpy.context.scene.display.shading
    s.light = "STUDIO"
    s.color_type = "SINGLE"
    s.single_color = (0.74, 0.72, 0.70)
    s.show_cavity = True
    s.cavity_type = "BOTH"
    s.curvature_ridge_factor = 1.6
    s.cavity_valley_factor = 1.4


def ver(archivo):
    nombre = os.path.splitext(os.path.basename(archivo))[0]
    print("\n" + os.path.relpath(archivo, RAIZ))
    limpiar()
    importar(archivo)
    obj = dejar_la_fina()
    lo, hi = caja(obj)
    alto = hi.z - lo.z
    desde = hi.z - alto * ALTO_CABEZA
    centro = centro_de_la_cara(obj, lo, hi)
    frente = hacia_donde_mira(obj, centro, desde)
    escala = alto * ALTO_CABEZA * 1.25
    print("    alto {:.2f} · cabeza desde z {:.2f} · frente {:+.0f}Y".format(alto, desde, frente))

    lado_textura = max(
        (max(i.size[0], i.size[1]) for i in bpy.data.images if i.size[0] > 1),
        default=0,
    )
    medida = texeles_en_la_cara(obj, desde, lado_textura) if lado_textura else None
    if medida:
        fraccion, lado = medida
        print(
            "    atlas {0}px · la cabeza se lleva {1:.1%} del UV → {2:.0f}×{2:.0f} px de cara".format(
                lado_textura, fraccion, lado
            )
        )
    elif lado_textura:
        print("    la malla no tiene UV: no se puede medir la cara en el atlas")
    else:
        print("    sin textura cargada: no se puede medir la cara en el atlas")

    camara(centro, Vector((0.0, -frente, 0.0)), escala)
    sombreado_textura()
    render(os.path.join(SALIDA, nombre + "-textura.png"))
    sombreado_malla()
    render(os.path.join(SALIDA, nombre + "-malla.png"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv:
        raise SystemExit("uso: ... --python scripts/ver-caras.py -- <modelo>.fbx [...]")
    os.makedirs(SALIDA, exist_ok=True)
    for a in argv:
        if not os.path.exists(a):
            print("\n" + a + "\n  no existe")
            continue
        ver(a)
    print("\nlisto. Las imágenes están en " + os.path.relpath(SALIDA, RAIZ))


main()
