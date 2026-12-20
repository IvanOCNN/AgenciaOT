"""
Viste el cuerpo MPFB de un integrante: el pelo, los anteojos, la ropa y el
calzado, todos en alta, para hornear después sobre el cuerpo de pocos polígonos.

    blender --background --python scripts/vestir-gente.py -- fabricio

Lee `blender/salida/gente/<quien>-cara.blend` (de `armar-gente.py`) y deja
`<quien>-vestido.blend`. Las medidas de cada pieza están en `gente_mpfb.py`.
Ver specs/personajes.md, «Los cuatro sobre MPFB».
"""
import importlib.util
import json
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUIEN = ARGS[0]
GENTE = os.path.join(RAIZ, 'blender', 'salida', 'gente')

spec = importlib.util.spec_from_file_location('gente_mpfb', os.path.join(RAIZ, 'scripts', 'gente_mpfb.py'))
gente = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gente)
P = gente.GENTE[QUIEN]


def tabla(t, x):
    """Interpola una tabla de (x, valor), en orden."""
    xs, ys = zip(*t)
    return float(np.interp(x, xs, ys))


def suave(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def ruido(p, f):
    """Ruido suave en 3D, de -1 a 1: suma de senos con fases fijas."""
    x, y, z = p.x * f, p.y * f, p.z * f
    return (math.sin(x * 1.7 + y * 0.3 + 1.1) * math.sin(y * 1.3 - z * 0.7 + 2.3)
            + math.sin(z * 1.9 + x * 0.5 + 0.4) * math.sin(x * 0.9 + y * 1.1 + 3.7)) / 2


def copiar_pesos(desde, hacia, mapa):
    """Los grupos de `desde` en `hacia`: mapa[i] es el vértice de origen del i-ésimo."""
    for g in desde.vertex_groups:
        hacia.vertex_groups.new(name=g.name)
    for i, j in enumerate(mapa):
        for g in desde.data.vertices[j].groups:
            hacia.vertex_groups[desde.vertex_groups[g.group].name].add([i], g.weight, 'REPLACE')


def hija(nombre, me, cuerpo):
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = cuerpo.parent
    o.modifiers.new('Esqueleto', 'ARMATURE').object = cuerpo.parent
    return o


# ── El pelo ────────────────────────────────────────────────────────────────

def pelo(cuerpo, med):
    """Una cúpula que sigue las siluetas medidas en las fotos: la de perfil da
    hasta dónde llega adelante y atrás a cada altura, la de frente el ancho de
    cada lado. Cada rebanada horizontal es una superelipse; donde el cuero queda
    afuera, el pelo va al ras (`filo`). En grilla: una columna por ángulo, del
    borde de la tabla a la coronilla. El borde baja en mechones y una fila hacia
    adentro lo cierra contra la piel. Medidas desde la pupila; ángulos desde
    adelante, +90 a la izquierda de la persona."""
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    p = P['pelo']
    s = p['silueta']
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    E = Vector((0.0, ojo.y - 0.012, ojo.z))
    co = np.array([v.co for v in cuerpo.data.vertices])
    cab = co[co[:, 2] > ojo.z - 0.05]
    cy = (cab[:, 1].min() + cab[:, 1].max()) / 2 + 0.01
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()

    # El perfil: la cuerda (adelante, atrás) de la silueta a cada altura.
    perfil = np.array(s['perfil'])                      # (atrás de la pupila, alto)
    yo = cy - E.y                                       # el eje, en esas medidas

    def cuerda(z):
        cortes = []
        for (y0, z0), (y1, z1) in zip(perfil[:-1], perfil[1:]):
            if (z0 - z) * (z1 - z) <= 0 and z0 != z1:
                cortes.append(y0 + (y1 - y0) * (z - z0) / (z1 - z0))
        return (min(cortes), max(cortes)) if len(cortes) >= 2 else None

    # La coronilla: el alto de la silueta sobre el eje.
    arriba = [z0 + (z1 - z0) * (yo - y0) / (y1 - y0) for (y0, z0), (y1, z1) in zip(perfil[:-1], perfil[1:])
              if (y0 - yo) * (y1 - yo) <= 0 and y0 != y1]
    z_cap = max(arriba)
    # Si el cráneo es más alto que la silueta, el pelo lo tapa igual (y avisa).
    tope = bvh.ray_cast(Vector((0, cy, ojo.z + 0.4)), Vector((0, 0, -1)), 0.6)[0]
    if tope is not None and tope.z - ojo.z + 0.004 > z_cap:
        print(f'[pelo] el cráneo ({(tope.z - ojo.z) * 100:.1f} cm) pasa la silueta ({z_cap * 100:.1f} cm)')
        z_cap = tope.z - ojo.z + 0.004
    z_frente = min(z for y, z in perfil if y < yo * 0.3)   # hasta dónde baja el flequillo
    f_min = cuerda(z_frente + 0.002)[0]

    def fondo(z):
        """Adelante y atrás de la rebanada, desde el eje (los dos positivos)."""
        c = cuerda(min(z, z_cap - 1e-4))
        if c is None:
            return 0.005, 0.005
        ad = c[0] if z >= z_frente else f_min
        return max(yo - ad, 0.005), max(c[1] - yo, 0.005)

    # El ancho de cada lado: la silueta de frente, tomada desde abajo.
    inc = math.radians(s.get('inclinacion', P['textura']['foto'].get('inclinacion', 0.0)))
    frente = np.array(s['frente'])
    anchos = {}
    for lado in (1, -1):
        f = frente[frente[:, 0] * lado > 0]
        f = f[np.argsort(f[:, 1])]
        k = int(np.abs(f[:, 0]).argmax())
        anchos[lado] = (np.abs(f[:, 0]), f[:, 1], f[k, 1], float(frente[:, 1].max()))

    def ancho(lado, z):
        ax, zs, zw_, ztop_ = anchos[lado]
        zw = zw_ / math.cos(inc) + s.get('ancho_dz', 0.03)
        if z >= zw:
            # De lo más ancho a la coronilla, un arco: es lo que muestra la foto de
            # atrás (la de frente, tomada desde abajo, ahí ve el flequillo y no la copa).
            t = min((z - zw) / max(z_cap - zw, 1e-4), 1.0)
            return float(ax.max()) * (1 - t ** s.get('domo', 2.0)) ** 0.5
        zf = zw_ - (zw - z) * math.cos(inc)
        w = float(np.interp(zf, zs, ax))
        return w * suave(zs[0] - s.get('ancho_cae', 0.02), zs[0], zf)

    n_ = s.get('cuadrado', 2.4)

    def radio_pelo(a, z):
        ar = math.radians(a)
        w = ancho(1 if a >= 0 else -1, z)
        ad, at = fondo(z)
        h = ad if abs(a) < 90 else at
        if w < 1e-4:
            return 0.0
        return ((abs(math.sin(ar)) / w) ** n_ + (abs(math.cos(ar)) / h) ** n_) ** (-1 / n_)

    def cuero(a, z):
        """El radio del cuero a esa altura y ángulo, desde el eje; 0 si no hay."""
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        o = Vector((0, cy, z))
        hit = bvh.ray_cast(o + d * 0.4, -d, 0.4)[0]
        return (hit - o).length if hit is not None else 0.0

    def manto(z):
        """Atrás, debajo de la cúpula, el pelo largo sigue al cuero: con el
        espesor que la silueta de perfil le da en el medio de la nuca."""
        c = cuerda(z - ojo.z)
        if c is None:
            return 0.0
        return min(max(c[1] - yo - cuero(180, z), 0.0), s.get('manto', 0.03))

    def punto(a, z, mecha=1.0, sobre=1.0):
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        rc = cuero(a, z)
        rp = radio_pelo(a, z - ojo.z) * mecha
        filo = tabla(p['filo'], abs(a))
        # El manto va de los costados hacia atrás, y en la punta de la nuca se afina.
        atras = suave(75, 105, abs(a))
        fino = suave(150, 175, abs(a))
        grosor = filo + (manto(z) * mecha - filo) * atras * (1 - fino * (1 - suave(0.0, 0.03, sobre)))
        return Vector((0, cy, z)) + d * max(rp, rc + max(filo, grosor)), rc, rp

    # Los mechones del borde: grupos de columnas que bajan juntos en punta.
    N, M = p.get('columnas', 120), p.get('filas', 22)
    azar = np.random.RandomState(p.get('semilla', 23))
    # Cada mechón, además, sale un poco más o un poco menos que el de al lado.
    baja, sale = np.zeros(N), np.zeros(N)
    de, a_ = p.get('mechon', (3, 6))
    j = 0
    while j < N:
        n = int(azar.randint(de, a_ + 1))
        largo = azar.uniform(p.get('parejo', 0.35), 1.0)
        afuera = azar.uniform(-1.0, 1.0)
        for k in range(n):
            if j + k < N:
                baja[j + k] = largo * (1 - abs(2 * (k + 0.5) / n - 1) ** 1.5) if n > 1 else largo
                sale[j + k] = afuera
        j += n
    # Con `ondas`, cada mechón sale menos distinto de sus vecinos: de arriba, una ola y no dientes.
    o = p.get('ondas', 0.0)
    if o:
        sale = (1 - o) * sale + o * 0.5 * (np.roll(sale, 1) + np.roll(sale, -1))
    verts, caras, grilla, adentro = [], [], [], []
    empuja, cuanto = 0, 0.0
    for j in range(N):
        a = -180 + 360 * j / N
        z_b = ojo.z + tabla(p['borde'], a) - tabla(p['puntas'], abs(a)) * baja[j]
        mecha = 1 + p.get('mechas', 0.04) * sale[j]
        col = []
        for i in range(M):
            t = i / (M - 1)
            z = z_b + (ojo.z + z_cap - z_b) * math.sin(math.pi / 2 * t) ** 0.9
            # Los mechones se apagan hacia la coronilla, donde las columnas se juntan;
            # con `mechas_arriba` quedan algo de despeinados arriba.
            # En el último tramo se apagan del todo: juntas en la coronilla, las columnas hacían una estrella.
            v, rc, rp = punto(a, z, 1 + (mecha - 1) * (1 - (1 - p.get('mechas_arriba', 0.0)) * t ** 2) * (1 - suave(0.7, 1.0, t)), z - z_b)
            if i == M - 1:
                v = Vector((0, cy, ojo.z + z_cap))
            elif rc + 0.002 > rp > 0:
                empuja += 1
                cuanto = max(cuanto, rc - rp)
            col.append(len(verts))
            verts.append(v)
        grilla.append(col)
        d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
        adentro.append(len(verts))
        verts.append(Vector((0, cy, z_b)) + d * max(cuero(a, z_b) - 0.003, 0.01))
    print(f'[pelo] coronilla a {z_cap * 100:.1f} cm de los ojos; el cuero empuja {empuja} de {N * M} puntos, hasta {cuanto * 1000:.0f} mm')
    # La capa de la nuca (`capas`): una tira de mechones más cortos, apenas afuera de la
    # cáscara, que nace `alto` sobre el borde y cuelga en puntas. Con una sola cáscara la
    # nuca se leía como un casco cortado a tijera.
    capa = p.get('capas')
    tira = []
    if capa:
        cols = sorted((j for j in range(N) if abs(-180 + 360 * j / N) >= capa['desde']), key=lambda j: (-180 + 360 * j / N) % 360)
        largos, j = [], 0
        while j < len(cols):
            n = int(azar.randint(1, 3))
            largo = azar.uniform(0.45, 1.0)
            largos += [largo * (1 - 0.5 * abs(2 * (k + 0.5) / n - 1)) for k in range(n)]
            j += n
        for j, largo in zip(cols, largos):
            a = -180 + 360 * j / N
            d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
            z_b = ojo.z + tabla(p['borde'], a) - tabla(p['puntas'], abs(a)) * baja[j]
            mecha = 1 + p.get('mechas', 0.04) * sale[j]
            z_top = ojo.z + tabla(p['borde'], a) + capa['alto']
            z_bot = z_top - capa['largo'] * largo
            col = []
            for z, afuera in ((z_top + 0.01, -0.003), (z_top, capa['sale']), (z_bot, capa['sale'] * 1.8)):
                v = punto(a, z, mecha, z - z_b)[0]
                col.append(len(verts))
                verts.append(v + d * afuera)
            tira.append(col)
    polo = len(verts)
    verts.append(Vector((0, cy, ojo.z + z_cap)))
    for j in range(N):
        k = (j + 1) % N
        for i in range(M - 2):
            caras.append((grilla[j][i], grilla[k][i], grilla[k][i + 1], grilla[j][i + 1]))
        caras.append((grilla[j][M - 2], grilla[k][M - 2], polo))
        caras.append((adentro[j], adentro[k], grilla[k][0], grilla[j][0]))
    for c0, c1 in zip(tira[:-1], tira[1:]):
        for i in range(2):
            caras.append((c0[i], c1[i], c1[i + 1], c0[i + 1]))
    me = bpy.data.meshes.new(f'{QUIEN}_pelo')
    me.from_pydata([tuple(v) for v in verts], [], caras)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    sueltos = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=sueltos, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = hija(f'{QUIEN}_pelo', me, cuerpo)
    o['coronilla'] = [0.0, float(cy), float(ojo.z + z_cap)]
    kd = KDTree(len(cuerpo.data.vertices))
    for v in cuerpo.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    copiar_pesos(cuerpo, o, [kd.find(v.co)[1] for v in o.data.vertices])
    return o


# ── La ropa ────────────────────────────────────────────────────────────────

def es_brazo(h):
    return 'Arm' in h or 'Hand' in h


def dominante(cuerpo):
    """Por vértice, el hueso que más pesa (sin el prefijo de Mixamo)."""
    nombres = {g.index: g.name.split(':')[-1] for g in cuerpo.vertex_groups}
    return [nombres[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in cuerpo.data.vertices]


def arbol(cuerpo, quiere):
    """Un BVH con las caras del cuerpo que `quiere(centro, huesos de sus vértices)` acepta."""
    from mathutils.bvhtree import BVHTree
    dom = dominante(cuerpo)
    vs = [v.co.copy() for v in cuerpo.data.vertices]
    caras = [tuple(p.vertices) for p in cuerpo.data.polygons
             if quiere(p.center, [dom[i] for i in p.vertices])]
    return BVHTree.FromPolygons(vs, caras)


def cortar(bm, f, con_pesos=False):
    """Se queda con lo que tiene f ≥ 0: parte las aristas donde f cambia de signo.
    `con_pesos`: f recibe también los pesos del vértice (grupo: peso)."""
    if con_pesos:
        dl = bm.verts.layers.deform.verify()
        g = lambda v: f(v.co, v[dl])
    else:
        g = lambda v: f(v.co)
    val = {v: g(v) for v in bm.verts}
    nuevos = set()
    for e in list(bm.edges):
        a, b = e.verts
        fa, fb = val[a], val[b]
        if (fa < -1e-6 and fb > 1e-6) or (fa > 1e-6 and fb < -1e-6):
            _, nv = bmesh.utils.edge_split(e, a, fa / (fa - fb))
            val[nv] = 0.0
            nuevos.add(nv)
    for cara in list(bm.faces):
        en = [v for v in cara.verts if v in nuevos]
        if len(en) == 2:
            try:
                bmesh.ops.connect_verts(bm, verts=en)
            except Exception:
                pass
    fuera = [c for c in bm.faces if sum(val[v] if v in val else g(v) for v in c.verts) / len(c.verts) < 0]
    bmesh.ops.delete(bm, geom=fuera, context='FACES')
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)


def prenda(cuerpo, nombre, zona, campo, holgura, cuelga=None, choca=(), vueltas=12, falda=None, con_pesos=False):
    """Una prenda sacada de la piel: se copia la `zona` del cuerpo, se recorta
    por `campo` (≥ 0 queda), se despega `holgura(p)` y se deja caer: `cuelga(p)`
    devuelve dónde tiene que quedar un punto que cuelga (o None). Después se
    alisa, sin dejar que se meta en el cuerpo ni en las prendas de `choca`."""
    from mathutils.bvhtree import BVHTree
    dom = dominante(cuerpo)
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bm.verts.ensure_lookup_table()
    fuera = [c for c in bm.faces if not zona(c.calc_center_median(), [dom[v.index] for v in c.verts])]
    bmesh.ops.delete(bm, geom=fuera, context='FACES')
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True, smooth=1.0)
    # En triángulos, cada cara cruza el corte por dos aristas: el borde sale limpio.
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    cortar(bm, campo, con_pesos)
    # El corte deja astillas: se sueldan, y el borde se alisa como una curva.
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0025)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=0.0005)
    # Y algún agujerito de una o dos caras, que después se cosería como un ruedo.
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=8)
    for _ in range(6):
        nuevas = {}
        for v in bm.verts:
            if v.is_boundary:
                vec = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
                if len(vec) == 2:
                    nuevas[v] = v.co.lerp((vec[0].co + vec[1].co) / 2, 0.5)
        for v, q in nuevas.items():
            v.co = q
    bm.normal_update()
    piel = BVHTree.FromObject(cuerpo, bpy.context.evaluated_depsgraph_get())
    otros = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in choca]

    def afuera(q, h):
        """q, corrido para quedar al menos a h de la piel y de las otras prendas."""
        for arb, extra in [(piel, 0.0)] + [(a, 0.003) for a in otros]:
            # Sólo lo que está cerca: lejos, «adentro» no quiere decir nada.
            p, n, _, _ = arb.find_nearest(q, 0.05)
            if p is None:
                continue
            d = q - p
            if d.dot(n) < 0:
                q = p + n * (h + extra)
            elif d.length < h + extra:
                # Por la dirección al punto y no por la normal de la cara: sin escalones.
                q = p + d.normalized() * (h + extra)
        return q

    borde = {v for v in bm.verts if v.is_boundary}
    # Una falda o varias (las piernas de un pantalón): cada una, su anillo de costura.
    faldas = falda if isinstance(falda, (list, tuple)) else ([falda] if falda else [])
    anillos = [{v for v in borde if abs(v.co.z - f['z']) < 2e-3 and f.get('donde', lambda q: True)(v.co)} for f in faldas]
    costura = set().union(*anillos) if anillos else set()
    for v in bm.verts:
        v.co = v.co + v.normal * holgura(v.co)
    for _ in range(vueltas):
        if cuelga:
            for v in bm.verts:
                q = cuelga(v.co)
                if q is not None:
                    v.co = q
        nuevas = {}
        for v in bm.verts:
            vec = [e.other_vert(v) for e in v.link_edges if (v not in borde or e.is_boundary)]
            if not vec:
                continue
            m = sum((o.co for o in vec), Vector()) / len(vec)
            q = v.co.lerp(m, 0.5)
            if v in borde:
                q.z = v.co.z + (q.z - v.co.z) * 0.3
            nuevas[v] = q
        for v, q in nuevas.items():
            z = v.co.z
            v.co = afuera(q, holgura(q))
            if v in costura:
                v.co.z = z
    if cuelga:
        for v in bm.verts:
            q = cuelga(v.co)
            if q is not None:
                z = v.co.z
                v.co = afuera(q, holgura(q))
                if v in costura:
                    v.co.z = z
    for f, anillo in zip(faldas, anillos):
        tejer_falda(bm, cuerpo, f, anillo)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = hija(nombre, me, cuerpo)
    for g in cuerpo.vertex_groups:
        o.vertex_groups.new(name=g.name)
    for p in me.polygons:
        p.use_smooth = True
    return o


