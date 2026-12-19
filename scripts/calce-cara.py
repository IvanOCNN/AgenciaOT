"""
Calza la forma de la cara de MakeHuman contra una foto de frente: busca los
pesos de los targets de la cara que llevan los ojos, la nariz, la boca, el
mentón y el contorno al lugar donde están en la foto.

    blender --background --python scripts/calce-cara.py -- fabricio [--json salida.json]

Lee `GENTE[quien]['calce']` de `gente_mpfb.py`: los puntos y el contorno en
píxeles de la foto. Todo se mide en distancias entre pupilas, desde el medio de
los ojos y con la línea de las pupilas horizontal: así no importa el tamaño de
la foto ni cuánto esté inclinada la cabeza. La foto es una selfie, de cerca: el
modelo se proyecta con perspectiva, y se prueba a qué distancia y con qué giro
de cabeza calza mejor.

Imprime los targets para pegar en `gente_mpfb.py`. Lo que la foto de frente no
ve —la profundidad de la nariz, del mentón— queda como estaba. Ver
specs/personajes.md, «La cara se calza contra la foto».
"""
import importlib.util
import json
import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

from bl_ext.user_default.mpfb.services.humanservice import HumanService  # pyright: ignore
from bl_ext.user_default.mpfb.services.targetservice import TargetService  # pyright: ignore

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUIEN = ARGS[0]
JSON = ARGS[ARGS.index('--json') + 1] if '--json' in ARGS else None

spec = importlib.util.spec_from_file_location('gente_mpfb', os.path.join(RAIZ, 'scripts', 'gente_mpfb.py'))
gente = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gente)
P = gente.GENTE[QUIEN]
K = P['calce']


def lados(t):
    """'cheek-volume-incr' → los dos lados, l- y r-."""
    return [f'l-{t}', f'r-{t}']


# Las perillas: nombre, targets que suben y targets que bajan (uno o ninguno).
LIBRES = [
    ('cabeza ancho', ['head-scale-horiz-incr'], ['head-scale-horiz-decr']),
    ('cabeza alto', ['head-scale-vert-incr'], ['head-scale-vert-decr']),
    ('cabeza gorda', ['head-fat-incr'], ['head-fat-decr']),
    ('cabeza redonda', ['head-round'], []),
    ('cabeza oval', ['head-oval'], []),
    ('cabeza cuadrada', ['head-square'], []),
    ('cabeza rectangular', ['head-rectangular'], []),
    ('cabeza triangular', ['head-triangular'], []),
    ('cabeza triángulo invertido', ['head-invertedtriangular'], []),
    ('cabeza diamante', ['head-diamond'], []),
    ('cachetes', lados('cheek-volume-incr'), lados('cheek-volume-decr')),
    ('pómulos', lados('cheek-bones-incr'), lados('cheek-bones-decr')),
    ('cachete adentro', lados('cheek-inner-incr'), lados('cheek-inner-decr')),
    ('mentón ancho', ['chin-width-incr'], ['chin-width-decr']),
    ('mentón alto', ['chin-height-incr'], ['chin-height-decr']),
    ('mandíbula', ['chin-jaw-drop-incr'], ['chin-jaw-drop-decr']),
    ('mentón huesos', ['chin-bones-incr'], ['chin-bones-decr']),
    ('boca ancho', ['mouth-scale-horiz-incr'], ['mouth-scale-horiz-decr']),
    ('boca alto', ['mouth-scale-vert-incr'], ['mouth-scale-vert-decr']),
    ('boca arriba', ['mouth-trans-up'], ['mouth-trans-down']),
    ('labio de arriba', ['mouth-upperlip-height-incr'], ['mouth-upperlip-height-decr']),
    ('labio de abajo', ['mouth-lowerlip-height-incr'], ['mouth-lowerlip-height-decr']),
    ('nariz arriba', ['nose-trans-up'], ['nose-trans-down']),
    ('nariz ancho', ['nose-scale-horiz-incr'], ['nose-scale-horiz-decr']),
    ('nariz alto', ['nose-scale-vert-incr'], ['nose-scale-vert-decr']),
    ('aletas', ['nose-flaring-incr'], ['nose-flaring-decr']),
    ('ojos afuera', lados('eye-trans-out'), lados('eye-trans-in')),
    ('ojos arriba', lados('eye-trans-up'), lados('eye-trans-down')),
]
TOPE = K.get('tope', 0.8)
LAMBDA = K.get('lambda', 0.01)


