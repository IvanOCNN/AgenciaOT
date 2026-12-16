"""
Las piezas propias todas juntas, desde la cámara de la portada: lo que ve quien
entra al sitio.

    blender --background --factory-startup --python scripts/propios/juego/desde_inicio.py -- [pool] [silla] [setup] [--muestras 64] [--reusar-actual] [--cpu]

Abre `cuarto.blend` sin guardarlo, saca la toma de `cam_inicio` con las piezas
de hoy, las esconde, arma las propias en su lugar y la repite. De cada una saca
además el recorte del rincón, renderizado a ese tamaño y no ampliado. Deja en
`blender/salida/propios/juego/`:

    inicio-actual.png   inicio-propia.png            el cuadro entero
    inicio-actual-recorte.png   inicio-propia-recorte.png
    inicio-hoja.png                                  los cuatro, rotulados
"""

import contextlib
import importlib
import os
import sys
import time

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from propios.juego import comun  # noqa: E402
from propios.juego import vista_previa as V  # noqa: E402

T = comun.T
#: El rincón de juego dentro del cuadro de la portada: de 0 a 1, x desde la izquierda e y desde abajo.
RECORTE = (0.64, 0.17, 1.0, 0.53)
#: Por si el cuarto no trae `cam_inicio`: desde dónde, hacia dónde y con qué ángulo mira la portada.
INICIO = ((-4.6, -4.5, 2.3), (1.6, -0.6, 1.0), 62)


def foto(cam, nombre, llave, recorte=None, reusar=False):
    if reusar and os.path.exists(os.path.join(V.SALIDA, nombre)):
        return os.path.join(V.SALIDA, nombre)
    desde = time.time()
    with contextlib.suppress(OSError):
        os.utime(llave)
    escena = bpy.context.scene
    r = escena.render
    escena.camera = cam
    r.resolution_x, r.resolution_y, r.resolution_percentage = V.ANCHO, V.ALTO, 100
    r.use_border = r.use_crop_to_border = recorte is not None
    if recorte:
        r.border_min_x, r.border_min_y, r.border_max_x, r.border_max_y = recorte
        r.resolution_percentage = round(100 / (recorte[2] - recorte[0]))
    r.image_settings.file_format = 'PNG'
    r.filepath = os.path.join(V.SALIDA, nombre)
    bpy.ops.render.render(write_still=True)
    print(f'[inicio] {nombre}  {time.time() - desde:.0f} s', flush=True)
    return r.filepath


def reemplazar(mod):
    """Esconde la pieza de hoy y arma la propia en su caja: lo mismo que `vista_previa.contexto`."""
    P = mod.PREVIA
    prefijos = tuple(P['actual']) if isinstance(P['actual'], (list, tuple)) else (P['actual'],)
    actuales = [o for o in bpy.data.objects if o.name.startswith(prefijos)]
    _, lo, hi = comun.medir(actuales)
    for o in actuales:
        o.hide_render = o.hide_viewport = True
    lugar, giro = mod.ubicar(lo, hi) if hasattr(mod, 'ubicar') else (((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]), 0.0)
    propios = mod.construir(P['nombre'], lugar=lugar, giro=giro, col=bpy.data.collections['Cuarto'])
    bpy.context.view_layer.update()
    for o in propios:
        if o.type == 'MESH' and o.name.endswith('_pantalla'):
            if 'azulejo' in P:
                V.azulejo(o, P['azulejo'])
            ida = o.matrix_world.to_3x3() @ Vector((0, 1, 0))
            T.luz(f'brillo_{o.name}', 'AREA', o.matrix_world.translation + ida * 0.05, 6, (0.55, 0.7, 1.0),
                  rot=ida.to_track_quat('-Z', 'Y').to_euler(), size=0.45)
    return propios


def hoja(claves, fotos):
    ancho, alto, cabeza = V.ANCHO, V.ALTO, 64
    lienzo = np.zeros((cabeza + 2 * alto, 2 * ancho, 4), np.float32)
    lienzo[..., :3], lienzo[..., 3] = (0.05, 0.05, 0.06), 1
    V.escribir(lienzo, f'DESDE LA PORTADA (cam_inicio)   reemplazadas: {", ".join(claves)}   |   abajo, el rincón renderizado a ese tamaño',
               16, 12, 30, fondo=None)
    for fila, sufijo in enumerate(('', '-recorte')):
        y = cabeza + fila * alto
        lienzo[y:y + alto, :ancho] = V.escalar(V.leer(fotos[f'actual{sufijo}']), ancho, alto)
        lienzo[y:y + alto, ancho:] = V.escalar(V.leer(fotos[f'propia{sufijo}']), ancho, alto)
        lienzo[y:y + alto, ancho - 2:ancho + 2, :3] = (0.05, 0.05, 0.06)
        V.escribir(lienzo, 'ACTUAL (de terceros)', 16, y + 12, 26, color=(1.0, 0.75, 0.55))
        V.escribir(lienzo, 'PROPIAS', ancho + 16, y + 12, 26, color=(0.6, 1.0, 0.7))
    V.guardar(lienzo, os.path.join(V.SALIDA, 'inicio-hoja.png'))


def main():
    claves = [a for a in V.ARGS if a in V.PIEZAS] or list(V.PIEZAS)
    ruta = V.ruta_cuarto()
    if not os.path.exists(ruta):
        raise SystemExit(f'No está {ruta}')
    os.makedirs(V.SALIDA, exist_ok=True)
    with V.candado() as llave:
        bpy.ops.wm.open_mainfile(filepath=ruta)
        T.IMAGENES.clear()
        T.TILES.clear()
        bpy.context.scene.frame_set(60)
        V.cycles(int(V.opcion('--muestras', 64)))
        cam = bpy.data.objects.get('cam_inicio') or V.camara('cam_inicio', *INICIO)
        reusar = '--reusar-actual' in V.ARGS
        fotos = {'actual': foto(cam, 'inicio-actual.png', llave, reusar=reusar),
                 'actual-recorte': foto(cam, 'inicio-actual-recorte.png', llave, RECORTE, reusar)}
        comun.preparar()
        for clave in claves:
            reemplazar(importlib.import_module(f'propios.juego.{V.PIEZAS[clave]}'))
        fotos['propia'] = foto(cam, 'inicio-propia.png', llave)
        fotos['propia-recorte'] = foto(cam, 'inicio-propia-recorte.png', llave, RECORTE)
        hoja(claves, fotos)


if __name__ == '__main__':
    main()