def tejer_falda(bm, cuerpo, falda, costura):
    """Lo que cuelga, en grilla: del anillo de la costura (el borde que quedó a
    la altura falda['z']) baja una columna por vértice hasta el ruedo, con el
    radio de `colgar`. Limpia, sin los pliegues de la piel de abajo."""
    from mathutils.kdtree import KDTree
    z0, z1, eje, radio = falda['z'], falda['ruedo'], falda['eje'], falda['radio']
    c = eje(z0)
    anillo = list(costura)
    anillo.sort(key=lambda v: math.atan2(v.co.y - c.y, v.co.x - c.x))
    kd = KDTree(len(cuerpo.data.vertices))
    for v in cuerpo.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    dl = bm.verts.layers.deform.verify()
    filas = max(2, int(round((z0 - z1) / falda.get('paso', 0.012))))
    antes = anillo
    for i in range(1, filas + 1):
        z = z0 + (z1 - z0) * i / filas
        ce = eje(z)
        fila = []
        for v in anillo:
            a = math.atan2(v.co.y - c.y, v.co.x - c.x)
            r0 = math.hypot(v.co.x - c.x, v.co.y - c.y)
            # Los primeros centímetros van del radio de la costura al de la caída.
            r = radio(a, z)
            r = r0 + (r - r0) * suave(z0, z0 - 0.04, z) if r0 > r else r
            nv = bm.verts.new((ce.x + math.cos(a) * r, ce.y + math.sin(a) * r, z))
            # Las piernas de un pantalón no pasan del medio.
            if falda.get('lado') and nv.co.x * falda['lado'] < 0.004:
                nv.co.x = 0.004 * falda['lado']
            for g in cuerpo.data.vertices[kd.find(nv.co)[1]].groups:
                nv[dl][g.group] = g.weight
            fila.append(nv)
        n = len(fila)
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((antes[j], antes[k], fila[k], fila[j]))
        antes = fila


