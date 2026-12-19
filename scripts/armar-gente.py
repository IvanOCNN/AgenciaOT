"""
Arma el cuerpo de un integrante sobre MPFB: el humano de MakeHuman (CC0) con las
medidas de `gente_mpfb.py`, el esqueleto `mixamo` de MPFB y sus pesos.

    blender --background --python scripts/armar-gente.py -- fabricio

Deja `blender/salida/gente/<quien>-cuerpo.blend`: la malla entera (sin los
ayudantes de MakeHuman, con los targets horneados) y el esqueleto en reposo.
Es la base de la ropa, de la textura y de las poses. Ver specs/personajes.md,
«Los cuatro sobre MPFB».
"""
import importlib.util
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

from bl_ext.user_default.mpfb.services.humanservice import HumanService  # pyright: ignore
from bl_ext.user_default.mpfb.services.targetservice import TargetService  # pyright: ignore
from bl_ext.user_default.mpfb.services.locationservice import LocationService  # pyright: ignore

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUIEN = ARGS[0]
ARCHIVO = ARGS[1] if len(ARGS) > 1 else f'{QUIEN}-cuerpo.blend'
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'gente')

spec = importlib.util.spec_from_file_location('gente_mpfb', os.path.join(RAIZ, 'scripts', 'gente_mpfb.py'))
gente = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gente)
P = gente.GENTE[QUIEN]


def macros():
    d = TargetService.get_default_macro_info_dict()
    d.update({k: v for k, v in P['macros'].items() if k != 'race'})
    d['race'] = dict(P['macros']['race'])
    return d


def humano(escala):
    h = HumanService.create_human(feet_on_ground=True, scale=escala, macro_detail_dict=macros())
    for t, w in P['targets'].items():
        TargetService.load_target(h, TargetService.target_full_path(t), weight=w)
    return h


def alto(h):
    """La altura del cuerpo sin los ayudantes (pelo, ropa ajustada, ojos)."""
    gi = h.vertex_groups['body'].index
    dg = bpy.context.evaluated_depsgraph_get()
    for m in h.modifiers:
        m.show_viewport = False
    me = h.evaluated_get(dg).to_mesh()
    z = [me.vertices[v.index].co.z for v in h.data.vertices
         if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    h.evaluated_get(dg).to_mesh_clear()
    for m in h.modifiers:
        m.show_viewport = True
    return max(z) * h.matrix_world.to_scale().z


def medir(h):
    """Lo que la ropa y el pelo necesitan de la cabeza, antes de borrar los ayudantes."""
    for mod in h.modifiers:
        mod.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    co = h.evaluated_get(dg).to_mesh().vertices
    def en(grupo):
        gi = h.vertex_groups[grupo].index
        return np.mean([co[v.index].co for v in h.data.vertices
                        if any(g.group == gi and g.weight > 0.5 for g in v.groups)], axis=0)
    m = {k: [round(float(x), 5) for x in en(g)] for k, g in
         (('ojo_i', 'joint-l-eye'), ('ojo_d', 'joint-r-eye'), ('cabeza', 'joint-head'), ('cabeza2', 'joint-head-2'),
          ('mandibula', 'joint-jaw'), ('cuello', 'joint-neck'))}
    h.evaluated_get(dg).to_mesh_clear()
    for mod in h.modifiers:
        mod.show_viewport = True
    h['medidas'] = __import__('json').dumps(m)


def sin_ayudantes(h):
    """Hornea los targets y borra lo que no es cuerpo: los ayudantes de MakeHuman."""
    bpy.context.view_layer.objects.active = h
    bpy.ops.object.select_all(action='DESELECT')
    h.select_set(True)
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    gi = h.vertex_groups['body'].index
    fuera = [v.index for v in h.data.vertices
             if not any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(h.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in fuera], context='VERTS')
    bm.to_mesh(h.data)
    bm.free()
    for m in list(h.modifiers):
        if m.type == 'MASK':
            h.modifiers.remove(m)
    # Los grupos de MakeHuman que no son huesos no hacen falta.
    huesos = {b.name for b in h.parent.data.bones} if h.parent else set()
    for g in list(h.vertex_groups):
        if g.name not in huesos:
            h.vertex_groups.remove(g)


def activos(h):
    """Los ojos y el calzado de MakeHuman (CC0), calzados al cuerpo y pesados al esqueleto."""
    datos = LocationService.get_user_data()
    hechos = {}
    for tipo, carpeta, nombre in (('Eyes', 'eyes', 'low-poly'), ('Clothes', 'clothes', P.get('calzado', 'shoes06'))):
        if not nombre:
            continue
        o = HumanService.add_mhclo_asset(os.path.join(datos, carpeta, nombre, nombre + '.mhclo'), h,
                                         asset_type=tipo, subdiv_levels=0, material_type='MAKESKIN')
        for m in list(o.modifiers):
            if m.type != 'ARMATURE':
                o.modifiers.remove(m)
        o.name = f'{QUIEN}_' + ('ojos' if tipo == 'Eyes' else 'zapatillas')
        hechos[tipo] = o
    return hechos


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    h = humano(0.1)
    escala = 0.1 * P['altura'] / alto(h)
    bpy.data.objects.remove(h)
    h = humano(escala)
    rig = HumanService.add_builtin_rig(h, 'mixamo')
    extras = activos(h)
    # Calzado, la suela queda bajo el piso: se sube todo lo que mide.
    if 'Clothes' in extras:
        sube = -min((extras['Clothes'].matrix_world @ v.co).z for v in extras['Clothes'].data.vertices)
        rig.location.z += sube
        for o in [h, *extras.values()]:
            if o.parent is None:
                o.location.z += sube
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT')
        for o in [rig, h, *extras.values()]:
            o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    elif P.get('suela'):
        # Calzado propio (ojotas): el cuerpo sube lo que mide su suela.
        rig.location.z += P['suela']
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT')
        for o in [rig, h, *extras.values()]:
            o.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    medir(h)
    sin_ayudantes(h)
    h.name = f'{QUIEN}_alto'
    rig.name = f'{QUIEN}_esqueleto'
    co = np.array([v.co for v in h.data.vertices])
    print(f'[gente] {QUIEN}: {len(h.data.polygons)} caras, alto {co[:, 2].max():.3f} m, '
          f'{len(rig.data.bones)} huesos')
    os.makedirs(SALIDA, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SALIDA, ARCHIVO))


main()
