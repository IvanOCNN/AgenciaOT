"""
El taller: con qué se modela todo lo del estudio en Blender.

Son las herramientas de modelado de Blender —biseles, subdivisión, tornos,
tubos sobre curvas, solidificar— envueltas para que un mueble se describa en
pocas líneas. Todo lo que sale de acá queda en el `.blend` como un objeto común,
con sus modificadores, que se puede seguir tocando a mano.

Dos clases de material, y la diferencia importa para el horneado:

- **`sup(...)`: superficies con textura que se repite** —piso, ladrillo, madera,
  tela—, pintadas PS1 en `texturas.py`. En el sitio el color sale de esa
  textura y el atlas les guarda sólo la luz y el tinte. Llevan `ot_tile`. Su UV se arma solo, proyectando en caja.
- **`mat(...)`: color liso**, para lo chico. Se hornea color y luz juntos.

Lo que brilla va por `brillar(...)`: un color de la paleta `BRILLOS`. Y bajo
una lámpara, `cono_de_luz(...)`: no se hornea, lo dibuja el sitio.
"""

import math
import os
import shutil
import zlib

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

import texturas

#: Lo que brilla comparte una imagen de pocos píxeles: un color por bloque.
BRILLOS = {
    'calido': (1.0, 0.58, 0.28),
    'neon': (1.0, 0.96, 0.9),
    'foco': (1.0, 0.82, 0.6),
    'ambar': (1.0, 0.45, 0.12),
    'frio': (0.62, 0.78, 1.0),
    'rojo': (1.0, 0.18, 0.12),
    'acento1': (0.13, 0.55, 0.95),
    'acento2': (0.95, 0.45, 0.15),
    'acento3': (0.35, 0.85, 0.45),
    'acento4': (0.85, 0.3, 0.75),
    'tele': (0.55, 0.68, 0.9),
    'verde': (0.2, 0.9, 0.45),
}
FUERZA_BRILLO = 6.0
#: Cuánto más que su color brilla cada uno en el sitio, en el orden de `BRILLOS`.
#: Lo que pasa de 1,6 en luz lineal (`UMBRAL` en `luz.ts`) dispara el halo: la
#: tele y los acentos más oscuros no llegan, a propósito. Viaja en el material `brilla`.
FUERZAS = {
    'calido': 2.2, 'neon': 4.0, 'foco': 4.0, 'ambar': 2.5, 'frio': 2.5, 'rojo': 3.0,
    'acento1': 2.0, 'acento2': 2.0, 'acento3': 2.0, 'acento4': 2.0, 'tele': 1.5, 'verde': 2.5,
}

#: nombre de la textura → metros que cubre una repetición (0: no se repite).
TILES = {}
IMAGENES = {}
#: En éstas la veta sigue el lado más largo de cada pieza; en las demás, U es horizontal.
CON_VETA = ('madera', 'piso')


# ---------------------------------------------------------------------------
# Colecciones, texturas y materiales


def coleccion(nombre):
    c = bpy.data.collections.get(nombre) or bpy.data.collections.new(nombre)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


def imagen(nombre, px):
    alto, ancho = px.shape[:2]
    img = bpy.data.images.new(nombre, ancho, alto)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.pack()
    return img


def preparar_texturas(carpeta):
    """Carga las texturas de `origen/texturas/` (las pinta si falta alguna), las
    copia a `carpeta`, que es de donde publica el sitio, y las mete en el .blend."""
    os.makedirs(carpeta, exist_ok=True)
    faltan = [n for n in texturas.TODAS if not os.path.exists(os.path.join(texturas.FUENTE, f'{n}.png'))]
    afuera = [n for n in faltan if n in texturas.DE_AFUERA]
    if afuera:
        raise SystemExit('Falta ' + ', '.join(f'{n}.png ({texturas.DE_AFUERA[n]})' for n in afuera))
    if faltan:
        texturas.pintar(faltan)
    for nombre, (_, _, metros) in texturas.TODAS.items():
        fuente = os.path.join(texturas.FUENTE, f'{nombre}.png')
        shutil.copyfile(fuente, os.path.join(carpeta, f'{nombre}.png'))
        img = bpy.data.images.load(fuente)
        img.name = f'tex_{nombre}'
        img.pack()
        IMAGENES[nombre], TILES[nombre] = img, metros


