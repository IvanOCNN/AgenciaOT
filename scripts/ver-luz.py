"""
Fotos de Cycles del estudio con otro reparto de luz, para calibrar antes de hornear.

    blender blender/salida/cuarto/cuarto.blend --background --python scripts/ver-luz.py -- d:1:1 a:20:1 b:6.6:1.25

Cada variante es `nombre:relleno:lámparas`, los dos factores de `taller.atenuar`
sobre lo que trae `cuarto.blend`, que ya tiene el relleno al 5% (`RELLENO` en
`armar-cuarto.py`): 20 lo devuelve al de antes, 6,6 lo deja en un tercio. Deja `blender/salida/luz/foto-<vista>-<nombre>.png`
a 640 × 360 y sin curva de película, como el sitio antes del tono. No guarda nada.
"""

import os
import sys

import bpy  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'luz')
VISTAS = ('inicio', 'servicios', 'equipo')


def placa(escena):
    """CUDA antes que OptiX: en la 1050 Ti el kernel de OptiX no compila."""
    escena.render.engine = 'CYCLES'
    pref = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ('CUDA', 'OPTIX', 'HIP', 'ONEAPI'):
        try:
            pref.compute_device_type = tipo
        except TypeError:
            continue
        pref.get_devices()
        if any(d.type == tipo for d in pref.devices):
            for d in pref.devices:
                d.use = d.type in (tipo, 'CPU')
            escena.cycles.device = 'GPU'
            return


def main():
    pedidos = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['a:1:1']
    os.makedirs(SALIDA, exist_ok=True)
    escena = bpy.context.scene
    placa(escena)
    escena.cycles.samples = 64
    escena.cycles.use_denoising = True
    escena.view_settings.view_transform, escena.view_settings.look = 'Standard', 'None'
    escena.render.resolution_x, escena.render.resolution_y, escena.render.resolution_percentage = 640, 360, 100

    luces = [(o, o.data.energy) for o in bpy.data.objects if o.type == 'LIGHT']
    fuerza = escena.world.node_tree.nodes['Background'].inputs['Strength']
    mundo = fuerza.default_value
    for pedido in pedidos:
        nombre, relleno, lamparas = pedido.split(':')
        relleno, lamparas = float(relleno), float(lamparas)
        for o, base in luces:
            o.data.energy = base * (relleno if o.get('ot_relleno') else lamparas)
        fuerza.default_value = mundo * relleno
        for vista in VISTAS:
            escena.camera = bpy.data.objects[f'cam_{vista}']
            escena.render.filepath = os.path.join(SALIDA, f'foto-{vista}-{nombre}.png')
            bpy.ops.render.render(write_still=True)
            print(f'[ver-luz] {vista} {nombre}: relleno ×{relleno:g}, lámparas ×{lamparas:g}', flush=True)


main()
