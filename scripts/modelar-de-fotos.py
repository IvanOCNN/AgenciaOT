"""
Arma a un integrante PS1 retocando su modelo: el v2 de Rodin (Fabricio) o el v3
de Meshy (Iván, Joaquín y Nilo, `base='v3'`). Cara, brazos y piernas a la medida
de la tabla, menos triángulos, manos modeladas y, según quién, pelo, zapatillas,
anteojos; y UV. Ver specs/personajes.md.

    blender --background --factory-startup --python scripts/modelar-de-fotos.py -- fabricio

Pisa el `.blend`: una vez que se lo toca a mano, no se corre más.
"""

import importlib.util
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

DIR = os.path.dirname(os.path.abspath(__file__))


def cargar(nombre):
    spec = importlib.util.spec_from_file_location(nombre.replace('-', '_'), os.path.join(DIR, f'{nombre}.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


ps1 = cargar('modelar-ps1')
QUIEN, PUESTO, H = ps1.QUIEN, ps1.PUESTO, ps1.H
#: Cuánto más densa va cada parte en el atlas, por superficie.
DENSIDAD = {'cara': 9.0, 'craneo': 1.6, 'cuello': 1.4, 'mano': 1.6, 'zap': 0.7, 'anteojos': 0.3, 'pelo': 2.0}


#: Las alturas de la cabeza se midieron en Fabricio: en los demás se corren con
#: la coronilla (`DZ`), y lo de adelante de la cara sale de su nariz (`NARIZ_Y`).
DZ, NARIZ_Y = 0.0, -0.11


def medir_cabeza(cuerpo, arm):
    """Cuánto más alta o baja que la de Fabricio es su coronilla, y dónde está la nariz."""
    global DZ, NARIZ_Y
    tope = hueso(arm, 'HeadTop_End').z
    DZ = tope - 1.893
    mw = cuerpo.matrix_world
    P = np.array([tuple(mw @ v.co) for v in cuerpo.data.vertices])
    cara_ = P[(np.abs(P[:, 0]) < 0.02) & (P[:, 2] > tope - 0.26) & (P[:, 2] < tope - 0.12)]
    NARIZ_Y = float(cara_[:, 1].min()) if len(cara_) else -0.11
    print(f'[fotos] la coronilla, {DZ:+.3f} m de la de Fabricio; la nariz en y {NARIZ_Y:.3f}')


def guardar_v3(cuerpo):
    """Del v3 quedan su UV (`v3`) y su color, empacado en el .blend: de ahí sale la
    ropa en `textura-de-fotos.py`. La UV nueva se despliega aparte."""
    me = cuerpo.data
    img = None
    for m in me.materials:
        if m and m.use_nodes:
            bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            link = bsdf and next((l for l in m.node_tree.links if l.to_socket == bsdf.inputs['Base Color']), None)
            if link and link.from_node.type == 'TEX_IMAGE':
                img = link.from_node.image
    if img is None:
        raise SystemExit('[fotos] el v3 no trae color')
    img.name = f'{QUIEN}-v3'
    img.pack()
    img.use_fake_user = True
    me.uv_layers[0].name = 'v3'
    nueva = me.uv_layers.new(name='UVMap')
    me.uv_layers.active = nueva
    nueva.active_render = True
    print(f'[fotos] color del v3: {img.size[0]} × {img.size[1]}')


def referencia(cuerpo):
    """Una copia del v3 soldado y sin tocar, en triángulos: `textura-de-fotos.py` lee su
    color por cercanía. Leerlo por la UV del decimado no sirve: al colapsar, un
    triángulo junta dos islas y pinta pedazos de otro lado. No se publica."""
    ref = cuerpo.copy()
    ref.data = cuerpo.data.copy()
    ref.name = ref.data.name = f'{QUIEN}_v3_referencia'
    for m in list(ref.modifiers):
        ref.modifiers.remove(m)
    cuerpo.users_collection[0].objects.link(ref)
    bm = bmesh.new()
    bm.from_mesh(ref.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ref.data)
    bm.free()
    ref.hide_render = True
    ref.hide_set(True)
    return ref


def hueso(arm, n):
    return arm.matrix_world @ arm.data.bones[H + n].head_local


def principal(v, nombres):
    """El hueso que más mueve a un vértice."""
    return max(((nombres[g.group], g.weight) for g in v.groups), key=lambda t: t[1], default=('', 0))[0]


# ── Lo que sobra ───────────────────────────────────────────────────────────

def sin_capas(bm):
    """Saca lo que el v3 tiene adentro: el cuerpo bajo la ropa, el cuero bajo el pelo,
    capas dadas vuelta. Al decimar asomaban, y tapaban la oclusión pintada: manchas.
    Queda una cara sólo si, desde alguna de `MIRADAS` direcciones de afuera, es lo
    primero que se ve. Con pocas, lo que la remera tapa casi del todo (el short
    bajo el ruedo, que se ve sólo de abajo) salía como agujero."""
    bm.faces.ensure_lookup_table()
    bm.faces.index_update()
    bm.normal_update()
    bvh = BVHTree.FromBMesh(bm)
    oro = math.pi * (3 - math.sqrt(5))
    dirs = []
    for i in range(MIRADAS):
        z = 1 - 2 * (i + 0.5) / MIRADAS
        r = math.sqrt(1 - z * z)
        # De abajo y empinado no mira nadie: por ahí se ve el jean dentro de la camisa,
        # y al decimar, el ruedo se acorta y lo deja afuera.
        if z > -0.5:
            dirs.append(Vector((r * math.cos(oro * i), r * math.sin(oro * i), z)))
    tapadas = []
    for f in bm.faces:
        c = f.calc_center_median()
        # El centro y cerca de cada esquina: una cara grande puede asomar sólo de un lado.
        puntos = [c] + [c * 0.4 + v.co * 0.6 for v in f.verts]
        # Sólo las miradas de frente: de refilón, el cuerpo bajo la remera se ve por el ruedo.
        de_frente = [d for d in dirs if d.dot(f.normal) > 0.25]
        if not any(bvh.ray_cast(p + d * LEJOS, -d, LEJOS + 0.01)[2] == f.index for p in puntos for d in de_frente):
            tapadas.append(f)
    bmesh.ops.delete(bm, geom=tapadas, context='FACES')
    print(f'[fotos] {len(tapadas)} caras que no se ven desde afuera, fuera')


#: Desde qué distancia se mira cada cara, en metros: más que el cuerpo.
LEJOS = 2.5
#: Desde cuántas direcciones, repartidas en la esfera.
MIRADAS = 120


def limpiar(cuerpo, arm):
    """Saca los pedazos sueltos (los anteojos de Rodin, hilos) y los pies."""
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    if PUESTO.get('base') == 'v3':
        # El de Meshy viene partido en cada costura de su UV: se suelda (la UV queda).
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        sin_capas(bm)
    bm.verts.ensure_lookup_table()
    # Partes sueltas: todo lo que no es la pieza más grande.
    sin_ver = set(bm.verts)
    piezas = []
    while sin_ver:
        v0 = sin_ver.pop()
        pila, pieza = [v0], [v0]
        while pila:
            v = pila.pop()
            for e in v.link_edges:
                o = e.other_vert(v)
                if o in sin_ver:
                    sin_ver.discard(o)
                    pila.append(o)
                    pieza.append(o)
        piezas.append(pieza)
    piezas.sort(key=len, reverse=True)
    # Lo que tiene más de `conservar` vértices es parte de él (las ojotas del v3 de Joaquín).
    minimo = PUESTO.get('conservar', 10 ** 9)
    sueltos = [v for p in piezas[1:] if len(p) < minimo for v in p]
    print(f'[fotos] {len(piezas) - 1} piezas sueltas, {len(sueltos)} vértices')
    # Los pies: eran botas. Las zapatillas van aparte y tapan el corte.
    corte = PUESTO.get('corte_pies')
    pies = [] if corte is None else [v for v in piezas[0] if (cuerpo.matrix_world @ v.co).z < corte]
    bmesh.ops.delete(bm, geom=sueltos + pies, context='VERTS')
    bm.to_mesh(cuerpo.data)
    bm.free()


# ── Brazos y piernas, a la medida de la tabla ─────────────────────────────────────

#: Cuánto puede engordar un corte de brazo o pierna: más, y la malla del v2 se
#: estira hasta verse inflada.
ENGORDE_MAXIMO = 1.7


def piernas(cuerpo):
    """Debajo del short, cada corte de la pierna al ancho y al fondo de la tabla:
    achica el jean del v2 y engorda la pantorrilla, hasta `ENGORDE_MAXIMO`."""
    tabla = np.array(PUESTO['piernas'])
    ruedo = PUESTO['short']
    mw = cuerpo.matrix_world
    vs = cuerpo.data.vertices
    P = np.array([tuple(mw @ v.co) for v in vs])
    for lado in (1, -1):
        de_lado = (P[:, 0] * lado > 0.015) & (P[:, 2] < ruedo + 0.02)
        for z in np.arange(P[de_lado, 2].min(), ruedo + 0.02, 0.01):
            corte = de_lado & (np.abs(P[:, 2] - z) < 0.006)
            if corte.sum() < 4:
                continue
            c = P[corte].mean(0)
            ancho = P[corte, 0].max() - P[corte, 0].min()
            fondo = P[corte, 1].max() - P[corte, 1].min()
            quiero_x = np.interp(z, tabla[::-1, 0], tabla[::-1, 1])
            quiero_y = np.interp(z, tabla[::-1, 0], tabla[::-1, 2])
            # Justo abajo del ruedo, el cambio en un centímetro y medio: el escalón del short.
            k = np.clip((ruedo - z) / 0.015, 0, 1)
            sx = 1 + (min(ENGORDE_MAXIMO, quiero_x / ancho) - 1) * k
            sy = 1 + (min(ENGORDE_MAXIMO, quiero_y / fondo) - 1) * k
            for i in np.nonzero(corte)[0]:
                p = P[i]
                nuevo = Vector((c[0] + (p[0] - c[0]) * sx, c[1] + (p[1] - c[1]) * sy, p[2]))
                vs[i].co = mw.inverted() @ nuevo


def brazos(cuerpo, arm):
    """Saca la manga del v2 y le da músculo: cada corte del brazo, al alto y al
    fondo de la tabla, desde la axila (`brazo[0]`) hacia la mano. Entra de a poco
    en los primeros 4 cm para no dejar un escalón.
    """
    tabla = np.array(PUESTO['brazo'])
    mw = cuerpo.matrix_world
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    vs = cuerpo.data.vertices
    P = np.array([tuple(mw @ v.co) for v in vs])
    del_brazo = np.array([('Arm' in principal(v, nombres) or 'Shoulder' in principal(v, nombres)) for v in vs])
    axila = tabla[0, 0]
    for lado in (1, -1):
        de_lado = del_brazo & (P[:, 0] * lado > axila) & (P[:, 0] * lado < tabla[-1, 0] + 0.01)
        for x in np.arange(axila, tabla[-1, 0] + 0.01, 0.008):
            corte = de_lado & (np.abs(P[:, 0] * lado - x) < 0.005)
            if corte.sum() < 6:
                continue
            c = P[corte].mean(0)
            alto = np.percentile(P[corte, 2], 98) - np.percentile(P[corte, 2], 2)
            fondo = np.percentile(P[corte, 1], 98) - np.percentile(P[corte, 1], 2)
            k = np.clip((x - axila) / 0.04, 0, 1)
            sz = 1 + (min(ENGORDE_MAXIMO, np.interp(x, tabla[:, 0], tabla[:, 1]) / alto) - 1) * k
            sy = 1 + (min(ENGORDE_MAXIMO, np.interp(x, tabla[:, 0], tabla[:, 2]) / fondo) - 1) * k
            for i in np.nonzero(corte)[0]:
                p = P[i]
                vs[i].co = mw.inverted() @ Vector((p[0], c[1] + (p[1] - c[1]) * sy, c[2] + (p[2] - c[2]) * sz))


def cara(cuerpo):
    """Saca los anteojos que Rodin pegó a la cara: la frente atrás y los ojos más hondos.

    La de costado dice que la frente queda 2 cm detrás de la punta de la nariz;
    en el v2 salía igual. Y adonde van los ojos había un plano: el vidrio.
    """
    mw = cuerpo.matrix_world
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    a = PUESTO['anteojos']
    zc = sum(a['z']) / 2
    xc = sum(a['x']) / 2
    for v in cuerpo.data.vertices:
        if not principal(v, nombres).endswith('Head'):
            continue
        p = mw @ v.co
        if p.y > -0.06:
            continue
        y = p.y
        # La frente: un tope que se curva hacia atrás a los costados, y entra de a poco.
        tope = PUESTO['frente'] + 0.9 * p.x ** 2
        k = float(np.clip((p.z - a['z'][1] + 0.002) / 0.012, 0, 1))
        if y < tope:
            y = y + (tope - y) * k
        # Los ojos: una elipse de cada lado, 7 mm más adentro en el medio.
        e = ((abs(p.x) - xc) / 0.026) ** 2 + ((p.z - zc + 0.003) / 0.016) ** 2
        if e < 1:
            y += 0.007 * (1 - e) ** 2
        v.co = mw.inverted() @ Vector((p.x, y, p.z))
    # Los párpados cerrados del v2 dejaban rayas que se veían a través del vidrio: se alisan.
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    ojos = [v for v in bm.verts if (lambda p: ((abs(p.x) - xc) / 0.032) ** 2 + ((p.z - zc) / 0.022) ** 2 < 1 and p.y < -0.06)(mw @ v.co)]
    for _ in range(6):
        bmesh.ops.smooth_vert(bm, verts=ojos, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(cuerpo.data)
    bm.free()


# ── Menos triángulos ───────────────────────────────────────────────────────

def bordes_de_ropa(cuerpo):
    """Los vértices del v3 donde su color cambia de golpe (el borde de la remera sobre
    el short, el puño de la manga) y donde termina una prenda suelta (el ruedo de la
    camisa). Si se colapsan, un triángulo de remera queda sobre el short, o el ruedo
    se acorta y deja ver lo de adentro."""
    me = cuerpo.data
    img = bpy.data.images[f'{QUIEN}-v3']
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]
    luv = np.empty(len(me.loops) * 2)
    me.uv_layers['v3'].data.foreach_get('uv', luv)
    luv = np.mod(luv.reshape(-1, 2), 1.0)
    c = px[(luv[:, 1] * (h - 1)).astype(int), (luv[:, 0] * (w - 1)).astype(int)]
    lv = np.empty(len(me.loops), dtype=int)
    me.loops.foreach_get('vertex_index', lv)
    suma = np.zeros((len(me.vertices), 3))
    np.add.at(suma, lv, c)
    cuenta = np.bincount(lv, minlength=len(me.vertices))[:, None]
    col = suma / np.maximum(cuenta, 1)
    ed = np.empty(len(me.edges) * 2, dtype=int)
    me.edges.foreach_get('vertices', ed)
    ed = ed.reshape(-1, 2)
    salto = np.abs(col[ed[:, 0]] - col[ed[:, 1]]).sum(1) > SALTO_DE_COLOR
    bordes = set(ed[salto].ravel().tolist())
    bm = bmesh.new()
    bm.from_mesh(me)
    bordes |= {v.index for e in bm.edges if e.is_boundary for v in e.verts}
    bm.free()
    print(f'[fotos] {len(bordes)} vértices en bordes de ropa')
    return bordes


#: Cuánto cambia el color (la suma de los tres canales, de 0 a 3) entre dos vértices
#: vecinos para que sea un borde de ropa.
SALTO_DE_COLOR = 0.6


def bajar(cuerpo, arm):
    """Colapsa hasta `triangulos`, con la cabeza como prioridad."""
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    # Lo que tiene peso 1 se colapsa libre; con menos, cuesta más. Con 0 no se toca.
    prioridad = cuerpo.vertex_groups.new(name='prioridad')
    bordes = bordes_de_ropa(cuerpo) if PUESTO.get('base') == 'v3' else set()
    for v in cuerpo.data.vertices:
        n = principal(v, nombres)
        # Las manos no: se cambian por unas modeladas. Los bordes de la ropa del v3, sí.
        cuida = n.endswith(('Head', 'Neck')) or v.index in bordes
        prioridad.add([v.index], PUESTO['cuidar'] if cuida else 1.0, 'REPLACE')
    objetivo = PUESTO['triangulos']
    tris = sum(len(p.vertices) - 2 for p in cuerpo.data.polygons)
    mod = cuerpo.modifiers.new('Bajar', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = objetivo / tris
    mod.vertex_group = 'prioridad'
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = cuerpo
    # El modificador del esqueleto tiene que ir después: se aplica sobre el reposo.
    bpy.ops.object.modifier_move_to_index(modifier='Bajar', index=0)
    # Con lo protegido, la proporción no da el número: se la corrige mirando el resultado.
    for _ in range(8):
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = cuerpo.evaluated_get(dg).to_mesh()
        sale = len(me.polygons)
        cuerpo.evaluated_get(dg).to_mesh_clear()
        if abs(sale - objetivo) < objetivo * 0.03:
            break
        mod.ratio = min(1.0, mod.ratio * objetivo / sale)
    bpy.ops.object.modifier_apply(modifier='Bajar')
    cuerpo.vertex_groups.remove(cuerpo.vertex_groups['prioridad'])
    print(f'[fotos] {tris} → {sum(len(p.vertices) - 2 for p in cuerpo.data.polygons)} triángulos')


# ── Las manos ──────────────────────────────────────────────────────────────

DEDOS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')
#: Cuánto antes de la muñeca se corta el antebrazo del v2 para coser la mano.
CORTE = 0.05
#: El medio ancho de cada dedo en sus tres nudillos y antes de la punta, en metros;
#: el alto es un 86% (un dedo es más ancho que alto).
GROSOR = {'Thumb': (0.0118, 0.0104, 0.0092, 0.0079), 'Index': (0.0099, 0.0087, 0.0076, 0.0067),
          'Middle': (0.0103, 0.009, 0.0078, 0.0069), 'Ring': (0.0096, 0.0085, 0.0074, 0.0065),
          'Pinky': (0.0083, 0.0074, 0.0065, 0.0058)}


def suave(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def marco(H_, medio):
    """Los ejes de una mano en T: hacia los dedos, de costado y el dorso (arriba)."""
    e = (medio - H_).normalized()
    arriba = Vector((0, 0, 1))
    arriba = (arriba - e * arriba.dot(e)).normalized()
    return e, arriba.cross(e), arriba


#: La mano de quien mide 1,86 m hasta `HeadTop_End`, en metros y en los ejes de la mano: a lo largo
#: (desde la muñeca), hacia el pulgar y hacia el dorso. Cada dedo: su nudillo y
#: el largo de sus tres falanges.
NUDILLOS = {'Index': (0.096, 0.026), 'Middle': (0.100, 0.008),
            'Ring': (0.097, -0.011), 'Pinky': (0.088, -0.028)}
FALANGES = {'Index': (0.039, 0.023, 0.019), 'Middle': (0.044, 0.027, 0.020),
            'Ring': (0.041, 0.026, 0.020), 'Pinky': (0.032, 0.019, 0.018)}
#: El pulgar nace en la muñeca, del lado de la palma, y apunta afuera y adelante.
PULGAR = {'base': (0.022, 0.022, -0.012), 'largos': (0.042, 0.032, 0.027),
          'dir': ((0.75, 0.55, -0.35), (0.85, 0.35, -0.40), (0.90, 0.25, -0.35))}


def esqueleto_de_mano(arm):
    """Los huesos de la mano, puestos con las medidas de una mano de verdad.

    Los del v2 eran más largos que los dedos y algunos pasaban entre dos dedos:
    la mano se doblaba en garra. Devuelve, por lado, las articulaciones de cada
    dedo, la escala y los ejes de la mano.
    """
    alto = hueso(arm, 'HeadTop_End').z
    k = min(1.08, max(0.92, alto / 1.86))
    juntas = {}
    for lado in ('Left', 'Right'):
        hf = hueso(arm, f'{lado}Hand')
        ef, lf, uf = marco(hf, hueso(arm, f'{lado}HandMiddle1'))
        # El pulgar, hacia donde quedaba el índice del v2.
        if (hueso(arm, f'{lado}HandIndex1') - hueso(arm, f'{lado}HandPinky1')).dot(lf) < 0:
            lf = -lf

        def en(a, b, c):
            return hf + (ef * a + lf * b + uf * c) * k
        for d, (a, b) in NUDILLOS.items():
            # Los dedos se abren un poco, como en una mano suelta.
            dv = (ef + lf * (b * 1.2)).normalized()
            j = [en(a, b, 0)]
            for f in FALANGES[d]:
                j.append(j[-1] + dv * f * k)
            juntas[(lado, d)] = j
        j = [en(*PULGAR['base'])]
        for f, (a, b, c) in zip(PULGAR['largos'], PULGAR['dir']):
            j.append(j[-1] + (ef * a + lf * b + uf * c).normalized() * f * k)
        juntas[(lado, 'Thumb')] = j
        juntas[(lado, 'escala')] = k
        juntas[(lado, 'marco')] = (hf, ef, lf, uf)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    inv = arm.matrix_world.inverted()
    for lado in ('Left', 'Right'):
        eb = arm.data.edit_bones[f'{H}{lado}Hand']
        eb.tail = inv @ juntas[(lado, 'Middle')][0]
        for d in DEDOS:
            j = juntas[(lado, d)]
            for i in (1, 2, 3, 4):
                eb = arm.data.edit_bones[f'{H}{lado}Hand{d}{i}']
                eb.use_connect = False
                eb.head = inv @ j[i - 1]
                eb.tail = inv @ (j[i] if i < 4 else j[3] + (j[3] - j[2]).normalized() * 0.008)
    bpy.ops.object.mode_set(mode='OBJECT')
    ps1.igualar_ejes(arm)
    return juntas


def coser_manos(cuerpo, juntas):
    """Cambia las manos del v2 por las modeladas: corta el antebrazo con un plano
    antes de la muñeca y cose ahí la palma nueva, en la misma malla."""
    mw = cuerpo.matrix_world
    inv = mw.inverted()
    nombres = {g.index: g.name for g in cuerpo.vertex_groups}
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    # Las caras de cada antebrazo, antes de cortar: el corte cambia los índices.
    de_cada = {}
    for lado in ('Left', 'Right'):
        brazo = {v.index for v in cuerpo.data.vertices
                 if lado in principal(v, nombres) and any(p in principal(v, nombres) for p in ('Hand', 'ForeArm'))}
        de_cada[lado] = [f for f in bm.faces if all(v.index in brazo for v in f.verts)]
    cortes, elipses = {}, {}
    for lado in ('Left', 'Right'):
        hf, ef, lf, uf = juntas[(lado, 'marco')]
        L = uf.cross(ef)
        caras = [f for f in de_cada[lado] if f.is_valid]
        geom = list({v for f in caras for v in f.verts}) + list({e for f in caras for e in f.edges}) + caras
        corte = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=inv @ (hf - ef * CORTE),
                                       plane_no=(inv.to_3x3().inverted().transposed() @ ef).normalized(),
                                       clear_outer=True)['geom_cut']
        cortes[lado] = [e for e in corte if isinstance(e, bmesh.types.BMEdge)]
        # El corte, como una elipse: su centro y sus dos radios.
        pts = [(mw @ v.co) - hf for v in corte if isinstance(v, bmesh.types.BMVert)]
        cl = sum(p.dot(L) for p in pts) / len(pts)
        cu = sum(p.dot(uf) for p in pts) / len(pts)
        rl = math.sqrt(2 * sum((p.dot(L) - cl) ** 2 for p in pts) / len(pts))
        ru = math.sqrt(2 * sum((p.dot(uf) - cu) ** 2 for p in pts) / len(pts))
        elipses[lado] = (cl, cu, rl, ru)
    verts, caras, pesos, primeros = manos(juntas, elipses)
    dl = bm.verts.layers.deform.verify()
    grupo = {}
    for ps in pesos:
        for n in ps:
            if n not in grupo:
                grupo[n] = (cuerpo.vertex_groups.get(n) or cuerpo.vertex_groups.new(name=n)).index
    nuevos = []
    for p, ps in zip(verts, pesos):
        v = bm.verts.new(inv @ p)
        for n, w in ps.items():
            v[dl][grupo[n]] = w
        nuevos.append(v)
    bm.verts.index_update()
    hechas = [bm.faces.new([nuevos[i] for i in c]) for c in caras]
    bmesh.ops.recalc_face_normals(bm, faces=hechas)
    for lado in ('Left', 'Right'):
        anillo = primeros[lado]
        bordes = [bm.edges.get((nuevos[a], nuevos[b])) for a, b in zip(anillo, anillo[1:] + anillo[:1])]
        puente = bmesh.ops.bridge_loops(bm, edges=cortes[lado] + bordes)['faces']
        bmesh.ops.recalc_face_normals(bm, faces=puente + hechas)
    bm.to_mesh(cuerpo.data)
    bm.free()
    cuerpo.data.update()


def manos(juntas, elipses):
    """Las manos: la palma en anillos de diez, de la muñeca a los nudillos, y cada
    dedo en anillos de seis con la punta redonda y los pesos repartidos en cada
    nudillo. Los dedos nacen adentro de la palma, como en un muñeco de la época."""
    verts, caras, pesos = [], [], []

    def anillo(c, l, u, rw, rh, peso, n=6):
        ids = []
        for k in range(n):
            a = 2 * math.pi * k / n
            ids.append(len(verts))
            verts.append(c + l * (math.cos(a) * rw) + u * (math.sin(a) * rh))
            pesos.append(peso)
        return ids

    def puente(a, b):
        n = len(a)
        for k in range(n):
            caras.append((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))

    def punta(a, p, peso):
        verts.append(p)
        pesos.append(peso)
        i = len(verts) - 1
        n = len(a)
        for k in range(n):
            caras.append((a[k], a[(k + 1) % n], i))

    def tapa(a):
        caras.append(tuple(reversed(a)))

    def aro(c, L, u, offs, peso):
        ids = []
        for a, b in offs:
            ids.append(len(verts))
            verts.append(c + L * a + u * b)
            pesos.append(peso)
        return ids

    primeros = {}
    for lado in ('Left', 'Right'):
        hf, ef, lf, uf = juntas[(lado, 'marco')]
        L = uf.cross(ef)
        sg = 1 if lf.dot(L) > 0 else -1
        s = juntas[(lado, 'escala')]
        mano, ante = f'{H}{lado}Hand', f'{H}{lado}ForeArm'
        cl, cu, rl, ru = elipses[lado]
        nud = [juntas[(lado, d)][0] for d in DEDOS[1:]]
        largo = sum(((p - hf).dot(ef) for p in nud), 0.0) / 4
        lat = [(p - hf).dot(L) for p in nud]
        ancho = (max(lat) - min(lat)) / 2 + GROSOR['Index'][0] * s
        medio = (max(lat) + min(lat)) / 2
        angulos = [2 * math.pi * k / 10 for k in range(10)]

        def elipse(rw, rh, c, d=0.0, tenar=True):
            # Del lado del pulgar la palma es más gruesa (la eminencia tenar).
            return [(c + math.cos(a) * rw, d + math.sin(a) * rh * (1.12 if tenar and math.cos(a) * sg > 0 else 1.0))
                    for a in angulos]

        def mezcla(p, q, x):
            return [(a0 + (a1 - a0) * x, b0 + (b1 - b0) * x) for (a0, b0), (a1, b1) in zip(p, q)]
        brazo = elipse(rl, ru, cl, cu, tenar=False)
        muneca = elipse(min(rl, 0.027 * s), min(ru, 0.019 * s), cl, cu, tenar=False)
        palma_ = elipse(ancho, 0.0140 * s, medio)
        # La muñeca dobla en estos anillos: el peso pasa del antebrazo a la mano de a poco.
        cortes = [(-CORTE * 0.5, mezcla(brazo, muneca, 0.6), {ante: 0.96, mano: 0.04}),
                  (0.0, muneca, {ante: 0.5, mano: 0.5}),
                  (largo * 0.3, mezcla(muneca, palma_, 0.6), {ante: 0.05, mano: 0.95}),
                  (largo * 0.7, palma_, {mano: 1.0}),
                  (largo, elipse(ancho * 0.97, 0.0115 * s, medio), {mano: 1.0}),
                  # Pasando los nudillos la palma se redondea y se mete en los dedos: sin escalón.
                  (largo + 0.010 * s, elipse(ancho * 0.84, 0.0078 * s, medio, tenar=False), {mano: 1.0})]
        palma = [aro(hf + ef * t, L, uf, offs, peso) for t, offs, peso in cortes]
        for a, b in zip(palma, palma[1:]):
            puente(a, b)
        caras.append(tuple(palma[-1]))
        primeros[lado] = palma[0]

        for d in DEDOS:
            j = juntas[(lado, d)]
            g0, g1, g2, g3 = (x * s for x in GROSOR[d])
            dirs = [(j[k + 1] - j[k]).normalized() for k in range(3)]
            b1, b2, b3 = (f'{H}{lado}Hand{d}{k}' for k in (1, 2, 3))

            def ejes(dv):
                u = (uf - dv * uf.dot(dv)).normalized()
                return u.cross(dv), u
            puntos = [(j[0] - dirs[0] * 0.012 * s, dirs[0], g0 * 1.05, {mano: 1.0}),
                      (j[0], dirs[0], g0, {mano: 0.5, b1: 0.5}),
                      (j[0].lerp(j[1], 0.5), dirs[0], g0 * 0.95, {b1: 1.0}),
                      (j[1], (dirs[0] + dirs[1]).normalized(), g1, {b1: 0.5, b2: 0.5}),
                      (j[2], (dirs[1] + dirs[2]).normalized(), g2, {b2: 0.5, b3: 0.5}),
                      (j[2].lerp(j[3], 0.65), dirs[2], g3, {b3: 1.0}),
                      # La yema, redonda: no termina en punta.
                      (j[2].lerp(j[3], 0.92), dirs[2], g3 * 0.78, {b3: 1.0})]
            aros = []
            for c, dv, r, peso in puntos:
                l, u = ejes(dv)
                # Un dedo es más ancho que alto.
                aros.append(anillo(c, l, u, r, r * 0.86, peso))
            for a, b in zip(aros, aros[1:]):
                puente(a, b)
            tapa(aros[0])
            punta(aros[-1], j[3] + dirs[2] * g3 * 0.2, {b3: 1.0})
    return verts, caras, pesos, primeros


# ── Piezas propias ─────────────────────────────────────────────────────────

def objeto(nombre, verts, caras, pesos, arm):
    """Una malla nueva, hija del esqueleto, con sus grupos y su modificador."""
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(v) for v in verts], [], caras)
    me.validate()
    o = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = arm
    o.matrix_parent_inverse = arm.matrix_world.inverted()
    for i, ps in enumerate(pesos):
        for n, w in ps.items():
            g = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
            g.add([i], w, 'REPLACE')
    o.modifiers.new('Esqueleto', 'ARMATURE').object = arm
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return o


def zapatillas(arm):
    """Dos zapatillas bajas: suela con la punta levantada, capellada redonda y el talón alto.

    Cortes del talón a la punta en el marco del pie; cada corte es la suela, un
    poco más ancha, y arriba una superelipse. Las puntas se redondean achicando
    los últimos cortes. Pesan al pie y, de la planta en adelante, a los dedos.
    La pierna entra por arriba: el corte de `limpiar` queda adentro.
    """
    verts, caras, pesos = [], [], []
    for lado in ('Left', 'Right'):
        tobillo = hueso(arm, f'{lado}Foot')
        punta = hueso(arm, f'{lado}Toe_End')
        adelante = Vector((punta.x - tobillo.x, punta.y - tobillo.y, 0)).normalized()
        costado = Vector((-adelante.y, adelante.x, 0))
        base = Vector((tobillo.x, tobillo.y, 0)) - adelante * 0.075
        largo = (Vector((punta.x, punta.y, 0)) - base).length + 0.025
        cortes = 18
        anillos = []
        for k in range(cortes):
            t = k / (cortes - 1)
            ancho = np.interp(t, (0, 0.18, 0.45, 0.7, 0.88, 1), (0.07, 0.078, 0.084, 0.096, 0.088, 0.07))
            alto = np.interp(t, (0, 0.25, 0.45, 0.65, 0.85, 1), (0.098, 0.102, 0.088, 0.068, 0.054, 0.046))
            levanta = np.interp(t, (0, 0.72, 1), (0, 0, 0.014))
            suela = np.interp(t, (0, 0.7, 1), (0.03, 0.024, 0.02))
            # Redondeo de las puntas, visto de arriba y de costado.
            r = (2 * t - 1) ** 6
            ancho *= (1 - r) ** 0.5 * 0.85 + 0.15
            tope = levanta + suela + (alto - suela) * ((1 - r) ** 0.5 * 0.7 + 0.3)
            a = ancho / 2 + 0.004
            perfil = [(-a, levanta), (a, levanta), (a, levanta + suela)]
            for j in range(9):
                th = math.pi * j / 8
                c, sn = math.cos(th), math.sin(th)
                x = ancho / 2 * math.copysign(abs(c) ** 0.7, c)
                z = levanta + suela + 0.002 + (tope - levanta - suela - 0.002) * abs(sn) ** 0.7
                perfil.append((x, z))
            perfil.append((-a, levanta + suela))
            centro = base + adelante * (largo * t)
            dedos = float(np.clip((t - 0.6) / 0.15, 0, 1))
            anillo = []
            for x, z in perfil:
                anillo.append(len(verts))
                verts.append(centro + costado * x + Vector((0, 0, z)))
                pesos.append({H + f'{lado}Foot': 1 - dedos, H + f'{lado}ToeBase': dedos} if dedos else {H + f'{lado}Foot': 1.0})
            anillos.append(anillo)
        n = len(anillos[0])
        for a_, b_ in zip(anillos, anillos[1:]):
            for i in range(n):
                j = (i + 1) % n
                caras.append((a_[i], a_[j], b_[j], b_[i]))
        # Las tapas en abanico, desde un punto en el medio.
        for anillo, dar_vuelta, peso in ((anillos[0], True, pesos[anillos[0][0]]), (anillos[-1], False, pesos[anillos[-1][0]])):
            centro = sum((verts[i] for i in anillo), Vector()) / n
            m = len(verts)
            verts.append(centro)
            pesos.append(peso)
            for i in range(n):
                j = (i + 1) % n
                caras.append((anillo[j], anillo[i], m) if dar_vuelta else (anillo[i], anillo[j], m))
    return objeto(f'{QUIEN}_zapatillas', verts, caras, pesos, arm)


def pelo(arm, bvh):
    """El pelo: un casco con volumen sobre el cuero cabelludo, de borde dentado.

    Arriba despega 2 cm (el corte texturizado tiene volumen), a los costados
    casi nada (rapado), y atrás baja en punta hasta la nuca. El borde son
    mechones en punta: el flequillo largo sobre la frente, cortos en el resto.
    Una pollera hacia adentro cierra el borde, para que no se vea el hueco.
    """
    p = PUESTO['pelo']
    C = hueso(arm, 'Head') + Vector((0, 0, p['centro']))
    adelante, arriba = Vector((0, -1, 0)), Vector((0, 0, 1))
    costado = Vector((1, 0, 0))

    def hacia(a, b):
        return (costado * (math.sin(a) * math.cos(b)) + adelante * (math.cos(a) * math.cos(b)) + arriba * math.sin(b)).normalized()

    def tabla(t, a):
        """Interpola una tabla de (grados desde adelante, valor)."""
        g = math.degrees(abs(a)) % 360
        g = 360 - g if g > 180 else g
        xs, ys = zip(*t)
        return float(np.interp(g, xs, ys))

    def cuero(d):
        hit = bvh.ray_cast(C, d, 0.4)[0]
        return (hit - C).length if hit is not None else 0.1

    def ruido(*k):
        return (math.sin(sum(x * (12.9898 + 7.1 * i) for i, x in enumerate(k))) * 43758.5453) % 1.0

    N, M = p['columnas'], p['filas']
    verts, caras, pesos = [], [], []
    cabeza = {f'{H}Head': 1.0}

    def nuevo(q):
        verts.append(q)
        pesos.append(cabeza)
        return len(verts) - 1
    grilla, borde, adentro = [], [], []
    for j in range(N):
        a = 2 * math.pi * j / N
        # La altura del borde sobre el cuero: se busca el ángulo que la alcanza.
        z_borde = tabla(p['borde'], a)
        b0, b1 = math.radians(-70), math.radians(85)
        for _ in range(24):
            b = (b0 + b1) / 2
            if (C + hacia(a, b) * cuero(hacia(a, b))).z < z_borde:
                b0 = b
            else:
                b1 = b
        bb = (b0 + b1) / 2
        col = []
        for i in range(M):
            t = i / M
            b = bb + (math.radians(86) - bb) * t ** 0.85
            d = hacia(a, b)
            q = C + d * cuero(d)
            # El volumen crece con la altura: los costados quedan al ras (rapados).
            x = suave(z_borde, z_borde + 0.07, q.z)
            vol = tabla(p['borde_vol'], a) + (tabla(p['vol'], a) - tabla(p['borde_vol'], a)) * x
            # Mechones sueltos arriba, en punta: el contorno no es una esfera.
            if 0 < i < M - 1 and (i + j) % 2 == 0:
                vol += p['mechones'] * (0.4 + 0.6 * ruido(j, i)) * x
            col.append(nuevo(q + d * vol))
        grilla.append(col)
        d = hacia(a, bb)
        adentro.append(nuevo(C + d * (cuero(d) - 0.006)))
        borde.append((a, bb))
    tapa = nuevo(C + arriba * (cuero(arriba) + tabla(p['vol'], math.pi / 2)))
    for j in range(N):
        k = (j + 1) % N
        for i in range(M - 1):
            caras.append((grilla[j][i], grilla[k][i], grilla[k][i + 1], grilla[j][i + 1]))
        caras.append((grilla[j][M - 1], grilla[k][M - 1], tapa))
        caras.append((adentro[j], adentro[k], grilla[k][0], grilla[j][0]))
        # El mechón del borde, entre dos columnas, de los dos lados: largos y
        # desparejos en el flequillo, que además se peina un poco hacia un costado.
        a = 2 * math.pi * (j + 0.5) / N
        largo = tabla(p['puntas'], a) * (0.55 + 0.9 * ruido(j, 99))
        base = (Vector(verts[grilla[j][0]]) + Vector(verts[grilla[k][0]])) / 2
        afuera = (base - C)
        afuera.z = 0
        afuera = afuera.normalized() if afuera.length > 1e-6 else adelante
        punta = base - arriba * largo + afuera * largo * 0.2 + costado * largo * p['peinado'] * max(0.0, math.cos(a))
        # El material es de dos caras: cada mechón es un triángulo solo.
        caras.append((grilla[j][0], nuevo(punta), grilla[k][0]))
        # Otra fila, corrida media columna y por delante: tapa los huecos entre puntas.
        if largo > 0.012:
            i0 = grilla[(j - 1) % N][0]
            izq = (Vector(verts[i0]) + Vector(verts[grilla[j][0]])) / 2 + afuera * 0.0015
            der = base + afuera * 0.0015
            medio_ = Vector(verts[grilla[j][0]]) + afuera * 0.0015
            otra = medio_ - arriba * largo * (0.6 + 0.3 * ruido(j, 7)) + afuera * largo * 0.2 + costado * largo * p['peinado'] * max(0.0, math.cos(a))
            a_, b_, c_ = nuevo(izq), nuevo(otra), nuevo(der)
            caras.append((a_, b_, c_))
    return objeto(f'{QUIEN}_pelo', verts, caras, pesos, arm)


def anteojos(arm, bvh):
    """Marco negro: dos aros, el puente y las patillas hasta la oreja."""
    a = PUESTO['anteojos']
    z0, z1 = a['z']
    x0, x1 = a['x']
    cabeza = hueso(arm, 'Head')
    zc = (z0 + z1) / 2
    # Lo más adelante de la cara detrás de los vidrios, y 7 mm más.
    adelante = []
    for x in np.linspace(x0, x1, 6):
        for z in np.linspace(z0, z1, 5):
            golpe = bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)), 2)[0]
            if golpe:
                adelante.append(golpe.y)
    y = min(adelante) - 0.007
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
        pares = list(zip(anillos, anillos[1:] + (anillos[:1] if cerrado else [])))
        for an, bn in pares:
            for i in range(4):
                j = (i + 1) % 4
                caras.append((an[i], an[j], bn[j], bn[i]))
        if not cerrado:
            caras.append(tuple(reversed(anillos[0])))
            caras.append(tuple(anillos[-1]))

    def aro(cx, ancho, alto, radio=0.008, lados=4):
        """Un rectángulo de esquinas redondeadas, de frente."""
        camino = []
        for (sx, sz), a0 in (((1, 1), 0), ((-1, 1), 90), ((-1, -1), 180), ((1, -1), 270)):
            ex, ez = cx + sx * (ancho / 2 - radio), zc + sz * (alto / 2 - radio)
            for k in range(lados):
                ang = math.radians(a0 + 90 * k / (lados - 1))
                px = ex + radio * math.cos(ang)
                # El frente se curva hacia atrás en los costados, como el de verdad.
                camino.append(Vector((px, y + 0.014 * ((abs(px) - x0) / (x1 - x0)) ** 2, ez + radio * math.sin(ang))))
        tubo(camino, True)

    for lado in (1, -1):
        aro(lado * (x0 + x1) / 2, x1 - x0, z1 - z0)
        # La patilla: del borde de afuera hasta la oreja, a 4 mm de la cabeza.
        camino = [Vector((lado * (x1 + 0.002), y + 0.016, z1 - 0.009))]
        for paso in range(1, 6):
            py = y + 0.016 + (cabeza.y + 0.03 - y - 0.016) * paso / 5
            pz = z1 - 0.009 - 0.006 * paso / 5
            golpe = bvh.ray_cast(Vector((lado * 0.5, py, pz)), Vector((-lado, 0, 0)), 1)[0]
            px = golpe.x + lado * 0.004 if golpe else camino[-1].x
            camino.append(Vector((lado * max(abs(px), abs(camino[-1].x)), py, pz)))
        tubo(camino, False, 0.0035, 0.004)
    # El puente, por delante de la nariz.
    nariz = bvh.ray_cast(Vector((0, -1, z1 - 0.012)), Vector((0, 1, 0)), 2)[0]
    yp = min(y - 0.002, nariz.y - 0.004) if nariz else y - 0.002
    tubo([Vector((-x0 - 0.002, y, z1 - 0.01)), Vector((0, yp, z1 - 0.008)), Vector((x0 + 0.002, y, z1 - 0.01))],
         False, 0.004, 0.004)
    pesos = [{H + 'Head': 1.0}] * len(verts)
    return objeto(f'{QUIEN}_anteojos', verts, caras, pesos, arm)


