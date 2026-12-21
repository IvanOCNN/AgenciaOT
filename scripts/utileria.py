"""
Los objetos del estudio que no salen de un catálogo: modelados acá, en Blender,
con biseles, curvas y materiales propios. Los usa `armar-cuarto.py`.

Cada función arma su objeto en coordenadas locales —el frente mira a +Y, la
base en z 0— dentro de un Empty que se puede mover, girar o borrar entero desde
Blender. Devuelve ese Empty.

Nada de esto lleva texto chico ni detalle fino a propósito: todo termina
horneado en un atlas donde un píxel es un centímetro. Lo que se lee es la
silueta y el color.
"""

import math

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

from texturas import TECLADOS

# ---------------------------------------------------------------------------
# Materiales e imágenes


def mat(nombre, color, rug=0.6, metal=0.0, emision=None, fuerza=0.0, imagen=None):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    n = m.node_tree.nodes
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rug
    b.inputs['Metallic'].default_value = metal
    if emision:
        b.inputs['Emission Color'].default_value = (*emision, 1)
        b.inputs['Emission Strength'].default_value = fuerza
    if imagen:
        t = n.new('ShaderNodeTexImage')
        t.image = imagen
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    m.diffuse_color = (*color, 1)
    return m


def imagen(nombre, px):
    alto, ancho = px.shape[:2]
    img = bpy.data.images.new(nombre, ancho, alto)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.pack()
    return img


#: Paletas de imprenta para las tapas: fondo, figura, tinta y acento.
PALETAS_DE_TAPA = [
    [(0.90, 0.85, 0.74), (0.74, 0.23, 0.14), (0.10, 0.11, 0.14), (0.90, 0.64, 0.18)],
    [(0.12, 0.19, 0.29), (0.88, 0.82, 0.70), (0.82, 0.42, 0.22), (0.38, 0.57, 0.58)],
    [(0.19, 0.28, 0.21), (0.90, 0.78, 0.52), (0.72, 0.28, 0.18), (0.07, 0.07, 0.07)],
    [(0.84, 0.52, 0.23), (0.29, 0.14, 0.19), (0.93, 0.88, 0.77), (0.18, 0.42, 0.47)],
    [(0.08, 0.08, 0.10), (0.84, 0.80, 0.72), (0.78, 0.19, 0.23), (0.58, 0.58, 0.56)],
    [(0.68, 0.72, 0.69), (0.14, 0.23, 0.38), (0.93, 0.72, 0.28), (0.84, 0.83, 0.78)],
]


