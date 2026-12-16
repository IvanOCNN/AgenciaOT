"""
El piloto de "objeto con textura propia": arma la espresso suelta, la despliega
y le pinta UNA textura de color donde va todo —el color de cada material, la
oclusión, el desgaste de los cantos, la mugre de los rincones, el brillo del
metal como degradé y los calcos—. Sin mapa de normales ni de rugosidad.

    blender --background --factory-startup --python scripts/propios/cafe/hornear_objeto.py -- [--lado 1024]
        [--pasos calcos,armar,hornear,pintar,exportar] [--muestras 96]

No hornea la textura de una: hornea siete **pases** crudos (color con calcos,
dos de ajustes por material, el color del desgaste, sombra, normal y lugar) y
los combina con numpy. Así, retocar cuánta mugre o cuánto desgaste lleva es
`--pasos pintar,exportar`: segundos, sin volver a hornear.

Deja en `blender/salida/propios/cafe/objeto/`:
    espresso-ot.blend          la malla desplegada, para repintar sin rearmar
    pases-<lado>.npz           los pases crudos
    espresso-ot-<lado>.png     la textura
    espresso-ot-<lado>-crudo.glb   para `empacar-objeto.mjs`
    espresso-ot.json           triángulos, caja, densidad de téxeles, el plano del tablero

El metal va a cero (un metálico se hornea negro): acá ni siquiera hay BSDF,
cada pase sale por emisión.
"""

import argparse
import json
import math
import os
import sys
import time

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from bpy_extras import bmesh_utils  # pyright: ignore[reportMissingImports]
from mathutils import Vector  # pyright: ignore[reportMissingImports]

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(AQUI)))
for carpeta in (os.path.join(RAIZ, 'scripts'), AQUI):
    if carpeta not in sys.path:
        sys.path.insert(0, carpeta)

import cafe_comun as C  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'propios', 'cafe', 'objeto')
NOMBRE = 'espresso_ot'

#: Por material: cuánto brilla como metal, cuánto se le ve el cepillado, cuánto se
#: gasta en los cantos, cuánta mugre junta, y de qué color queda donde se gastó.
AJUSTES = {
    'acero': (0.55, 1.0, 0.6, 1.0, (0.70, 0.71, 0.72)),
    'cromo': (1.0, 0.0, 0.3, 0.8, (0.92, 0.92, 0.92)),
    'esmalte': (0.22, 0.0, 0.85, 1.0, (0.40, 0.38, 0.35)),
    'grafito': (0.30, 0.0, 1.0, 0.7, (0.30, 0.30, 0.31)),
    'negro': (0.35, 0.0, 0.7, 0.6, (0.17, 0.17, 0.18)),
    'nogal': (0.20, 0.0, 0.6, 0.8, (0.36, 0.22, 0.12)),
    'laton': (0.85, 0.3, 0.5, 1.0, (0.82, 0.68, 0.38)),
    'esfera': (0.0, 0.0, 0.0, 0.25, (0.88, 0.86, 0.80)),
    'loza': (0.30, 0.0, 0.3, 0.5, (0.62, 0.60, 0.57)),
}
#: Para guardar el lugar de cada téxel en 0..1.
CORRE, ESCALA = (0.6, 0.4, 0.1), 1.2


# ---------------------------------------------------------------------------
# El despliegue