def preparar_brillos():
    paleta = np.ones((4, len(BRILLOS) * 4, 4), np.float32)
    for i, c in enumerate(BRILLOS.values()):
        paleta[:, i * 4:(i + 1) * 4, :3] = c
    m = bpy.data.materials.new('brilla')
    nodos = m.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
    tex = nodos.new('ShaderNodeTexImage')
    tex.image = imagen('brillos', paleta)
    tex.interpolation = 'Closest'
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = FUERZA_BRILLO
    m['ot_fuerzas'] = [FUERZAS[k] for k in BRILLOS]
    # Los conos de luz leen su color de la misma paleta. No se hornean: los dibuja el sitio.
    cono = bpy.data.materials.new('cono')
    tex = cono.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = bpy.data.images['brillos'], 'Closest'
    cono.node_tree.links.new(tex.outputs['Color'], cono.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def _entrada(nodo, ident):
    return next(s for s in nodo.inputs if s.identifier == ident)


def _mezcla(nodos, tipo, nombre):
    n = nodos.new('ShaderNodeMix')
    n.data_type, n.blend_type, n.name = 'RGBA', tipo, nombre
    _entrada(n, 'Factor_Float').default_value = 1.0
    return n


def sup(nombre, tile, tinte=(1, 1, 1), rug=0.7, metal=0.0):
    """
    Una superficie con textura que se repite, teñida. `tinte` multiplica: con
    (1, 1, 1) queda el color de la textura.

    El nodo `ot_textura` es un interruptor: `hornear-cuarto.py` lo apaga para
    sacar el tinte solo, que es lo que va al atlas junto con la luz.
    """
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    arbol, nodos = m.node_tree, m.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    tex = nodos.new('ShaderNodeTexImage')
    tex.image = IMAGENES[tile]
    tex.interpolation = 'Closest'  # PS1: el téxel entero, como en ?ps1
    llave = _mezcla(nodos, 'MIX', 'ot_textura')
    _entrada(llave, 'A_Color').default_value = (1, 1, 1, 1)
    arbol.links.new(tex.outputs['Color'], _entrada(llave, 'B_Color'))
    tinta = _mezcla(nodos, 'MULTIPLY', 'ot_tinte')
    arbol.links.new(next(s for s in llave.outputs if s.identifier == 'Result_Color'), _entrada(tinta, 'A_Color'))
    _entrada(tinta, 'B_Color').default_value = (*tinte, 1)
    arbol.links.new(next(s for s in tinta.outputs if s.identifier == 'Result_Color'), bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rug
    bsdf.inputs['Metallic'].default_value = metal
    m['ot_tile'] = tile
    m.diffuse_color = (*[min(1, t * 0.55) for t in tinte], 1)
    return m


def mat(nombre, color, rug=0.6, metal=0.0, doble=False):
    """Un color liso. `doble` marca lo que se ve de los dos lados: las hojas."""
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rug
    b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*color, 1)
    if doble:
        m['ot_doble'] = True
        m.use_backface_culling = False
    return m


def mat_imagen(nombre, px, rug=0.7):
    """Un color que sale de una imagen propia: una tapa de disco, un póster."""
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    nodos = m.node_tree.nodes
    tex = nodos.new('ShaderNodeTexImage')
    tex.image = imagen(nombre, px)
    m.node_tree.links.new(tex.outputs['Color'], nodos['Principled BSDF'].inputs['Base Color'])
    nodos['Principled BSDF'].inputs['Roughness'].default_value = rug
    return m


def vidrio():
    """El vidrio de las ventanas: en Blender deja pasar la luz; en el sitio lo
    dibuja un shader propio, con la ciudad y la lluvia."""
    m = bpy.data.materials.get('vidrio')
    if m:
        return m
    m = bpy.data.materials.new('vidrio')
    arbol = m.node_tree
    for n in list(arbol.nodes):
        arbol.nodes.remove(n)
    salida = arbol.nodes.new('ShaderNodeOutputMaterial')
    paso = arbol.nodes.new('ShaderNodeBsdfTransparent')
    arbol.links.new(paso.outputs['BSDF'], salida.inputs['Surface'])
    m.diffuse_color = (0.3, 0.45, 0.6, 0.25)
    return m


# ---------------------------------------------------------------------------
# UV


def uv_caja(o, metros, veta=None):
    """
    El UV de una superficie con textura: cada cara se proyecta sobre el plano
    al que más mira, en metros. `veta` es el eje local (0, 1, 2) por donde corre
    la veta; -1 deja U horizontal siempre (ladrillo, azulejo).
    """
    me = o.data
    capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    s = o.scale
    semilla = zlib.crc32(o.name.encode())
    du, dv = (semilla % 997) / 997.0, (semilla // 997 % 991) / 991.0
    if veta is None:
        co = np.array([v.co for v in me.vertices]) if me.vertices else np.zeros((1, 3))
        veta = int(np.argmax((co.max(axis=0) - co.min(axis=0)) * np.array(s)))
    for p in me.polygons:
        n = p.normal
        eje = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != eje]
        if b == veta:
            a, b = b, a
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            capa.data[li].uv = (c[a] * s[a] / metros + du, c[b] * s[b] / metros + dv)


def uv_recorte(o, u0, v0, u1, v1, canto=None):
    """Las caras de arriba toman el rectángulo (u0, v0)-(u1, v1) de la imagen:
    una alfombra. Los cantos, el color del píxel `canto`."""
    me = o.data
    capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    co = np.array([v.co for v in me.vertices])
    lo, hi = co.min(axis=0), co.max(axis=0)
    canto = canto or (u0 + 0.01 * (u1 - u0), v0 + 0.01 * (v1 - v0))
    for p in me.polygons:
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            if p.normal.z > 0.5:
                capa.data[li].uv = (u0 + (c.x - lo[0]) / (hi[0] - lo[0]) * (u1 - u0),
                                    v0 + (c.y - lo[1]) / (hi[1] - lo[1]) * (v1 - v0))
            else:
                capa.data[li].uv = canto


# ---------------------------------------------------------------------------
# Geometría


#: `quitar='+y-z'` anota en el objeto (`ot_quitar`) las caras que nadie va a ver
#: —la de afuera de una pared, la de abajo de un mueble—. En Blender el objeto
#: sigue cerrado, que es lo que necesita el chequeo de traspaso; quien las saca
#: es `hornear-cuarto.py`, para que no gasten atlas ni triángulos.
DIRECCIONES = {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1), '-z': (0, 0, -1)}


