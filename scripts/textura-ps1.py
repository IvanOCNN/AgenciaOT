"""
Pinta la textura de un integrante PS1 (1024², o 1024 × 512): la cara de la foto, la ropa plana y la luz pintada.

    blender --background origen/personajes/ivan.blend --python scripts/textura-ps1.py

Corre sobre el `.blend` que deja `modelar-ps1.py` y escribe
`origen/personajes/<quien>-textura.png`, la imagen que usa su material. Ver
specs/personajes.md, "El estilo PS1".

Es lo que hace basement: el cuerpo es simple y la cara es una foto.

1. **El color, del v3.** Para cada téxel se busca su lugar en la malla nueva,
   se tira un rayo hasta el v3 y se lee su textura ahí: un horneado hecho a
   mano, sin Cycles y sin placa. La cara se proyecta de frente, para que los
   ojos y la boca caigan donde se ven y no donde apunta la normal de una malla
   más gruesa.
2. **La ropa, plana.** Cada prenda se queda con los tonos que diga
   `ps1_ropa.py` (k-medias): así se lee por el color y no por el ruido de una
   foto. Con 0 tonos queda la foto, para un estampado.
3. **Lo que el v3 no tiene.** Las zapatillas y las medias de quien está
   descalzo (`pies='zapatillas'`); los demás llevan lo que trae el v3.
4. **Sin v3, de fotos** (`fuente='fotos'`): la cabeza se proyecta de sus
   fotos (`Foto`) y la ropa se pinta (`camiseta`, `estampado`): sin marcas.
5. **Costuras, luz y sombra pintadas** (`detalles`, `pintar_luz`): la luz
   del cuarto apenas suma.

Si se toca la textura a mano en Blender, no volver a correr esto: la pisa.
"""

import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ps1_ropa import ROPA  # noqa: E402

COLORES = 20
QUIEN = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
PUESTO = ROPA[QUIEN]
ANCHO, ALTO = PUESTO['textura']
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
    img = next(i for i in bpy.data.images if i.size[0] >= 1024 and i.name != f'{QUIEN}-textura')
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return BVHTree.FromPolygons(vs, tris), vs, tris, uvs, px.reshape(h, w, 4)[:, :, :3]


def color_v3(p, n, arbol, vs, tris, uvs, tex):
    # Por la normal, de afuera hacia adentro: el más cercano a secas cae a veces
    # en la otra cara de un pliegue (el short sobre el muslo, la remera en la panza).
    loc, _, i, _ = arbol.ray_cast(p + n * 0.03, -n, 0.08)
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
    # Bilineal: el v3 tiene 2048 y la cara llega acá a escala parecida.
    h, wd = tex.shape[:2]
    fx, fy = min(wd - 1.001, max(0, s * wd - 0.5)), min(h - 1.001, max(0, t * h - 0.5))
    x0, y0 = int(fx), int(fy)
    ax, ay = fx - x0, fy - y0
    arriba = tex[y0, x0] * (1 - ax) + tex[y0, x0 + 1] * ax
    abajo = tex[y0 + 1, x0] * (1 - ax) + tex[y0 + 1, x0 + 1] * ax
    return arriba * (1 - ay) + abajo * ay


# ── Las fotos, para quien no tiene v3 ──────────────────────────────────────

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Foto:
    """Una foto en pose T y cómo cae el cuerpo en ella: u = cu + su·(p·eje), v = cv + sv·(alto - z).

    Los números se midieron a ojo sobre la foto con una grilla (ver specs/personajes.md).
    Las fotos son de una persona: viven en `blender/fotos/<quien>/`, fuera del repo.
    """

    def __init__(self, archivo, eje, cu, su, cv, sv, alto):
        img = bpy.data.images.load(os.path.join(RAIZ, 'blender', 'fotos', QUIEN, archivo))
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        self.px = px.reshape(h, w, 4)[::-1, :, :3]  # fila 0 arriba, como en la grilla
        self.eje, self.cu, self.su, self.cv, self.sv, self.alto = Vector(eje), cu, su, cv, sv, alto

    def muestra(self, p):
        """El color de la foto en ese punto, o None si ahí hay pared."""
        h, w = self.px.shape[:2]
        u = self.cu + self.su * p.dot(self.eje)
        v = self.cv + self.sv * (self.alto - p.z)
        if not (0 <= u < w - 1 and 0 <= v < h - 1):
            return None
        x0, y0 = int(u), int(v)
        ax, ay = u - x0, v - y0
        c = (self.px[y0, x0] * (1 - ax) * (1 - ay) + self.px[y0, x0 + 1] * ax * (1 - ay)
             + self.px[y0 + 1, x0] * (1 - ax) * ay + self.px[y0 + 1, x0 + 1] * ax * ay)
        # La pared es gris clara y sin color: el borde del pelo no la tiene que traer.
        if c.mean() > 0.52 and c.max() - c.min() < 0.09:
            return None
        return c


