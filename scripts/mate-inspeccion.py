"""
Mate de inspección de Equipo, con pie cerrado y bombilla dentro de la yerba.

blender --background --factory-startup --python scripts/mate-inspeccion.py -- --salida blender/salida/mate-inspeccion
node scripts/propios/cafe/empacar-objeto.mjs blender/salida/mate-inspeccion/mate-equipo-crudo.glb public/models/objetos/mate-equipo.glb
Copiar mate-equipo.json de la misma salida. Sólo se rehace el de inspección.
"""
import argparse
import importlib.util
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, 'scripts'))
sys.path.insert(0, os.path.join(RAIZ, 'scripts', 'propios', 'cafe'))

from propios.cafe import cafe_comun as C
from propios.cafe import mate as original
import taller as T

# Reusar el despliegue, horneado, color y exportación de inspección.
spec = importlib.util.spec_from_file_location('objetos_estante', os.path.join(RAIZ, 'scripts', 'objetos-estante.py'))
estante = importlib.util.module_from_spec(spec)
spec.loader.exec_module(estante)


def cuero():
    m = C.mat('cuero_negro')
    t = m.node_tree
    n = t.nodes
    ruido = n.new('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = 490
    ruido.inputs['Detail'].default_value = 2
    coord = n.new('ShaderNodeTexCoord')
    rampa = n.new('ShaderNodeValToRGB')
    rampa.color_ramp.elements[0].position = 0.17
    rampa.color_ramp.elements[0].color = (0.019, 0.017, 0.016, 1)
    rampa.color_ramp.elements[1].position = 0.84
    rampa.color_ramp.elements[1].color = (0.043, 0.039, 0.036, 1)
    t.links.new(coord.outputs['Object'], ruido.inputs['Vector'])
    t.links.new(ruido.outputs['Fac'], rampa.inputs['Fac'])
    t.links.new(rampa.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m


def cuerpo(centro):
    # Fondo con un leve rebaje y aro de apoyo, pared de la calabaza, virola
    # y retorno interior. Los dos extremos del perfil cierran en el eje.
    perfil = [
        (0, 0.0028, 0), (0.0215, 0.0028), (0.024, 0.0016),
        (0.0255, 0.0000), (0.028, 0.0000), (0.0300, 0.0020),
        (0.0310, 0.0100), (0.0280, 0.0140), (0.0300, 0.0220),
        (0.0380, 0.0400), (0.0450, 0.0600), (0.0490, 0.0780),
        (0.0500, 0.0890), (0.0506, 0.0895, 1), (0.0512, 0.0925),
        (0.0508, 0.0935, 2), (0.0518, 0.1175), (0.0523, 0.1185, 1),
        (0.0527, 0.1215), (0.0502, 0.1238), (0.0478, 0.1215),
        (0.0466, 0.1000, 0), (0.0435, 0.0780), (0.0390, 0.0600),
        (0.0320, 0.0410), (0.0220, 0.0270), (0.0, 0.0220),
    ]
    return C.torno('mate_equipo_cuerpo', perfil, [cuero(), C.mat('alpaca'), C.mat('alpaca_osc')],
                   lados=64, vivos=(3, 4, 6, 13, 14, 17, 18, 19, 20), lugar=centro)


def greca(centro):
    # Un anillo continuo de alpaca, sin el corte de comienzo y fin.
    dientes, lados = 18, 8
    puntos = []
    for k in range(dientes * 2):
        a = 2 * math.pi * k / (dientes * 2)
        z = 0.0985 if k % 2 == 0 else 0.1125
        r = 0.0508 + (0.0518 - 0.0508) * (z - 0.0935) / (0.1175 - 0.0935) + 0.0007
        puntos.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    vs, cs = [], []
    for i, p in enumerate(puntos):
        radial = Vector((p.x, p.y, 0)).normalized()
        tangente = (puntos[(i + 1) % len(puntos)] - puntos[i - 1]).normalized()
        lado = tangente.cross(radial).normalized()
        for k in range(lados):
            a = 2 * math.pi * k / lados
            vs.append(tuple(p + 0.00105 * (math.cos(a) * radial + math.sin(a) * lado)))
        for k in range(lados):
            a = i * lados + k
            b = i * lados + (k + 1) % lados
            c = ((i + 1) % len(puntos)) * lados + (k + 1) % lados
            d = ((i + 1) % len(puntos)) * lados + k
            cs.append((a, b, c, d))
    return T.malla('mate_equipo_greca', vs, cs, C.mat('alpaca'), col=bpy.context.collection,
                   lugar=centro, liso=True, cerrada=True)


def yerba(centro, direccion):
    # La yerba ocupa el interior, con pendiente hacia el hueco de cebado.
    # La malla tiene cara inferior y lateral, ocultas por la calabaza.
    perfil = [(0, 0.094), (0.042, 0.094), (0.0487, 0.1105),
              (0.036, 0.112), (0.024, 0.113), (0.012, 0.1135), (0, 0.1135)]
    o = C.torno('mate_equipo_yerba', perfil, C.mat('yerba'), lados=24, lugar=centro)
    for vert in o.data.vertices:
        p = vert.co
        if p.z < 0.106:
            continue
        r = math.hypot(p.x, p.y)
        alto = -(p.x * direccion.x + p.y * direccion.y) / 0.049
        grano = math.sin(p.x * 913 + p.y * 577) * 0.0008 * min(1.0, r / 0.02)
        p.z += 0.0045 * alto + 0.006 * max(0, alto) * math.sin(math.pi * min(1, r / 0.049)) + grano
    estante._yerba([o])
    # Más superficie útil y menos saturación que el verde plano del modelo anterior.
    m = o.data.materials[0]
    rampa = next(n for n in m.node_tree.nodes if n.type == 'VALTORGB')
    colores = [(0.042, 0.055, 0.016), (0.13, 0.16, 0.047), (0.23, 0.23, 0.087), (0.38, 0.31, 0.14)]
    for e, color in zip(rampa.color_ramp.elements, colores):
        e.color = (*color, 1)
    return o


def bombilla(centro, direccion):
    # En el nivel de la virola (z=0,124 m) sigue cerca del eje. El tramo
    # inclinado empieza por encima de la yerba y de la boca de alpaca.
    perfil = [(0.0080, 0.054), (0.0120, 0.081), (0.0180, 0.110),
              (0.0230, 0.128), (0.0380, 0.151), (0.0610, 0.182),
              (0.0880, 0.214), (0.1080, 0.237), (0.1170, 0.245),
              (0.1300, 0.251)]
    camino = [(r * direccion.x, r * direccion.y, z) for r, z in perfil]
    curva = C.curva(camino, pasos=4)
    # La sección se aplana en el pico, conservando una base tubular.
    escalas = []
    for i in range(len(curva)):
        k = max(0, (i / (len(curva)-1) - .83) / .17)
        escalas.append((1 - .42*k, 1 + .55*k))
    return C.barrido('mate_equipo_bombilla', curva, C.circulo(.0034, 12), C.mat('alpaca'),
                     escalas=escalas, suave=True, tapas=True, lugar=centro)


def bvh(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    arbol = BVHTree.FromBMesh(bm)
    abiertos = sum(not e.is_manifold for e in bm.edges)
    bm.free()
    return arbol, abiertos


def validar(piezas):
    bpy.context.view_layer.update()
    c, g, y, b = piezas
    arbol_c, abiertos_c = bvh(c)
    arbol_b, abiertos_b = bvh(b)
    assert abiertos_c == 0 and abiertos_b == 0, 'Fondo o bombilla abiertos'
    assert bvh(g)[1] == 0 and bvh(y)[1] == 0, 'Greca o yerba abiertas'
    assert not arbol_c.overlap(arbol_b), 'La bombilla atraviesa la pared'
    assert bvh(y)[0].overlap(arbol_b), 'La bombilla no nace en la yerba'
    # Los vértices de la bombilla entre los dos filetes están lejos de la virola.
    radios = [math.hypot(v.co.x, v.co.y) for v in b.data.vertices if .089 <= v.co.z <= .124]
    assert radios and max(radios) < .037, 'La bombilla pasa demasiado cerca de la virola'
    assert abs(min(v.co.z for v in c.data.vertices)) < 1e-6
    print('[mate] fondo y bombilla cerrados; 0 cruces con la pared; holgura radial de la virola',
          round((.0478 - max(radios))*1000, 2), 'mm', flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--salida', required=True)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
    salida = os.path.abspath(args.salida)
    os.makedirs(salida, exist_ok=True)
    estante.SALIDA = salida
    lugares = estante.lugares_del_estudio(['mate_2_mate', 'mate_2_termo'])
    assert 'mate_2_mate' in lugares and 'mate_2_termo' in lugares
    print('[termo] matriz original', [list(fila) for fila in lugares['mate_2_termo']], flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    T.IMAGENES.clear()
    # El constructor del estudio centra la pareja. Recuperar ese origen
    # permite modificar la taza sin moverla respecto del termo de la mesa.
    viejas = original.construir('mate_2')
    base = next(o for o in viejas if o.name == 'mate_2_mate')
    xs, ys = [p.co.x for p in base.data.vertices], [p.co.y for p in base.data.vertices]
    centro = Vector(((min(xs)+max(xs))/2, (min(ys)+max(ys))/2, 0))
    termo = next(o for o in viejas if o.name == 'mate_2_termo')
    tx = [p.co.x for p in termo.data.vertices]
    ty = [p.co.y for p in termo.data.vertices]
    eje_termo = ((min(tx)+max(tx))/2, (min(ty)+max(ty))/2, 0)
    # El prop animado tiene el pico hacia +X y el asa hacia +Z. El constructor
    # del termo tiene el pico hacia +X y el asa hacia -Y (los mismos ejes).
    pos_termo = estante.en_el_estudio(lugares['mate_2_termo'], eje_termo, vuelta=0)
    print('[termo] centro del cuerpo y giro para prop-termo.glb', pos_termo, flush=True)
    for o in viejas:
        bpy.data.objects.remove(o, do_unlink=True)
    a = math.radians(220)
    direccion = Vector((math.cos(a), math.sin(a), 0))
    piezas = [cuerpo(centro), greca(centro), yerba(centro, direccion), bombilla(centro, direccion)]
    validar(piezas)
    o, caja, origen = estante.juntar('mate_equipo', piezas, math.pi)
    tris = sum(len(p.vertices)-2 for p in o.data.polygons)
    estante.desplegar(o, 1024)
    estante.exportar(o, 'mate-equipo', estante.pintar(estante.hornear(o, 1024)))
    datos = {'id': 'mate-equipo', 'caja': [round(float(caja[i]), 4) for i in (0, 2, 1)],
             'triangulos': tris, 'textura': 1024} | estante.en_el_estudio(lugares['mate_2_mate'], origen)
    with open(os.path.join(salida, 'mate-equipo.json'), 'w', encoding='utf-8') as f:
        json.dump(datos, f, indent=1)
    print('[mate] exportado', datos, flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(salida, 'mate-equipo.blend'))


if __name__ == '__main__':
    main()