def desplegar(o, lado, margen):
    """
    UV propio y sin solapar. `smart_project` corta por ángulo; después cada isla
    se lleva a la misma escala de mundo por su `peso` y se empacan con margen fijo.
    """
    me = o.data
    me.uv_layers.active = me.uv_layers['UVMap']
    me.uv_layers['UVMap'].active_render = True
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, scale_to_bounds=False)

    def medir(bm, uv, peso):
        datos = []
        for isla in bmesh_utils.bmesh_linked_uv_islands(bm, uv):
            a3 = sum(f.calc_area() for f in isla)
            auv = 0.0
            for f in isla:
                p = [l[uv].uv for l in f.loops]
                auv += abs(sum(p[i].x * p[(i + 1) % len(p)].y - p[(i + 1) % len(p)].x * p[i].y for i in range(len(p)))) / 2
            datos.append((isla, a3, auv, max(f[peso] for f in isla)))
        return datos

    bm = bmesh.from_edit_mesh(me)
    uv, peso = bm.loops.layers.uv['UVMap'], bm.faces.layers.float['peso']
    for isla, a3, auv, k in medir(bm, uv, peso):
        if auv < 1e-12 or a3 < 1e-12:
            continue
        factor = k * math.sqrt(a3 / auv)
        lazos = [l for f in isla for l in f.loops]
        centro = sum((l[uv].uv for l in lazos), Vector((0, 0))) / len(lazos)
        for l in lazos:
            l[uv].uv = centro + (l[uv].uv - centro) * factor
    bmesh.update_edit_mesh(me)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margen / lado)

    bm = bmesh.from_edit_mesh(me)
    uv, peso = bm.loops.layers.uv['UVMap'], bm.faces.layers.float['peso']
    islas = medir(bm, uv, peso)
    densidad = float(np.median([math.sqrt(auv / a3) * lado / k for _, a3, auv, k in islas if a3 > 1e-12 and auv > 1e-12]))
    ocupado = sum(auv for _, _, auv, _ in islas)
    bpy.ops.object.mode_set(mode='OBJECT')
    print(f'[objeto] {len(islas)} islas, {ocupado * 100:.0f}% del cuadro, {densidad:.0f} px por metro a peso 1 en {lado}²', flush=True)
    return {'islas': len(islas), 'ocupado': round(ocupado, 3), 'px_por_metro': round(densidad, 1)}


# ---------------------------------------------------------------------------
# Los pases


def _clave(m):
    return m.name.split('_', 1)[1].split('.')[0]


def _color_de(m):
    if m.get('ot_luz'):
        return tuple(C.T.BRILLOS[_clave(m)])
    return C.COLORES[_clave(m)][0]


def _ajustes(m):
    return (0.0, 0.0, 0.0, 0.0, (0, 0, 0)) if m.get('ot_luz') else AJUSTES[_clave(m)]


def _geometria(t):
    return t.nodes.new('ShaderNodeNewGeometry')


def _lineal(t, vector, por, mas):
    n = t.nodes.new('ShaderNodeVectorMath')
    n.operation = 'MULTIPLY_ADD'
    t.links.new(vector, n.inputs[0])
    n.inputs[1].default_value, n.inputs[2].default_value = por, mas
    return n.outputs['Vector']


def pase_color(t, m, calcos):
    """El color liso del material con su calco encima."""
    mapa, imagen, mezcla = (t.nodes.new(k) for k in ('ShaderNodeUVMap', 'ShaderNodeTexImage', 'ShaderNodeMix'))
    mapa.uv_map = 'calco'
    imagen.image, imagen.extension, imagen.interpolation = calcos, 'CLIP', 'Linear'
    t.links.new(mapa.outputs['UV'], imagen.inputs['Vector'])
    mezcla.data_type = 'RGBA'
    t.links.new(imagen.outputs['Alpha'], mezcla.inputs[0])
    mezcla.inputs[6].default_value = (*_color_de(m), 1)
    t.links.new(imagen.outputs['Color'], mezcla.inputs[7])
    return mezcla.outputs[2]