def colgar(arboles, eje, z_top, z_fin, holgura, caida=1.0, lado=0, n=96, niveles=28, lejos=0.45, pega=None, pega_holgura=None):
    """Devuelve cuelga(p): dónde queda un punto de tela que cuelga desde z_top.

    Se mide el radio del cuerpo alrededor de `eje(z)` en una grilla de ángulo por
    altura. La tela tensa no entra en los huecos: por ángulo se toma la
    envolvente convexa del perfil, y hacia abajo no se achica (cae recta, por
    `caida` al llegar a z_fin). `lado` ±1 la deja de su lado del cuerpo.
    `pega(a)`, de 0 a 1 por ángulo (radianes, desde +x hacia +y): cuánto vuelve
    la tela al cuerpo en vez de caer recta; sin eso, sentado, lo que cuelga
    queda como una tabla. Con `pega_holgura`, ahí va con esa holgura y no con la de siempre."""
    zs = np.linspace(z_fin, z_top, niveles)
    R = np.zeros((niveles, n))
    for k, z in enumerate(zs):
        c = eje(z)
        for j in range(n):
            a = 2 * math.pi * j / n
            d = Vector((math.cos(a), math.sin(a), 0))
            for arb in arboles:
                hit = arb.ray_cast(c + d * lejos, -d, lejos)[0]
                if hit is not None:
                    R[k, j] = max(R[k, j], (hit - c).length + holgura)
    R0 = R.copy()
    for j in range(n):
        r = R[:, j]
        # Envolvente convexa por arriba del perfil r(z).
        casco = []
        for k in range(niveles):
            while len(casco) >= 2:
                k1, k2 = casco[-2], casco[-1]
                if (r[k2] - r[k1]) * (zs[k] - zs[k1]) <= (r[k] - r[k1]) * (zs[k2] - zs[k1]):
                    casco.pop()
                else:
                    break
            casco.append(k)
        r[:] = np.interp(zs, zs[casco], r[casco])
        # Colgando: de arriba hacia abajo no se achica.
        paso = caida ** (1.0 / (niveles - 1))
        for k in range(niveles - 2, -1, -1):
            r[k] = max(r[k], r[k + 1] * paso)
    if pega:
        for j in range(n):
            k = pega(2 * math.pi * j / n)
            if k > 0:
                hay = R0[:, j] > 0
                cuerpo = R0[hay, j] - holgura + (holgura if pega_holgura is None else pega_holgura)
                R[hay, j] -= k * (R[hay, j] - cuerpo)
    # Y alrededor: tampoco entra en las hendiduras.
    for _ in range(10):
        R = np.maximum(R, (np.roll(R, 1, axis=1) + np.roll(R, -1, axis=1)) / 2)

    def cuelga(p):
        if p.z >= z_top or (lado and p.x * lado < 0):
            return None
        c = eje(p.z)
        d = Vector((p.x - c.x, p.y - c.y, 0))
        r = d.length
        if r < 1e-5:
            return None
        a = math.atan2(d.y, d.x) % (2 * math.pi) / (2 * math.pi) * n
        j, t = int(a) % n, a - int(a)
        fk = (min(max(p.z, z_fin), z_top) - z_fin) / (z_top - z_fin) * (niveles - 1)
        k = min(int(fk), niveles - 2)
        u = fk - k
        quiere = ((R[k, j] * (1 - t) + R[k, (j + 1) % n] * t) * (1 - u)
                  + (R[k + 1, j] * (1 - t) + R[k + 1, (j + 1) % n] * t) * u)
        if r >= quiere:
            return None
        q = c + d * ((r + (quiere - r) * suave(z_top, z_top - 0.05, p.z)) / r)
        q.z = p.z
        if lado and q.x * lado < 0.006:
            q.x = 0.006 * lado
        return q

    def radio(a, z):
        fa = a % (2 * math.pi) / (2 * math.pi) * n
        j, t = int(fa) % n, fa - int(fa)
        fk = (min(max(z, z_fin), z_top) - z_fin) / (z_top - z_fin) * (niveles - 1)
        k = min(int(fk), niveles - 2)
        u = fk - k
        return ((R[k, j] * (1 - t) + R[k, (j + 1) % n] * t) * (1 - u)
                + (R[k + 1, j] * (1 - t) + R[k + 1, (j + 1) % n] * t) * u)
    cuelga.radio = radio
    return cuelga


