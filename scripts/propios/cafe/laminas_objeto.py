"""
Las láminas del piloto: la espresso suelta sobre negro, de frente y de perfil,
con el material sin luz (sólo la textura) y con tres luces simples, al lado de
la captura de referencia; y un recorte del tablero donde se tienen que leer los
manómetros y los botones, con la textura de 1024 y con la de 512.

    blender --background --factory-startup --python scripts/propios/cafe/laminas_objeto.py -- [--referencia <carpeta>]

Abre los `.glb` ya empacados (`empacar-objeto.mjs --webp --sin-meshopt`): lo
que se ve es la textura comprimida y la malla cuantizada, no la de Blender.
"""

import argparse
import json
import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from bpy_extras.object_utils import world_to_camera_view  # pyright: ignore[reportMissingImports]
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(AQUI)))
for carpeta in (os.path.join(RAIZ, 'scripts'), AQUI):
    if carpeta not in sys.path:
        sys.path.insert(0, carpeta)

import taller as T  # noqa: E402
import vista_previa as V  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'propios', 'cafe', 'objeto')
ANCHO, ALTO = 1280, 720
#: Hacia dónde queda la cámara —giro desde el frente, hacia la derecha de la máquina, y elevación, en grados— y
#: cuánto del alto del cuadro ocupa la máquina: lo que ocupa la de la referencia en cada captura.
VISTAS = {'frente': (9, 7, 0.47), 'perfil': (-58, 30, 0.62)}
#: De cada captura de referencia, el recorte 16:9 que tiene la máquina: (x, y, ancho, alto).
REFERENCIAS = {'frente': ('2-cafetera-frente.png', (8, 75, 1244, 700)), 'perfil': ('3-cafetera-perfil.png', (0, 85, 1242, 699))}


def importar(ruta):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=ruta)
    nuevos = [o for o in bpy.data.objects if o not in antes]
    bpy.context.view_layer.update()
    return next(o for o in nuevos if o.type == 'MESH')