def pase_sombra(t, m, _):
    """Rojo: oclusión amplia. Verde: la de los rincones. Azul: cuánto dobla el canto."""
    lejos, cerca, bisel, junta, punto, resta = (t.nodes.new(k) for k in (
        'ShaderNodeAmbientOcclusion', 'ShaderNodeAmbientOcclusion', 'ShaderNodeBevel', 'ShaderNodeCombineColor', 'ShaderNodeVectorMath',
        'ShaderNodeMath'))
    lejos.samples, cerca.samples, bisel.samples = 16, 16, 8
    lejos.inputs['Distance'].default_value, cerca.inputs['Distance'].default_value = 0.30, 0.04
    bisel.inputs['Radius'].default_value = 0.006
    punto.operation, resta.operation = 'DOT_PRODUCT', 'SUBTRACT'
    t.links.new(bisel.outputs['Normal'], punto.inputs[0])
    t.links.new(_geometria(t).outputs['Normal'], punto.inputs[1])
    resta.inputs[0].default_value = 1.0
    t.links.new(punto.outputs['Value'], resta.inputs[1])
    for entrada, salida in (('Red', lejos.outputs['AO']), ('Green', cerca.outputs['AO']), ('Blue', resta.outputs['Value'])):
        t.links.new(salida, junta.inputs[entrada])
    return junta.outputs['Color']


#: nombre: (qué emite, muestras). Lo que es un color liso por material pide pocas.
PASES = {
    'color': (pase_color, 24),
    'ajuste1': (lambda t, m, _: (*_ajustes(m)[:2], 1.0), 16),
    'ajuste2': (lambda t, m, _: (*_ajustes(m)[2:4], 1.0 if m.get('ot_luz') else 0.0), 16),
    'desgaste': (lambda t, m, _: _ajustes(m)[4], 16),
    'sombra': (pase_sombra, None),
    'normal': (lambda t, m, _: _lineal(t, _geometria(t).outputs['Normal'], (0.5,) * 3, (0.5,) * 3), 16),
    'lugar': (lambda t, m, _: _lineal(t, _geometria(t).outputs['Position'], (1 / ESCALA,) * 3, tuple(c / ESCALA for c in CORRE)), 16),
}


def hornear(o, lado, muestras, ruta_calcos):
    """Los siete pases, cada uno un (lado, lado, 3) lineal, con la fila 0 abajo."""
    esc = bpy.context.scene
    esc.render.engine, esc.cycles.device = 'CYCLES', 'CPU'
    esc.cycles.use_denoising, esc.cycles.use_adaptive_sampling = False, False
    esc.render.bake.use_clear, esc.render.bake.margin, esc.render.bake.use_selected_to_active = True, 0, False
    # El piso: sin él, la máquina no se oscurece donde apoya.
    C.T.malla('piso_del_horno', [(-3, -3, -0.001), (3, -3, -0.001), (3, 3, -0.001), (-3, 3, -0.001)], [(0, 1, 2, 3)],
              C.T.mat('piso_del_horno', (0.5, 0.5, 0.5)), col=C.col(), liso=False)
    calcos = bpy.data.images.load(ruta_calcos)
    calcos.alpha_mode = 'CHANNEL_PACKED'
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

    pases = {}
    for nombre, (emite, n) in PASES.items():
        destino = bpy.data.images.new(f'pase_{nombre}', lado, lado, alpha=True, float_buffer=True)
        destino.colorspace_settings.name = 'Non-Color'
        for m in o.data.materials:
            t = m.node_tree
            t.nodes.clear()
            color = emite(t, m, calcos)
            emision, salida, blanco = (t.nodes.new(k) for k in ('ShaderNodeEmission', 'ShaderNodeOutputMaterial', 'ShaderNodeTexImage'))
            if isinstance(color, tuple):
                emision.inputs['Color'].default_value = (*color, 1)
            else:
                t.links.new(color, emision.inputs['Color'])
            t.links.new(emision.outputs[0], salida.inputs['Surface'])
            blanco.image = destino
            t.nodes.active = blanco
        esc.cycles.samples = n or muestras
        t0 = time.time()
        bpy.ops.object.bake(type='EMIT')
        px = np.empty(lado * lado * 4, np.float32)
        destino.pixels.foreach_get(px)
        pases[nombre] = px.reshape(lado, lado, 4)[..., :3].copy()
        bpy.data.images.remove(destino)
        print(f'[objeto] pase {nombre} en {time.time() - t0:.0f} s', flush=True)
    return pases