def hueso(cuerpo, n):
    arm = cuerpo.parent
    return arm.matrix_world @ arm.data.bones['mixamorig:' + n].head_local


def short(cuerpo):
    """El short de básquet: de la cintura a arriba de la rodilla, suelto; cada
    pierna cuelga del muslo más ancho."""
    s = P['short']
    co = np.array([v.co for v in cuerpo.data.vertices])
    medio = co[(abs(co[:, 0]) < 0.012) & (co[:, 2] > 0.5) & (co[:, 2] < 1.0)]
    entrepierna = float(medio[:, 2].min())
    z_ref = entrepierna - 0.03
    prendas = []
    arboles = {}
    cuelgas = []
    for lado, L in ((1, 'Left'), (-1, 'Right')):
        a, b = hueso(cuerpo, f'{L}UpLeg'), hueso(cuerpo, f'{L}Leg')

        def eje(z, a=a, b=b):
            t = (z - a.z) / (b.z - a.z)
            return a.lerp(b, t)
        arb = arbol(cuerpo, lambda c, hs, lado=lado: c.x * lado > 0.004 and c.z < entrepierna + 0.02)
        # Por adentro, la pierna sigue al muslo: si cae recta, una pisa a la otra. `afuera`:
        # cuánto se pega también del lado de afuera y de atrás; un short ancho que cae recto,
        # sentado, abre dos alas al costado del muslo.
        adentro, afuera = s.get('adentro', 0.0), s.get('afuera', 0.0)
        cuelgas.append(colgar([arb], eje, z_ref, s['ruedo'], s['holgura'], s['caida'], lado,
                              pega=lambda a, lado=lado: max(adentro * min(max(-math.cos(a) * lado * 2.0 + 0.3, 0.0), 1.0), afuera),
                              pega_holgura=s.get('holgura_adentro')))

    def cuelga(p):
        for c in cuelgas:
            q = c(p)
            if q is not None:
                return q
        return None

    def zona(c, hs):
        return s['ruedo'] - 0.04 < c.z < s['cintura'] + 0.04 and not any(es_brazo(h) for h in hs)

    def campo(p):
        return min(p.z - s['ruedo'], s['cintura'] - p.z)

    def holgura(p):
        h = s['holgura'] * (0.35 + 0.65 * suave(s['cintura'], s['cintura'] - 0.08, p.z))
        if 'holgura_adentro' in s and p.z < entrepierna + 0.05:
            # La cara de adentro del muslo, junto a la entrepierna: ceñida.
            h += (s['holgura_adentro'] - h) * suave(0.075, 0.035, abs(p.x))
        return h

    return prenda(cuerpo, f'{QUIEN}_short', zona, campo, holgura, cuelga)


