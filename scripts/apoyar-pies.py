"""IK de los clips propios. Se corre con Blender desde apoyar-pies.mjs."""
import json
import math
import sys
from pathlib import Path

from mathutils import Quaternion, Vector


def alinear(a, b):
    # rotation_difference pierde precisión en los giros de décimas de milímetro.
    eje = a.cross(b)
    return Quaternion(eje, math.atan2(eje.length, a.dot(b))) if eje.length else Quaternion()


def apoyar(puntos, giros, subir):
    """Dos segmentos rígidos. Conserva el plano de flexión y la orientación
    del calzado. Los datos vienen en metros del glTF, con Y hacia arriba."""
    cadera, rodilla, tobillo = map(Vector, puntos)
    pelvis, muslo, pierna, pie = [Quaternion((w, x, y, z)) for x, y, z, w in giros]
    meta = tobillo + Vector((0, subir, 0))
    eje = (meta - cadera).normalized()
    polo = rodilla - cadera
    frente = (polo - eje * polo.dot(eje)).normalized()
    a, b, d = polo.length, (tobillo - rodilla).length, (meta - cadera).length
    if not abs(a - b) < d < a + b or not frente.length:
        raise ValueError('El tobillo queda fuera de alcance')
    x = (a*a - b*b + d*d) / (2*d)
    nueva = cadera + eje*x + frente*math.sqrt(a*a - x*x)
    muslo = alinear(polo, nueva - cadera) @ muslo
    pierna = alinear(tobillo - rodilla, meta - nueva) @ pierna
    locales = [pelvis.inverted() @ muslo, muslo.inverted() @ pierna, pierna.inverted() @ pie]
    return [[q.x, q.y, q.z, q.w] for q in locales]


ruta = Path(sys.argv[sys.argv.index('--') + 1])
with ruta.open(encoding='utf-8') as entrada:
    giros = [apoyar(**pie) for pie in json.load(entrada)]
with ruta.with_suffix('.giros.json').open('w', encoding='utf-8') as salida:
    json.dump(giros, salida)
