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


def tapa_de_disco(semilla, lado=128):
    """Una tapa de disco inventada: degradé, una figura y una franja. Ninguna es real."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:lado, 0:lado] / lado
    a, b = rng.random(3), rng.random(3)
    px = np.ones((lado, lado, 4), np.float32)
    t = (x * rng.uniform(0.3, 1) + y * rng.uniform(0.3, 1)) / 2
    px[..., :3] = a * (1 - t[..., None]) + b * t[..., None]
    tipo = semilla % 3
    cx, cy, r = rng.uniform(0.3, 0.7), rng.uniform(0.3, 0.7), rng.uniform(0.15, 0.3)
    if tipo == 0:
        disco = (x - cx) ** 2 + (y - cy) ** 2 < r * r
        px[disco, :3] = rng.random(3)
    elif tipo == 1:
        franjas = ((x * 8).astype(int) % 2 == 0) & (y > 0.6)
        px[franjas, :3] = rng.random(3) * 0.3
    else:
        cuadro = (abs(x - cx) < r) & (abs(y - cy) < r)
        px[cuadro, :3] = 1 - px[cuadro, :3]
    return px


def degrade(alto, ancho, arriba, abajo):
    t = np.linspace(0, 1, alto)[:, None, None]
    px = np.ones((alto, ancho, 4), np.float32)
    px[..., :3] = np.array(abajo) * (1 - t) + np.array(arriba) * t
    return px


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
# Apple, a medida real


ALUMINIO = (0.78, 0.79, 0.8)


def imac(nombre, lugar, giro, color, padre, col, pantalla):
    """
    Un iMac de 24": 54,7 × 46,1 cm, 11,5 mm de espesor, la pera del color de la
    carcasa y el marco blanco. `pantalla` es el material de la pantalla viva; el
    plano que la lleva se llama `<nombre>_pantalla` y mide 52,8 × 29,7.
    """
    e = vacio(nombre, lugar, giro, padre, col)
    carcasa = mat(f'imac_{color}', color, 0.35, 0.6)
    claro = mat(f'imac_{color}_claro', tuple(min(1, c * 1.25 + 0.1) for c in color), 0.4, 0.5)
    blanco = mat('imac_marco', (0.92, 0.92, 0.92), 0.3)
    negro = mat('imac_vidrio', (0.01, 0.01, 0.012), 0.1)
    # El panel: 39 cm de alto, apoyado 7 cm sobre la mesa por el pie.
    z0 = 0.07
    placa(f'{nombre}_carcasa', 0.547, 0.39, 0.009, 0.018, (0, -0.002, z0 + 0.195), carcasa, e, col)
    placa(f'{nombre}_marco', 0.545, 0.30, 0.003, 0.016, (0, 0.004, z0 + 0.09 + 0.15), blanco, e, col)
    placa(f'{nombre}_pera', 0.545, 0.095, 0.003, 0.016, (0, 0.004, z0 + 0.0475), claro, e, col)
    caja(f'{nombre}_vidrio', (0.528, 0.002, 0.297), (0, 0.006, z0 + 0.09 + 0.15), negro, e, col)
    # 2 mm por delante del vidrio: menos, y la cuantización del .glb los cruza.
    plano(f'{nombre}_pantalla', 0.528, 0.297, (0, 0.009, z0 + 0.09 + 0.15), pantalla, e, col)
    # El pie: una chapa doblada, inclinada hacia atrás, y su base.
    caja(f'{nombre}_pie', (0.147, 0.01, 0.2), (0, -0.07, 0.12), claro, e, col, rot=(math.radians(-12), 0, 0), b=0.003)
    caja(f'{nombre}_base', (0.147, 0.13, 0.006), (0, -0.06, 0.003), claro, e, col, b=0.002)
    return e


def magic_keyboard(nombre, lugar, giro, padre, col):
    """27,9 × 11,5 cm y 11 mm en la parte alta: la medida de la tapa la decide la mano."""
    e = vacio(nombre, lugar, giro, padre, col)
    blanco = mat('teclado_blanco', (0.9, 0.9, 0.9), 0.4)
    teclas = mat('teclado_teclas', (0.8, 0.8, 0.82), 0.5)
    placa(f'{nombre}_cuerpo', 0.279, 0.115, 0.009, 0.008, (0, 0, 0.0045), blanco, e, col, rot=(math.pi / 2, 0, 0))
    caja(f'{nombre}_teclas', (0.26, 0.098, 0.002), (0, 0, 0.01), teclas, e, col)
    return e


def magic_mouse(nombre, lugar, giro, padre, col):
    e = vacio(nombre, lugar, giro, padre, col)
    blanco = mat('teclado_blanco', (0.9, 0.9, 0.9), 0.4)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * 0.029, v.co.y * 0.057, max(v.co.z, 0) * 0.022))
    o = _objeto(f'{nombre}_cuerpo', bm, blanco, e, col)
    for p in o.data.polygons:
        p.use_smooth = True
    return e


def macbook(nombre, lugar, giro, padre, col, pantalla, abierta=105):
    """Una MacBook Air de 13": 30,4 × 21,5 cm, abierta `abierta` grados. La pantalla
    viva es `<nombre>_pantalla`."""
    e = vacio(nombre, lugar, giro, padre, col)
    alu = mat('macbook_aluminio', ALUMINIO, 0.35, 0.8)
    negro = mat('imac_vidrio', (0.01, 0.01, 0.012), 0.1)
    teclas = mat('macbook_teclas', (0.05, 0.05, 0.055), 0.5)
    placa(f'{nombre}_base', 0.304, 0.215, 0.009, 0.012, (0, 0, 0.0045), alu, e, col, rot=(math.pi / 2, 0, 0))
    caja(f'{nombre}_teclado', (0.27, 0.11, 0.001), (0, -0.03, 0.0095), teclas, e, col)
    bisagra = vacio(f'{nombre}_bisagra', (0, -0.105, 0.009), 0, e, col)
    bisagra.rotation_euler = (math.radians(abierta - 90), 0, 0)
    placa(f'{nombre}_tapa', 0.304, 0.212, 0.005, 0.012, (0, 0.0025, 0.106), alu, bisagra, col)
    caja(f'{nombre}_vidrio', (0.285, 0.001, 0.185), (0, 0.0055, 0.108), negro, bisagra, col)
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
    cilindro(f'{nombre}_eje_brazo', 0.012, 0.04, (0.15, 0.1, 0.1), metal, e, col, lados=12)
    brazo = cilindro(f'{nombre}_brazo', 0.004, 0.22, (0.1, 0.02, 0.118), metal, e, col, lados=8,
                     rot=(math.radians(90), 0, math.radians(-150)))
    brazo.rotation_mode = 'XYZ'
    caja(f'{nombre}_capsula', (0.02, 0.03, 0.012), (0.04, -0.08, 0.108), metal, e, col)
    for k, x in enumerate((0.13, 0.17)):
        cilindro(f'{nombre}_perilla_{k}', 0.012, 0.01, (x, -0.13, 0.085), metal, e, col, lados=12)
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
    cilindro(f'{nombre}_pico', 0.28 * s, 0.5 * s, (0, 1.25 * s, 1.95 * s), naranja, e, col, lados=10, r2=0.12 * s,
             rot=(math.radians(-90), 0, 0))
    for lado in (-1, 1):
        cilindro(f'{nombre}_ojo_{lado}', 0.09 * s, 0.05 * s, (lado * 0.35 * s, 1.05 * s, 2.3 * s), negro, e, col,
                 lados=8, rot=(math.radians(-90), 0, 0))
    return e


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
    placa(f'{nombre}_cuerpo', 0.09, 0.148, 0.03, 0.01, (0, 0, 0.074), cuerpo, e, col, rot=(math.radians(-12), 0, 0))
    placa(f'{nombre}_marco', 0.074, 0.06, 0.003, 0.006, (0, 0.012, 0.105), marco, e, col, rot=(math.radians(-12), 0, 0))
    caja(f'{nombre}_pantalla', (0.045, 0.002, 0.04), (0, 0.014, 0.106), pantalla, e, col, rot=(math.radians(-12), 0, 0))
    for k, x in enumerate((0.012, 0.03)):
        cilindro(f'{nombre}_boton_{k}', 0.007, 0.004, (x, 0.02, 0.045 - k * 0.006), boton, e, col, lados=12,
                 rot=(math.radians(78), 0, 0))
    caja(f'{nombre}_cruz_h', (0.03, 0.004, 0.009), (-0.022, 0.018, 0.045), marco, e, col, rot=(math.radians(-12), 0, 0))
    caja(f'{nombre}_cruz_v', (0.009, 0.004, 0.03), (-0.022, 0.018, 0.045), marco, e, col, rot=(math.radians(-12), 0, 0))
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
    caja(f'{nombre}_nucleo', (lado, lado, lado), (0, 0, lado / 2), negro, e, col, b=0.002)
    c = lado / 3
    rng = np.random.default_rng(len(nombre))
    caras = [((0, 0, 1), 'z'), ((0, 1, 0), 'y'), ((1, 0, 0), 'x'), ((-1, 0, 0), 'x'), ((0, -1, 0), 'y')]
    for normal, eje in caras:
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                d = (0.86 * c, 0.86 * c, 0.002)
                if eje == 'y':
                    d = (0.86 * c, 0.002, 0.86 * c)
                elif eje == 'x':
                    d = (0.002, 0.86 * c, 0.86 * c)
                base = Vector(normal) * (lado / 2 + 0.001)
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


def poster(nombre, lugar, giro, padre, col, ancho, alto, fondo, lineas, color_texto=(1, 1, 1)):
    """Un póster enmarcado. `lineas` es [(texto, tamaño, z relativo)]: va en relieve
    sobre el papel, porque en el atlas una letra pintada de 2 cm no se lee."""
    e = vacio(nombre, lugar, giro, padre, col)
    marco = mat('poster_marco', (0.02, 0.02, 0.02), 0.4)
    papel = mat(f'{nombre}_papel', (1, 1, 1), 0.8, imagen=imagen(f'{nombre}_papel', fondo))
    tinta = mat(f'{nombre}_tinta', color_texto, 0.6)
    caja(f'{nombre}_marco', (ancho + 0.04, 0.025, alto + 0.04), (0, -0.0125, 0), marco, e, col, b=0.003)
    # 2 mm entre capas: menos, y la cuantización del .glb las cruza.
    plano(f'{nombre}_papel', ancho, alto, (0, 0.002, 0), papel, e, col)
    for k, (t, tam, z) in enumerate(lineas):
        texto(f'{nombre}_texto_{k}', t, tam, (0, 0.0035, z), tinta, e, col, extruir=0.001)
    return e
