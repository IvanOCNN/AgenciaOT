"""
Avisa si el gato atraviesa algún mueble en algún momento de su vuelta.

Pone el estudio publicado y el gato de `origen/gato/gato.blend` en una escena
vacía y, en cada muestra de `muestras.json`, lo para donde dice el horario con
el clip y el segundo que tiene en el sitio. Cada vértice del gato se prueba con
la misma regla que la gente en `chequear-traspaso.py`.

    node scripts/gato/muestras-del-gato.mjs
    blender --background --factory-startup --python scripts/gato/chequear-gato.py

Deja el informe en `blender/salida/gato/traspaso.txt`. Ver specs/gato.md.
"""

import importlib.util
import json
import os

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'gato')
FPS = 30

espec = importlib.util.spec_from_file_location('traspaso', os.path.join(RAIZ, 'scripts', 'chequear-traspaso.py'))
traspaso = importlib.util.module_from_spec(espec)
espec.loader.exec_module(traspaso)


def armar():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SALIDA, 'cuarto-plano.glb'))
    with bpy.data.libraries.load(os.path.join(RAIZ, 'origen', 'gato', 'gato.blend')) as (de, a):
        a.objects = [n for n in de.objects]
        a.actions = [n for n in de.actions]
    for o in a.objects:
        bpy.context.scene.collection.objects.link(o)
    arm = next(o for o in a.objects if o.type == 'ARMATURE')
    malla = next(o for o in a.objects if o.type == 'MESH')
    for pb in arm.pose.bones:
        for c in pb.constraints:
            c.mute = True
    arm.animation_data_create()
    return arm, malla


def poner(arm, m):
    """El gato donde lo pone el sitio: three (x, y, z) es Blender (x, -z, y), y mira a -Y."""
    act = bpy.data.actions[m['clip']]
    if arm.animation_data.action is not act:
        arm.animation_data.action = act
        arm.animation_data.action_slot = act.slots[0]
    arm.location = (m['x'], -m['z'], m['y'])
    arm.rotation_mode = 'XYZ'
    arm.rotation_euler = (0, 0, m['rumbo'])
    f = m['tiempo'] * FPS
    bpy.context.scene.frame_set(int(f), subframe=f - int(f))


def grupo_de(malla):
    """El hueso que más pesa en cada vértice: para decir qué parte entra."""
    nombres = {g.index: g.name for g in malla.vertex_groups}
    out = []
    for v in malla.data.vertices:
        g = max(v.groups, key=lambda x: x.weight, default=None)
        out.append(nombres.get(g.group, '?') if g else '?')
    return out


def main():
    arm, malla = armar()
    dg = bpy.context.evaluated_depsgraph_get()
    obs = traspaso.obstaculos(dg, {malla})
    partes = grupo_de(malla)
    # MUESTRAS=otro.json prueba otras (por ejemplo, un gato puesto adrede adentro de un mueble).
    with open(os.environ.get('MUESTRAS') or os.path.join(SALIDA, 'muestras.json'), encoding='utf-8') as f:
        muestras = json.load(f)

    peor = {}
    for m in muestras:
        poner(arm, m)
        co = traspaso.vertices_mundo(malla, dg)
        lo, hi = co.min(axis=0), co.max(axis=0)
        for ob in obs:
            if np.any(ob['max'] + 0.01 < lo) or np.any(ob['min'] - 0.01 > hi):
                continue
            dentro = np.all((co >= ob['min'] - 1e-4) & (co <= ob['max'] + 1e-4), axis=1)
            for i in np.nonzero(dentro)[0]:
                v = Vector(co[i])
                hit = ob['bvh'].find_nearest(v, 0.5)
                if hit[0] is None:
                    continue
                punto, normal, _, dist = hit
                if dist <= ob['tol'] or (v - punto).dot(normal) >= 0:
                    continue
                if not traspaso.encerrado(ob['bvh'], v):
                    continue
                nombre = ob['obj'].name
                if nombre not in peor or dist > peor[nombre][0]:
                    peor[nombre] = (dist, partes[i], m)

    lineas = [f'{len(muestras)} muestras, cada {muestras[1]["t"] - muestras[0]["t"]:.2f} s de una vuelta de {muestras[-1]["t"]:.0f} s.']
    if not peor:
        lineas.append('El gato no atraviesa nada.')
    for nombre, (dist, parte, m) in sorted(peor.items(), key=lambda kv: -kv[1][0]):
        lineas.append(f'  MAL  {parte} {dist * 100:.1f} cm adentro de {nombre}, a los {m["t"]:.1f} s ({m["clip"]} {m["tiempo"]:.2f} s, en {m["x"]:.2f},{m["z"]:.2f})')
    informe = '\n'.join(lineas)
    print('\n' + informe)
    with open(os.path.join(SALIDA, 'traspaso.txt'), 'w', encoding='utf-8') as f:
        f.write(informe + '\n')


main()