def tapa_de_disco(semilla, lado=128):
    """Una tapa de disco inventada, como impresa: cuatro tintas, una composición —el sol
    suizo, las bandas, un retrato a dos tintas o los anillos—, el título en renglones y el
    círculo gastado que deja el disco adentro. Ninguna es real."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:lado, 0:lado] / lado
    fondo, figura, tinta, acento = (np.array(c, np.float32) for c in PALETAS_DE_TAPA[semilla % len(PALETAS_DE_TAPA)])
    px = np.ones((lado, lado, 4), np.float32)
    px[..., :3] = fondo
    tipo = (semilla // len(PALETAS_DE_TAPA) + semilla) % 4
    if tipo == 0:  # un sol que se sale del cuadro y dos filetes
        cx, cy, r = rng.uniform(0.45, 0.8), rng.uniform(0.45, 0.8), rng.uniform(0.3, 0.42)
        px[(x - cx) ** 2 + (y - cy) ** 2 < r * r, :3] = figura
        px[(abs(y - 0.3) < 0.012) | (abs(y - 0.34) < 0.005), :3] = tinta
    elif tipo == 1:  # bandas en diagonal, de las de los setenta
        d = (x + y * rng.uniform(0.6, 1.4)) * 4
        banda = d.astype(int) % 4
        for k, c in enumerate((figura, acento, tinta)):
            px[(banda == k + 1) & (y > 0.35), :3] = c
    elif tipo == 2:  # un retrato a dos tintas: cabeza y hombros sobre un degradé
        px[..., :3] = fondo * (0.55 + y[..., None] * 0.45) + figura * (0.45 - y[..., None] * 0.45)
        cabeza = (x - 0.5) ** 2 / 0.025 + (y - 0.5) ** 2 / 0.04 < 1
        hombros = (y < 0.32) & (abs(x - 0.5) < 0.12 + (0.32 - y) * 1.6)  # la fila 0 es la de abajo
        px[cabeza | hombros, :3] = tinta
    else:  # anillos concéntricos, corridos
        cx, cy = rng.uniform(0.35, 0.65), rng.uniform(0.5, 0.7)
        r = np.hypot(x - cx, y - cy)
        px[(r * 14).astype(int) % 2 == 0, :3] = figura
        px[r < 0.08, :3] = acento
    # El título y el artista, en renglones de tinta sobre una faja.
    alto_t = 0.05
    px[(y > 0.06) & (y < 0.06 + alto_t) & (x > 0.07) & (x < 0.07 + rng.uniform(0.35, 0.7)), :3] = tinta
    px[(y > 0.14) & (y < 0.165) & (x > 0.07) & (x < 0.07 + rng.uniform(0.2, 0.4)), :3] = acento if tipo != 0 else tinta
    # El círculo gastado del disco adentro, y el grano del papel.
    r = np.hypot(x - 0.5, y - 0.5)
    px[..., :3] = px[..., :3] * (1 + 0.08 * (abs(r - 0.43) < 0.012)[..., None]) * (1 + 0.04 * (rng.random((lado, lado, 1)) - 0.5))
    return np.clip(px, 0, 1)


# ---------------------------------------------------------------------------
# Geometría


def _objeto(nombre, bm, material, padre, col, lugar=(0, 0, 0), rot=(0, 0, 0)):
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre, me)
    col.objects.link(o)
    if isinstance(material, list):
        for m in material:
            o.data.materials.append(m)
    else:
        o.data.materials.append(material)
    o.parent = padre
    o.location, o.rotation_euler = lugar, rot
    return o


def bisel(o, ancho=0.002, segmentos=2):
    m = o.modifiers.new('bisel', 'BEVEL')
    m.width, m.segments, m.limit_method = ancho, segmentos, 'ANGLE'
    return o


def suavizar(o, nivel=1):
    m = o.modifiers.new('suave', 'SUBSURF')
    m.levels = m.render_levels = nivel
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def caja(nombre, dims, lugar, material, padre, col, rot=(0, 0, 0), b=0.0):
    bm = bmesh.new()
    hecho = bmesh.ops.create_cube(bm, size=1.0)
    for v in hecho['verts']:
        v.co = Vector((v.co.x * dims[0], v.co.y * dims[1], v.co.z * dims[2]))
    o = _objeto(nombre, bm, material, padre, col, lugar, rot)
    return bisel(o, b) if b else o


def cilindro(nombre, r, alto, lugar, material, padre, col, lados=24, rot=(0, 0, 0), r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=lados, radius1=r, radius2=r if r2 is None else r2, depth=alto)
    return _objeto(nombre, bm, material, padre, col, lugar, rot)


def placa(nombre, ancho, alto, grueso, radio, lugar, material, padre, col, lados=6, rot=(0, 0, 0)):
    """Un rectángulo de esquinas redondas, parado en el plano XZ y con espesor en Y:
    el cuerpo de un monitor, una notebook, un teclado."""
    puntos = []
    for cx, cz, a0 in ((ancho / 2 - radio, alto / 2 - radio, 0), (-ancho / 2 + radio, alto / 2 - radio, 90),
                       (-ancho / 2 + radio, -alto / 2 + radio, 180), (ancho / 2 - radio, -alto / 2 + radio, 270)):
        for k in range(lados + 1):
            a = math.radians(a0 + 90 * k / lados)
            puntos.append((cx + radio * math.cos(a), cz + radio * math.sin(a)))
    bm = bmesh.new()
    frente = [bm.verts.new((x, grueso / 2, z)) for x, z in puntos]
    atras = [bm.verts.new((x, -grueso / 2, z)) for x, z in puntos]
    bm.faces.new(frente[::-1])
    bm.faces.new(atras)
    n = len(puntos)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((frente[i], frente[j], atras[j], atras[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _objeto(nombre, bm, material, padre, col, lugar, rot)


def metabola(nombre, elementos, material, padre, col, resolucion=0.02):
    """Formas orgánicas —un pato, un joystick— con metabolas, pasadas a malla."""
    mb = bpy.data.metaballs.new(nombre)
    mb.resolution = mb.render_resolution = resolucion
    for tipo, co, radio, escala in elementos:
        e = mb.elements.new(type=tipo)
        e.co, e.radius = co, radio
        if tipo == 'ELLIPSOID':
            e.size_x, e.size_y, e.size_z = escala
    o = bpy.data.objects.new(nombre, mb)
    col.objects.link(o)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    bpy.data.metaballs.remove(mb)
    malla = bpy.data.objects.new(nombre, me)
    col.objects.link(malla)
    malla.data.materials.append(material)
    malla.parent = padre
    for p in me.polygons:
        p.use_smooth = True
    return malla


def plano(nombre, ancho, alto, lugar, material, padre, col, rot=(0, 0, 0)):
    """Un rectángulo mirando a +Y, con UV 0..1."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    v = [bm.verts.new((x * ancho / 2, 0, z * alto / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(v)
    for l, (u, w) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uv].uv = (u, w)
    f.normal_update()
    if f.normal.y < 0:
        f.normal_flip()
    return _objeto(nombre, bm, material, padre, col, lugar, rot)