# ── UV y material ──────────────────────────────────────────────────────────

def parte(obj, cara, nombres):
    if obj.name.endswith('_anteojos'):
        return 'anteojos'
    if obj.name.endswith('_zapatillas'):
        return 'zapatilla'
    if obj.name.endswith('_pelo'):
        return 'pelo'
    pesos = {}
    for vi in cara.vertices:
        for g in obj.data.vertices[vi].groups:
            pesos[nombres[g.group]] = pesos.get(nombres[g.group], 0) + g.weight
    n = max(pesos, key=pesos.get) if pesos else ''
    if n.endswith('Head'):
        return 'cabeza'
    if 'Hand' in n:
        return 'mano'
    return 'cuerpo'


def region(obj, cara, nombres, mw):
    """De qué isla es una cara: la parte y, para que despliegue sin estirarse, su lado."""
    p = parte(obj, cara, nombres)
    n = (mw.to_3x3() @ cara.normal).normalized()
    c = mw @ cara.center
    if p == 'anteojos':
        return p
    if p == 'zapatilla':
        return f'zap{c.x > 0}{n.z > 0.3}'
    if p == 'pelo':
        return f'pelo{c.x > 0}{c.y < 0.02}'
    if p == 'cabeza':
        # La cara, entera y de frente: la isla que más importa.
        if c.y < NARIZ_Y + 0.075 and c.z < 1.845 + DZ and c.z > 1.585 + DZ and abs(c.x) < 0.075:
            return 'cara'
        return f'craneo{c.x > 0}{c.z > 1.80 + DZ}'
    lado = c.x > 0
    if p == 'mano':
        return f'mano{lado}{n.z > 0}'
    nombre = max(((nombres[g.group], g.weight) for g in obj.data.vertices[cara.vertices[0]].groups),
                 key=lambda t: t[1], default=('', 0))[0]
    if 'Arm' in nombre or 'Shoulder' in nombre:
        return f'brazo{lado}{"Fore" in nombre}{n.z > 0}'
    if 'Leg' in nombre:
        return f'pierna{lado}{"Up" in nombre}{n.y < 0}'
    if 'Neck' in nombre:
        return f'cuello{n.y < 0}'
    return f'torso{n.y < 0}'


