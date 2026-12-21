"""Restaura la ficha desde el GLB pintado de 5848957, sin volver a hornearlo.

blender -b --factory-startup --python-exit-code 1 --python scripts/mate-inspeccion.py -- --salida blender/salida/rev14-3
La salida contiene el GLB listo para publicar y su ficha de medidas.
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--salida', type=Path, required=True)
    salida = parser.parse_args(sys.argv[sys.argv.index('--') + 1:]).salida.resolve()
    salida.mkdir(parents=True, exist_ok=True)
    datos = json.loads(subprocess.check_output(INTERCAMBIO, cwd=RAIZ))
    posiciones, normales, uvs = (datos[k] for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
    escala, origen = datos['escala'], datos['origen']
    # Ejes del GLB: Y vertical. Agrupar por posición reúne las costuras del atlas.
    def metros(p):
        return tuple(x * s + o for x, s, o in zip(p, escala, origen))

    puntos = [metros(p) for p in posiciones]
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
    resto = set(puntos) - cuerpo - bombilla
    yerba = componente(max(resto, key=lambda p: p[1]))
    caras_cuerpo = [f for f in caras if puntos[f[0]] in cuerpo]
    caras_bombilla = [f for f in caras if puntos[f[0]] in bombilla]
    caras_yerba = [f for f in caras if puntos[f[0]] in yerba]

    # Conservar la sección, el pico chato y su pintura. Retraer 12 mm los dos
    # primeros anillos hacia el eje; los cinco anillos de arriba quedan fijos.
    rumbo = math.radians(40)
    for i, (x, y, z) in enumerate(puntos):
        if (x, y, z) in bombilla and y < 0.135:
            posiciones[i][0] -= 0.012 * math.cos(rumbo) / escala[0]
            posiciones[i][2] += 0.012 * math.sin(rumbo) / escala[2]

    # Dos contornos abiertos en la copa: el pie y la pared bajo la yerba.
    # Invertir el sentido de cada arista del borde da la normal saliente.
    def lados(f):
        a, b, c = f
        return ((a, b), (b, c), (c, a))

    def clave(a, b):
        return tuple(sorted((puntos[a], puntos[b])))

    usos = Counter(clave(a, b) for f in caras_cuerpo for a, b in lados(f))
    borde = [(b, a) for f in caras_cuerpo for a, b in lados(f) if usos[clave(a, b)] == 1]
    assert len(borde) == 56
    pie = [puntos[a] for a, b in borde if puntos[a][1] < .001]
    cx, cz = (sum(p[eje] for p in pie) / len(pie) for eje in (0, 2))
    # Tomar cuero del interior de una isla del pie para pintar las caras nuevas.
    muestra = next(f for f in caras_cuerpo if max(puntos[i][1] for i in f) < .003)
    uv = [sum(uvs[i][eje] for i in muestra) / 3 for eje in (0, 1)]
    for a, b in borde:
        altura = 0 if puntos[a][1] < .001 else .040
        centro = [(v - o) / s for v, o, s in zip((cx, altura, cz), origen, escala)]
        pa, pb = (Vector(posiciones[i]) for i in (a, b))
        normal = list((pb - pa).cross(Vector(centro) - pa).normalized())
        f = list(range(len(posiciones), len(posiciones) + 3))
        posiciones.extend([posiciones[a], posiciones[b], centro])
        normales.extend([normal] * 3)
        uvs.extend([uv] * 3)
        indices.extend(f)
        caras_cuerpo.append(f)

    # Medir ya sobre la cuadrícula de 16 bits que realmente recibe el visor.
    puntos = [metros([round(x * 32767) / 32767 for x in p]) for p in posiciones]
    assert set(Counter(clave(a, b) for f in caras_cuerpo for a, b in lados(f)).values()) == {2}
    def arbol(caras):
        return BVHTree.FromPolygons(puntos, caras, all_triangles=True)

    tubo = arbol(caras_bombilla)
    assert not tubo.overlap(arbol(caras_cuerpo)), 'La bombilla atraviesa la copa'
    assert tubo.overlap(arbol(caras_yerba)), 'La bombilla no entra en la yerba'
    # Comprobar el cruce con planos horizontales en toda la altura de la virola.
    radios = []
    for f in caras_bombilla:
        for a, b in lados(f):
            p, q = puntos[a], puntos[b]
            for y in (.089, .1238):
                if min(p[1], q[1]) <= y <= max(p[1], q[1]) and p[1] != q[1]:
                    t = (y - p[1]) / (q[1] - p[1])
                    radios.append(math.hypot(p[0]+t*(q[0]-p[0])-cx, p[2]+t*(q[2]-p[2])-cz))
    holgura = .0466 * math.cos(math.pi / 28) - max(radios)
    assert holgura > .003

    subprocess.run([*INTERCAMBIO, str(salida / 'mate-equipo.glb')], cwd=RAIZ,
                   input=json.dumps(datos).encode(), check=True)
    ficha = json.loads(subprocess.check_output(['git', 'show', '5848957:public/models/objetos/mate-equipo.json'], cwd=RAIZ))
    caja = [round(max(eje) - min(eje), 4) for eje in zip(*puntos)]
    assert caja == ficha['caja']
    ficha['triangulos'] = len(indices) // 3
    (salida / 'mate-equipo.json').write_text(json.dumps(ficha, indent=1), encoding='utf-8')
    print(f"Copa cerrada, bombilla dentro de la yerba, holgura mínima {holgura*1000:.2f} mm. {ficha}")


if __name__ == '__main__':
    main()