def objeto(nombre, bm, material, padre=None, col=None, lugar=(0, 0, 0), rot=(0, 0, 0), veta=None, liso=False, **props):
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre, me)
    (col or coleccion('Cuarto')).objects.link(o)
    for m in (material if isinstance(material, (list, tuple)) else [material]):
        o.data.materials.append(m)
    o.parent = padre
    o.location, o.rotation_euler = lugar, rot
    for k, v in props.items():
        o[k] = v
    if liso:
        alisar(o)
    # El primero que lleve textura, no sólo el primero: un torno de acero con el
    # mango liso también necesita su UV.
    tile = next((m['ot_tile'] for m in o.data.materials if m is not None and TILES.get(m.get('ot_tile'))), None)
    if tile:
        uv_caja(o, TILES[tile], veta if (veta is not None or tile in CON_VETA) else -1)
    return o


def alisar(o, angulo=40):
    for p in o.data.polygons:
        p.use_smooth = True
    try:
        o.data.set_sharp_from_angle(angle=math.radians(angulo))
    except Exception:  # noqa: BLE001
        pass
    return o


def bisel(o, ancho=0.002, segmentos=2):
    m = o.modifiers.new('bisel', 'BEVEL')
    m.width, m.segments, m.limit_method = ancho, segmentos, 'ANGLE'
    return o