def musculosa(cuerpo, choca):
    """La musculosa de básquet: tirantes anchos, sisa honda y escote redondo;
    cuelga recta desde el pecho hasta el ruedo."""
    m = P['musculosa']
    co = np.array([v.co for v in cuerpo.data.vertices])

    def eje(z):
        return Vector((0.0, m['centro_y'], z))
    tronco = arbol(cuerpo, lambda c, hs: not any(es_brazo(h) for h in hs))
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    # Atrás y a los costados la tela vuelve a la espalda (`pegada`): colgando recta
    # desde los omóplatos, sentado quedaba una tabla detrás de la cola.
    # `costado`: cuánto, a los costados (de 0 a 1 de `pegada`); el frente cae siempre derecho.
    pegada, costado = m.get('pegada', 0.0), m.get('pegada_costado', 0.5)
    cuelga = colgar([tronco] + [BVHTree.FromObject(o, dg) for o in choca], eje, m['pecho'], m['ruedo'],
                    m['holgura'], m['caida'], pega=lambda a: pegada * min(max(math.sin(a) + costado, 0.0), 1.0))
    # El escote: un cilindro de base elíptica alrededor del cuello, del fondo de
    # adelante al de atrás. Al cortar el torso da la curva sola.
    y_f = tronco.ray_cast(Vector((0, -1, m['escote_frente'])), Vector((0, 1, 0)), 2)[0].y
    y_b = tronco.ray_cast(Vector((0, 1, m['escote_espalda'])), Vector((0, -1, 0)), 2)[0].y
    yc, b = (y_f + y_b) / 2, (y_b - y_f) / 2

    def zona(c, hs):
        return (m['costura'] - 0.04 < c.z < m['tope'] + 0.04 and abs(c.x) < 0.22
                and not all(es_brazo(h) for h in hs) and not any('Head' in h for h in hs)
                and not (abs(c.x) > 0.2 and c.z < m['sisa'][0][0]))

    def campo(p):
        sisa = tabla(m['sisa'], p.z) - abs(p.x)
        escote = ((abs(p.x) / m['escote_ancho']) ** 2.6 + (abs(p.y - yc) / b) ** 2.6 - 1) * 0.03 if p.z > m['pecho'] else 1.0
        return min(p.z - m['costura'], m['tope'] - p.z, sisa, escote)

    def holgura(p):
        k = m.get('ajuste', 0.3)
        return m['holgura'] * (k + (1 - k) * suave(m['pecho'] + 0.15, m['pecho'], p.z))

    return prenda(cuerpo, f'{QUIEN}_musculosa', zona, campo, holgura, cuelga, choca,
                  falda=dict(z=m['costura'], ruedo=m['ruedo'], eje=eje, radio=cuelga.radio))


def remera(cuerpo, choca, cual='remera'):
    """La remera: como la musculosa, con mangas y cuello redondo. Cuelga recta
    del pecho al ruedo; la manga se corta a `manga` metros del hombro, a lo
    largo del brazo, y cuelga por debajo. Con `cual='camisa'` lee esas medidas:
    el escote en V y, después, el cuello (`cuello_camisa`)."""
    from mathutils.bvhtree import BVHTree
    m = P[cual]
    brazos = {g.index for g in cuerpo.vertex_groups if es_brazo(g.name)}

    def eje(z):
        return Vector((0.0, m['centro_y'], z))
    tronco = arbol(cuerpo, lambda c, hs: not any(es_brazo(h) for h in hs))
    dg = bpy.context.evaluated_depsgraph_get()
    cuelga = colgar([tronco] + [BVHTree.FromObject(o, dg) for o in choca], eje, m['pecho'], m['ruedo'],
                    m['holgura'], m['caida'])
    y_f = tronco.ray_cast(Vector((0, -1, m['escote_frente'])), Vector((0, 1, 0)), 2)[0].y
    y_b = tronco.ray_cast(Vector((0, 1, m['escote_espalda'])), Vector((0, -1, 0)), 2)[0].y
    yc, b = (y_f + y_b) / 2, (y_b - y_f) / 2
    y_g = tronco.ray_cast(Vector((0, -1, m['escote_frente'] + 0.07)), Vector((0, 1, 0)), 2)[0].y
    echado = min(0.0, (y_g - y_f) / 0.07)
    forma = m.get('escote_forma', 2.6)
    hombro = {}
    for lado, L in ((1, 'Left'), (-1, 'Right')):
        a = hueso(cuerpo, f'{L}Arm')
        hombro[lado] = (a, (hueso(cuerpo, f'{L}ForeArm') - a).normalized())

    def zona(c, hs):
        return (m['costura'] - 0.04 < c.z < m['tope'] + 0.04
                and not any('Hand' in h or 'Head' in h for h in hs))

    def campo(p, pesos):
        if sum(w for g, w in pesos.items() if g in brazos) > 0.5:
            a, d = hombro[1 if p.x > 0 else -1]
            return m['manga'] - (p - a).dot(d)
        if p.z <= m['pecho']:
            escote = 1.0
        else:
            # El frente del escote se inclina con el cuello: si no, un cuello
            # echado hacia adelante queda por delante de la elipse y se lleva tela.
            corre = echado * max(0.0, p.z - m['escote_frente']) / 2
            escote = ((abs(p.x) / m['escote_ancho']) ** forma + (abs(p.y - yc - corre) / (b - corre)) ** forma - 1) * 0.03
        return min(p.z - m['costura'], m['tope'] - p.z, escote)

    def holgura(p):
        k = m.get('ajuste', 0.3)
        h = m['holgura'] * (k + (1 - k) * suave(m['pecho'] + 0.15, m['pecho'], p.z))
        a, d = hombro[1 if p.x > 0 else -1]
        if abs(p.x) > abs(a.x) - 0.01:
            # La manga: apoyada arriba y suelta abajo; el puño doblado, más grueso.
            t = (p - a).dot(d)
            r = (p - a) - d * t
            abajo = max(0.0, -r.z / max(r.length, 1e-4))
            hm = m.get('manga_holgura', 0.006) + m.get('manga_cae', 0.02) * abajo
            if m.get('puno') and t > m['manga'] - m['puno'][0]:
                hm += m['puno'][1]
            h += (hm - h) * suave(-0.02, 0.06, t)
        return h

    o = prenda(cuerpo, f'{QUIEN}_{cual}', zona, campo, holgura, cuelga, choca, con_pesos=True,
               falda=dict(z=m['costura'], ruedo=m['ruedo'], eje=eje, radio=cuelga.radio,
                          donde=lambda q: abs(q.x) < m.get('costura_x', 0.25)))
    if m.get('cuello'):
        cuello_camisa(o, cuerpo, m, yc)
    return o