# ---------------------------------------------------------------------------
# La pintura


def ruido(p, escala, octavas=3, semilla=0):
    """Ruido de valor en 3D, entre 0 y 1. Sale del lugar de cada téxel, no de su UV: no se corta en las costuras."""
    tabla = np.random.default_rng(semilla).permutation(256)
    azar = np.random.default_rng(semilla + 1).random(256).astype(np.float32)
    total, amplitud, suma = np.zeros(p.shape[:-1], np.float32), 1.0, 0.0
    q = p * np.asarray(escala, np.float32)
    for _ in range(octavas):
        i = np.floor(q).astype(np.int64)
        f = (q - i).astype(np.float32)
        f = f * f * (3 - 2 * f)
        capa = np.zeros_like(total)
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    h = tabla[(tabla[(tabla[(i[..., 0] + dx) & 255] + i[..., 1] + dy) & 255] + i[..., 2] + dz) & 255]
                    w = ((f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2]))
                    capa += azar[h] * w
        total += capa * amplitud
        suma += amplitud
        amplitud *= 0.5
        q = q * 2.03 + 11.7
    return total / suma


def escalon(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mezclar(a, b, t):
    return a + (b - a) * (t[..., None] if a.ndim == 3 and np.ndim(t) == 2 else t)


def extender(img, cubre, pasos):
    """El margen: cada téxel vacío toma el color de sus vecinos pintados."""
    img, cubre = img.copy(), cubre.copy()
    for _ in range(pasos):
        suma, cuantos = np.zeros_like(img), np.zeros(cubre.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            vecino = np.roll(cubre, (dy, dx), (0, 1))
            suma += np.roll(img, (dy, dx), (0, 1)) * vecino[..., None]
            cuantos += vecino
        nuevos = ~cubre & (cuantos > 0)
        img[nuevos] = suma[nuevos] / cuantos[nuevos][:, None]
        cubre |= nuevos
    return img


def pintar(p):
    """De los pases a la textura: (lado, lado, 3) lineal y la máscara de lo pintado."""
    cubre = p['ajuste1'][..., 2] > 0.5
    color = p['color'].copy()
    brillo, cepillado = p['ajuste1'][..., 0], p['ajuste1'][..., 1]
    desgaste, mugre, luz = (p['ajuste2'][..., k] for k in range(3))
    ao, rincon, canto = (p['sombra'][..., k] for k in range(3))
    n = p['normal'] * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    q = p['lugar'] * ESCALA - np.asarray(CORRE, np.float32)

    manchas, nubes, fino, grano = ruido(q, 6, 4, 1), ruido(q, 2.2, 2, 2), ruido(q, 45, 3, 3), ruido(q, 170, 2, 4)
    de_costado = np.abs(n[..., 0]) > 0.7
    veta = np.where(de_costado, ruido(q, (330, 3, 330), 2, 5), ruido(q, (3, 330, 330), 2, 5))

    def hacia(v):
        v = np.asarray(v, np.float32)
        return n @ (v / np.linalg.norm(v))

    # La forma: una luz suave de arriba y de adelante, para que sin luces se lea el volumen.
    forma = 1 + 0.16 * hacia((-0.30, -0.55, 0.78))
    # El metal: lo que reflejaría, pintado. Una curva sobre la normal para lo redondo y un degradé para lo plano.
    reflejo = np.interp(hacia((-0.45, -0.60, 0.66)), [-1, -0.35, 0.05, 0.35, 0.55, 0.70, 0.86, 1.0],
                        [0.22, 0.38, 0.60, 0.80, 1.45, 0.70, 0.95, 1.20]).astype(np.float32)
    # En lo plano la normal no cambia: el reflejo lo hacen dos bandas en diagonal, una ancha y una fina.
    ancha = np.sin(2 * math.pi * (0.9 * q[..., 0] + 0.6 * q[..., 1] + 2.1 * q[..., 2]) / 0.33)
    angosta = np.sin(2 * math.pi * (q[..., 0] + 1.7 * q[..., 2] + 0.4 * q[..., 1]) / 0.045)
    reflejo *= 1 + 0.36 * (nubes - 0.5) + 0.20 * (q[..., 2] / 0.47 - 0.5) + 0.20 * ancha + 0.22 * brillo * brillo * angosta
    color *= mezclar(forma, reflejo, brillo)[..., None]
    color *= (1 + cepillado * 0.30 * (veta - 0.5))[..., None]
    color *= (1 + 0.20 * (manchas - 0.5) + 0.08 * (grano - 0.5))[..., None]
    # Las motas del acero: puntitos oscuros, como picaduras.
    color *= (1 - 0.25 * cepillado * escalon(0.70, 0.80, ruido(q, 420, 1, 6)))[..., None]

    # El polvo, en lo que mira para arriba.
    arriba = np.clip((n[..., 2] - 0.6) / 0.4, 0, 1)
    color = mezclar(color, np.asarray((0.42, 0.40, 0.36), np.float32), 0.14 * arriba * escalon(0.3, 0.7, fino) * np.minimum(mugre * 2, 1))

    # Lo que chorreó: rayas verticales en lo que está parado.
    parado = 1 - np.clip(np.abs(n[..., 2]) / 0.4, 0, 1)
    chorro = escalon(0.52, 0.78, ruido(q, (140, 140, 5), 2, 7)) * escalon(0.35, 0.65, manchas)
    color *= (1 - 0.17 * chorro * parado * np.minimum(mugre, 1))[..., None]

    # La mugre, en los rincones: donde la oclusión de cerca cae.
    hueco = np.clip((1 - rincon) * 2.4, 0, 1)
    sucio = escalon(0.12, 0.70, hueco + 0.5 * (fino - 0.5) + 0.3 * (manchas - 0.5)) * mugre
    color = mezclar(color, color * 0.25 + np.asarray((0.016, 0.012, 0.008), np.float32), 0.9 * sucio)

    # El desgaste, en los cantos que sobresalen: el bisel dice dónde dobla y la oclusión de cerca, que no es un rincón.
    gastado = escalon(0.03, 0.15, canto) * escalon(0.80, 0.97, rincon) * (0.45 + 0.55 * escalon(0.38, 0.62, fino))
    color = mezclar(color, p['desgaste'] * (0.9 + 0.2 * grano)[..., None], np.clip(gastado * desgaste, 0, 1))

    color *= (0.16 + 0.84 * np.power(np.clip(ao, 0, 1), 1.6))[..., None]
    color = mezclar(color, p['color'], luz)
    return np.clip(color, 0, 1), cubre


def a_srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)


def guardar(ruta, lineal):
    alto, ancho = lineal.shape[:2]
    px = np.ones((alto, ancho, 4), np.float32)
    px[..., :3] = a_srgb(lineal)
    img = bpy.data.images.new('textura', ancho, alto, alpha=False)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw, img.file_format = ruta, 'PNG'
    img.save()
    bpy.data.images.remove(img)


def a_la_mitad(lineal, cubre):
    """La textura a la mitad de lado, promediando sólo lo pintado."""
    alto, ancho = cubre.shape
    c = cubre.reshape(alto // 2, 2, ancho // 2, 2).astype(np.float32)
    x = (lineal.reshape(alto // 2, 2, ancho // 2, 2, 3) * c[..., None]).sum(axis=(1, 3))
    cuantos = c.sum(axis=(1, 3))
    return x / np.maximum(cuantos, 1)[..., None], cuantos > 0


# ---------------------------------------------------------------------------
# La salida


def exportar(o, ruta_png, ruta_glb):
    """La malla con un solo material —la textura como color, sin metal— a un `.glb` crudo."""
    copia = o.copy()
    copia.data = o.data.copy()
    C.col().objects.link(copia)
    me = copia.data
    me.uv_layers.remove(me.uv_layers['calco'])
    if me.attributes.get('peso'):
        me.attributes.remove(me.attributes['peso'])
    m = bpy.data.materials.new('espresso_ot')
    b = m.node_tree.nodes['Principled BSDF']
    imagen = m.node_tree.nodes.new('ShaderNodeTexImage')
    imagen.image = bpy.data.images.load(ruta_png)
    m.node_tree.links.new(imagen.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value, b.inputs['Roughness'].default_value = 0.0, 0.55
    me.materials.clear()
    me.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT')
    copia.select_set(True)
    bpy.context.view_layer.objects.active = copia
    bpy.ops.export_scene.gltf(filepath=ruta_glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
                              export_image_format='AUTO', export_attributes=False, export_extras=False, export_cameras=False,
                              export_lights=False, export_animations=False)
    bpy.data.objects.remove(copia)
    bpy.data.meshes.remove(me)
    print(f'[objeto] {os.path.basename(ruta_glb)}: {os.path.getsize(ruta_glb) / 1024:.0f} KB', flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lado', type=int, default=1024)
    ap.add_argument('--muestras', type=int, default=96)
    ap.add_argument('--margen', type=float, default=3.0, help='píxeles entre islas, al lado pedido')
    ap.add_argument('--pasos', default='calcos,armar,hornear,pintar,exportar')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    pasos = args.pasos.split(',')
    os.makedirs(SALIDA, exist_ok=True)
    lado = args.lado
    ruta_calcos, ruta_blend = os.path.join(SALIDA, 'calcos.png'), os.path.join(SALIDA, 'espresso-ot.blend')
    ruta_pases, ruta_json = os.path.join(SALIDA, f'pases-{lado}.npz'), os.path.join(SALIDA, 'espresso-ot.json')

    import calcos as K
    import espresso_objeto as O

    if 'calcos' in pasos:
        K.dibujar(ruta_calcos, SALIDA)

    if 'armar' in pasos:
        for viejo in list(bpy.data.objects):
            bpy.data.objects.remove(viejo)
        o = O.construir(NOMBRE, K.uv)
        datos = {'triangulos': o['tris'], 'caja': list(o['caja']), 'tablero': [list(f) for f in o['tablero']], 'lado': lado}
        datos.update(desplegar(o, lado, args.margen))
        with open(ruta_json, 'w', encoding='utf-8') as f:
            json.dump(datos, f, indent=1)
        bpy.ops.wm.save_as_mainfile(filepath=ruta_blend, check_existing=False)
    else:
        bpy.ops.wm.open_mainfile(filepath=ruta_blend)
        o = bpy.data.objects[NOMBRE]

    if 'hornear' in pasos:
        np.savez_compressed(ruta_pases, **hornear(o, lado, args.muestras, ruta_calcos))

    if 'pintar' in pasos:
        pases = dict(np.load(ruta_pases))
        lineal, cubre = pintar(pases)
        guardar(os.path.join(SALIDA, f'espresso-ot-{lado}.png'), extender(lineal, cubre, 8))
        medio, cubre_medio = a_la_mitad(lineal, cubre)
        guardar(os.path.join(SALIDA, f'espresso-ot-{lado // 2}.png'), extender(medio, cubre_medio, 4))
        print(f'[objeto] textura pintada: {cubre.mean() * 100:.0f}% de los téxeles con dibujo', flush=True)

    if 'exportar' in pasos:
        for n in (lado, lado // 2):
            exportar(o, os.path.join(SALIDA, f'espresso-ot-{n}.png'), os.path.join(SALIDA, f'espresso-ot-{n}-crudo.glb'))


if __name__ == '__main__':
    main()