def color_fotos(p, n, fotos):
    """Mezcla de frente, costado y espalda según hacia dónde mira el téxel."""
    frente, costado, espalda = fotos
    pesos = ((frente, max(0.0, -n.y) ** 2 + 0.3 * max(0.0, n.z) ** 2),
             (costado, max(0.0, abs(n.x)) ** 2),
             (espalda, max(0.0, n.y) ** 2 + 0.3 * max(0.0, n.z) ** 2))
    suma, total = np.zeros(3), 0.0
    for foto, w in pesos:
        if w < 1e-3:
            continue
        c = foto.muestra(p)
        if c is not None:
            suma += c * w
            total += w
    return suma / total if total else None


FRENTE = Vector((0, -1, 0))


def hacia_la_foto(n):
    """En la cara el rayo va de frente; hacia los costados vuelve a la normal."""
    a = min(1.0, max(0.0, (-n.y - 0.3) / 0.4))
    return (n * (1 - a) + FRENTE * a).normalized()


# ── La malla nueva, téxel por téxel ────────────────────────────────────────

def parte(obj, pesos):
    if obj.name.endswith('_pelo'):
        return 'pelo'
    if obj.name.endswith('_estampado'):
        return 'estampado'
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
    pos = np.zeros((ALTO, ANCHO, 3))
    nor = np.zeros((ALTO, ANCHO, 3))
    partes = np.full((ALTO, ANCHO), '', dtype=object)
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
            U = np.array([tuple(l[capa].uv) for l in f.loops]) * (ANCHO, ALTO)
            x0, y0 = np.floor(U.min(0)).astype(int)
            x1, y1 = np.ceil(U.max(0)).astype(int)
            (ax, ay), (bx, by), (cx, cy) = U
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            for y in range(max(0, y0 - 1), min(ALTO, y1 + 1)):
                for x in range(max(0, x0 - 1), min(ANCHO, x1 + 1)):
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
    reg = np.full((ALTO, ANCHO), '', dtype=object)
    for y, x in zip(ys, xs):
        cual = partes[y, x]
        if cual == 'cuerpo':
            px, _, pz = pos[y, x]
            largo = PUESTO['pierna'] == 'largo'
            if pz < (0.11 if largo else 0.19):
                cual = ''
            elif pz < z_short - 0.001:
                cual = 'short' if largo else 'pierna'
            elif pz < z_remera - 0.002:
                cual = 'short'
            elif px > x_manga + 0.001:
                cual = 'remera' if PUESTO['manga'] == 'larga' else 'brazo'
            elif PUESTO['manga'] == 'ninguna' and px > hueso('LeftArm').x - 0.01 and pz > hueso('LeftArm').z - 0.1:
                cual = 'brazo'
            elif pz > z_cuello:
                cual = ''
            else:
                cual = 'remera'
        reg[y, x] = cual
    return reg


# Lo que se aplana: la ropa. La piel y el pelo quedan como en la foto.
TONOS = {'remera': PUESTO['tonos']['arriba'], 'short': PUESTO['tonos']['abajo']}
# Cuánto se marcan los rasgos de la cabeza: el detalle fino y el contraste con la piel.
CONTRASTE_DETALLE, CONTRASTE_CARA = PUESTO['contraste']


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