def cuello_camisa(o, cuerpo, m, yc):
    """El cuello de la camisa, abierto: del borde del escote sube el pie y dobla
    la pala hacia afuera. Hacia el fondo de la V se va a nada, y termina en punta."""
    from mathutils.bvhtree import BVHTree
    c = m['cuello']
    bm = bmesh.new()
    bm.from_mesh(o.data)
    dl = bm.verts.layers.deform.verify()
    borde = [v for v in bm.verts if v.is_boundary and v.co.z > m['pecho'] and abs(v.co.x) < m['escote_ancho'] + 0.05]
    # El borde, en orden: de vecino en vecino por las aristas del borde.
    sig = {}
    for e in bm.edges:
        if e.is_boundary and all(v in set(borde) for v in e.verts):
            a, b_ = e.verts
            sig.setdefault(a, []).append(b_)
            sig.setdefault(b_, []).append(a)
    # El fondo de la V, en el medio: un agujerito sin área en el pectoral (el de Nilo, a
    # 1,275 m) queda más abajo y el cuello se armaba alrededor de él.
    inicio = min((v for v in sig if abs(v.co.x) < 0.03), key=lambda v: v.co.z)
    lazo, antes = [inicio], None
    while True:
        cand = [w for w in sig[lazo[-1]] if w is not antes]
        if not cand or cand[0] is inicio:
            break
        antes = lazo[-1]
        lazo.append(cand[0])
    piel = BVHTree.FromObject(cuerpo, bpy.context.evaluated_depsgraph_get())
    z0 = inicio.co.z
    pie, pala = [], []
    for v in lazo:
        p = v.co
        d = Vector((p.x, p.y - yc, 0)).normalized()
        # Cuánto cuello hay acá: nada en la V, entero desde la clavícula.
        k = suave(z0 + c.get('desde', 0.05), z0 + c.get('desde', 0.05) + 0.035, p.z)
        # Las puntas: más pala adelante que atrás.
        adelante = suave(0.2, 0.9, -d.y)
        arriba = p + Vector((0, 0, c['pie'] * k)) - d * 0.004 * k
        cerca = piel.find_nearest(arriba, 0.05)
        if cerca[0] is not None and (arriba - cerca[0]).dot(cerca[1]) < 0.003:
            arriba = cerca[0] + cerca[1] * 0.003
        ancho = c['pala'] * (1 + c.get('punta', 0.5) * adelante) * k
        abajo = arriba + d * (0.012 + ancho * 0.45) * k - Vector((0, 0, ancho))
        # La pala apoya sobre la camisa, no adentro.
        for _ in range(2):
            cerca = piel.find_nearest(abajo, 0.06)
            if cerca[0] is not None and (abajo - cerca[0]).dot(cerca[1]) < m['holgura'] + 0.006:
                abajo = cerca[0] + cerca[1] * (m['holgura'] + 0.006)
        va, vb = bm.verts.new(arriba), bm.verts.new(abajo)
        for nv in (va, vb):
            for g, w in v[dl].items():
                nv[dl][g] = w
        pie.append(va)
        pala.append(vb)
    n = len(lazo)
    for i in range(n):
        j = (i + 1) % n
        for a, b_ in ((lazo, pie), (pie, pala)):
            try:
                bm.faces.new((a[i], a[j], b_[j], b_[i]))
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=pie + pala, dist=0.0015)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def pantalon(cuerpo, cual='jean'):
    """El jean ancho: de la cintura al empeine. La cadera sale de la piel; cada
    pierna cae en grilla desde arriba del muslo, recta desde lo más ancho, con
    pliegues suaves a lo largo y amontonada sobre el zapato."""
    s = P[cual]
    co = np.array([v.co for v in cuerpo.data.vertices])
    medio = co[(abs(co[:, 0]) < 0.012) & (co[:, 2] > 0.5) & (co[:, 2] < 1.0)]
    entrepierna = float(medio[:, 2].min())
    z_ref = entrepierna - 0.03
    z_cost = entrepierna - s.get('costura_bajo', 0.09)
    cuelgas, faldas = [], []
    for lado, L in ((1, 'Left'), (-1, 'Right')):
        a, b, c = hueso(cuerpo, f'{L}UpLeg'), hueso(cuerpo, f'{L}Leg'), hueso(cuerpo, f'{L}Foot')

        def eje(z, a=a, b=b, c=c):
            if z >= b.z:
                return a.lerp(b, (z - a.z) / (b.z - a.z))
            return b.lerp(c, (z - b.z) / (c.z - b.z))
        arb = arbol(cuerpo, lambda p, hs, lado=lado: p.x * lado > 0.004 and p.z < entrepierna + 0.02
                    and not any('Toe' in h for h in hs))
        cuelga = colgar([arb], eje, z_ref, s['ruedo'], s['holgura'], s['caida'], lado, niveles=44)
        cuelgas.append(cuelga)

        def radio(ang, z, cuelga=cuelga, lado=lado):
            r = cuelga.radio(ang, z)
            pl = s.get('pliegues', 0.03) * suave(z_cost, z_cost - 0.2, z)
            r *= 1 + pl * math.sin(3 * ang + 2.2 * math.sin(z * 8 + lado)) * math.sin(z * 5 + lado * 0.7)
            # Sobre el zapato la tela se amontona.
            r *= 1 + s.get('monton', 0.035) * math.sin((z - s['ruedo']) * 75 + ang) * suave(s['ruedo'] + 0.14, s['ruedo'] + 0.01, z)
            return r
        faldas.append(dict(z=z_cost, ruedo=s['ruedo'], eje=eje, radio=radio, lado=lado, paso=0.014,
                           donde=lambda q, lado=lado: q.x * lado > 0))

    def cuelga_(p):
        for c_ in cuelgas:
            q = c_(p)
            if q is not None:
                return q
        return None

    def zona(c, hs):
        return z_cost - 0.04 < c.z < s['cintura'] + 0.04 and not any(es_brazo(h) for h in hs)

    def campo(p):
        return min(p.z - z_cost, s['cintura'] - p.z)

    def holgura(p):
        return s['holgura'] * (0.35 + 0.65 * suave(s['cintura'], s['cintura'] - 0.08, p.z))

    return prenda(cuerpo, f'{QUIEN}_{cual}', zona, campo, holgura, cuelga_, falda=faldas)