def subdividir(o, nivel=1):
    m = o.modifiers.new('suave', 'SUBSURF')
    m.levels = m.render_levels = nivel
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def solidificar(o, grosor, hacia=-1.0):
    """Le da espesor a una cáscara. Si el objeto tiene dos materiales, el segundo
    es el de la cara nueva: el interior blanco de una pantalla negra."""
    m = o.modifiers.new('grosor', 'SOLIDIFY')
    m.thickness, m.offset = grosor, hacia
    if len(o.data.materials) > 1:
        m.material_offset = 1
    return o


def caja(nombre, dims, lugar, material, padre=None, col=None, rot=(0, 0, 0), b=0.0, quitar='', veta=None, **props):
    bm = bmesh.new()
    hecho = bmesh.ops.create_cube(bm, size=1.0)
    for v in hecho['verts']:
        v.co = Vector((v.co.x * dims[0], v.co.y * dims[1], v.co.z * dims[2]))
    if quitar:
        props['ot_quitar'] = quitar
    o = objeto(nombre, bm, material, padre, col, lugar, rot, veta, **props)
    return bisel(o, b) if b else o


def cajas(nombre, lista, material, padre=None, col=None, b=0.0, quitar='', veta=None, **props):
    """Muchas cajas en una sola malla: las tablillas, los parantes. `lista` es [(dims, centro)]."""
    bm = bmesh.new()
    for dims, centro in lista:
        hecho = bmesh.ops.create_cube(bm, size=1.0)
        for v in hecho['verts']:
            v.co = Vector((v.co.x * dims[0] + centro[0], v.co.y * dims[1] + centro[1], v.co.z * dims[2] + centro[2]))
    if quitar:
        props['ot_quitar'] = quitar
    o = objeto(nombre, bm, material, padre, col, veta=veta, **props)
    return bisel(o, b) if b else o


def cilindro(nombre, r, alto, lugar, material, padre=None, col=None, lados=24, rot=(0, 0, 0), r2=None, tapas=True, **props):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=tapas, segments=lados, radius1=r, radius2=r if r2 is None else r2, depth=alto)
    o = objeto(nombre, bm, material, padre, col, lugar, rot, **props)
    return alisar(o, 50)


def esfera(nombre, r, lugar, material, padre=None, col=None, u=16, v=10, escala=(1, 1, 1), **props):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    for vert in bm.verts:
        vert.co = Vector((vert.co.x * escala[0], vert.co.y * escala[1], vert.co.z * escala[2]))
    return objeto(nombre, bm, material, padre, col, lugar, liso=True, **props)