def marcar(color, dentro, piel, detalle=CONTRASTE_DETALLE, global_=CONTRASTE_CARA):
    """Los rasgos más marcados: la foto del v3 es pálida y de lejos se borra."""
    base = desenfoque(color, dentro, 5)
    nuevo = base + (color - base) * detalle
    nuevo = piel + (nuevo - piel) * global_
    color[dentro] = np.clip(nuevo[dentro], 0, 1)


def camiseta(color, reg, pos, nor, piel):
    """La ropa de quien sale de fotos, pintada: así no trae las marcas de la foto.

    Una musculosa de básquet: la sisa sube en curva del sobaco al hombro y el
    escote baja adelante; afuera de esos cortes, piel. Adentro, el cuerpo de un
    color, los paneles de los costados y los vivos de otro; el short, liso.
    """
    c = PUESTO['camiseta']
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    hombro, cuello, cabeza = hueso('LeftArm'), hueso('Neck'), hueso('Head')
    z_axila, z_tope = hombro.z - 0.075, hombro.z + 0.035
    x_sisa = hombro.x - 0.02
    remera, short = reg == 'remera', reg == 'short'
    px, py, pz, nx = pos[..., 0], pos[..., 1], pos[..., 2], nor[..., 0]
    # La sisa: de x_sisa en el sobaco a un tercio del hombro arriba (el tirante).
    t = np.clip((pz - z_axila) / (z_tope - z_axila), 0, 1)
    x_corte = x_sisa + (0.62 * hombro.x - x_sisa) * t ** 0.7
    # El escote: más hondo adelante; el tirante deja 6 cm de cada lado del cuello.
    adelante = py < cuello.y
    fondo = np.where(adelante, cabeza.z - 0.135, cabeza.z - 0.095)
    ancho = 0.36 * hombro.x
    z_escote = fondo + (z_tope + 0.03 - fondo) * np.clip(px / ancho, 0, 1) ** 2
    sisa = (pz > z_axila) & (px > x_corte)
    escote = pz > z_escote
    piel_aca = remera & (sisa | escote)
    color[remera] = hex_(c['base'])
    color[remera & (nx > 0.9) & (pz < z_axila - 0.02)] = hex_(c['panel'])
    vivo = remera & ~piel_aca & (((pz > z_axila - 0.01) & (px > x_corte - 0.014))
                                 | (pz > z_escote - 0.014))
    color[vivo] = hex_(c['vivo'])
    # Lo que queda afuera es brazo: el mismo tono que el resto, y sin saturar.
    reg[piel_aca] = 'brazo'
    color[short] = hex_(c['short'])


def estampado(color, partes, pos):
    """Los parches del número: el color de la camiseta y encima su dibujo (`<quien>-<dibujo>.png`)."""
    base = hex_(PUESTO['camiseta']['base'])
    for est in PUESTO.get('estampados', []):
        img = bpy.data.images.load(os.path.join(os.path.dirname(bpy.data.filepath), f'{QUIEN}-{est["dibujo"]}.png'))
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        lado = (pos[..., 1] < 0) if est['lado'] == 'frente' else (pos[..., 1] > 0)
        sel = (partes == 'estampado') & lado
        x, z = pos[..., 0][sel], pos[..., 2][sel]
        # De frente la izquierda de la imagen es la derecha del cuerpo (-x); de espaldas, al revés.
        mu = x / est['ancho'] + 0.5
        if est['lado'] != 'frente':
            mu = 1 - mu
        mv = (z - est['z'][0]) / (est['z'][1] - est['z'][0])
        ix = np.clip((mu * w).astype(int), 0, w - 1)
        iy = np.clip((mv * h).astype(int), 0, h - 1)
        m = px[iy, ix]
        a = m[:, 3:4]
        color[sel] = base * (1 - a) + m[:, :3] * a