def tubo(verts, caras, camino, cerrado, ancho=0.003, alto=0.004, arriba=None):
    """Un tubo de sección rectangular por los puntos del camino: `ancho` de
    costado y `alto` hacia `arriba` (por omisión, z)."""
    anillos = []
    m = len(camino)
    for i, p in enumerate(camino):
        q = camino[(i + 1) % m] if cerrado or i + 1 < m else p + (p - camino[i - 1])
        r = camino[i - 1] if cerrado or i > 0 else p - (q - p)
        t = (q - r).normalized()
        up = arriba[i] if arriba else (Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0)))
        u = t.cross(up).normalized()
        w = u.cross(t).normalized()
        anillo = []
        for du, dw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            anillo.append(len(verts))
            verts.append(p + u * du * ancho / 2 + w * dw * alto / 2)
        anillos.append(anillo)
    for an, bn in zip(anillos, anillos[1:] + (anillos[:1] if cerrado else [])):
        for i in range(4):
            j = (i + 1) % 4
            caras.append((an[i], an[j], bn[j], bn[i]))
    if not cerrado:
        caras.append(tuple(reversed(anillos[0])))
        caras.append(tuple(anillos[-1]))


def casco(pts):
    """El casco convexo de puntos (x, y), en orden contra el reloj."""
    pts = sorted(set(map(tuple, pts)))

    def medio(ps):
        h = []
        for p in ps:
            while len(h) >= 2 and ((h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0])) <= 0:
                h.pop()
            h.append(p)
        return h
    a, b = medio(pts), medio(reversed(pts))
    return a[:-1] + b[:-1]


def ojotas(cuerpo):
    """Las ojotas: la suela con la forma de la planta y la tira en Y, del
    dedo gordo a los dos costados, apoyada sobre el empeine."""
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    c = P['ojotas']
    dom = dominante(cuerpo)
    co = np.array([v.co for v in cuerpo.data.vertices])
    piso = float(co[:, 2].min())
    piel = BVHTree.FromObject(cuerpo, bpy.context.evaluated_depsgraph_get())
    verts, caras = [], []

    def arriba_del_pie(x, y):
        hit = piel.ray_cast(Vector((x, y, piso + 0.2)), Vector((0, 0, -1)), 0.25)[0]
        return hit.z if hit is not None else None
    for lado, L in ((1, 'Left'), (-1, 'Right')):
        pie = co[[i for i, h in enumerate(dom) if h.startswith(L) and ('Foot' in h or 'Toe' in h)]]
        planta = pie[pie[:, 2] < piso + 0.03]
        # El contorno: el casco de la planta, parejo y un poco más ancho que el pie.
        h = np.array(casco(planta[:, :2]))
        lados = np.linalg.norm(np.roll(h, -1, axis=0) - h, axis=1)
        s_ = np.concatenate([[0], np.cumsum(lados)])
        N = c.get('lados', 22)
        cierre = np.vstack([h, h[:1]])
        ring = np.array([[np.interp(t, s_, cierre[:, k]) for k in (0, 1)] for t in np.linspace(0, s_[-1], N, endpoint=False)])
        for _ in range(3):
            ring = (np.roll(ring, 1, axis=0) + ring * 2 + np.roll(ring, -1, axis=0)) / 4
        centro = ring.mean(axis=0)
        fuera = ring - centro
        ring = centro + fuera * (1 + (c.get('margen', 0.006) + 0.004) / np.linalg.norm(fuera, axis=1))[:, None]
        z1, z0 = piso + 0.002, 0.0
        base = len(verts)
        for z in (z1, z0):
            for x, y in ring:
                verts.append(Vector((x, y, z)))
        ca, cb = len(verts), len(verts) + 1
        verts += [Vector((centro[0], centro[1], z1)), Vector((centro[0], centro[1], z0))]
        for i in range(N):
            j = (i + 1) % N
            caras.append((base + i, base + j, base + N + j, base + N + i))
            caras.append((ca, base + j, base + i))
            caras.append((cb, base + N + i, base + N + j))
        # La tira. El pie apunta a -y: el largo, del talón a la punta.
        y_talon, y_punta = float(planta[:, 1].max()), float(planta[:, 1].min())
        largo = y_talon - y_punta
        yd = y_punta + c.get('dedos', 0.05)             # donde nacen los dedos
        franja = planta[np.abs(planta[:, 1] - yd) < 0.012]
        x_in, x_out = (franja[:, 0].min(), franja[:, 0].max()) if lado > 0 else (franja[:, 0].max(), franja[:, 0].min())
        # El hueco entre el gordo y el segundo: lo más bajo del lomo de los dedos, del lado de adentro.
        cand = [x_in + (x_out - x_in) * t for t in np.linspace(0.22, 0.45, 12)]
        altos = [arriba_del_pie(x, yd - 0.02) or 9 for x in cand]
        x_p = cand[int(np.argmin(altos))]
        poste = Vector((x_p, yd - 0.006, z1))
        nudo = Vector((x_p, yd + 0.008, (arriba_del_pie(x_p, yd + 0.008) or z1 + 0.02) + 0.004))
        tubo(verts, caras, [poste, nudo], False, 0.006, 0.006, arriba=[Vector((0, 1, 0))] * 2)
        ancla_y = y_talon - largo * c.get('ancla', 0.45)
        for x_borde in (x_in, x_out):
            banda = ring[np.abs(ring[:, 1] - ancla_y).argsort()[:6]]
            xb = banda[(banda[:, 0] - centro[0]) * (x_borde - centro[0]) > 0][:, 0]
            fin = Vector((float(xb[np.abs(xb - centro[0]).argmax()]), ancla_y, z1))
            camino, ups = [nudo], [Vector((0, 0, 1))]
            for k in range(1, 6):
                t = k / 6
                x, y = nudo.x + (fin.x - nudo.x) * t, nudo.y + (fin.y - nudo.y) * t
                z = arriba_del_pie(x, y)
                p = Vector((x, y, (z if z is not None else z1) + 0.004))
                n_ = piel.find_nearest(p, 0.03)[1]
                camino.append(p)
                ups.append(n_ if n_ is not None and n_.z > 0.2 else Vector((0, 0, 1)))
            camino.append(fin)
            ups.append(Vector((fin.x - centro[0], 0, 0.4)).normalized())
            tubo(verts, caras, camino, False, c.get('tira', 0.013), 0.004, arriba=ups)
    me = bpy.data.meshes.new(f'{QUIEN}_ojotas')
    me.from_pydata([tuple(v) for v in verts], [], caras)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = hija(f'{QUIEN}_ojotas', me, cuerpo)
    kd = KDTree(len(cuerpo.data.vertices))
    for v in cuerpo.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    copiar_pesos(cuerpo, o, [kd.find(v.co)[1] for v in o.data.vertices])
    return o


# ── Los anteojos ───────────────────────────────────────────────────────────