def desplegar(objs):
    """Costuras por parte y por lado, desplegado conforme, cada isla a su densidad, y a la textura.

    La cara es una sola isla y la más densa (`DENSIDAD`): es lo que se mira.
    """
    islas_de = {}
    for o in objs:
        me = o.data
        nombres = {g.index: g.name for g in o.vertex_groups}
        mw = o.matrix_world
        reg = [region(o, c, nombres, mw) for c in me.polygons]
        # Una región puede quedar en pedazos sueltos: cada uno, su isla. Se
        # suavizan antes las regiones: una cara sola rodeada de otra región se pasa.
        caras_de_arista = {}
        for c in me.polygons:
            for k in c.edge_keys:
                caras_de_arista.setdefault(k, []).append(c.index)
        for _ in range(3):
            nuevo = list(reg)
            for c in me.polygons:
                vecinas = [reg[j] for k in c.edge_keys for j in caras_de_arista[k] if j != c.index]
                if vecinas and reg[c.index] not in vecinas:
                    nuevo[c.index] = max(set(vecinas), key=vecinas.count)
            reg = nuevo
        for e in me.edges:
            cs = caras_de_arista.get(e.key, [])
            e.use_seam = len(cs) == 2 and reg[cs[0]] != reg[cs[1]]
        islas_de[o.name] = reg
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        me = o.data
        uv = me.uv_layers.active.data
        reg = islas_de[o.name]
        por_region = {}
        for c in me.polygons:
            por_region.setdefault(reg[c.index], []).append(c)
        for r, caras in por_region.items():
            clave = 'cara' if r == 'cara' else next((k for k in DENSIDAD if r.startswith(k)), '')
            f = DENSIDAD.get(clave, 1.0) ** 0.5
            lazos = [li for c in caras for li in c.loop_indices]
            cu = sum(uv[li].uv.x for li in lazos) / len(lazos)
            cv = sum(uv[li].uv.y for li in lazos) / len(lazos)
            for li in lazos:
                u = uv[li].uv
                uv[li].uv = ((u.x - cu) * f + cu, (u.y - cv) * f + cv)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', margin_method='FRACTION', margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')


