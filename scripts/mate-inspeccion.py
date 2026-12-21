"""Ajusta la bombilla sobre la copa pintada y cerrada del GLB de inspección.

blender -b --factory-startup --python-exit-code 1 --python scripts/mate-inspeccion.py -- --salida blender/salida/parte15-3
"""
import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import subprocess
import sys

from mathutils import Vector
from mathutils.bvhtree import BVHTree

RAIZ = Path(__file__).resolve().parents[1]
INTERCAMBIO = ['node', 'scripts/mate-inspeccion-glb.mjs']


def camino(cx, cz):
    """Centros y tangentes en metros locales del GLB (Y arriba)."""
    rumbo = math.radians(40)
    radial = Vector((math.cos(rumbo), 0, -math.sin(rumbo)))
    vertical = Vector((0, 1, 0))
    # Perfil común de la mesa, la ficha y la mano. Radio y altura en
    # metros, tangente en grados. El cuello sólo se curva al llegar al pico.
    perfil = json.loads((RAIZ / 'scripts/propios/cafe/bombilla.json').read_text(encoding='utf-8'))
    for radio, altura, grados in perfil:
        centro = Vector((cx, altura, cz)) + radial * radio
        inclinacion = math.radians(grados)
        yield centro, vertical * math.cos(inclinacion) + radial * math.sin(inclinacion)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--salida', type=Path, required=True)
    salida = parser.parse_args(sys.argv[sys.argv.index('--') + 1:]).salida.resolve()
    salida.mkdir(parents=True, exist_ok=True)
    datos = json.loads(subprocess.check_output(INTERCAMBIO, cwd=RAIZ))
    posiciones, normales = datos['POSITION'], datos['NORMAL']
    escala, origen = datos['escala'], datos['origen']
    assert len(set(escala)) == 1
    puntos = [tuple(x*s+o for x, s, o in zip(p, escala, origen)) for p in posiciones]
    indices = datos['indices']
    caras = [indices[i:i+3] for i in range(0, len(indices), 3)]
    vecinos = defaultdict(set)
    for a, b, c in caras:
        for i, j in ((a, b), (b, c), (c, a)):
            vecinos[puntos[i]].add(puntos[j])
            vecinos[puntos[j]].add(puntos[i])

    def componente(semilla):
        vistos, cola = {semilla}, [semilla]
        while cola:
            nuevos = vecinos[cola.pop()] - vistos
            vistos.update(nuevos)
            cola.extend(nuevos)
        return vistos

    cuerpo = componente(min(puntos, key=lambda p: p[1]))
    bombilla = componente(max(puntos, key=lambda p: p[1]))
    yerba = componente(max(set(puntos) - cuerpo - bombilla, key=lambda p: p[1]))
    caras_cuerpo = [f for f in caras if puntos[f[0]] in cuerpo]
    caras_bombilla = [f for f in caras if puntos[f[0]] in bombilla]
    caras_yerba = [f for f in caras if puntos[f[0]] in yerba]
    bordes = Counter(tuple(sorted((puntos[a], puntos[b]))) for f in caras_cuerpo
                     for a, b in zip(f, f[1:] + f[:1]))
    assert set(bordes.values()) == {2}, 'Hay un borde abierto en la copa'
    pie = [p for p in cuerpo if p[1] < .001]
    cx, cz = ((min(p[i] for p in pie) + max(p[i] for p in pie))/2 for i in (0, 2))

    # Las costuras del atlas duplican vértices: mover juntas todas sus copias.
    copias = defaultdict(list)
    for i, p in enumerate(puntos):
        if p in bombilla:
            copias[p].append(i)
    orden = sorted(bombilla, key=lambda p: p[1])
    assert len(orden) == 42
    centros = []
    for k, (destino, tangente) in enumerate(camino(cx, cz)):
        anillo = orden[6*k:6*k+6]
        centro = sum(map(Vector, anillo), Vector()) / 6
        centros.append([copias[p][0] for p in anillo])
        # Dos radios no paralelos definen el plano de la sección hexagonal.
        radial = Vector(anillo[0]) - centro
        costado = max((Vector(p)-centro for p in anillo), key=lambda v: radial.cross(v).length)
        anterior = radial.cross(costado).normalized()
        if anterior.y < 0:
            anterior.negate()
        # Al repetir sobre el GLB publicado, respetar el redondeo de sus anillos.
        if (destino - centro).length < .000004 and (anterior - tangente).length < .003:
            continue
        giro = anterior.rotation_difference(tangente)
        for p in anillo:
            nuevo = destino + giro @ (Vector(p) - centro)
            for i in copias[p]:
                posiciones[i] = [(v-o)/s for v, o, s in zip(nuevo, origen, escala)]
                normales[i] = list((giro @ Vector(normales[i])).normalized())

    # Chequear después de cuantizar, sobre la misma grilla que verá el visor.
    puntos = [tuple(round(v*32767)/32767*s+o for v, s, o in zip(p, escala, origen)) for p in posiciones]
    def arbol(f):
        return BVHTree.FromPolygons(puntos, f, all_triangles=True)

    tubo = arbol(caras_bombilla)
    pared = arbol(caras_cuerpo)
    assert not tubo.overlap(pared), 'La bombilla atraviesa la copa'
    assert tubo.overlap(arbol(caras_yerba)), 'La bombilla no entra en la yerba'
    # Medir contra la virola real. Su perfil se ensancha al llegar al borde
    # y la sección de la bombilla en contacto queda entre dos anillos.
    distancias = []
    for f in caras_bombilla:
        for a, b in zip(f, f[1:] + f[:1]):
            p, q = puntos[a], puntos[b]
            for y in (.120, .1215, .122, .1238):
                if min(p[1], q[1]) <= y <= max(p[1], q[1]) and p[1] != q[1]:
                    t = (y-p[1])/(q[1]-p[1])
                    distancias.append(pared.find_nearest(Vector(p).lerp(Vector(q), t))[3])
    holgura = min(distancias)
    assert .0001 < holgura < .001, f'Apoyo fuera de tolerancia: {holgura*1000:.2f} mm'
    for anillo in centros:
        print('Centro GLB:', tuple(round(sum(puntos[i][e] for i in anillo)/6, 6) for e in range(3)))
    subprocess.run([*INTERCAMBIO, str(salida / 'mate-equipo.glb')], cwd=RAIZ,
                   input=json.dumps(datos).encode(), check=True)
    ficha = json.loads((RAIZ / 'public/models/objetos/mate-equipo.json').read_text(encoding='utf-8'))
    ficha['caja'] = [round(max(eje) - min(eje), 4) for eje in zip(*puntos)]
    assert len(indices) // 3 == ficha['triangulos']
    (salida / 'mate-equipo.json').write_text(json.dumps(ficha, indent=1), encoding='utf-8')
    print(f"Copa cerrada, bombilla dentro de la yerba, holgura mínima {holgura*1000:.2f} mm. {ficha}")


if __name__ == '__main__':
    main()