def vacio(nombre, lugar, giro, padre, col):
    e = bpy.data.objects.new(nombre, None)
    e.empty_display_type, e.empty_display_size = 'PLAIN_AXES', 0.1
    col.objects.link(e)
    e.parent = padre
    e.location, e.rotation_euler = lugar, (0, 0, giro)
    return e


def texto(nombre, cuerpo, tam, lugar, material, padre, col, extruir=0.002, rot=(math.pi / 2, 0, math.pi)):
    # Parado y mirando a +Y, legible para quien lo mira desde +Y.
    cu = bpy.data.curves.new(nombre, 'FONT')
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = cuerpo, tam, extruir, 'CENTER', 'CENTER'
    o = bpy.data.objects.new(nombre, cu)
    col.objects.link(o)
    o.parent, o.location, o.rotation_euler = padre, lugar, rot
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    malla = bpy.data.objects.new(nombre, me)
    col.objects.link(malla)
    malla.parent, malla.location, malla.rotation_euler = padre, lugar, rot
    malla.data.materials.append(material)
    bpy.data.objects.remove(o)
    return malla


# ---------------------------------------------------------------------------
# Las computadoras, a medida real


ALUMINIO = (0.78, 0.79, 0.8)
GRAFITO = (0.22, 0.225, 0.235)


def _uv(o, rect, canto):
    """La cara de arriba toma `rect` de la imagen de `teclados` —(x, y, ancho, alto)
    en píxeles, la fila 0 arriba—, con lo de lejos (-Y) arriba y la izquierda de
    quien teclea (+X) a la izquierda. Los cantos toman el píxel `canto`."""
    ancho_img, alto_img = 256, 128
    me = o.data
    capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    co = np.array([v.co for v in me.vertices])
    lo, hi = co.min(axis=0), co.max(axis=0)
    x, y, w, h = rect
    cu, cv = (canto[0] + 0.5) / ancho_img, 1 - (canto[1] + 0.5) / alto_img
    for p in me.polygons:
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            if p.normal.z > 0.7:
                fu = (hi[0] - c.x) / (hi[0] - lo[0])
                fv = (c.y - lo[1]) / (hi[1] - lo[1])
                capa.data[li].uv = ((x + fu * w) / ancho_img, 1 - (y + fv * h) / alto_img)
            else:
                capa.data[li].uv = (cu, cv)