def detalles(color, reg, pos):
    """Costuras pintadas: lo que en la foto se perdió al aplanar la ropa.

    'cuello' y 'ruedo' son bandas un poco más oscuras en el cuello, el borde de
    la manga y el de la remera; 'tapeta', la tira de botones de una camisa, al
    medio y adelante (simétrica, así que el espejo no la rompe).
    """
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    hueso = lambda n: arm.matrix_world @ arm.data.bones[H + n].head_local
    z_cuello = hueso('Neck').z - 0.01
    z_remera = hueso('Hips').z - 0.01
    x_manga = hueso('LeftArm').x + 0.10
    remera = reg == 'remera'
    px, py, pz = pos[..., 0], pos[..., 1], pos[..., 2]
    banda = lambda sel, k: color.__setitem__(sel, color[sel] * k)
    pedidos = PUESTO.get('detalles', ())
    if 'cuello' in pedidos:
        banda(remera & (pz > z_cuello - 0.022), 0.78)
    if 'ruedo' in pedidos:
        banda(remera & (pz < z_remera + 0.018), 0.82)
        if PUESTO['manga'] == 'corta':
            banda(remera & (px > x_manga - 0.016), 0.82)
        elif PUESTO['manga'] == 'larga':
            banda(remera & (px > hueso('LeftHand').x - 0.035), 0.82)
    if 'tapeta' in pedidos:
        frente = remera & (py < 0) & (pz < z_cuello - 0.01)
        banda(frente & (np.abs(px) < 0.017) & (np.abs(px) > 0.012), 0.72)
        z0 = z_cuello - 0.045
        for k in range(6):
            z = z0 - k * 0.085
            boton = frente & ((px ** 2 + (pz - z) ** 2) < 0.0055 ** 2)
            color[boton] = np.clip(color[boton] * 1.6 + 0.12, 0, 1)


