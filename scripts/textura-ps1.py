"""
Pinta la textura de un integrante PS1: 256 × 256, paleta corta, cara a mano.

    blender --background origen/personajes/ivan.blend --python scripts/textura-ps1.py

Corre sobre el `.blend` que deja `modelar-ps1.py` y escribe
`origen/personajes/<quien>-textura.png`, la imagen que usa su material. Ver
specs/personajes.md, "El estilo PS1".

Tres pasos:

1. **El color, del v3.** Para cada téxel se busca su lugar en la malla nueva,
   se tira un rayo por la normal hasta el v3 y se lee su textura ahí. Es un
   horneado hecho a mano: sin Cycles y sin placa.
2. **Una paleta corta.** El color se agrupa en `COLORES` tonos (k-medias). Así
   la ropa queda en dos o tres planos y no en el ruido de una foto.
3. **Lo que se pinta encima.** La cara (ojos, cejas, boca, la sombra de la
   nariz), las zapatillas y las medias. Se dibujan en metros, mirando de frente,
   y se proyectan sobre cada téxel: la deformación de las UV no las tuerce.

Si se toca la textura a mano en Blender, no volver a correr esto: la pisa.
"""

import os

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

LADO = 256
COLORES = 20
QUIEN = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
H = 'mixamorig:'


def hex_(c):
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], dtype=float) / 255


# ── El v3: superficie y textura ────────────────────────────────────────────

def referencia():
    ref = next(o for o in bpy.data.objects if o.name.endswith('_v3_referencia'))
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ref.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    uv = me.uv_layers.active.data
    vs = [ref.matrix_world @ v.co for v in me.vertices]
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    uvs = [[tuple(uv[li].uv) for li in t.loops] for t in me.loop_triangles]
    ev.to_mesh_clear()
    img = next(i for i in bpy.data.images if i.size[0] >= 1024)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return BVHTree.FromPolygons(vs, tris), vs, tris, uvs, px.reshape(h, w, 4)[:, :, :3]


def color_v3(p, n, arbol, vs, tris, uvs, tex):
    # Por la normal, de afuera hacia adentro: el más cercano a secas cae a veces
    # en la otra cara de un pliegue (el short sobre el muslo, la remera en la panza).
    loc, _, i, _ = arbol.ray_cast(p + n * 0.02, -n, 0.06)
    if loc is None:
        loc, _, i, _ = arbol.find_nearest(p)
    a, b, c = (vs[k] for k in tris[i])
    # Baricéntricas del punto en el triángulo del v3.
    v0, v1, v2 = b - a, c - a, loc - a
    d00, d01, d11 = v0.dot(v0), v0.dot(v1), v1.dot(v1)
    d20, d21 = v2.dot(v0), v2.dot(v1)
    den = d00 * d11 - d01 * d01 or 1e-12
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    u = 1 - v - w
    ua, ub, uc = uvs[i]
    s = u * ua[0] + v * ub[0] + w * uc[0]
    t = u * ua[1] + v * ub[1] + w * uc[1]
    h, wd = tex.shape[:2]
    return tex[min(h - 1, max(0, int(t * h))), min(wd - 1, max(0, int(s * wd)))]


# ── La malla nueva, téxel por téxel ────────────────────────────────────────

def parte(obj, pesos):
    if obj.name.endswith('_pelo'):
        return 'pelo'
    hueso = max(pesos, key=pesos.get) if pesos else ''
    if hueso.endswith('Head'):
        return 'cabeza'
    if 'Hand' in hueso:
        return 'mano'
    if hueso.endswith(('Foot', 'ToeBase')):
        return 'zapatilla'
    return 'cuerpo'


def texeles(objs):
    """Para cada téxel cubierto: dónde está en el mundo, hacia dónde mira y de qué parte es."""
    pos = np.zeros((LADO, LADO, 3))
    nor = np.zeros((LADO, LADO, 3))
    partes = np.full((LADO, LADO), '', dtype=object)
    for obj in objs:
        nombres = {g.index: g.name for g in obj.vertex_groups}
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        capa = bm.loops.layers.uv.active
        grupos = bm.verts.layers.deform.active
        mw = obj.matrix_world
        rot = mw.to_3x3()
        espejado = obj.name.endswith('_cuerpo')
        for f in bm.faces:
            # La mitad -x comparte las UV de la +x: se pinta una sola vez.
            if espejado and (mw @ f.calc_center_median()).x < -1e-4:
                continue
            pesos = {}
            for v in f.verts:
                for gi, w in v[grupos].items():
                    pesos[nombres[gi]] = pesos.get(nombres[gi], 0) + w
            cual = parte(obj, pesos)
            P = [mw @ l.vert.co for l in f.loops]
            N = [(rot @ l.vert.normal).normalized() for l in f.loops]
            U = np.array([tuple(l[capa].uv) for l in f.loops]) * LADO
            x0, y0 = np.floor(U.min(0)).astype(int)
            x1, y1 = np.ceil(U.max(0)).astype(int)
            (ax, ay), (bx, by), (cx, cy) = U
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            for y in range(max(0, y0 - 1), min(LADO, y1 + 1)):
                for x in range(max(0, x0 - 1), min(LADO, x1 + 1)):
                    px, py = x + 0.5, y + 0.5
                    l0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                    l1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                    l2 = 1 - l0 - l1
                    # Medio téxel de tolerancia: que los bordes de isla no queden vacíos.
                    tol = -0.5 / max(1.0, abs(den) ** 0.5)
                    if min(l0, l1, l2) < tol:
                        continue
                    pos[y, x] = P[0] * l0 + P[1] * l1 + P[2] * l2
                    nor[y, x] = (N[0] * l0 + N[1] * l1 + N[2] * l2).normalized()
                    partes[y, x] = cual
        bm.free()
    return pos, nor, partes


