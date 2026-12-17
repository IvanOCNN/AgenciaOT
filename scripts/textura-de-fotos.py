"""
Pinta la textura de quien sale de fotos. Fabricio: la cara de sus fotos, la piel
lisa, el pelo modelado, la ropa y las zapatillas pintadas, y la luz encima. Los
de `base='v3'` (Iván, Joaquín y Nilo): la ropa y la cara de su v3, la cara de su
primer plano si lo hay, sin marcas, con la piel lisa y la misma luz. Ver
specs/personajes.md.

    blender --background origen/personajes/fabricio.blend --python scripts/textura-de-fotos.py

Pisa `<quien>-textura.png`: si se la toca a mano, no se corre más.
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ps1_ropa import ROPA  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUIEN = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
PUESTO = ROPA[QUIEN]
ANCHO, ALTO = PUESTO['textura']
H = 'mixamorig:'
ALTO_CUERPO = 1.896
#: Partes, por el hueso que más mueve a cada cara.
CABEZA, CUELLO, TORSO, BRAZO, MANO, PIERNA, ZAPATILLA, ANTEOJOS, PELO = range(1, 10)


def hex_(c):
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], dtype=float) / 255


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def parte_de(obj, nombre_hueso):
    if obj.name.endswith('_anteojos'):
        return ANTEOJOS
    if obj.name.endswith('_zapatillas'):
        return ZAPATILLA
    if obj.name.endswith('_pelo'):
        return PELO
    n = nombre_hueso
    if n.endswith('Head') or 'HeadTop' in n:
        return CABEZA
    if n.endswith('Neck'):
        return CUELLO
    if 'Hand' in n:
        return MANO
    if 'Arm' in n or 'Shoulder' in n:
        return BRAZO
    if 'Leg' in n or 'Foot' in n or 'Toe' in n:
        return PIERNA
    return TORSO


# ── Los téxeles ────────────────────────────────────────────────────────────

def texeles(objs):
    """Dónde está en el mundo cada téxel cubierto, hacia dónde mira y de qué parte es."""
    pos = np.zeros((ALTO, ANCHO, 3))
    nor = np.zeros((ALTO, ANCHO, 3))
    partes = np.zeros((ALTO, ANCHO), dtype=np.int8)
    # La UV del v3, donde la hay: lo cosido después (las manos) la trae en (0, 0).
    uv3 = np.full((ALTO, ANCHO, 2), np.nan)
    for obj in objs:
        nombres = {g.index: g.name for g in obj.vertex_groups}
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        capa = bm.loops.layers.uv[obj.data.uv_layers.active.name]
        capa3 = bm.loops.layers.uv.get('v3')
        grupos = bm.verts.layers.deform.active
        mw = obj.matrix_world
        rot = mw.to_3x3()
        for f in bm.faces:
            pesos = {}
            for v in f.verts:
                for gi, w in v[grupos].items():
                    pesos[nombres[gi]] = pesos.get(nombres[gi], 0) + w
            cual = parte_de(obj, max(pesos, key=pesos.get) if pesos else '')
            P = np.array([tuple(mw @ l.vert.co) for l in f.loops])
            suave_ = f.smooth
            N = np.array([tuple((rot @ (l.vert.normal if suave_ else f.normal)).normalized()) for l in f.loops])
            U = np.array([tuple(l[capa].uv) for l in f.loops]) * (ANCHO, ALTO)
            U3 = np.array([tuple(l[capa3].uv) for l in f.loops]) if capa3 else None
            if U3 is not None and not np.abs(U3).sum():
                U3 = None
            (ax, ay), (bx, by), (cx, cy) = U
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            x0, y0 = np.floor(U.min(0)).astype(int) - 1
            x1, y1 = np.ceil(U.max(0)).astype(int) + 1
            x0, y0, x1, y1 = max(0, x0), max(0, y0), min(ANCHO, x1), min(ALTO, y1)
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            l0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den
            l1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
            l2 = 1 - l0 - l1
            # Medio téxel de tolerancia: que los bordes de isla no queden vacíos.
            tol = -0.5 / max(1.0, abs(den) ** 0.5)
            dentro = (l0 >= tol) & (l1 >= tol) & (l2 >= tol)
            if not dentro.any():
                continue
            L = np.stack([l0, l1, l2], -1)[dentro]
            ys, xs = np.nonzero(dentro)
            ys, xs = ys + y0, xs + x0
            pos[ys, xs] = L @ P
            n = L @ N
            nor[ys, xs] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            partes[ys, xs] = cual
            if U3 is not None:
                uv3[ys, xs] = L @ U3
        bm.free()
    return pos, nor, partes, uv3


def bvh_de(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    vs, caras = [], []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        base = len(vs)
        vs += [o.matrix_world @ v.co for v in me.vertices]
        caras += [tuple(base + i for i in p.vertices) for p in me.polygons]
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, caras)


# ── Las fotos ──────────────────────────────────────────────────────────────

class Foto:
    """Una foto en pose T y cómo cae el cuerpo en ella.

    Cuerpo: u = cu + su·(p·eje), v = cv + sv·(1,896 - z). Cabeza: u igual con sus
    números, y v por la tabla de puntos medidos (z del modelo → fila de la foto).
    Las fotos son de una persona: viven en `blender/fotos/<quien>/`, fuera del repo.
    """

    def __init__(self, d):
        img = bpy.data.images.load(os.path.join(RAIZ, 'blender', 'fotos', QUIEN, d['archivo']))
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        self.px = px.reshape(h, w, 4)[::-1, :, :3].astype(np.float64)  # fila 0 arriba
        self.nombre = d['archivo']
        self.eje = np.array(d['eje'], dtype=float)
        self.mira = np.array(d['mira'], dtype=float)
        self.cuerpo = d['cuerpo']
        self.cabeza_u = d['cabeza_u']
        zs, vs = zip(*sorted(d['cabeza_v']))
        self.cabeza_z, self.cabeza_v = np.array(zs), np.array(vs, dtype=float)
        self.brazo = None  # corrimiento de los brazos, se mide después

    def uv(self, pos, partes):
        cu, su, cv, sv = self.cuerpo
        h = pos @ self.eje
        z = pos[..., 2]
        u = cu + su * h
        v = cv + sv * (ALTO_CUERPO - z)
        hu, hs = self.cabeza_u
        u_cab = hu + hs * h
        v_cab = np.interp(z, self.cabeza_z, self.cabeza_v)
        # De la base del cuello para arriba, la cabeza; entre medio, mezcla.
        k = suave(1.53, 1.60, z) * np.isin(partes, (CABEZA, CUELLO, PELO))
        u = u + (u_cab - u) * k
        v = v + (v_cab - v) * k
        if self.brazo is not None:
            xs, dv = self.brazo
            brazo = np.isin(partes, (BRAZO, MANO))
            for lado in (1, -1):
                sel = brazo & (pos[..., 0] * lado > 0)
                v[sel] += np.interp(np.abs(pos[..., 0][sel]), xs, dv[lado])
        return u, v

    def leer(self, u, v):
        h, w = self.px.shape[:2]
        dentro = (u >= 0) & (u < w - 1) & (v >= 0) & (v < h - 1)
        u = np.clip(u, 0, w - 1.001)
        v = np.clip(v, 0, h - 1.001)
        x0, y0 = u.astype(int), v.astype(int)
        ax, ay = (u - x0)[..., None], (v - y0)[..., None]
        p = self.px
        c = (p[y0, x0] * (1 - ax) * (1 - ay) + p[y0, x0 + 1] * ax * (1 - ay)
             + p[y0 + 1, x0] * (1 - ax) * ay + p[y0 + 1, x0 + 1] * ax * ay)
        # La pared es gris clara y sin color; el piso, gris y sin color también.
        pared = (c.max(-1) - c.min(-1) < 0.075) & (c.mean(-1) > 0.38)
        return c, dentro & ~pared


def piel_de(c):
    """Cuánto parece piel un color: rojizo y no oscuro."""
    return (c[..., 0] - c[..., 2] > 0.07) & (c.mean(-1) > 0.25)


def medir_brazos(foto, arm):
    """Dónde están los brazos en la foto contra el modelo: el corrimiento de la muestra en v.

    Para cada |x| se busca, en la columna de la foto, el tramo de piel cerca de
    donde el modelo pone el brazo, y se compara su centro con el del modelo.
    """
    if abs(foto.eje[0]) < 0.5:
        return
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    xs = np.arange(0.26, 0.76, 0.03)
    dv = {}
    for lado in (1, -1):
        nombre = 'Left' if lado > 0 else 'Right'
        cadena = [hueso(f'{nombre}{b}') for b in ('Arm', 'ForeArm', 'Hand')]
        bx = np.array([abs(p.x) for p in cadena])
        bz = np.array([p.z for p in cadena])
        medidos = []
        for x in xs:
            z = np.interp(x, bx, bz)
            p = np.array([[x * lado, 0.05, z]])
            u, v = foto.uv(p, np.array([TORSO]))
            u, v = u[0], v[0]
            col = np.arange(int(v) - 90, int(v) + 90)
            col = col[(col >= 0) & (col < foto.px.shape[0])]
            c = foto.px[col, int(np.clip(u, 0, foto.px.shape[1] - 1))]
            piel = col[piel_de(c)]
            medidos.append(piel.mean() - v if len(piel) > 8 else np.nan)
        m = np.array(medidos)
        ok = ~np.isnan(m)
        dv[lado] = np.interp(xs, xs[ok], m[ok]) if ok.sum() > 3 else np.zeros_like(xs)
        # Una mediana corrida: un tramo de pared rojiza no puede tirar del brazo.
        dv[lado] = np.array([np.median(dv[lado][max(0, i - 2):i + 3]) for i in range(len(xs))])
        print(f'[textura] {foto.nombre} brazo {nombre}: {np.round(dv[lado]).astype(int).tolist()} px')
    foto.brazo = (xs, dv)


def color_de_fotos(fotos, pos, nor, partes, sel, bvh):
    """La mezcla de las fotos que ven a cada téxel de `sel`, y cuánto pesó."""
    ys, xs = np.nonzero(sel)
    P, N, Q = pos[ys, xs], nor[ys, xs], partes[ys, xs]
    suma = np.zeros((len(ys), 3))
    total = np.zeros(len(ys))
    lente = PUESTO.get('anteojos')
    for foto in fotos:
        # En la de frente de Fabricio, el vidrio izquierdo refleja el ojo: se lee el otro.
        frente = foto.mira[1] < -0.5 and lente is not None and PUESTO.get('base') != 'v3'
        w = np.clip(N @ foto.mira, 0, 1) ** 3
        Pm = P.copy()
        if frente:
            # El reflejo verde del vidrio izquierdo: ahí se lee el ojo derecho, espejado.
            x0, x1 = lente['x']
            z0, z1 = lente['z']
            ojo = (Q == CABEZA) & (P[:, 0] > x0 - 0.01) & (P[:, 0] < x1 + 0.01) & (P[:, 2] > z0 - 0.01) & (P[:, 2] < z1 + 0.01)
            Pm[ojo, 0] *= -1
        u, v = foto.uv(Pm, Q)
        c, ok = foto.leer(u, v)
        w = w * ok
        # Sólo si nada lo tapa en esa foto.
        d = Vector(foto.mira)
        for i in np.nonzero(w > 1e-3)[0]:
            o = Vector(P[i]) + Vector(N[i]) * 0.004 + d * 0.003
            if bvh.ray_cast(o, d, 2.0)[0] is not None:
                w[i] = 0
        suma += c * w[:, None]
        total += w
    color = suma / np.maximum(total, 1e-9)[:, None]
    return ys, xs, color, total


# ── La ropa ────────────────────────────────────────────────────────────────

def ropa(color, pos, nor, partes, arm):
    """Musculosa de básquet y short, pintados. Devuelve qué es ropa y qué piel.

    La sisa baja del tirante al sobaco en curva; el escote, más hondo adelante.
    Los vivos son una banda blanca de ancho fijo del lado de adentro del corte,
    con el borde suavizado un téxel: sin serrucho ni flecos.
    """
    c = PUESTO['camiseta']
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    m = PUESTO['musculosa']
    px, py, pz = pos[..., 0], pos[..., 1], pos[..., 2]
    ax = np.abs(px)
    cuello = hueso('Neck')
    cuerpo = np.isin(partes, (TORSO, CUELLO, BRAZO))
    # La sisa: |x| del corte según la altura, del tirante (arriba) al sobaco.
    t = np.clip((m['tirante_z'] - pz) / (m['tirante_z'] - m['sobaco_z']), 0, 1)
    x_sisa = m['tirante_x'][1] + (m['sobaco_x'] - m['tirante_x'][1]) * t ** 1.6
    # Debajo del sobaco, lo que pasa del costado es brazo: si no, la musculosa lo envolvía.
    fuera_sisa = ((pz > m['sobaco_z']) & (ax > x_sisa)) | ((pz > m['sobaco_z'] - 0.06) & (ax > m['sobaco_x']))
    # El escote: más hondo adelante; sube en parábola hasta el tirante.
    adelante = suave(cuello.y + 0.02, cuello.y - 0.02, py)
    fondo = m['escote_frente'] * adelante + m['escote_espalda'] * (1 - adelante)
    z_escote = fondo + (m['tirante_z'] + 0.04 - fondo) * np.clip(ax / m['tirante_x'][0], 0, 1) ** 2
    fuera_escote = (pz > z_escote) & (ax < m['tirante_x'][0] + 0.03)
    remera = cuerpo & (pz > m['ruedo']) & ~fuera_sisa & ~fuera_escote & (partes != BRAZO) | (
        (partes == BRAZO) & (pz > m['ruedo']) & ~fuera_sisa & ~fuera_escote & (ax < m['sobaco_x'] + 0.01))
    short = np.isin(partes, (TORSO, PIERNA)) & (pz <= m['ruedo'] + 0.0001) & (pz > PUESTO['short'])
    color[remera] = hex_(c['base'])
    # Paneles a los costados, del sobaco al ruedo: por la normal, con borde suave.
    panel = remera & (pz < m['sobaco_z'] - 0.015)
    k = suave(0.80, 0.88, np.abs(nor[..., 0]))[panel]
    color[panel] = hex_(c['base']) * (1 - k[:, None]) + hex_(c['panel']) * k[:, None]
    # Los vivos: una banda de `vivo` desde el corte, con el borde suavizado un téxel.
    paso = np.linalg.norm(pos[:, 1:] - pos[:, :-1], axis=-1)
    junto = cuerpo[:, 1:] & cuerpo[:, :-1]
    tex = float(np.median(paso[junto])) if junto.any() else 0.004
    d_sisa = np.where(pz > m['sobaco_z'], x_sisa - ax, 9)
    d_escote = z_escote - pz
    d = np.minimum(d_sisa, d_escote)
    ancho = m['vivo']
    k = (suave(-tex, tex, d) * (1 - suave(ancho - tex, ancho + tex, d)))[remera]
    color[remera] = color[remera] * (1 - k[:, None]) + hex_(c['vivo']) * k[:, None]
    # Una línea fina oscura en el medio del vivo, como el de verdad.
    k2 = (suave(ancho * 0.42 - tex * 0.6, ancho * 0.42, d) * (1 - suave(ancho * 0.58, ancho * 0.58 + tex * 0.6, d)))[remera]
    color[remera] = color[remera] * (1 - 0.8 * k2[:, None]) + hex_(c['base']) * 0.8 * k2[:, None]
    color[short] = hex_(c['short'])
    # El ruedo del short, un poco más oscuro.
    ruedo = short & (pz < PUESTO['short'] + 0.018)
    color[ruedo] *= 0.72
    estampar(color, pos, nor, remera)
    return remera, short


def estampar(color, pos, nor, remera):
    """El número y las letras de `<quien>-<dibujo>.png`, de frente sobre la musculosa."""
    for est in PUESTO.get('estampados', []):
        img = bpy.data.images.load(os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-{est["dibujo"]}.png'))
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4).astype(np.float64)
        frente = est['lado'] == 'frente'
        sel = remera & ((nor[..., 1] < -0.25) if frente else (nor[..., 1] > 0.25))
        x, z = pos[..., 0][sel], pos[..., 2][sel]
        # De frente la izquierda de la imagen es la derecha del cuerpo (-x); de espaldas, al revés.
        mu = x / est['ancho'] + 0.5
        if not frente:
            mu = 1 - mu
        mv = (z - est['z'][0]) / (est['z'][1] - est['z'][0])
        dentro = (mu > 0) & (mu < 1) & (mv > 0) & (mv < 1)
        fu = np.clip(mu * w - 0.5, 0, w - 1.001)
        fv = np.clip(mv * h - 0.5, 0, h - 1.001)
        x0, y0 = fu.astype(int), fv.astype(int)
        ax, ay = (fu - x0)[:, None], (fv - y0)[:, None]
        m = (px[y0, x0] * (1 - ax) * (1 - ay) + px[y0, x0 + 1] * ax * (1 - ay)
             + px[y0 + 1, x0] * (1 - ax) * ay + px[y0 + 1, x0 + 1] * ax * ay)
        a = m[:, 3:4] * dentro[:, None]
        c = color[sel]
        color[sel] = c * (1 - a) + m[:, :3] * a


def zapatillas(color, pos, nor, partes, arm):
    """Suela clara, capellada oscura, puntera y talón de otro tono y los cordones."""
    z = PUESTO['zapatillas']
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    sel = partes == ZAPATILLA
    color[sel] = hex_(z['capellada'])
    for lado in ('Left', 'Right'):
        tobillo, punta = hueso(f'{lado}Foot'), hueso(f'{lado}Toe_End')
        adelante = np.array([punta.x - tobillo.x, punta.y - tobillo.y, 0])
        adelante /= np.linalg.norm(adelante)
        costado = np.array([-adelante[1], adelante[0], 0])
        base = np.array([tobillo.x, tobillo.y, 0]) - adelante * 0.075
        largo = np.linalg.norm(np.array([punta.x, punta.y, 0]) - base) + 0.025
        mio = sel & (((pos - base) @ costado) ** 2 < 0.08 ** 2) & (np.abs((pos - base) @ adelante - largo / 2) < largo / 2 + 0.02)
        t = ((pos - base) @ adelante) / largo
        s = (pos - base) @ costado
        zz = pos[..., 2]
        tope_suela = 0.029 + np.interp(t, (0, 0.72, 1), (0, 0, 0.012))
        suela = mio & (zz < tope_suela)
        color[suela] = hex_(z['suela'])
        # Una línea oscura donde la suela se junta con la capellada.
        junta = mio & (zz >= tope_suela) & (zz < tope_suela + 0.004)
        color[junta] = hex_(z['capellada']) * 0.6
        puntera = mio & ~suela & ~junta & (t > 0.8)
        color[puntera] = hex_(z['puntera'])
        talon = mio & ~suela & ~junta & (t < 0.16) & (zz > 0.05)
        color[talon] = hex_(z['puntera'])
        # Los cordones: arriba, en el empeine, cinco tiras cruzadas.
        empeine = mio & (nor[..., 2] > 0.55) & (t > 0.36) & (t < 0.7) & (np.abs(s) < 0.024)
        tira = (np.mod((t - 0.36) / 0.068, 1) < 0.45)
        color[empeine & tira] = hex_(z['cordones'])
        color[empeine & ~tira] = hex_(z['capellada']) * 0.75


# ── La luz pintada ─────────────────────────────────────────────────────────

def oclusion(pos, nor, cubierto, bvh):
    rng = np.random.default_rng(3)
    dirs = rng.normal(size=(12, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    ocl = np.ones(cubierto.shape)
    hecho = np.zeros(cubierto.shape, dtype=bool)
    ys, xs = np.nonzero(cubierto)
    for y, x in zip(ys, xs):
        if y % 2 or x % 2:
            continue
        p, n = Vector(pos[y, x]), Vector(nor[y, x])
        tapados = 0
        for d in dirs:
            d = Vector(d)
            if d.dot(n) < 0:
                d = -d
            if bvh.ray_cast(p + n * 0.004 + d * 0.015, d, 0.22)[0] is not None:
                tapados += 1
        ocl[y, x] = 1 - tapados / len(dirs)
        hecho[y, x] = True
    for dy, dx in ((0, 1), (1, 0), (1, 1), (0, -1), (-1, 0), (-1, -1), (1, -1), (-1, 1)):
        vecino = np.roll(np.roll(hecho, dy, 0), dx, 1)
        vo = np.roll(np.roll(ocl, dy, 0), dx, 1)
        toma = ~hecho & vecino & cubierto
        ocl[toma] = vo[toma]
        hecho |= toma
    return desenfoque(ocl[..., None], cubierto, 2)[..., 0]


def desenfoque(color, dentro, r):
    """Promedio de un cuadrado de 2r+1 de lado, sólo con los téxeles de `dentro`."""
    suma, peso = color * dentro[..., None], dentro.astype(float)
    for eje in (0, 1):
        s2, p2 = suma.copy(), peso.copy()
        for d in range(1, r + 1):
            for sg in (d, -d):
                s2 += np.roll(suma, sg, eje)
                p2 += np.roll(peso, sg, eje)
        suma, peso = s2, p2
    return suma / np.maximum(peso, 1e-6)[..., None]


def main():
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.data.pose_position = 'REST'
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    cuerpo = [o for o in objs if o.name.endswith('_cuerpo')]
    pos, nor, partes, _ = texeles(objs)
    cubierto = partes > 0
    print(f'[textura] {cubierto.sum()} téxeles de {ANCHO * ALTO}, cabeza {(partes == CABEZA).sum()}')
    bvh = bvh_de(cuerpo)

    fotos = [Foto(d) for d in PUESTO['fotos']]
    for f in fotos:
        medir_brazos(f, arm)

    # 1. La piel, el pelo y la cara: de las fotos.
    color = np.zeros((ALTO, ANCHO, 3))
    de_foto = np.isin(partes, (CABEZA, CUELLO, TORSO, BRAZO, MANO, PIERNA, PELO))
    ys, xs, c, peso = color_de_fotos(fotos, pos, nor, partes, de_foto, bvh)
    color[ys, xs] = c
    sin_foto = np.zeros(partes.shape, dtype=bool)
    sin_foto[ys, xs] = peso < 0.04
    print(f'[textura] sin foto: {sin_foto.sum()} téxeles')

    # Lo que ninguna foto ve: la piel de alrededor, o el pelo arriba de la cabeza.
    piel = hex_(PUESTO['piel'])
    for parte in (CABEZA, CUELLO, BRAZO, MANO, PIERNA, TORSO):
        hay = (partes == parte) & ~sin_foto
        falta = (partes == parte) & sin_foto
        if not falta.any():
            continue
        if parte == CABEZA:
            arriba = falta & (pos[..., 2] > 1.80)
            oscuro_ = hay & (pos[..., 2] > 1.80) & (color.mean(-1) < 0.2)
            color[arriba] = np.median(color[oscuro_], axis=0) if oscuro_.any() else hex_('#141210')
            falta &= ~arriba
        claro = hay & piel_de(color)
        color[falta] = np.median(color[claro], axis=0) if claro.any() else piel
    # El pelo modelado: el tono del de las fotos, con sus luces y sombras acotadas
    # (sin el brillo ni la piel que asoma), y vetas que salen de la coronilla.
    pelo = partes == PELO
    visto = pelo & ~sin_foto & (color.mean(-1) < 0.3)
    tono_pelo = np.median(color[visto], axis=0) if visto.sum() > 50 else hex_('#141210')
    # Más oscuro y menos rojizo: en las fotos es casi negro; la proyección lo aclaraba.
    tono_pelo = (tono_pelo * 0.6 + tono_pelo.mean() * 0.4) * 0.85
    k = np.clip(desenfoque(color, pelo & ~sin_foto, 2).mean(-1) / max(tono_pelo.mean(), 1e-3), 0.75, 1.15)
    k[sin_foto] = 1.0
    az = np.arctan2(pos[..., 0], 0.023 - pos[..., 1])
    veta = (np.sin(az * 53 + 3 * np.sin(az * 7)) + 0.6 * np.sin(az * 131 + 1.3)) / 1.6
    veta *= 0.55 + 0.45 * np.sin(pos[..., 2] * 160 + az * 11)
    color[pelo] = np.clip(tono_pelo * (k * (1 + 0.22 * veta))[pelo][:, None], 0, 1)
    # Las patillas de los anteojos de la foto quedaron pintadas al costado de la
    # cara: lo oscuro de esa franja toma la piel de alrededor.
    franja = ((partes == CABEZA) & (np.abs(pos[..., 0]) > 0.055) & (pos[..., 2] > 1.73) & (pos[..., 2] < 1.80)
              & (np.abs(nor[..., 0]) > 0.3) & ~sin_foto)
    alrededor = desenfoque(color, franja & piel_de(color), 6)
    oscuro = franja & (color.mean(-1) < 0.8 * alrededor.mean(-1))
    color[oscuro] = alrededor[oscuro]
    # Debajo del mentón la de frente trae el cuello iluminado: el tono del cuello en sombra.
    cuello = (partes == CUELLO) & ~sin_foto & (nor[..., 1] < -0.5) & piel_de(color)
    tono_cuello = np.median(color[cuello], axis=0) if cuello.any() else piel
    abajo = (partes == CABEZA) & (pos[..., 2] < 1.64)
    k = suave(-0.45, -0.85, nor[..., 2])[abajo][:, None]
    color[abajo] = color[abajo] * (1 - k) + tono_cuello * 0.8 * k
    # La cara, con el detalle un poco más marcado: proyectada y filtrada se lavaba.
    # Sólo el detalle fino, contra un desenfoque chico: el tono no cambia.
    cara = (partes == CABEZA) & ~sin_foto
    base = desenfoque(color, cara, 3)
    color[cara] = np.clip(base[cara] + (color[cara] - base[cara]) * PUESTO['detalle_cara'], 0, 1)
    # La boca, un poco menos roja: de lejos se leía como una mancha.
    boca = (partes == CABEZA) & (np.abs(pos[..., 0]) < 0.03) & (np.abs(pos[..., 2] - PUESTO['boca_z']) < 0.013) & (nor[..., 1] < -0.5)
    lum = color[boca].mean(-1, keepdims=True)
    color[boca] = lum + (color[boca] - lum) * 0.7
    # Ojos y boca, más marcados: en el sitio la cara mide unos 30 píxeles y se borraban.
    a = PUESTO['anteojos']
    ojos = (np.abs(pos[..., 0]) > a['x'][0]) & (np.abs(pos[..., 0]) < a['x'][1] - 0.012) & (pos[..., 2] > a['z'][0] + 0.006) & (pos[..., 2] < a['z'][1] - 0.012)
    boca_ = (np.abs(pos[..., 0]) < 0.03) & (np.abs(pos[..., 2] - PUESTO['boca_z']) < 0.015)
    rasgos = (partes == CABEZA) & ~sin_foto & (nor[..., 1] < -0.5) & (ojos | boca_)
    fondo = desenfoque(color, cara, 6)
    color[rasgos] = np.clip(fondo[rasgos] + (color[rasgos] - fondo[rasgos]) * PUESTO['contraste_rasgos'], 0, 1)

    # 2. La ropa y lo modelado.
    remera, short = ropa(color, pos, nor, partes, arm)
    # Brazos, manos y piernas, de un tono de piel liso: en las fotos se corrían
    # unos centímetros y traían pared, piso y vetas. La luz se pinta abajo.
    vistos = (partes == BRAZO) & ~sin_foto & ~remera & piel_de(color) & (nor[..., 1] < -0.6)
    tono = np.median(color[vistos], axis=0) if vistos.sum() > 50 else piel
    # Hacia el del cuello, que sale de la foto: si no, el corte se ve en el hombro.
    tono = 0.4 * tono + 0.6 * tono_cuello
    print(f'[textura] piel de los brazos: #{"".join(f"{round(c * 255):02x}" for c in tono)}')
    # La cara salía más rosada que los brazos: se la lleva a ese tono.
    piel_cara = (partes == CABEZA) & ~sin_foto & piel_de(color)
    if piel_cara.sum() > 50:
        color[piel_cara] *= tono / np.median(color[piel_cara], axis=0)
    lisa = (np.isin(partes, (BRAZO, MANO, PIERNA)) | (partes == TORSO)) & ~remera & ~short
    color[lisa] = tono
    zapatillas(color, pos, nor, partes, arm)
    color[partes == ANTEOJOS] = hex_(PUESTO['anteojos']['color'])

    # 3. La luz: oclusión en todo; la luz de arriba, sólo en lo pintado.
    ocl = oclusion(pos, nor, cubierto, bvh_de(objs))
    luz = np.array([0, -0.55, 0.83])
    luz /= np.linalg.norm(luz)
    directa = np.clip(nor @ luz, 0, 1)
    pintado = remera | short | (partes == ZAPATILLA) | pelo
    factor = 0.55 + 0.45 * ocl
    factor[pintado] = ((0.62 + 0.38 * directa) * (0.5 + 0.5 * ocl))[pintado] / 0.85
    factor[lisa] = ((0.72 + 0.28 * directa) * (0.55 + 0.45 * ocl))[lisa] / 0.88
    factor *= np.clip(0.85 + 0.15 * pos[..., 2], 0.85, 1.0)
    color[cubierto] = np.clip(color[cubierto] * np.minimum(factor[cubierto], 1.08)[:, None], 0, 1)
    # Con la luz ya puesta, la cara de frente al matiz del brazo de frente, sin
    # tocar lo clara que es: la de la foto quedaba más rosada. Y más oscura
    # (`OSCURECER_CARA`): mira a las lámparas y en el sitio se aclara más que el brazo.
    OSCURECER_CARA = 0.82
    de_frente = nor[..., 1] < -0.6
    brazo_f, cara_f = lisa & (partes == BRAZO) & de_frente, piel_cara & de_frente
    if brazo_f.sum() > 50 and cara_f.sum() > 50:
        meta = np.median(color[brazo_f], axis=0)
        ahora = np.median(color[cara_f], axis=0)
        matiz = (meta / meta.mean()) / (ahora / ahora.mean())
        color[piel_cara] = np.clip(color[piel_cara] * np.clip(matiz, 0.85, 1.15) * OSCURECER_CARA, 0, 1)

    # Lo de afuera de las islas copia al vecino, para que el mipmap no traiga negro.
    lleno = cubierto.copy()
    for _ in range(16):
        nuevo = lleno.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(lleno, dy, 0), dx, 1)
            cv = np.roll(np.roll(color, dy, 0), dx, 1)
            toma = vecino & ~nuevo
            color[toma] = cv[toma]
            nuevo |= toma
        lleno = nuevo

    img = bpy.data.images.get(f'{QUIEN}-textura') or bpy.data.images.new(f'{QUIEN}-textura', ANCHO, ALTO)
    img.scale(ANCHO, ALTO)
    rgba = np.concatenate([color, np.ones((ALTO, ANCHO, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-textura.png')
    img.file_format = 'PNG'
    img.save()
    img.source = 'FILE'
    img.filepath = f'//{QUIEN}-textura.png'
    img.reload()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_mainfile()
    print(f'[textura] guardada en {img.filepath_raw}')


# ── Desde el v3 ────────────────────────────────────────────────────────────

#: Desde cuánto afuera de la malla nueva sale el rayo que busca el v3, en metros.
#: Corto, para no agarrar el ruedo de la remera sobre el short; donde no llega (lo
#: que engordó), el punto más cercano: es piel, y se pinta lisa.
AFUERA = 0.012
#: Si así no encuentra nada, desde cuánto más afuera.
LEJOS_V3 = 0.06


def color_v3(pos, nor_, uv3, cubierto):
    """El color del v3 en cada téxel del cuerpo que viene de él (no lo cosido): el
    de su copia sin tocar, por su UV, en la superficie de más afuera. El v3 trae
    capas (el pelo sobre el cuero, una cara por dentro): el punto más cercano
    caía a veces en la de adentro. Se tira un rayo desde afuera por la normal."""
    img = bpy.data.images[f'{QUIEN}-v3']
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3].astype(np.float64)  # fila 0 abajo, como la v
    ok = cubierto & ~np.isnan(uv3[..., 0])
    ref = bpy.data.objects[f'{QUIEN}_v3_referencia']
    me = ref.data
    mw = ref.matrix_world
    V = np.array([tuple(mw @ v.co) for v in me.vertices])
    tri = np.array([tuple(p.vertices) for p in me.polygons])
    luv = np.empty(len(me.loops) * 2)
    me.uv_layers['v3'].data.foreach_get('uv', luv)
    luv = luv.reshape(-1, 2)
    tuv = np.array([[luv[li] for li in p.loop_indices] for p in me.polygons])
    bvh = BVHTree.FromPolygons([Vector(v) for v in V], [tuple(t) for t in tri])
    P, N = pos[ok], nor_[ok]
    cara_i = np.empty(len(P), dtype=int)
    cerca = np.empty((len(P), 3))
    for i, (p, n) in enumerate(zip(P, N)):
        afuera = Vector(p) + Vector(n) * AFUERA
        loc, _, idx, _ = bvh.ray_cast(afuera, -Vector(n), AFUERA * 2)
        if idx is None:
            # Un triángulo grande que puentea dos prendas queda lejos de las dos: lo
            # primero que se ve desde más afuera es la de encima (la camisa, no el jean).
            loc, _, idx, _ = bvh.ray_cast(Vector(p) + Vector(n) * LEJOS_V3, -Vector(n), LEJOS_V3 * 2)
        if idx is None:
            loc, _, idx, _ = bvh.find_nearest(Vector(p))
        cara_i[i] = idx
        cerca[i] = loc
    A, B, C = V[tri[cara_i, 0]], V[tri[cara_i, 1]], V[tri[cara_i, 2]]
    v0, v1, v2 = B - A, C - A, cerca - A
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    b1 = (d11 * d20 - d01 * d21) / den
    b2 = (d00 * d21 - d01 * d20) / den
    b0 = 1 - b1 - b2
    UV = tuv[cara_i, 0] * b0[:, None] + tuv[cara_i, 1] * b1[:, None] + tuv[cara_i, 2] * b2[:, None]
    u = np.clip(np.mod(UV[:, 0], 1.0) * w - 0.5, 0, w - 1.001)
    v = np.clip(np.mod(UV[:, 1], 1.0) * h - 0.5, 0, h - 1.001)
    x0, y0 = u.astype(int), v.astype(int)
    ax, ay = (u - x0)[:, None], (v - y0)[:, None]
    c = (px[y0, x0] * (1 - ax) * (1 - ay) + px[y0, x0 + 1] * ax * (1 - ay)
         + px[y0 + 1, x0] * (1 - ax) * ay + px[y0 + 1, x0 + 1] * ax * ay)
    color = np.zeros((ALTO, ANCHO, 3))
    color[ok] = c
    return color, ok


def caja(pos, nor, d):
    """Los téxeles de una caja en metros del modelo: x y z, y de qué lado mira."""
    x, z = pos[..., 0], pos[..., 2]
    sel = (x > d['x'][0]) & (x < d['x'][1]) & (z > d['z'][0]) & (z < d['z'][1])
    if d.get('lado') == 'frente':
        sel &= nor[..., 1] < -0.2
    elif d.get('lado') == 'espalda':
        sel &= nor[..., 1] > 0.2
    return sel


def main_v3():
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.data.pose_position = 'REST'
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.endswith('_v3_referencia')]
    cuerpo = [o for o in objs if o.name.endswith('_cuerpo')]
    pos, nor, partes, uv3 = texeles(objs)
    cubierto = partes > 0
    print(f'[textura] {cubierto.sum()} téxeles de {ANCHO * ALTO}, cabeza {(partes == CABEZA).sum()}')
    bvh = bvh_de(cuerpo)
    color, del_v3 = color_v3(pos, nor, uv3, cubierto)

    # 1. La cara de su primer plano, si lo hay, al tono del v3 y fundida en el borde.
    fotos = [Foto(d) for d in PUESTO.get('fotos', [])]
    cara_ = (partes == CABEZA) & del_v3
    if fotos:
        ys, xs, c, peso = color_de_fotos(fotos, pos, nor, partes, cara_, bvh)
        bien = peso > 0.3
        if bien.sum() > 50:
            c = c * (np.median(color[ys, xs][bien], axis=0) / np.median(c[bien], axis=0))
        k = np.clip((peso - 0.1) / 0.4, 0, 1)[:, None] * PUESTO.get('cuanto_foto', 1.0)
        color[ys, xs] = color[ys, xs] * (1 - k) + np.clip(c, 0, 1) * k

    # 2. La piel lisa de un tono, salvo los tatuajes; manos y lo cosido, también.
    cuerpo_ = np.isin(partes, (TORSO, BRAZO, MANO, PIERNA))
    # Por el color, sólo en las piernas: en la remera, una tela clara con sombra o un
    # estampado amarillo pasan por piel. Los pelos y las sombras del v3 tampoco
    # parecen piel: lo de afuera de la manga y debajo del short es piel entero
    # (`piel_desde`: |x| del brazo; `short`: z).
    piel_ = (partes == PIERNA) & del_v3 & piel_de(color) & (pos[..., 2] < PUESTO.get('short', 0) + 0.02)
    ax, z = np.abs(pos[..., 0]), pos[..., 2]
    piel_ |= np.isin(partes, (BRAZO, MANO)) & (ax > PUESTO.get('piel_desde', 9))
    if 'short' in PUESTO:
        piel_ |= (partes == PIERNA) & (z < PUESTO['short'] - 0.01)
    vistos = piel_ & (partes == BRAZO) & (nor[..., 1] < -0.6)
    tono = np.median(color[vistos], axis=0) if vistos.sum() > 50 else hex_(PUESTO['piel'])
    cuello = (partes == CUELLO) & del_v3 & piel_de(color) & (nor[..., 1] < -0.5)
    if cuello.sum() > 50:
        tono = 0.4 * tono + 0.6 * np.median(color[cuello], axis=0)
    print(f'[textura] piel de los brazos: #{"".join(f"{round(c * 255):02x}" for c in tono)}')
    # De un tatuaje queda sólo la tinta: lo bastante más oscuro que la piel.
    tatuado = np.zeros(partes.shape, dtype=bool)
    for d in PUESTO.get('tatuajes', []):
        tatuado |= caja(pos, nor, d) & (color.mean(-1) < tono.mean() * d.get('tinta', 0.75))
    lisa = (piel_ | (cuerpo_ & ~del_v3) | (partes == MANO)) & ~tatuado
    color[lisa] = tono
    # El cuello que cae en el torso va con la cara: si no, un corte en el cuello de la camisa.
    cuello_z = (arm.matrix_world @ arm.data.bones[H + 'Neck'].head_local).z - 0.08
    piel_cara = (np.isin(partes, (CABEZA, TORSO)) & del_v3 & piel_de(color)
                 & ((partes == CABEZA) | (pos[..., 2] > cuello_z)))
    if piel_cara.sum() > 50:
        color[piel_cara] *= (tono / np.median(color[piel_cara], axis=0)) ** 0.5

    # 3. Las marcas de terceros, fuera: cada caja toma la tela de alrededor. Después
    # de la piel, para no tocar la que cae en la caja.
    for d in PUESTO.get('marcas', []):
        sel = caja(pos, nor, d) & del_v3 & ~lisa
        borde = (caja(pos, nor, dict(d, x=(d['x'][0] - 0.02, d['x'][1] + 0.02), z=(d['z'][0] - 0.02, d['z'][1] + 0.02)))
                 & del_v3 & ~sel & ~lisa)
        if sel.any() and borde.any():
            color[sel] = np.median(color[borde], axis=0)

    # 4. La cara, más marcada: proyectada y filtrada se lava.
    cara = (partes == CABEZA) & del_v3
    base = desenfoque(color, cara, 3)
    color[cara] = np.clip(base[cara] + (color[cara] - base[cara]) * PUESTO['detalle_cara'], 0, 1)
    o = PUESTO['ojos']
    ojos = (np.abs(pos[..., 0]) > o['x'][0]) & (np.abs(pos[..., 0]) < o['x'][1]) & (pos[..., 2] > o['z'][0]) & (pos[..., 2] < o['z'][1])
    boca_ = (np.abs(pos[..., 0]) < 0.03) & (np.abs(pos[..., 2] - PUESTO['boca_z']) < 0.015)
    rasgos = cara & (nor[..., 1] < -0.5) & (ojos | boca_)
    fondo = desenfoque(color, cara, 6)
    color[rasgos] = np.clip(fondo[rasgos] + (color[rasgos] - fondo[rasgos]) * PUESTO['contraste_rasgos'], 0, 1)

    # 5. Lo modelado aparte.
    pelo = partes == PELO
    if pelo.any():
        color[pelo] = hex_(PUESTO['pelo']['color'])
    if PUESTO.get('pies') == 'zapatillas':
        zapatillas(color, pos, nor, partes, arm)
    if 'ojotas' in PUESTO:
        ojotas(color, pos, nor, partes, arm)
    if 'anteojos' in PUESTO:
        color[partes == ANTEOJOS] = hex_(PUESTO['anteojos']['color'])
    sueltos = cubierto & ~del_v3 & ~lisa & ~np.isin(partes, (PELO, ZAPATILLA, ANTEOJOS))
    if sueltos.any():
        piel_c = cara & piel_de(color)
        color[sueltos] = np.median(color[piel_c], axis=0) if piel_c.any() else tono

    # 6. La luz: oclusión en todo; la de arriba, en lo liso y lo pintado.
    ocl = oclusion(pos, nor, cubierto, bvh_de(objs))
    luz = np.array([0, -0.55, 0.83])
    luz /= np.linalg.norm(luz)
    directa = np.clip(nor @ luz, 0, 1)
    pintado = np.isin(partes, (PELO, ZAPATILLA))
    factor = 0.55 + 0.45 * ocl
    factor[pintado] = ((0.62 + 0.38 * directa) * (0.5 + 0.5 * ocl))[pintado] / 0.85
    factor[lisa] = ((0.72 + 0.28 * directa) * (0.55 + 0.45 * ocl))[lisa] / 0.88
    factor *= np.clip(0.85 + 0.15 * pos[..., 2], 0.85, 1.0)
    color[cubierto] = np.clip(color[cubierto] * np.minimum(factor[cubierto], 1.08)[:, None], 0, 1)
    # La cara de frente, al matiz del brazo de frente y algo más oscura (ver main).
    de_frente = nor[..., 1] < -0.6
    brazo_f, cara_f = lisa & (partes == BRAZO) & de_frente, piel_cara & de_frente
    if brazo_f.sum() > 50 and cara_f.sum() > 50:
        meta = np.median(color[brazo_f], axis=0)
        ahora = np.median(color[cara_f], axis=0)
        matiz = (meta / meta.mean()) / (ahora / ahora.mean())
        color[piel_cara] = np.clip(color[piel_cara] * np.clip(matiz, 0.85, 1.15) * PUESTO.get('oscurecer_cara', 0.9), 0, 1)
    # El color del v3 y su copia ya están en la textura: fuera, que pesan megas en el
    # .blend. Para volver a pintar, primero modelar-de-fotos.py.
    bpy.data.objects.remove(bpy.data.objects[f'{QUIEN}_v3_referencia'], do_unlink=True)
    bpy.data.images.remove(bpy.data.images[f'{QUIEN}-v3'])
    bpy.data.orphans_purge(do_recursive=True)
    guardar(color, cubierto)


def ojotas(color, pos, nor, partes, arm):
    """Sobre el pie liso: la suela y la tira en V que sale de entre los dedos."""
    o = PUESTO['ojotas']
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    pie = (partes == PIERNA) & (pos[..., 2] < 0.12)
    for lado in ('Left', 'Right'):
        tobillo, punta = hueso(f'{lado}Foot'), hueso(f'{lado}Toe_End')
        adelante = np.array([punta.x - tobillo.x, punta.y - tobillo.y, 0])
        adelante /= np.linalg.norm(adelante)
        costado = np.array([-adelante[1], adelante[0], 0])
        adentro = -np.sign(tobillo.x) * np.sign(costado[0] or 1)
        base = np.array([tobillo.x, tobillo.y, 0])
        a = (pos - base) @ adelante
        s = (pos - base) @ costado
        mio = pie & (np.abs(s) < 0.07) & (a > -0.12) & (a < np.linalg.norm(np.array([punta.x, punta.y, 0]) - base) + 0.03)
        color[mio & (pos[..., 2] < o['suela'])] = hex_(o['color'])
        # La tira: del palito entre los dedos a los dos costados, por arriba del pie.
        poste = np.array([o['poste'], adentro * 0.012])
        tira = np.zeros(pie.shape, dtype=bool)
        for lado_s in (-1, 1):
            fin = np.array([o['fin'], lado_s * 0.042])
            d = fin - poste
            t = np.clip(((a - poste[0]) * d[0] + (s - poste[1]) * d[1]) / (d @ d), 0, 1)
            dist = np.hypot(a - poste[0] - t * d[0], s - poste[1] - t * d[1])
            tira |= dist < 0.007
        color[mio & tira & (nor[..., 2] > -0.2) & (pos[..., 2] >= o['suela']) & (pos[..., 2] < 0.075)] = hex_(o['color'])


def guardar(color, cubierto):
    """Rellena afuera de las islas, escribe el PNG y guarda el .blend."""
    lleno = cubierto.copy()
    for _ in range(16):
        nuevo = lleno.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(lleno, dy, 0), dx, 1)
            cv = np.roll(np.roll(color, dy, 0), dx, 1)
            toma = vecino & ~nuevo
            color[toma] = cv[toma]
            nuevo |= toma
        lleno = nuevo
    img = bpy.data.images.get(f'{QUIEN}-textura') or bpy.data.images.new(f'{QUIEN}-textura', ANCHO, ALTO)
    img.scale(ANCHO, ALTO)
    rgba = np.concatenate([color, np.ones((ALTO, ANCHO, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-textura.png')
    img.file_format = 'PNG'
    img.save()
    img.source = 'FILE'
    img.filepath = f'//{QUIEN}-textura.png'
    img.reload()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_mainfile()
    print(f'[textura] guardada en {img.filepath_raw}')


if __name__ == '__main__':
    main_v3() if PUESTO.get('base') == 'v3' else main()