def sin_luz(o):
    """El material que no mira las luces: la textura, y nada más."""
    imagen = next(n.image for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
    m = bpy.data.materials.new('sin_luz')
    t = m.node_tree
    t.nodes.clear()
    tex, emision, salida = (t.nodes.new(k) for k in ('ShaderNodeTexImage', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
    tex.image = imagen
    t.links.new(tex.outputs['Color'], emision.inputs['Color'])
    t.links.new(emision.outputs[0], salida.inputs['Surface'])
    return m


def encuadrar(cam, o, giro, elevacion, fraccion):
    """Aleja la cámara hasta que la máquina ocupe `fraccion` del alto, y la centra."""
    esc = bpy.context.scene
    esc.render.resolution_x, esc.render.resolution_y = ANCHO, ALTO
    g, e = math.radians(giro), math.radians(elevacion)
    hacia = Vector((math.sin(g) * math.cos(e), -math.cos(g) * math.cos(e), math.sin(e)))
    puntos = [o.matrix_world @ v.co for v in o.data.vertices]
    mira = sum(puntos, Vector()) / len(puntos)
    d = 4.0
    for _ in range(8):
        cam.location = mira + hacia * d
        cam.rotation_euler = T.apuntar(tuple(cam.location), tuple(mira))
        bpy.context.view_layer.update()
        vistos = [world_to_camera_view(esc, cam, p) for p in puntos]
        xs, ys = [v.x for v in vistos], [v.y for v in vistos]
        d *= (max(ys) - min(ys)) / fraccion
        # Lo que falte para que el centro de lo visto caiga en el centro del cuadro.
        corre = Vector(((max(xs) + min(xs)) / 2 - 0.5, (max(ys) + min(ys)) / 2 - 0.5))
        alto = 2 * d * math.tan(cam.data.angle_y / 2)
        derecha, arriba = cam.matrix_world.to_3x3() @ Vector((1, 0, 0)), cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
        mira = mira + derecha * (corre.x * alto * ANCHO / ALTO) + arriba * (corre.y * alto)
    cam.location = mira + hacia * d
    cam.rotation_euler = T.apuntar(tuple(cam.location), tuple(mira))


def tres_luces():
    luces = []
    for nombre, lugar, energia, color, lado in (
        ('principal', (-2.0, -2.3, 2.6), 120, (1.0, 0.96, 0.90), 1.8),
        ('relleno', (2.6, -1.8, 0.9), 30, (0.82, 0.89, 1.0), 2.4),
        ('contra', (1.4, 2.4, 2.3), 100, (1.0, 0.98, 0.95), 1.4),
    ):
        d = bpy.data.lights.new(nombre, 'AREA')
        d.energy, d.color, d.size = energia, color, lado
        l = bpy.data.objects.new(nombre, d)
        bpy.context.scene.collection.objects.link(l)
        l.location, l.rotation_euler = lugar, T.apuntar(lugar, (0, 0, 0.25))
        luces.append(l)
    return luces


def escalar(img, ancho, alto):
    """Bilineal, sin más: para llevar el recorte de la captura al tamaño de las nuestras."""
    h, w = img.shape[:2]
    y, x = (np.arange(alto) + 0.5) * h / alto - 0.5, (np.arange(ancho) + 0.5) * w / ancho - 0.5
    y0, x0 = np.clip(np.floor(y).astype(int), 0, h - 2), np.clip(np.floor(x).astype(int), 0, w - 2)
    fy, fx = np.clip(y - y0, 0, 1)[:, None, None], np.clip(x - x0, 0, 1)[None, :, None]
    a, b = img[y0][:, x0], img[y0][:, x0 + 1]
    c, d = img[y0 + 1][:, x0], img[y0 + 1][:, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--referencia', default=os.path.join(RAIZ, 'blender', 'salida', 'referencia', 'pedido-2026-12-11'))
    ap.add_argument('--muestras', type=int, default=48)
    ap.add_argument('--titulo', default='')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    with open(os.path.join(SALIDA, 'espresso-ot.json'), encoding='utf-8') as f:
        datos = json.load(f)
    lado = datos['lado']

    for viejo in list(bpy.data.objects):
        bpy.data.objects.remove(viejo)
    esc = bpy.context.scene
    V.cycles(args.muestras)
    mundo = bpy.data.worlds.new('negro')
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    esc.world = mundo

    grande = importar(os.path.join(SALIDA, f'espresso-ot-{lado}-webp.glb'))
    chica = importar(os.path.join(SALIDA, f'espresso-ot-{lado // 2}-webp.glb'))
    chica.hide_render = True
    con_luz, plano, plano_chico = grande.data.materials[0], sin_luz(grande), sin_luz(chica)
    luces = tres_luces()

    d = bpy.data.cameras.new('lamina')
    d.sensor_fit, d.angle_y, d.clip_start = 'VERTICAL', math.radians(24), 0.05
    cam = bpy.data.objects.new('lamina', d)
    esc.collection.objects.link(cam)

    pie = args.titulo or f'{datos["triangulos"]} triángulos · una textura de color de {lado}²'
    for vista, (giro, elevacion, fraccion) in VISTAS.items():
        encuadrar(cam, grande, giro, elevacion, fraccion)
        celdas, rotulos = [], []
        archivo, (x, y, w, h) = REFERENCIAS[vista]
        ruta = os.path.join(args.referencia, archivo)
        if os.path.exists(ruta):
            celdas.append(escalar(V.leer(ruta)[y:y + h, x:x + w], ANCHO, ALTO))
            rotulos.append('la referencia (captura del 2026-12-11)')
        for nombre, material, prendidas in (('sin-luz', plano, False), ('tres-luces', con_luz, True)):
            grande.data.materials[0] = material
            for l in luces:
                l.hide_render = not prendidas
            celdas.append(V.foto(cam, os.path.join(SALIDA, f'{vista}-{nombre}.png'), ANCHO, ALTO))
            rotulos.append('la nuestra, sin luz: sólo la textura' if not prendidas else 'la nuestra, con tres luces')
        hoja = V.con_rotulos(celdas, rotulos)
        V.guardar(np.concatenate([V.rotulo(f'Espresso OT, de {vista} — {pie}', hoja.shape[1], 54), hoja], axis=0),
                  os.path.join(SALIDA, f'lamina-{vista}.png'))

    # El recorte: de frente al tablero, 46 cm de ancho, sin luz. Arriba con la textura grande y abajo con la chica.
    tablero = Matrix(datos['tablero'])
    d = bpy.data.cameras.new('recorte')
    d.type, d.ortho_scale, d.clip_start = 'ORTHO', 0.46, 0.05
    ojo = bpy.data.objects.new('recorte', d)
    esc.collection.objects.link(ojo)
    ojo.matrix_world = tablero @ Matrix.Translation((-0.115, 0.0, 1.0))
    for l in luces:
        l.hide_render = True
    tiras = []
    for o, material, n in ((grande, plano, lado), (chica, plano_chico, lado // 2)):
        grande.hide_render, chica.hide_render = o is not grande, o is not chica
        o.data.materials[0] = material
        tira = V.foto(ojo, os.path.join(SALIDA, f'recorte-{n}.png'), 1600, 480)
        tiras += [V.rotulo(f'El tablero, 46 cm de ancho, sin luz — textura de {n}²', 1600), tira]
    V.guardar(np.concatenate(tiras, axis=0), os.path.join(SALIDA, 'lamina-recorte.png'))


if __name__ == '__main__':
    main()