def k_medias(colores, k, vueltas=20):
    rng = np.random.default_rng(1)
    centros = colores[rng.choice(len(colores), k, replace=False)]
    for _ in range(vueltas):
        d = ((colores[:, None, :] - centros[None]) ** 2).sum(-1)
        cual = d.argmin(1)
        for j in range(k):
            sel = colores[cual == j]
            if len(sel):
                centros[j] = sel.mean(0)
    return centros, cual


# ── Lo pintado ─────────────────────────────────────────────────────────────

def cara(p, n, piel):
    """La cara de Iván, en metros: x desde el medio (sólo el lado +x, el espejo
    pone el otro) y z de alto. Devuelve un color o None.

    Medido sobre el v3 y su foto: ojos a 1,707 m, cejas a 1,728, la punta de la
    nariz a 1,665 y la boca a 1,637. Cejas gruesas y rectas, ojos oscuros y una
    sonrisa apenas torcida hacia arriba.
    """
    x, z = abs(p.x), p.z
    if n.y > -0.25 or z < 1.60 or z > 1.745 or x > 0.065:
        return None
    OSCURO = hex_('#2a1c16')
    # Cejas.
    zc = 1.7285 + 0.0025 * np.sin(np.clip((x - 0.012) / 0.04, 0, 1) * np.pi) - 0.002 * (x > 0.045)
    if 0.011 < x < 0.052 and abs(z - zc) < 0.0034:
        return OSCURO
    # Ojos: el párpado de arriba, el iris y el blanco.
    ex, ez = 0.0325, 1.7075
    dx, dz = (x - ex) / 0.0105, (z - ez) / 0.0046
    if dx * dx + dz * dz < 1:
        if dz > 0.35:
            return OSCURO
        if (x - (ex - 0.0015)) ** 2 + (z - ez) ** 2 < 0.0043 ** 2:
            return hex_('#3b2a20')
        return hex_('#d8cdc4')
    # Ojera, apenas.
    if dx * dx + ((z - (ez - 0.0055)) / 0.003) ** 2 < 1:
        return piel * 0.9
    # Nariz: sólo la sombra de abajo; el volumen lo da la malla.
    if x < 0.011 and 1.6605 < z < 1.6645:
        return piel * 0.75
    # Boca: una línea recta que apenas sube en las comisuras, y el labio de abajo.
    zb = 1.6375 + (0.0012 if x > 0.015 else 0)
    if x < 0.019 and abs(z - zb) < 0.0016:
        return hex_('#7a4038')
    if x < 0.012 and zb - 0.0048 < z < zb - 0.0016:
        return hex_('#b0766a')
    return piel


def zapatilla(p, n):
    """Zapatilla baja oscura de suela clara: el v3 está descalzo."""
    if p.z < 0.026:
        return hex_('#d9d4c9')
    if p.z < 0.034 and abs(n.z) < 0.7:
        return hex_('#9a958c')
    if p.z > 0.098:
        return hex_('#4a4d55')
    return hex_('#2b2e35')


def regiones(pos, partes, ys, xs):
    """Qué prenda es cada téxel, por los bordes que modeló `modelar-ps1.py`.

    El v3 tiene sus bordes en otro lugar que la malla nueva: el azul del short
    bajaba al muslo y la piel subía a la manga. La prenda se decide por la
    geometría y el color de adentro sólo elige entre los tonos de esa prenda.
    """
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    z_remera = hueso('Hips').z - 0.01
    z_short = hueso('LeftLeg').z + 0.11
    x_manga = hueso('LeftArm').x + 0.10
    z_cuello = hueso('Neck').z - 0.01
    reg = np.full((LADO, LADO), '', dtype=object)
    for y, x in zip(ys, xs):
        cual = partes[y, x]
        if cual == 'cuerpo':
            px, _, pz = pos[y, x]
            if pz < 0.19:
                cual = ''
            elif pz < z_short - 0.001:
                cual = 'pierna'
            elif pz < z_remera - 0.002:
                cual = 'short'
            elif px > x_manga + 0.001:
                cual = 'brazo'
            elif pz > z_cuello:
                cual = ''
            else:
                cual = 'remera'
        reg[y, x] = cual
    return reg