def _losa(nombre, ancho, fondo, radio, atras, adelante, material, padre, col, lugar=(0, 0, 0), lados=4):
    """Una losa de esquinas redondas apoyada en z 0: `atras` de alto del lado de -Y
    y `adelante` del de +Y. Un teclado en cuña, la base de una notebook."""
    puntos = []
    for cx, cy, a0 in ((ancho / 2 - radio, fondo / 2 - radio, 0), (-ancho / 2 + radio, fondo / 2 - radio, 90),
                       (-ancho / 2 + radio, -fondo / 2 + radio, 180), (ancho / 2 - radio, -fondo / 2 + radio, 270)):
        for k in range(lados + 1):
            a = math.radians(a0 + 90 * k / lados)
            puntos.append((cx + radio * math.cos(a), cy + radio * math.sin(a)))
    bm = bmesh.new()
    abajo = [bm.verts.new((x, y, 0)) for x, y in puntos]
    arriba = [bm.verts.new((x, y, atras + (adelante - atras) * (y / fondo + 0.5))) for x, y in puntos]
    bm.faces.new(abajo[::-1])
    bm.faces.new(arriba)
    n = len(puntos)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((abajo[i], abajo[j], arriba[j], arriba[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _objeto(nombre, bm, material, padre, col, lugar)


def monitor(nombre, lugar, giro, padre, col, pantalla):
    """
    Un monitor de 24" de bisel fino: 7 mm de vidrio negro alrededor de la imagen,
    gabinete de aluminio grafito con su joroba atrás y un pie de chapa doblada,
    inclinado, sobre una base chata. `pantalla` es el material de la pantalla
    viva; el plano `<nombre>_pantalla` mide 52,8 × 29,7 y su centro queda a 31 cm
    de la mesa.
    """
    e = vacio(nombre, lugar, giro, padre, col)
    gabinete = mat('monitor_grafito', GRAFITO, 0.4, 0.7)
    alu = mat('monitor_aluminio', ALUMINIO, 0.35, 0.8)
    vidrio = mat('pantalla_vidrio', (0.01, 0.01, 0.012), 0.1)
    zc = 0.31
    placa(f'{nombre}_carcasa', 0.546, 0.315, 0.016, 0.009, (0, -0.003, zc), gabinete, e, col)
    placa(f'{nombre}_joroba', 0.30, 0.20, 0.014, 0.03, (0, -0.017, zc - 0.01), gabinete, e, col)
    caja(f'{nombre}_vidrio', (0.542, 0.002, 0.311), (0, 0.006, zc), vidrio, e, col)
    # 2 mm por delante del vidrio: menos, y la cuantización del .glb los cruza.
    plano(f'{nombre}_pantalla', 0.528, 0.297, (0, 0.009, zc), pantalla, e, col)
    # El pie: una chapa de 12 mm que baja hacia atrás desde la joroba, con su bisagra.
    abajo, arriba = Vector((0, -0.112, 0.008)), Vector((0, -0.03, zc - 0.07))
    largo, medio = (arriba - abajo).length, (arriba + abajo) / 2
    inclinacion = -math.atan2(arriba.y - abajo.y, arriba.z - abajo.z)
    caja(f'{nombre}_pie', (0.16, 0.012, largo), tuple(medio), alu, e, col, rot=(inclinacion, 0, 0), b=0.003)
    cilindro(f'{nombre}_bisagra', 0.009, 0.15, (0, -0.026, zc - 0.07), alu, e, col, lados=12, rot=(0, math.pi / 2, 0))
    placa(f'{nombre}_base', 0.17, 0.15, 0.007, 0.03, (0, -0.075, 0.0035), alu, e, col, rot=(math.pi / 2, 0, 0))
    return e


def teclado(nombre, lugar, giro, padre, col, teclas):
    """27,9 × 11,5 cm, en cuña: 6 mm adelante y 11 atrás, que es la medida que
    decide la mano. Las teclas son la textura `teclados`, en el material `teclas`."""
    e = vacio(nombre, lugar, giro, padre, col)
    o = _losa(f'{nombre}_cuerpo', 0.279, 0.115, 0.008, 0.011, 0.006, teclas, e, col)
    _uv(o, TECLADOS['teclado'], (60, 100))
    return e


def mouse(nombre, lugar, giro, padre, col):
    """Grafito como el teclado, bajo y liso, más alto y ancho atrás (+Y, bajo la palma),
    sobre una base gris."""
    e = vacio(nombre, lugar, giro, padre, col)
    cuerpo = mat('mouse_grafito', (0.09, 0.092, 0.098), 0.4)
    gris = mat('mouse_base', (0.32, 0.33, 0.34), 0.5)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1.0)
    for v in bm.verts:
        alto = 0.019 - 0.005 * max(-v.co.y, 0)   # baja hacia la punta (-Y)
        v.co = Vector((v.co.x * 0.03 * (1 + 0.08 * v.co.y), v.co.y * 0.056, 0.003 + max(v.co.z, 0) * alto))
    o = _objeto(f'{nombre}_cuerpo', bm, cuerpo, e, col)
    for p in o.data.polygons:
        p.use_smooth = True
    placa(f'{nombre}_base', 0.054, 0.104, 0.003, 0.02, (0, 0, 0.0015), gris, e, col, rot=(math.pi / 2, 0, 0))
    return e


def notebook(nombre, lugar, giro, padre, col, pantalla, teclas, abierta=105):
    """Una notebook de 13": 30,4 × 21,5 cm, abierta `abierta` grados, con bisel
    fino, sin marca. La base es la textura `teclados` (teclas y trackpad); la
    pantalla viva es `<nombre>_pantalla`."""
    e = vacio(nombre, lugar, giro, padre, col)
    alu = mat('notebook_aluminio', ALUMINIO, 0.35, 0.8)
    vidrio = mat('pantalla_vidrio', (0.01, 0.01, 0.012), 0.1)
    base = _losa(f'{nombre}_base', 0.304, 0.215, 0.01, 0.011, 0.009, teclas, e, col)
    _uv(base, TECLADOS['notebook'], (190, 110))
    cilindro(f'{nombre}_bisagra', 0.0045, 0.24, (0, -0.104, 0.011), mat('monitor_grafito', GRAFITO, 0.4, 0.7), e, col, lados=8,
             rot=(0, math.pi / 2, 0))
    bisagra = vacio(f'{nombre}_bisagra_eje', (0, -0.105, 0.011), 0, e, col)
    bisagra.rotation_euler = (math.radians(abierta - 90), 0, 0)
    placa(f'{nombre}_tapa', 0.304, 0.212, 0.005, 0.01, (0, 0.0025, 0.106), alu, bisagra, col)
    caja(f'{nombre}_vidrio', (0.296, 0.001, 0.204), (0, 0.0055, 0.108), vidrio, bisagra, col)
    plano(f'{nombre}_pantalla', 0.275, 0.175, (0, 0.008, 0.108), pantalla, bisagra, col)
    return e


# ---------------------------------------------------------------------------
# El estante


def tocadiscos(nombre, lugar, giro, padre, col):
    e = vacio(nombre, lugar, giro, padre, col)
    madera = mat('tocadiscos_madera', (0.38, 0.2, 0.09), 0.45)
    metal = mat('tocadiscos_metal', (0.6, 0.6, 0.62), 0.3, 0.9)
    vinilo = mat('vinilo', (0.015, 0.015, 0.015), 0.25)
    etiqueta = mat('vinilo_etiqueta', (0.85, 0.3, 0.15), 0.6)
    caja(f'{nombre}_mueble', (0.42, 0.33, 0.08), (0, 0, 0.04), madera, e, col, b=0.006)
    cilindro(f'{nombre}_plato', 0.15, 0.012, (-0.04, 0, 0.086), metal, e, col, lados=32)
    cilindro(f'{nombre}_disco', 0.148, 0.003, (-0.04, 0, 0.0935), vinilo, e, col, lados=32)
    cilindro(f'{nombre}_etiqueta', 0.05, 0.004, (-0.04, 0, 0.094), etiqueta, e, col, lados=20)
    import taller as T
    cilindro(f'{nombre}_eje_brazo', 0.012, 0.04, (0.15, 0.1, 0.1), metal, e, col, lados=12)
    # El brazo baja del eje a la cápsula, y la púa apoya en el disco: antes flotaban 7 mm arriba.
    T.tubo(f'{nombre}_brazo', [(0.15, 0.1, 0.114), (0.128, 0.03, 0.1125), (0.086, -0.044, 0.108), (0.052, -0.074, 0.1035)], 0.0035,
           metal, e, col, lados=8)
    caja(f'{nombre}_capsula', (0.022, 0.03, 0.008), (0.044, -0.082, 0.0993), metal, e, col, rot=(0, 0, math.radians(-35)))
    negro = mat('tocadiscos_perilla', (0.03, 0.03, 0.03), 0.5)
    for k, x in enumerate((0.13, 0.17)):
        # Hundidas un milímetro en la tapa, con su arandela: apoyadas justo en el borde se leían sueltas.
        cilindro(f'{nombre}_arandela_{k}', 0.016, 0.0025, (x, -0.13, 0.0805), metal, e, col, lados=16)
        cilindro(f'{nombre}_perilla_{k}', 0.011, 0.012, (x, -0.13, 0.0855), negro, e, col, lados=16)
    return e


def vinilos(nombre, lugar, giro, padre, col, cantidad=6, semilla=0):
    """Discos parados, apenas inclinados, con tapas inventadas."""
    e = vacio(nombre, lugar, giro, padre, col)
    for k in range(cantidad):
        tapa = mat(f'tapa_{semilla + k}', (1, 1, 1), 0.7, imagen=imagen(f'tapa_{semilla + k}', tapa_de_disco(semilla + k)))
        o = caja(f'{nombre}_{k}', (0.315, 0.004, 0.315), (0, -k * 0.012, 0.158), tapa, e, col,
                 rot=(math.radians(-8 + k * 1.5), 0, 0))
        _uv_de_caja(o, eje='y')
    return e


def vinilo_de_frente(nombre, lugar, giro, padre, col, semilla):
    """Una tapa apoyada de frente, para mostrarla."""
    e = vacio(nombre, lugar, giro, padre, col)
    tapa = mat(f'tapa_{semilla}', (1, 1, 1), 0.7, imagen=imagen(f'tapa_{semilla}', tapa_de_disco(semilla)))
    o = caja(f'{nombre}_tapa', (0.315, 0.004, 0.315), (0, 0, 0.158), tapa, e, col, rot=(math.radians(-10), 0, 0))
    _uv_de_caja(o, eje='y')
    return e


def _uv_de_caja(o, eje='x'):
    """Proyecta la tapa en las caras grandes de una caja fina."""
    me = o.data
    capa = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            dims = o.dimensions
            if eje == 'x':
                u, v = co.y / max(dims.y, 1e-6) + 0.5, co.z / max(dims.z, 1e-6) + 0.5
            else:
                u, v = co.x / max(dims.x, 1e-6) + 0.5, co.z / max(dims.z, 1e-6) + 0.5
            capa.data[li].uv = (u, v)


def pato(nombre, lugar, giro, padre, col, escala=1.0):
    """El pato de goma de quien depura hablándole a un pato."""
    e = vacio(nombre, lugar, giro, padre, col)
    amarillo = mat('pato_amarillo', (1.0, 0.78, 0.05), 0.35)
    naranja = mat('pato_pico', (1.0, 0.35, 0.02), 0.4)
    negro = mat('pato_ojo', (0.01, 0.01, 0.01), 0.2)
    s = 0.04 * escala
    cuerpo = metabola(f'{nombre}_cuerpo', [
        ('ELLIPSOID', (0, 0, 0.9 * s), 1.2 * s, (1.3, 1.0, 0.75)),
        ('BALL', (0, 0.45 * s, 2.0 * s), 0.85 * s, None),
        ('BALL', (0, -1.0 * s, 1.2 * s), 0.45 * s, None),
    ], amarillo, e, col, resolucion=0.004 * escala)
    cuerpo.location.z = 0
    # El pico nace dentro de la cabeza. Se ensancha en las comisuras y levanta la punta.
    sombra = mat('pato_comisura', (0.49, 0.075, 0.012))
    bm = bmesh.new()
    anterior = None
    for y, ancho, z, alto in [(0.68, 0.19, 1.92, 0.12), (0.92, 0.34, 1.92, 0.16),
                              (1.14, 0.31, 1.89, 0.115), (1.33, 0.25, 1.92, 0.085),
                              (1.41, 0.13, 1.95, 0.055)]:
        perfil = []
        for k in range(16):
            a = k * math.tau / 16
            x = math.cos(a)
            perfil.append(bm.verts.new((x * ancho * s, y * s, (z + alto * math.sin(a) + 0.04 * x*x) * s)))
        if anterior:
            for i in range(16):
                j = (i + 1) % 16
                cara = bm.faces.new((anterior[i], anterior[j], perfil[j], perfil[i]))
                cara.material_index = int(i in (8, 15))
                cara.smooth = True
        else:
            bm.faces.new(perfil)
        anterior = perfil
    bm.faces.new(perfil[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _objeto(f'{nombre}_pico', bm, [naranja, sombra], e, col)
    # Los ojos, medio hundidos en la superficie de la cabeza: se busca dónde está con un rayo
    # desde su centro. Eran discos chatos mirando al frente, sueltos de la curva.
    from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]
    arbol = BVHTree.FromPolygons([v.co.copy() for v in cuerpo.data.vertices], [tuple(p.vertices) for p in cuerpo.data.polygons])
    centro = Vector((0, 0.45 * s, 2.0 * s))
    blanco = mat('pato_brillo', (0.95, 0.95, 0.95), 0.2)
    for lado in (-1, 1):
        esfera_chica(f'{nombre}_narina_{lado}', 0.035 * s, (lado * 0.115 * s, 1.04 * s, 2.025 * s),
                     sombra, e, col, escala=(0.8, 1.25, 0.55))
        ala = esfera_chica(f'{nombre}_ala_{lado}', s, (lado * 0.74 * s, -0.07 * s, 0.96 * s),
                           amarillo, e, col, escala=(0.21, 0.54, 0.29))
        ala.rotation_euler.x = -0.24
        rumbo = Vector((lado * 0.42, 0.78, 0.42)).normalized()
        donde = arbol.ray_cast(centro, rumbo)[0] or centro + rumbo * 0.8 * s
        ojo = esfera_chica(f'{nombre}_ojo_{lado}', 0.11 * s, donde - rumbo * 0.03 * s, negro, e, col, escala=(1, 1, 0.8))
        ojo.rotation_euler = rumbo.to_track_quat('Z', 'Y').to_euler()
        brillo = donde + rumbo * 0.055 * s + Vector((lado * -0.03 * s, 0, 0.05 * s))
        esfera_chica(f'{nombre}_brillo_{lado}', 0.03 * s, brillo, blanco, e, col)
    return e


def esfera_chica(nombre, r, lugar, material, padre, col, escala=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * escala[0], v.co.y * escala[1], v.co.z * escala[2]))
    o = _objeto(nombre, bm, material, padre, col, lugar)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def joystick(nombre, lugar, giro, padre, col):
    """Un joystick genérico: cuerpo de metabolas, dos palancas y cuatro botones."""
    e = vacio(nombre, lugar, giro, padre, col)
    gris = mat('joystick_cuerpo', (0.08, 0.08, 0.09), 0.45)
    palanca = mat('joystick_palanca', (0.03, 0.03, 0.03), 0.6)
    cuerpo = metabola(f'{nombre}_cuerpo', [
        ('ELLIPSOID', (0, 0, 0.022), 0.04, (1.6, 0.8, 0.45)),
        ('ELLIPSOID', (-0.05, -0.035, 0.018), 0.03, (0.8, 1.2, 0.6)),
        ('ELLIPSOID', (0.05, -0.035, 0.018), 0.03, (0.8, 1.2, 0.6)),
    ], gris, e, col, resolucion=0.004)
    cuerpo.rotation_euler = (math.radians(8), 0, 0)
    for k, x in enumerate((-0.025, 0.025)):
        cilindro(f'{nombre}_palanca_{k}', 0.008, 0.012, (x, -0.012, 0.042), palanca, e, col, lados=12)
    for k, (dx, dy, c) in enumerate(((0, 0.012, (0.2, 0.8, 0.3)), (0.012, 0, (0.9, 0.2, 0.2)),
                                     (-0.012, 0, (0.2, 0.4, 0.9)), (0, -0.012, (0.9, 0.8, 0.2)))):
        cilindro(f'{nombre}_boton_{k}', 0.004, 0.006, (0.055 + dx, 0.01 + dy, 0.036), mat(f'boton_{k}', c, 0.3), e, col, lados=10)
    caja(f'{nombre}_cruz_h', (0.022, 0.007, 0.004), (-0.055, 0.01, 0.036), palanca, e, col)
    caja(f'{nombre}_cruz_v', (0.007, 0.022, 0.004), (-0.055, 0.01, 0.036), palanca, e, col)
    return e


def consola_portatil(nombre, lugar, giro, padre, col):
    """Una portátil de las de antes, parada contra el fondo del estante. Genérica."""
    e = vacio(nombre, lugar, giro, padre, col)
    cuerpo = mat('portatil_cuerpo', (0.72, 0.72, 0.68), 0.5)
    pantalla = mat('portatil_pantalla', (0.32, 0.42, 0.2), 0.3)
    marco = mat('portatil_marco', (0.25, 0.25, 0.3), 0.4)
    boton = mat('portatil_boton', (0.6, 0.1, 0.35), 0.4)
    negro = mat('portatil_goma', (0.025, 0.022, 0.042))
    # Todo cuelga de la carcasa. En este espacio el frente siempre está a 15 mm,
    # incluida la fila de botones, que antes quedaba en el aire al inclinarla.
    base = placa(f'{nombre}_cuerpo', 0.09, 0.148, 0.03, 0.01, (0, 0, 0.074), cuerpo, e, col,
                 rot=(math.radians(-12), 0, 0))
    placa(f'{nombre}_marco', 0.074, 0.06, 0.004, 0.006, (0, 0.016, 0.035), marco, base, col)
    caja(f'{nombre}_borde', (0.05, 0.002, 0.045), (0, 0.018, 0.035), negro, base, col)
    caja(f'{nombre}_pantalla', (0.046, 0.002, 0.041), (0, 0.019, 0.035), pantalla, base, col)
    frente = (-math.pi / 2, 0, 0)
    cilindro(f'{nombre}_led', 0.002, 0.002, (0.031, 0.018, 0.044),
             mat('portatil_led', (1, 0.05, 0.025)), base, col, lados=8, rot=frente)
    for k, x in enumerate((-0.013, -0.031)):
        z = -0.032 + k * 0.009
        cilindro(f'{nombre}_asiento_{k}', 0.0085, 0.002, (x, 0.015, z), marco, base, col, lados=16, rot=frente)
        bisel(cilindro(f'{nombre}_boton_{k}', 0.007, 0.006, (x, 0.017, z), boton, base, col,
                       lados=16, rot=frente), 0.0009, 1)
    # Una sola cruceta, sin dos caras superpuestas en el centro.
    bm = bmesh.new()
    cruz = [(-5, 15), (5, 15), (5, 5), (15, 5), (15, -5), (5, -5),
            (5, -15), (-5, -15), (-5, -5), (-15, -5), (-15, 5), (-5, 5)]
    a, b = [[bm.verts.new((x / 1000, y, z / 1000)) for x, z in cruz] for y in (0.014, 0.020)]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(cruz)):
        bm.faces.new((a[i-1], b[i-1], b[i], a[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bisel(_objeto(f'{nombre}_cruz', bm, negro, base, col, (0.022, 0, -0.027)), 0.0009, 1)
    for k, x in enumerate((0.011, -0.004)):
        placa(f'{nombre}_menu_{k}', 0.012, 0.004, 0.004, 0.002, (x, 0.016, -0.053),
              marco, base, col, lados=3, rot=(0, 0.36, 0))
    for k in range(5):
        caja(f'{nombre}_parlante_{k}', (0.002, 0.0015, 0.012), (-0.036 + k * 0.004, 0.015, -0.053 - k * 0.002),
             negro, base, col, rot=(0, 0.45, 0))
    placa(f'{nombre}_pilas', 0.068, 0.052, 0.003, 0.004, (0, -0.015, -0.037), cuerpo, base, col)
    placa(f'{nombre}_cartucho', 0.061, 0.048, 0.006, 0.003, (0, -0.015, 0.047), marco, base, col)
    caja(f'{nombre}_etiqueta', (0.047, 0.002, 0.029), (0, -0.018, 0.048), boton, base, col)
    return e


def busto_suzanne(nombre, lugar, giro, padre, col):
    """Suzanne, la mona de Blender, en un pedestal: el guiño para el que modela."""
    e = vacio(nombre, lugar, giro, padre, col)
    arcilla = mat('suzanne_arcilla', (0.85, 0.45, 0.2), 0.55)
    piedra = mat('pedestal', (0.12, 0.12, 0.13), 0.6)
    cilindro(f'{nombre}_pedestal', 0.055, 0.06, (0, 0, 0.03), piedra, e, col, lados=24)
    # El operador la crea mirando a -Y y con la frente arriba; bmesh, de otra manera.
    bpy.ops.mesh.primitive_monkey_add(size=1)
    mona = bpy.context.active_object
    me = mona.data
    me.transform(Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(0.07, 4))
    bpy.data.objects.remove(mona)
    o = bpy.data.objects.new(f'{nombre}_cabeza', me)
    col.objects.link(o)
    o.data.materials.append(arcilla)
    o.parent, o.location = e, (0, 0, 0.06 + 0.05)
    suavizar(o, 1)
    return e


def cubo_rubik(nombre, lugar, giro, padre, col, lado=0.057):
    e = vacio(nombre, lugar, giro, padre, col)
    negro = mat('rubik_negro', (0.02, 0.02, 0.02), 0.4)
    colores = [mat(f'rubik_{k}', c, 0.35) for k, c in enumerate(
        [(0.9, 0.9, 0.9), (0.95, 0.8, 0.05), (0.8, 0.1, 0.08), (0.95, 0.4, 0.02), (0.05, 0.25, 0.8), (0.05, 0.6, 0.2)])]
    c = lado / 3
    # Veintiséis piezas biseladas con su ranura, como uno de verdad: con un núcleo liso y las
    # pegatinas al ras de su cara, se veían astillas donde las dos caras peleaban.
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for k in (-1, 0, 1):
                if i or j or k:
                    bisel(caja(f'{nombre}_pieza_{i}{j}{k}', (0.97 * c,) * 3, (i * c, j * c, lado / 2 + k * c), negro, e, col),
                          0.0014, 1)
    rng = np.random.default_rng(len(nombre))
    caras = [((0, 0, 1), 'z'), ((0, 1, 0), 'y'), ((1, 0, 0), 'x'), ((-1, 0, 0), 'x'), ((0, -1, 0), 'y')]
    for normal, eje in caras:
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                d = (0.84 * c, 0.84 * c, 0.0008)
                if eje == 'y':
                    d = (0.84 * c, 0.0008, 0.84 * c)
                elif eje == 'x':
                    d = (0.0008, 0.84 * c, 0.84 * c)
                # Despegada dos décimas de la cara de la pieza.
                base = Vector(normal) * (1.485 * c + 0.0006)
                desp = {'z': Vector((i * c, j * c, 0)), 'y': Vector((i * c, 0, j * c)), 'x': Vector((0, i * c, j * c))}[eje]
                p = base + desp + Vector((0, 0, lado / 2))
                caja(f'{nombre}_{normal}_{i}_{j}', d, p, colores[int(rng.integers(6))], e, col)
    return e


def maceta_suculenta(nombre, lugar, giro, padre, col, semilla=0):
    e = vacio(nombre, lugar, giro, padre, col)
    rng = np.random.default_rng(semilla)
    barro = mat('maceta_barro', (0.55, 0.25, 0.12), 0.8)
    verde = mat(f'suculenta_{semilla % 3}', [(0.25, 0.45, 0.3), (0.35, 0.5, 0.25), (0.2, 0.38, 0.35)][semilla % 3], 0.6)
    cilindro(f'{nombre}_maceta', 0.045, 0.07, (0, 0, 0.035), barro, e, col, lados=16, r2=0.055)
    for k in range(9):
        a = k * 2.4
        r = 0.015 + 0.004 * k
        hoja = cilindro(f'{nombre}_hoja_{k}', 0.012, 0.045, (math.cos(a) * r, math.sin(a) * r, 0.08), verde, e, col,
                        lados=6, r2=0.002)
        hoja.rotation_euler = (math.radians(rng.uniform(20, 55)) * math.sin(a), math.radians(rng.uniform(20, 55)) * -math.cos(a), 0)
    return e