def main():
    arm, cuerpo = ps1.importar()
    cuerpo.name = f'{QUIEN}_cuerpo'
    cuerpo.data.name = f'{QUIEN}_cuerpo'
    if PUESTO.get('base') == 'v3':
        guardar_v3(cuerpo)
    limpiar(cuerpo, arm)
    if PUESTO.get('base') == 'v3':
        referencia(cuerpo)
        medir_cabeza(cuerpo, arm)
    if 'frente' in PUESTO:
        cara(cuerpo)
    if 'piernas' in PUESTO:
        piernas(cuerpo)
    if 'brazo' in PUESTO:
        brazos(cuerpo, arm)
    bajar(cuerpo, arm)
    bpy.ops.object.select_all(action='DESELECT')
    cuerpo.select_set(True)
    bpy.context.view_layer.objects.active = cuerpo
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    juntas = esqueleto_de_mano(arm)
    coser_manos(cuerpo, juntas)
    bpy.context.view_layer.objects.active = cuerpo
    cuerpo.select_set(True)
    bpy.ops.object.vertex_group_clean(group_select_mode='ALL', limit=0.001)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)

    dg = bpy.context.evaluated_depsgraph_get()
    me = cuerpo.evaluated_get(dg).to_mesh()
    bvh = BVHTree.FromPolygons([cuerpo.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    cuerpo.evaluated_get(dg).to_mesh_clear()

    piezas = [cuerpo]
    if 'pelo' in PUESTO:
        piezas.append(pelo(arm, bvh))
    if PUESTO.get('pies') == 'zapatillas':
        piezas.append(zapatillas(arm))
    if 'anteojos' in PUESTO:
        piezas.append(anteojos(arm, bvh))
    for o in piezas:
        for p in o.data.polygons:
            p.use_smooth = not o.name.endswith('_anteojos')
    desplegar(piezas)
    ps1.material(piezas)
    arm.data.pose_position = 'POSE'
    tris = sum(len(p.vertices) - 2 for o in piezas for p in o.data.polygons)
    print(f'[fotos] {QUIEN}: {tris} triángulos ('
          + ', '.join(f'{o.name.split("_")[-1]} {sum(len(p.vertices) - 2 for p in o.data.polygons)}' for o in piezas) + ')')
    bpy.ops.wm.save_as_mainfile(filepath=ps1.SALIDA)
    print(f'[fotos] guardado {ps1.SALIDA}')


if __name__ == '__main__':
    main()