def pintar_luz(color, pos, nor, partes, reg, objs):
    """La luz y la sombra pintadas, como un juego de la época: la del cuarto apenas suma.

    Oclusión: para cada téxel (uno de cada cuatro, y se rellena), diez rayos
    contra el cuerpo entero en reposo, hasta 25 cm. Luz: una de arriba y de
    frente, simétrica porque el cuerpo es medio cuerpo espejado.
    """
    dg = bpy.context.evaluated_depsgraph_get()
    vs, caras = [], []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        base = len(vs)
        vs += [o.matrix_world @ v.co for v in me.vertices]
        caras += [tuple(base + i for i in p.vertices) for p in me.polygons]
        ev.to_mesh_clear()
    bvh = BVHTree.FromPolygons(vs, caras)
    rng = np.random.default_rng(3)
    dirs = rng.normal(size=(10, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    cubierto = partes != ''
    oclusion = np.ones(partes.shape)
    hecho = np.zeros(partes.shape, dtype=bool)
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
            # Se arranca 2 cm afuera: con pocos polígonos la normal suavizada
            # mira hacia la cara de al lado y el rayo se tapaba solo, en manchas.
            if bvh.ray_cast(p + n * 0.004 + d * 0.02, d, 0.23)[0] is not None:
                tapados += 1
        oclusion[y, x] = 1 - tapados / len(dirs)
        hecho[y, x] = True
    # Los téxeles salteados toman al vecino hecho; después, un suavizado chico.
    for dy, dx in ((0, 1), (1, 0), (1, 1), (0, -1), (-1, 0), (-1, -1), (1, -1), (-1, 1)):
        vecino = np.roll(np.roll(hecho, dy, 0), dx, 1)
        vo = np.roll(np.roll(oclusion, dy, 0), dx, 1)
        toma = ~hecho & vecino & cubierto
        oclusion[toma] = vo[toma]
        hecho |= toma
    oclusion = desenfoque(oclusion[..., None], cubierto, 2)[..., 0]
    luz = Vector((0, -0.55, 0.83)).normalized()
    directa = np.clip(nor @ np.array(luz), 0, 1)
    sombra = (0.6 + 0.4 * directa) * (0.45 + 0.55 * oclusion)
    # Abajo un poco más oscuro, como en el piso de un cuarto.
    sombra *= np.clip(0.82 + 0.18 * pos[..., 2] / 1.0, 0.82, 1.0)
    # El parche del número toma la sombra de la camiseta que lo rodea: si no, se
    # ve su borde.
    est = partes == 'estampado'
    if est.any():
        for lado in (pos[..., 1] < 0, pos[..., 1] > 0):
            alrededor = (partes == 'cuerpo') & lado & (np.abs(pos[..., 2] - pos[..., 2][est & lado].mean()) < 0.15)
            if alrededor.any():
                sombra[est & lado] = np.median(sombra[alrededor])
    # La cara ya trae la luz de la foto: se le pinta la mitad.
    foto = partes == 'cabeza'
    # Lo demás se aclara un poco donde da la luz, sin quemar lo blanco; la cara
    # sólo se oscurece: aclararla la lavaba.
    factor = np.minimum(sombra / 0.85, 1.05)
    factor[foto] = sombra[foto] ** 0.5
    color[cubierto] = np.clip(color[cubierto] * factor[cubierto][:, None], 0, 1)
    # Colores saturados, sólo en la ropa: la piel saturada se vuelve naranja.
    lum = color.mean(-1, keepdims=True)
    sat = np.isin(reg, ['remera', 'short']) | (partes == 'zapatilla')
    color[sat] = np.clip(lum[sat] + (color[sat] - lum[sat]) * PUESTO.get('saturacion', 1.3), 0, 1)


def mayoria(indice, grupo, k, vueltas=2):
    """Cada téxel toma el tono que más se repite a su alrededor dentro de su grupo."""
    for _ in range(vueltas):
        cuenta = np.zeros((k,) + indice.shape, dtype=np.int16)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                vi = np.roll(np.roll(indice, dy, 0), dx, 1)
                vg = np.roll(np.roll(grupo, dy, 0), dx, 1)
                igual = (vg == grupo) & (vi >= 0)
                for j in range(k):
                    cuenta[j] += igual & (vi == j)
        nuevo = cuenta.argmax(0)
        indice = np.where(indice >= 0, nuevo, -1)
    return indice


def main():
    fotos = None
    if PUESTO.get('fuente') == 'fotos':
        fotos = [Foto(*r) for r in PUESTO['fotos']]
    else:
        arbol, vs, tris, uvs, tex = referencia()
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.endswith('_v3_referencia')]
    pos, nor, partes = texeles(objs)
    cubierto = partes != ''
    print(f'[textura] {cubierto.sum()} téxeles de {ANCHO * ALTO}, cabeza {(partes == "cabeza").sum()}')

    # 1. El color del v3, una muestra por téxel. Sin v3, de las fotos: sólo la
    # cabeza; el resto se pinta abajo (piel lisa, la ropa sin marcas).
    color = np.zeros((ALTO, ANCHO, 3))
    ys, xs = np.nonzero(cubierto)
    for y, x in zip(ys, xs):
        p, n = Vector(pos[y, x]), Vector(nor[y, x])
        if partes[y, x] in ('cabeza', 'pelo') and fotos:
            c = color_fotos(p, hacia_la_foto(n), fotos)
            color[y, x] = c if c is not None else (0.08, 0.06, 0.05)
            # Un reflejo en el vidrio es verde o celeste; la piel y el pelo, nunca.
            r, g, bb = color[y, x]
            if g > r + 0.04 and bb > r:
                color[y, x] = np.full(3, min(r, g, bb))
        elif fotos is None:
            if partes[y, x] == 'cabeza':
                n = hacia_la_foto(n)
            color[y, x] = color_v3(p, n, arbol, vs, tris, uvs, tex)

    reg = regiones(pos, partes, ys, xs)

    # La piel: la mediana de la mejilla, entre el cuello y los ojos de cada uno.
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    z_cabeza = (arm.matrix_world @ arm.data.bones[H + 'Head'].head_local).z
    cara = (partes == 'cabeza') & (nor[:, :, 1] < -0.5)
    mejilla = cara & (pos[:, :, 2] > z_cabeza + 0.04) & (pos[:, :, 2] < z_cabeza + 0.10)
    assert mejilla.any(), 'no encontré la mejilla: ¿la cabeza mira a -Y?'
    piel = tono_cara = np.median(color[mejilla], axis=0)
    if 'piel' in PUESTO:
        # Medida en los brazos de la foto: la mejilla trae la luz cálida de la cara.
        piel = hex_(PUESTO['piel'])

    # 2. La ropa, plana: paleta, mayoría y unos pocos tonos por prenda.
    ropa = np.isin(reg, [p for p, k in TONOS.items() if k])
    if ropa.any():
        centros, cual = k_medias(color[ropa], COLORES)
        indice = np.full((ALTO, ANCHO), -1)
        indice[ropa] = cual
        grupo = np.zeros((ALTO, ANCHO), dtype=np.int8)
        for g, prenda in enumerate(TONOS, 1):
            grupo[reg == prenda] = g
        indice = mayoria(indice, grupo, COLORES)
        color[ropa] = centros[indice[ropa]]
    for prenda, k in TONOS.items():
        sel = reg == prenda
        if not k or not sel.any():
            continue
        tonos, cuantos = np.unique(color[sel].round(5), axis=0, return_counts=True)
        mios = tonos[np.argsort(-cuantos)[:k]]
        d = ((color[sel][:, None, :] - mios[None]) ** 2).sum(-1)
        color[sel] = mios[d.argmin(1)]

    if fotos:
        # Sin foto del cuerpo: el cuello y lo que no es ropa, piel.
        color[(partes == 'cuerpo') & (reg == '')] = piel
        camiseta(color, reg, pos, nor, piel)
        estampado(color, partes, pos)

    # Brazos y piernas, piel lisa: el v3 traía vello en manchas y, pasado del
    # borde, el azul del short y la manga. En las manos, sólo eso último.
    r, b = color[..., 0], color[..., 2]  # vistas: ven lo que se pinte después
    color[(reg == 'pierna') | (reg == 'brazo')] = piel * 0.96
    color[(reg == 'mano') & ((b > r) | (np.abs(color - piel).sum(-1) > 0.45))] = piel
    # En la cabeza, fuera de la cara, el v3 tenía manchas azuladas junto a las orejas.
    color[(partes == 'cabeza') & ~cara & (b > r + 0.02)] = piel * 0.85

    # Sólo la piel de la cara y lo que tiene adentro (cejas, ojos, boca): el pelo no.
    piel_cara = cara & (color.mean(-1) > 0.12) & (pos[:, :, 2] < z_cabeza + 0.15)
    for _ in range(3):
        piel_cara |= cara & (np.roll(piel_cara, 1, 0) | np.roll(piel_cara, -1, 0)
                             | np.roll(piel_cara, 1, 1) | np.roll(piel_cara, -1, 1))
    marcar(color, piel_cara, tono_cara)
    lum = color.mean(-1)
    # Los mechones, del tono del pelo de la cabeza: el rayo desde una punta trae
    # piel o un castaño más claro, y el mechón se veía pegado encima.
    pelo = partes == 'pelo'
    oscuro = (partes == 'cabeza') & ~piel_cara & (lum < 0.25)
    tono = np.median(color[oscuro], axis=0)
    veta = np.clip(lum / max(np.median(lum[pelo]), 1e-3), 0.75, 1.25)
    color[pelo] = tono * veta[pelo][:, None]

    # 3. Lo que el v3 no tiene: las zapatillas de quien está descalzo.
    for y, x in zip(ys, xs):
        if PUESTO['pies'] != 'zapatillas':
            break
        p, n = Vector(pos[y, x]), Vector(nor[y, x])
        if partes[y, x] == 'zapatilla':
            color[y, x] = zapatilla(p, n)
        elif partes[y, x] == 'cuerpo' and 0.11 < p.z < 0.19:
            color[y, x] = hex_('#e6e3dc')  # las medias

    detalles(color, reg, pos)
    pintar_luz(color, pos, nor, partes, reg, objs)

    # Lo de afuera de las islas copia al vecino, para que el mipmap no traiga negro.
    lleno = cubierto.copy()
    for _ in range(12):
        nuevo = lleno.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            vecino = np.roll(np.roll(lleno, dy, 0), dx, 1)
            cv = np.roll(np.roll(color, dy, 0), dx, 1)
            toma = vecino & ~nuevo
            color[toma] = cv[toma]
            nuevo |= toma
        lleno = nuevo

    img = next(i for i in bpy.data.images if i.name == f'{QUIEN}-textura')
    img.scale(ANCHO, ALTO)
    rgba = np.concatenate([color, np.ones((ALTO, ANCHO, 1))], axis=2).astype(np.float32)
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
    print(f'[textura] guardada en {img.filepath_raw}')


main()