def macros():
    d = TargetService.get_default_macro_info_dict()
    d.update({k: v for k, v in P['macros'].items() if k != 'race'})
    d['race'] = dict(P['macros']['race'])
    return d


LIBRE = {t for _, a, b in LIBRES for t in a + b}
FIJOS = {t: w for t, w in P['targets'].items() if t not in LIBRE}


def humano(escala):
    h = HumanService.create_human(feet_on_ground=True, scale=escala, macro_detail_dict=macros())
    for t, w in FIJOS.items():
        TargetService.load_target(h, TargetService.target_full_path(t), weight=w)
    return h


def evaluado(h):
    """Los vértices y normales en el mundo, con los targets cargados y sin modificadores."""
    for m in h.modifiers:
        m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    me = h.evaluated_get(dg).to_mesh()
    n = len(me.vertices)
    co, no = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    h.evaluated_get(dg).to_mesh_clear()
    mw = np.array(h.matrix_world)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    no = no.reshape(-1, 3) @ mw[:3, :3].T
    return co, no / np.linalg.norm(no, axis=1, keepdims=True)


def deltas(h, nombres):
    """Cuánto mueve cada vértice un peso de 1 en la suma de esos targets (en el mundo)."""
    total = 0
    m3 = np.array(h.matrix_world)[:3, :3]
    for t in nombres:
        antes = set(h.data.shape_keys.key_blocks.keys()) if h.data.shape_keys else set()
        TargetService.load_target(h, TargetService.target_full_path(t), weight=1.0)
        nueva = next(k for k in h.data.shape_keys.key_blocks if k.name not in antes)
        n = len(nueva.data)
        a, b = np.empty(n * 3), np.empty(n * 3)
        nueva.data.foreach_get('co', a)
        nueva.relative_key.data.foreach_get('co', b)
        total = total + (a - b).reshape(-1, 3) @ m3.T
        nueva.value = 0.0
    return total


def grupo(h, nombre):
    gi = h.vertex_groups[nombre].index
    return np.array([v.index for v in h.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)])