def revolucion(nombre, perfil, material, padre=None, col=None, lados=24, lugar=(0, 0, 0), rot=(0, 0, 0),
               grosor=0.0, hacia=-1.0, **props):
    """
    Un torno: gira `perfil` —[(radio, z)] de abajo arriba— alrededor de Z.
    Radio 0 cierra en el eje. Con `grosor`, la pared tiene espesor: una maceta,
    la pantalla de una lámpara.
    """
    bm = bmesh.new()
    anillos = []
    for r, z in perfil:
        if r <= 1e-6:
            anillos.append([bm.verts.new((0, 0, z))])
        else:
            anillos.append([bm.verts.new((r * math.cos(2 * math.pi * k / lados), r * math.sin(2 * math.pi * k / lados), z))
                            for k in range(lados)])
    for a, b in zip(anillos, anillos[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(lados):
            j = (i + 1) % lados
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = objeto(nombre, bm, material, padre, col, lugar, rot, liso=True, **props)
    return solidificar(o, grosor, hacia) if grosor else o


def tubo(nombre, puntos, radio, material, padre=None, col=None, lados=8, cerrado=False, curva=True,
         lugar=(0, 0, 0), rot=(0, 0, 0), definicion=6, **props):
    """Un caño que pasa por `puntos`: una canilla, un cable, un tallo, un aro."""
    cu = bpy.data.curves.new(nombre, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = radio, max(0, lados // 2 - 2), definicion, True
    tramo = cu.splines.new('BEZIER' if curva else 'POLY')
    if curva:
        tramo.bezier_points.add(len(puntos) - 1)
        for p, c in zip(tramo.bezier_points, puntos):
            p.co = c
            p.handle_left_type = p.handle_right_type = 'AUTO'
    else:
        tramo.points.add(len(puntos) - 1)
        for p, c in zip(tramo.points, puntos):
            p.co = (*c, 1)
    tramo.use_cyclic_u = cerrado
    provisorio = bpy.data.objects.new(nombre, cu)
    coleccion('Cuarto').objects.link(provisorio)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(provisorio.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(provisorio)
    bpy.data.curves.remove(cu)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    return objeto(nombre, bm, material, padre, col, lugar, rot, liso=True, **props)


def malla(nombre, vertices, caras, material, padre=None, col=None, lugar=(0, 0, 0), rot=(0, 0, 0), liso=True,
          cerrada=False, **props):
    """Una malla a mano. Con `cerrada`, las caras se orientan solas hacia afuera."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in vertices]
    for c in caras:
        bm.faces.new([vs[i] for i in c])
    if cerrada:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    return objeto(nombre, bm, material, padre, col, lugar, rot, liso=liso, **props)


def plano(nombre, ancho, alto, lugar, material, padre=None, col=None, rot=(0, 0, 0), **props):
    """Un rectángulo mirando a +Y, con UV 0..1: una pantalla, un póster, un vidrio."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    v = [bm.verts.new((x * ancho / 2, 0, z * alto / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = bm.faces.new(v)
    for lazo, (a, b) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lazo[uv].uv = (a, b)
    f.normal_update()
    if f.normal.y < 0:
        f.normal_flip()
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nombre, me)
    (col or coleccion('Cuarto')).objects.link(o)
    o.data.materials.append(material)
    o.parent, o.location, o.rotation_euler = padre, lugar, rot
    for k, val in props.items():
        o[k] = val
    return o


def vacio(nombre, lugar=(0, 0, 0), giro=0.0, padre=None, col=None):
    e = bpy.data.objects.new(nombre, None)
    e.empty_display_type, e.empty_display_size = 'PLAIN_AXES', 0.1
    (col or coleccion('Cuarto')).objects.link(e)
    e.parent = padre
    e.location, e.rotation_euler = lugar, (0, 0, giro)
    return e


def texto(nombre, cuerpo, tam, lugar, material, padre=None, col=None, extruir=0.002, rot=(math.pi / 2, 0, math.pi),
          bisel_letra=0.0, **props):
    """Letras con volumen, paradas y mirando a +Y, pasadas a malla."""
    cu = bpy.data.curves.new(nombre, 'FONT')
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = cuerpo, tam, extruir, 'CENTER', 'CENTER'
    cu.bevel_depth, cu.bevel_resolution = bisel_letra, 2
    provisorio = bpy.data.objects.new(nombre, cu)
    (col or coleccion('Cuarto')).objects.link(provisorio)
    provisorio.parent, provisorio.location, provisorio.rotation_euler = padre, lugar, rot
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(provisorio.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o = bpy.data.objects.new(nombre, me)
    (col or coleccion('Cuarto')).objects.link(o)
    o.parent, o.location, o.rotation_euler = padre, lugar, rot
    o.data.materials.append(material)
    for k, val in props.items():
        o[k] = val
    bpy.data.objects.remove(provisorio)
    return o


def brillar(o, clave):
    """Pinta el objeto entero con un color de la paleta de brillos."""
    me = o.data
    capa = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
    i = list(BRILLOS).index(clave)
    u = (i * 4 + 2) / (len(BRILLOS) * 4)
    for d in capa.data:
        d.uv = (u, 0.5)
    me.materials.clear()
    me.materials.append(bpy.data.materials['brilla'])
    o['ot_sin_choque'] = True
    # No hace sombra: así la luz de verdad puede ir adentro del foco o de la pantalla.
    o.visible_shadow = False
    return o


def luz(nombre, tipo, lugar, energia, color, rot=(0, 0, 0), padre=None, relleno=False, **kw):
    """Una luz de las que hornean. No viajan a la web: allá la luz ya está pintada.
    `relleno` marca la que no sale de una lámpara del cuarto: ver `atenuar`."""
    d = bpy.data.lights.new(nombre, tipo)
    d.energy, d.color = energia, color
    for k, v in kw.items():
        setattr(d, k, v)
    o = bpy.data.objects.new(nombre, d)
    coleccion('Luces').objects.link(o)
    o.parent = padre
    o.location, o.rotation_euler = lugar, rot
    if relleno:
        o['ot_relleno'] = True
    return o


def atenuar(relleno=1.0, lamparas=1.0):
    """Multiplica el relleno —las luces `ot_relleno` y el mundo— y, aparte, las
    lámparas. Con poco relleno cada lámpara hace su charco sobre negro."""
    for o in bpy.data.objects:
        if o.type == 'LIGHT':
            o.data.energy *= relleno if o.get('ot_relleno') else lamparas
    mundo = bpy.context.scene.world
    if mundo:
        mundo.node_tree.nodes['Background'].inputs['Strength'].default_value *= relleno


def cono_de_luz(nombre, padre, z0, z1, r0, r1, clave, centro=(0, 0), lados=24, esfuma=0.0):
    """
    El cono de luz que sale de una lámpara, de (`r0`, `z0`) en la boca a
    (`r1`, `z1`) donde se pierde. No se hornea ni hace sombra: lo dibuja el
    sitio, punteado. Su UV: u, el color en la paleta de brillos; v, de 0 en la
    boca a 1 en la punta, que es donde el punteado se espesa.

    Con `esfuma` (una fracción del largo), el último tramo vuelve v a 0: un cono
    cortado en el aire se apaga en vez de terminar en un borde.
    """
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    u = (list(BRILLOS).index(clave) * 4 + 2) / (len(BRILLOS) * 4)
    tramos = [(r0, z0, 0.0), (r1, z1, 1.0)]
    if esfuma > 0:
        t = 1 - esfuma
        tramos = [(r0, z0, 0.0), (r0 + (r1 - r0) * t, z0 + (z1 - z0) * t, t), (r1, z1, 0.0)]
    anillos = [[bm.verts.new((centro[0] + r * math.cos(2 * math.pi * k / lados), centro[1] + r * math.sin(2 * math.pi * k / lados), z))
                for k in range(lados)] for r, z, _ in tramos]
    for a in range(len(tramos) - 1):
        for i in range(lados):
            j = (i + 1) % lados
            cara = bm.faces.new((anillos[a][i], anillos[a][j], anillos[a + 1][j], anillos[a + 1][i]))
            for lazo, v in zip(cara.loops, (tramos[a][2], tramos[a][2], tramos[a + 1][2], tramos[a + 1][2])):
                lazo[uv].uv = (u, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(nombre, me)
    coleccion('Cuarto').objects.link(o)
    me.materials.append(bpy.data.materials['cono'])
    o.parent = padre
    o['ot_sin_choque'] = True
    o.hide_render = True
    o.visible_shadow = False
    return o


def apuntar(desde, hacia):
    """El giro que hace que una luz o una cámara en `desde` mire a `hacia`."""
    return (Vector(hacia) - Vector(desde)).to_track_quat('-Z', 'Y').to_euler()