# Cuántos tonos se queda cada prenda.
TONOS = {'remera': 3, 'short': 2, 'pierna': 2, 'brazo': 3, 'mano': 3, 'pelo': 2}


def main():
    arbol, vs, tris, uvs, tex = referencia()
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.endswith('_v3_referencia')]
    pos, nor, partes = texeles(objs)
    cubierto = partes != ''
    print(f'[textura] {cubierto.sum()} téxeles de {LADO * LADO}')

    # 1. El color del v3, una muestra por téxel.
    color = np.zeros((LADO, LADO, 3))
    ys, xs = np.nonzero(cubierto)
    for y, x in zip(ys, xs):
        p = Vector(pos[y, x])
        color[y, x] = color_v3(p, Vector(nor[y, x]), arbol, vs, tris, uvs, tex)

    # 2. La paleta.
    centros, cual = k_medias(color[cubierto], COLORES)
    indice = np.full((LADO, LADO), -1)
    indice[cubierto] = cual
    # Sin téxeles sueltos: cada uno toma el tono que más se repite a su alrededor
    # dentro de su misma parte. El ruido de la foto del v3 no es dibujo.
    for _ in range(2):
        nuevo = indice.copy()
        for y, x in zip(ys, xs):
            vec = [indice[yy, xx] for yy in range(max(0, y - 1), min(LADO, y + 2))
                   for xx in range(max(0, x - 1), min(LADO, x + 2))
                   if indice[yy, xx] >= 0 and partes[yy, xx] == partes[y, x]]
            nuevo[y, x] = max(set(vec), key=vec.count)
        indice = nuevo
    color[cubierto] = centros[indice[cubierto]]

    reg = regiones(pos, partes, ys, xs)
    for prenda, k in TONOS.items():
        sel = reg == prenda
        if not sel.any():
            continue
        tonos, cuantos = np.unique(color[sel].round(5), axis=0, return_counts=True)
        mios = tonos[np.argsort(-cuantos)[:k]]
        d = ((color[sel][:, None, :] - mios[None]) ** 2).sum(-1)
        color[sel] = mios[d.argmin(1)]

    # La piel de la cara: el tono más común en la mejilla.
    mejilla = [(y, x) for y, x in zip(ys, xs) if partes[y, x] == 'cabeza'
               and 1.62 < pos[y, x][2] < 1.70 and nor[y, x][1] < -0.5]
    tonos, cuantos = np.unique(np.array([color[y, x] for y, x in mejilla]).round(4), axis=0, return_counts=True)
    piel = tonos[cuantos.argmax()]

    # Lo de la cabeza que no es cara —nuca, orejas, el cuero bajo el pelo— es
    # piel o pelo, nada más: el v3 tenía manchas azuladas junto a las orejas.
    pelo = np.unique(color[reg == 'pelo'].round(5), axis=0)
    cabeza = np.vstack([piel, piel * 0.85, pelo])

    # 3. Lo pintado.
    for y, x in zip(ys, xs):
        p, n = Vector(pos[y, x]), Vector(nor[y, x])
        if partes[y, x] == 'cabeza':
            c = cara(p, n, piel)
            if c is None:
                c = cabeza[((cabeza - color[y, x]) ** 2).sum(1).argmin()]
            color[y, x] = c
        elif partes[y, x] == 'zapatilla':
            color[y, x] = zapatilla(p, n)
        elif partes[y, x] == 'cuerpo' and 0.11 < p.z < 0.19:
            color[y, x] = hex_('#e6e3dc')  # las medias

    # Lo de afuera de las islas copia al vecino, para que el mipmap no traiga negro.
    lleno = cubierto.copy()
    for _ in range(4):
        nuevo = lleno.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(lleno, dy, 0), dx, 1)
            cv = np.roll(np.roll(color, dy, 0), dx, 1)
            toma = vecino & ~nuevo
            color[toma] = cv[toma]
            nuevo |= toma
        lleno = nuevo

    img = next(i for i in bpy.data.images if i.name == f'{QUIEN}-textura')
    img.scale(LADO, LADO)
    rgba = np.concatenate([color, np.ones((LADO, LADO, 1))], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    # El `.blend` apunta al PNG de al lado, con ruta relativa: se edita con cualquier programa.
    img.filepath_raw = os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-textura.png')
    img.file_format = 'PNG'
    img.save()
    img.source = 'FILE'
    img.filepath = f'//{QUIEN}-textura.png'
    img.reload()
    bpy.context.preferences.filepaths.save_version = 0  # sin .blend1 al lado
    bpy.ops.wm.save_mainfile()
    print(f'[textura] {len(np.unique(color[cubierto].round(4), axis=0))} colores, guardada en {img.filepath_raw}')


main()