def marco_foto():
    """Los puntos de la foto en el marco de las pupilas: x hacia su izquierda, y hacia arriba."""
    pd, pi = np.array(K['pupilas'][0], float), np.array(K['pupilas'][1], float)
    o, d = (pd + pi) / 2, np.linalg.norm(pi - pd)
    ex = (pi - pd) / d
    arriba = np.array([ex[1], -ex[0]])

    def a_marco(p):
        q = np.array(p, float) - o
        return np.array([q @ ex, q @ arriba]) / d

    def a_foto(m):
        return o + d * (m[0] * ex + m[1] * arriba)
    return a_marco, a_foto


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    h = humano(0.1)
    co0, _ = evaluado(h)
    body = grupo(h, 'body')
    escala = 0.1 * P['altura'] / co0[body, 2].max()
    bpy.data.objects.remove(h)
    h = humano(escala)
    base, normal = evaluado(h)
    # Una columna por perilla con signo: la que sube y la que baja, cada una de 0 al tope.
    cols, nombres = [], []
    for nombre, sube, baja in LIBRES:
        for signo, ts in ((1, sube), (-1, baja)):
            if ts:
                cols.append(deltas(h, ts))
                nombres.append((nombre, signo, ts))
    D = np.stack(cols)                       # perillas × vértices × 3
    body, lips, ears = grupo(h, 'body'), grupo(h, 'lips'), grupo(h, 'ears')
    ojos = [grupo(h, 'helper-l-eye'), grupo(h, 'helper-r-eye')]

    # Los puntos fijos, elegidos una vez sobre la malla de partida: el índice no cambia con los targets.
    c = base
    pup = sorted([g[np.argmin(c[g, 1])] for g in ojos], key=lambda i: c[i, 0])   # de su derecha a su izquierda
    ojo_z = c[pup, 2].mean()
    comisuras = [lips[np.argmin(c[lips, 0])], lips[np.argmax(c[lips, 0])]]
    medio = lips[np.abs(c[lips, 0]) < 0.003]
    labio_arriba, labio_abajo = medio[np.argmax(c[medio, 2])], medio[np.argmin(c[medio, 2])]
    # La nariz es lo que mueve su target de subir: el borde de las aletas y el fondo, al medio.
    mueve = np.linalg.norm(D[next(j for j, n in enumerate(nombres) if n[2] == ['nose-trans-up'])], axis=1)
    nariz = body[mueve[body] > 0.7 * mueve[body].max()]
    punta = nariz[np.argmin(c[nariz, 1])]
    abajo = nariz[c[nariz, 2] < c[punta, 2]]
    eje = abajo[np.abs(c[abajo, 0]) < 0.004]
    subnasal = eje[np.argmin(c[eje, 2])]
    aletas = [abajo[np.argmin(c[abajo, 0])], abajo[np.argmax(c[abajo, 0])]]
    menton = body[(np.abs(c[body, 0]) < 0.01) & (c[body, 2] < c[labio_abajo, 2] - 0.012)
                  & (c[body, 2] > c[labio_abajo, 2] - 0.08) & (c[body, 1] < c[labio_abajo, 1] + 0.03)]
    sin_orejas = np.setdiff1d(body, ears)
    lado = sin_orejas[(c[sin_orejas, 2] < ojo_z) & (c[sin_orejas, 2] > c[menton, 2].min() - 0.03)
                      & (np.abs(c[sin_orejas, 0]) > 0.02)]
    puntos = dict(comisura_d=comisuras[0], comisura_i=comisuras[1], labio_arriba=labio_arriba,
                  labio_abajo=labio_abajo, subnasal=subnasal, aleta_d=aletas[0], aleta_i=aletas[1])

    a_marco, a_foto = marco_foto()
    meta = [(k, a_marco(p)) for k, p in K['puntos'].items()]
    meta.append(('menton', a_marco(K['menton'])))
    contorno = [(s, a_marco(p)) for s in ('d', 'i') for p in K['contorno'][s]]
    peso = np.array([1.0] * (2 * len(meta)) + [K.get('peso_contorno', 0.7)] * len(contorno))

    def proyectar(co, cabeceo, giro, dist):
        e = co[pup].mean(axis=0)
        a, g = math.radians(cabeceo), math.radians(giro)
        rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
        rz = np.array([[math.cos(g), -math.sin(g), 0], [math.sin(g), math.cos(g), 0], [0, 0, 1]])
        q = (co - e) @ (rz @ rx).T
        prof = q[:, 1] + dist
        uv = np.stack([q[:, 0] / prof, q[:, 2] / prof], axis=1)
        pd, pi = uv[pup[0]], uv[pup[1]]
        o, d = (pd + pi) / 2, np.linalg.norm(pi - pd)
        ex = (pi - pd) / d
        arriba = np.array([-ex[1], ex[0]])
        rel = uv - o
        return np.stack([rel @ ex, rel @ arriba], axis=1) / d

    def medidas(w, pose):
        co = base + np.tensordot(w, D, axes=1)
        uv = proyectar(co, *pose)
        out = []
        for k, _ in meta:
            out += list(uv[menton[np.argmin(uv[menton, 1])]] if k == 'menton' else uv[puntos[k]])
        for s, m in contorno:
            cerca = lado[np.abs(uv[lado, 1] - m[1]) < 0.025]
            x = uv[cerca, 0]
            out.append(x.min() if s == 'd' else x.max())
        return np.array(out)

    meta_v = np.array([x for _, m in meta for x in m] + [m[0] for _, m in contorno])
    tope = np.array([K.get('topes', {}).get(n, TOPE) for n, _, _ in nombres])

    def calzar(pose, w):
        for _ in range(6):
            r = medidas(w, pose) - meta_v
            J = np.empty((len(r), len(w)))
            for j in range(len(w)):
                dw = np.zeros(len(w))
                dw[j] = 0.05
                J[:, j] = (medidas(w + dw, pose) - medidas(w, pose)) / 0.05
            A = J.T @ (J * peso[:, None]) + LAMBDA * np.eye(len(w))
            b = J.T @ (peso * (J @ w - r))
            x = w.copy()
            for _ in range(300):
                for i in range(len(x)):
                    x[i] = np.clip((b[i] - A[i] @ x + A[i, i] * x[i]) / A[i, i], 0, tope[i])
            w = x
        r = medidas(w, pose) - meta_v
        return w, float(peso @ r ** 2 + LAMBDA * w @ w), r

    w0 = np.zeros(len(nombres))
    for j, (_, signo, ts) in enumerate(nombres):
        w0[j] = np.mean([P['targets'].get(t, 0.0) for t in ts])
    mejor = None
    for dist in K.get('distancias', (0.4, 0.55, 0.8)):
        for cabeceo in K.get('cabeceos', (-12, -8, -4, 0, 4, 8)):
            for giro in K.get('giros', (-4, -2, 0, 2, 4)):
                w, costo, r = calzar((cabeceo, giro, dist), w0.copy())
                if mejor is None or costo < mejor[1]:
                    mejor = (w, costo, r, (cabeceo, giro, dist))
    w, costo, r, pose = mejor
    dip = np.linalg.norm(base[pup[1]] - base[pup[0]])
    r0 = medidas(np.zeros(len(w)), pose) - meta_v
    print(f'[calce] pose: cabeceo {pose[0]}°, giro {pose[1]}°, a {pose[2]} m; error medio '
          f'{1000 * dip * np.sqrt(np.mean(r ** 2)):.1f} mm (sin targets de cara {1000 * dip * np.sqrt(np.mean(r0 ** 2)):.1f})')
    nom = [k for k, _ in meta for _ in (0, 1)] + [f'contorno {s} {m[1]:+.2f}' for s, m in contorno]
    for n, x in zip(nom, r):
        if abs(x) * dip > 0.002:
            print(f'[calce]   {n}: {1000 * x * dip:+.1f} mm')
    # Si una perilla quedó con las dos puntas, va lo neto.
    neto = {}
    for (n, signo, ts), x in zip(nombres, w):
        neto[n] = neto.get(n, 0.0) + signo * x
    targets = dict(FIJOS)
    for n, sube, baja in LIBRES:
        x = neto.get(n, 0.0)
        if abs(x) > 0.01:
            print(f'[calce] {n} {x:+.2f}')
            for t in (sube if x > 0 else baja):
                targets[t] = round(abs(float(x)), 2)
    print('[calce] targets=' + json.dumps(targets))
    if JSON:
        uv = proyectar(base + np.tensordot(w, D, axes=1), *pose)
        modelo = {k: list(a_foto(uv[puntos[k]])) for k in puntos}
        modelo['menton'] = list(a_foto(uv[menton[np.argmin(uv[menton, 1])]]))
        ctn = []
        for s, m in contorno:
            cerca = lado[np.abs(uv[lado, 1] - m[1]) < 0.025]
            x = uv[cerca, 0].min() if s == 'd' else uv[cerca, 0].max()
            ctn.append(list(a_foto(np.array([x, m[1]]))))
        modelo['pupilas'] = [list(a_foto(uv[i])) for i in pup]
        with open(JSON, 'w') as f:
            json.dump(dict(modelo=modelo, contorno=ctn), f)


main()