def anteojos(cuerpo, med):
    """El marco: dos aros de esquinas redondeadas, el puente y las patillas
    hasta la oreja. Las medidas, desde el medio y desde la altura de los ojos."""
    from mathutils.bvhtree import BVHTree
    a = P['anteojos']
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    if 'px' in a:
        # Medidos en la foto de la cara: a metros, con su escala.
        escala = abs(med['ojo_i'][0] - med['ojo_d'][0]) / P['textura']['foto']['dip']
        a = dict(a, x=tuple(v * escala for v in a['px']['x']), z=tuple(v * escala for v in a['px']['z']),
                 sesgo=a['px'].get('sesgo', 0.0) * escala)
    z0, z1 = ojo.z + a['z'][0], ojo.z + a['z'][1]
    x0, x1 = a['x']
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    bvh = BVHTree.FromBMesh(bm)
    bm.free()
    inc = math.radians(P['textura']['foto'].get('inclinacion', 0.0)) if 'px' in P['anteojos'] else 0.0
    # El plano de los vidrios: a `distancia` de la pupila (que está 12 mm delante
    # del centro del ojo), como unos de verdad. Con lo más saliente de la cara
    # (la nariz) quedaban 3 cm adelante y, por la inclinación, 1 cm abajo.
    pupila = ojo.y - 0.012
    y = pupila - a.get('distancia', 0.014)
    # La foto está tomada desde abajo: lo que está adelante de los ojos se ve más arriba.
    z0, z1 = (ojo.z + (dz + (y - pupila) * math.sin(inc)) / math.cos(inc) for dz in a['z'])
    for lado in (1, -1):
        ceja = bvh.ray_cast(Vector((lado * (x0 + x1) / 2, -1, z1)), Vector((0, 1, 0)), 2)[0]
        if ceja:
            y = min(y, ceja.y - 0.003)
    zc = (z0 + z1) / 2
    g = a.get('grosor', 0.0035)
    verts, caras = [], []

    def tubo(camino, cerrado, grosor=0.003, fondo=0.004):
        """Un tubo de sección cuadrada por los puntos del camino."""
        anillos = []
        m = len(camino)
        for i, p in enumerate(camino):
            q = camino[(i + 1) % m] if cerrado or i + 1 < m else p + (p - camino[i - 1])
            r = camino[i - 1] if cerrado or i > 0 else p - (q - p)
            t = (q - r).normalized()
            arriba = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
            u = t.cross(arriba).normalized()
            w = u.cross(t).normalized()
            anillo = []
            for du, dw in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                anillo.append(len(verts))
                verts.append(p + u * du * grosor / 2 + w * dw * fondo / 2)
            anillos.append(anillo)
        for an, bn in zip(anillos, anillos[1:] + (anillos[:1] if cerrado else [])):
            for i in range(4):
                j = (i + 1) % 4
                caras.append((an[i], an[j], bn[j], bn[i]))
        if not cerrado:
            caras.append(tuple(reversed(anillos[0])))
            caras.append(tuple(anillos[-1]))

    def aro(cx, ancho, alto, radio=0.007, lados=3):
        camino = []
        for (sx, sz), a0 in (((1, 1), 0), ((-1, 1), 90), ((-1, -1), 180), ((1, -1), 270)):
            ex, ez = cx + sx * (ancho / 2 - radio), zc + sz * (alto / 2 - radio)
            for k in range(lados):
                ang = math.radians(a0 + 90 * k / (lados - 1))
                pz = ez + radio * math.sin(ang)
                # Abajo el vidrio se corre hacia la nariz.
                px = ex + radio * math.cos(ang) - math.copysign(a.get('sesgo', 0.0) * (zc + alto / 2 - pz) / alto, cx)
                # El frente se curva hacia atrás en los costados, como el de verdad.
                camino.append(Vector((px, y + a.get('curva', 0.012) * ((abs(px) - x0) / (x1 - x0)) ** 2,
                                      pz)))
        tubo(camino, True, g, g)

    oreja_y = ojo.y + a.get('patilla', 0.095)
    for lado in (1, -1):
        # El camino va por el medio del marco: su borde de afuera cae en la medida.
        aro(lado * (x0 + x1 - g / 2) / 2, x1 - x0 - g / 2, z1 - z0 - g)
        # El borde de arriba es más grueso.
        ceja = a.get('ceja', g)
        if ceja > g:
            fy = lambda x: y + a.get('curva', 0.012) * ((abs(x) - x0) / (x1 - x0)) ** 2
            tubo([Vector((lado * x, fy(x), z1 - ceja / 2)) for x in np.linspace(x0 + 0.004, x1 - 0.004, 5)], False, g, ceja)
        y_pat = y + a.get('curva', 0.012)
        camino = [Vector((lado * (x1 + 0.001), y_pat, z1 - 0.008))]
        for paso in range(1, 7):
            py = y_pat + (oreja_y - y_pat) * paso / 6
            pz = z1 - 0.008 - 0.004 * paso / 6
            golpe = bvh.ray_cast(Vector((lado * 0.5, py, pz)), Vector((-lado, 0, 0)), 1)[0]
            px = abs(golpe.x) + 0.004 if golpe else abs(camino[-1].x)
            camino.append(Vector((lado * max(px, abs(camino[-1].x) - 0.004), py, pz)))
        # La punta baja detrás de la oreja.
        camino.append(camino[-1] + Vector((0, 0.014, -0.016)))
        tubo(camino, False, 0.003, a.get('patilla_alto', 0.004))
    nariz = bvh.ray_cast(Vector((0, -1, z1 - 0.01)), Vector((0, 1, 0)), 2)[0]
    yp = min(y - 0.001, nariz.y - 0.004) if nariz else y - 0.001
    # El puente, recto a la altura del borde de arriba.
    tubo([Vector((-x0 - 0.002, y, z1 - 0.003)), Vector((0, yp, z1 - 0.003)), Vector((x0 + 0.002, y, z1 - 0.003))],
         False, 0.004, a.get('puente', 0.004))
    me = bpy.data.meshes.new(f'{QUIEN}_anteojos')
    me.from_pydata([tuple(v) for v in verts], [], caras)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = hija(f'{QUIEN}_anteojos', me, cuerpo)
    o.vertex_groups.new(name='mixamorig:Head').add(list(range(len(verts))), 1.0, 'REPLACE')
    return o


def main():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(GENTE, f'{QUIEN}-cara.blend'))
    cuerpo = bpy.data.objects[f'{QUIEN}_alto']
    med = json.loads(cuerpo['medidas'])
    global P
    P = gente.con_piso(P, min(v.co.z for v in cuerpo.data.vertices))
    hechas = [pelo(cuerpo, med)]
    if 'anteojos' in P:
        hechas.append(anteojos(cuerpo, med))
    if 'short' in P:
        hechas.append(short(cuerpo))
    if 'jean' in P:
        hechas.append(pantalon(cuerpo))
    abajo = [o for o in hechas if o.name.endswith(('_short', '_jean'))]
    if 'musculosa' in P:
        hechas.append(musculosa(cuerpo, abajo))
    for cual in ('remera', 'camisa'):
        if cual in P:
            hechas.append(remera(cuerpo, abajo, cual))
    if 'ojotas' in P:
        hechas.append(ojotas(cuerpo))
    for o in hechas:
        print(f'[vestir] {o.name}: {len(o.data.polygons)} caras')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(GENTE, f'{QUIEN}-vestido.blend'))


main()
