"""
La vista previa de las piezas propias del café: cada una sola y, en el estudio,
al lado de la de terceros que reemplaza.

    blender --background --factory-startup --python scripts/propios/cafe/vista_previa.py
    blender --background --factory-startup --python scripts/propios/cafe/vista_previa.py -- --piezas taza,mate --pasos sola

Deja en `blender/salida/propios/cafe/`, por pieza:

- `<pieza>-sola.png`: la propia en tres vistas.
- `<pieza>-actual.png`: la de terceros en las mismas tres vistas.
- `<pieza>-<toma>.png`: en el estudio, la actual a la izquierda y la propia a
  la derecha, desde el mismo punto.

Y `medidas.txt` —caja y triángulos de cada una contra la actual—, `hoja.html`
con todo junto y `hoja-<pieza>.png`, lo mismo en una imagen por pieza.

Las de terceros no cambian: con `--sin-actuales` su toma en el estudio sale de
la comparación anterior y sólo se renderiza la propia.

**El estudio no se toca.** Se abre el `cuarto.blend` del checkout principal y
nunca se guarda: las propias se ponen en memoria, en la caja de las actuales.

**Las tomas del estudio van sin brillo, como el sitio.** Allá la luz está
horneada y es toda difusa (`hornear-cuarto.py`): un cromo es un gris. Verlas
acá con reflejos sería juzgar algo que no llega. Las tres vistas de la pieza
sola sí llevan brillo: son para mirar el modelado.
"""

import argparse
import base64
import importlib
import json
import math
import os
import sys
import time

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(AQUI)))
for carpeta in (os.path.join(RAIZ, 'scripts'), AQUI):
    if carpeta not in sys.path:
        sys.path.insert(0, carpeta)

import taller as T  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'propios', 'cafe')
ANCHO, ALTO = 1280, 720
LADO = 800  # cada una de las tres vistas

rad = math.radians

#: Cada pieza: su módulo, el `.glb` que reemplaza, sus copias en el estudio
#: (`ot_pieza`, giro de `poner()`), el tope de triángulos, las tres vistas de la
#: pieza sola (giro de la bandeja, altura de la cámara, en grados) y las tomas en
#: el estudio (copia de referencia, desde y hacia respecto del centro de su base,
#: campo en grados, con o sin gente).
PIEZAS = {
    'espresso': {
        'titulo': 'Máquina de espresso',
        'modulo': 'espresso', 'archivo': 'cafetera-sanremo.glb', 'tope': 6000,
        'puestas': [('sanremo', 0.0)],
        'vistas': [(-32, 14), (148, 16), (-18, 48)],
        'tomas': [
            ('cerca', 'sanremo', (0.80, -1.50, 0.62), (0.0, 0.0, 0.25), 31, False),
            ('sitio', 'sanremo', None, (0.0, 0.0, 0.22), 11.5, True),
        ],
    },
    'filtro': {
        'titulo': 'Cafetera de filtro',
        'modulo': 'filtro', 'archivo': 'cafetera.glb', 'tope': 2500,
        'puestas': [('cafetera', math.pi / 2)],
        'vistas': [(-32, 14), (150, 16), (-18, 48)],
        'tomas': [('cerca', 'cafetera', (1.30, -0.80, 0.58), (0.0, 0.0, 0.2), 27, True)],
    },
    'taza': {
        'titulo': 'Taza',
        'modulo': 'taza', 'archivo': 'taza.glb', 'tope': 900,
        'puestas': [('taza_barra', 0.6), ('taza_barra_2', 2.1), ('taza_1', 0.0), ('taza_3', math.pi)],
        'vistas': [(-35, 22), (140, 12), (-20, 58)],
        'tomas': [('mesa', 'taza_3', (0.30, -0.62, 0.36), (0.12, 0.03, 0.03), 30, True)],
    },
    'mate': {
        'titulo': 'Mate con termo',
        'modulo': 'mate', 'archivo': 'mate.glb', 'tope': 2000,
        'puestas': [('mate_isla', 0.5), ('mate_living', rad(-20)), ('mate_2', rad(30)), ('mate_4', math.pi + rad(30))],
        'vistas': [(-32, 16), (150, 14), (-18, 52)],
        'tomas': [
            ('living', 'mate_living', (-0.22, -0.95, 0.50), (0.0, 0.0, 0.17), 30, True),
            ('isla', 'mate_isla', (0.55, -0.85, 0.42), (-0.04, 0.05, 0.16), 30, True),
        ],
    },
    'reloj': {
        'titulo': 'Reloj de pared',
        'modulo': 'reloj', 'archivo': 'reloj.glb', 'tope': 800,
        'puestas': [('reloj', math.pi)],
        'vistas': [(0, 0), (-48, 8), (-86, 0)],
        'tomas': [('pared', 'reloj', (0.45, 1.05, -0.12), (0.0, 0.0, 0.15), 27, True)],
    },
}
#: Desde dónde mira el sitio en la vista «equipo» (`VISTAS` en `armar-cuarto.py`).
VISTA_EQUIPO = (-0.2, -2.7, 1.75)
#: Cuánto puede diferir la caja de la propia respecto de la actual, por eje.
TOLERANCIA = 0.01


# ---------------------------------------------------------------------------
# Dónde está el estudio


def carpeta_del_cuarto(pedida=''):
    """`blender/salida/` está fuera de git y no viaja a los worktrees: se busca la
    del checkout principal subiendo carpetas desde este repo."""
    if pedida:
        return os.path.dirname(pedida) if pedida.endswith('.blend') else pedida
    d = RAIZ
    while True:
        c = os.path.join(d, 'blender', 'salida', 'cuarto')
        if os.path.exists(os.path.join(c, 'cuarto.blend')):
            return c
        arriba = os.path.dirname(d)
        if arriba == d:
            raise SystemExit('No encuentro blender/salida/cuarto/cuarto.blend. Pasalo con `-- --cuarto <carpeta>`.')
        d = arriba


# ---------------------------------------------------------------------------
# Medir


def caja_de(objs):
    """La caja en el mundo y los triángulos, con los modificadores evaluados."""
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi, tris = np.full(3, np.inf), np.full(3, -np.inf), 0
    for o in objs:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        if len(me.vertices):
            co = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', co)
            m = np.array(ev.matrix_world)
            w = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
            lo, hi = np.minimum(lo, w.min(axis=0)), np.maximum(hi, w.max(axis=0))
            me.calc_loop_triangles()
            tris += len(me.loop_triangles)
        ev.to_mesh_clear()
    return lo, hi, tris


def raices(objs):
    return [o for o in objs if o.parent is None or o.parent not in objs]


# ---------------------------------------------------------------------------
# Imágenes: leer, pegar, rotular


def leer(ruta):
    img = bpy.data.images.load(ruta, check_existing=False)
    ancho, alto = img.size
    px = np.empty(ancho * alto * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(alto, ancho, 4)[::-1]  # la fila 0, arriba


def guardar(px, ruta, calidad=90):
    alto, ancho = px.shape[:2]
    img = bpy.data.images.new('hoja', ancho, alto, alpha=False)
    img.pixels.foreach_set(np.ascontiguousarray(px[::-1], np.float32).ravel())
    img.filepath_raw = ruta
    img.file_format = 'JPEG' if ruta.lower().endswith('.jpg') else 'PNG'
    try:
        img.save(quality=calidad)
    except TypeError:
        img.save()
    bpy.data.images.remove(img)


def rotulo(texto, ancho, alto=46, fondo=(0.075, 0.078, 0.085), tinta=(0.93, 0.92, 0.89)):
    """Una franja con un texto: las letras las dibuja Blender, que acá no hay otra cosa."""
    franja = np.ones((alto, ancho, 4), np.float32)
    franja[..., :3] = fondo
    escena = bpy.data.scenes.new('rotulo')
    hechos = []
    try:
        cu = bpy.data.curves.new('rotulo', 'FONT')
        cu.body, cu.size, cu.align_x, cu.align_y = texto, 1.0, 'LEFT', 'CENTER'
        letras = bpy.data.objects.new('rotulo', cu)
        escena.collection.objects.link(letras)
        letras.location = (0.7, 0.0, 0.0)
        cam = bpy.data.cameras.new('rotulo')
        cam.type, cam.ortho_scale = 'ORTHO', 2.1 * ancho / alto
        ojo = bpy.data.objects.new('rotulo_cam', cam)
        escena.collection.objects.link(ojo)
        ojo.location = (cam.ortho_scale / 2, 0.0, 5.0)
        escena.camera = ojo
        hechos = [letras, ojo]
        r = escena.render
        r.engine, r.film_transparent = 'BLENDER_WORKBENCH', True
        r.resolution_x, r.resolution_y, r.resolution_percentage = ancho, alto, 100
        r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
        s = escena.display.shading
        s.light, s.color_type, s.single_color = 'FLAT', 'SINGLE', (1, 1, 1)
        escena.view_settings.view_transform = 'Standard'
        r.filepath = os.path.join(SALIDA, '_rotulo.png')
        bpy.ops.render.render(write_still=True, scene=escena.name)
        a = leer(r.filepath)[..., 3:4]
        franja[..., :3] = np.array(fondo) * (1 - a) + np.array(tinta) * a
        os.remove(r.filepath)
    except Exception as e:  # noqa: BLE001
        print(f'[previa] AVISO: el rótulo «{texto}» quedó sin letras ({e})')
    for o in hechos:
        dato = o.data
        bpy.data.objects.remove(o)
        (bpy.data.curves if isinstance(dato, bpy.types.Curve) else bpy.data.cameras).remove(dato)
    bpy.data.scenes.remove(escena)
    return franja


def al_lado(imagenes, hueco=6):
    alto = max(i.shape[0] for i in imagenes)
    partes = []
    for k, i in enumerate(imagenes):
        if k:
            partes.append(np.zeros((alto, hueco, 4), np.float32) + (0.075, 0.078, 0.085, 1))
        partes.append(i)
    return np.concatenate(partes, axis=1)


def con_rotulos(imagenes, textos):
    """Las imágenes una al lado de la otra, cada una con su rótulo arriba."""
    return al_lado([np.concatenate([rotulo(t, i.shape[1]), i], axis=0) for i, t in zip(imagenes, textos)])


# ---------------------------------------------------------------------------
# Cycles


def cycles(muestras, dispositivo='CPU'):
    """Liviano y en el procesador por defecto: la placa es de 4 GB y hay otras
    sesiones de Blender usándola."""
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
    escena.cycles.device = 'CPU'
    if dispositivo != 'CPU':
        pref = bpy.context.preferences.addons['cycles'].preferences
        for tipo in ('CUDA', 'OPTIX'):
            try:
                pref.compute_device_type = tipo
            except TypeError:
                continue
            pref.get_devices()
            if any(d.type == tipo for d in pref.devices):
                for d in pref.devices:
                    d.use = d.type in (tipo, 'CPU')
                escena.cycles.device = 'GPU'
                break
    escena.cycles.samples = muestras
    escena.cycles.use_adaptive_sampling = True
    escena.cycles.adaptive_threshold = 0.02
    escena.cycles.use_denoising = True
    escena.cycles.max_bounces, escena.cycles.diffuse_bounces = 5, 3
    escena.cycles.sample_clamp_indirect = 3.0
    escena.render.use_persistent_data = True
    # Como el sitio: sin curva de película.
    escena.view_settings.view_transform = 'Standard'
    escena.view_settings.look = 'None'
    escena.render.image_settings.file_format = 'PNG'
    escena.render.image_settings.color_mode = 'RGB'
    escena.render.resolution_percentage = 100


def camara(nombre, lugar, mira, campo, col=None):
    d = bpy.data.cameras.new(nombre)
    d.sensor_fit, d.angle_y, d.clip_start = 'VERTICAL', rad(campo), 0.02
    o = bpy.data.objects.new(nombre, d)
    (col or bpy.context.scene.collection).objects.link(o)
    o.location, o.rotation_euler = lugar, T.apuntar(lugar, mira)
    return o


def foto(cam, ruta, ancho, alto):
    escena = bpy.context.scene
    escena.camera = cam
    escena.render.resolution_x, escena.render.resolution_y = ancho, alto
    escena.render.filepath = ruta
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f'[previa] {os.path.basename(ruta)} en {time.time() - t0:.0f} s', flush=True)
    return leer(ruta)


# ---------------------------------------------------------------------------
# La pieza sola: un sinfín gris, tres luces y una bandeja que gira


def estudio_de_fotos(radio):
    """Fondo sin esquina, luz principal arriba a la izquierda, relleno y contra.
    La cámara y las luces quedan quietas: lo que gira es la pieza."""
    piso = T.mat('previa_fondo', (0.27, 0.275, 0.285), 0.85)
    r = radio
    perfil = [(-9 * r, 0.0), (5.5 * r, 0.0)]
    perfil += [(5.5 * r + 2.5 * r * math.sin(a), 2.5 * r * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, 10)[1:]]
    perfil += [(8 * r, 11 * r)]
    vs, cs = [], []
    for k, (y, z) in enumerate(perfil):
        vs += [(-14 * r, y, z), (14 * r, y, z)]
        if k:
            cs.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    T.malla('previa_sinfin', vs, cs, piso, col=bpy.context.scene.collection, cerrada=False)
    mundo = bpy.data.worlds.new('previa')
    mundo.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.52, 0.56, 1)
    mundo.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.15
    bpy.context.scene.world = mundo
    k = r * r
    for nombre, lugar, energia, color, lado in (
        ('principal', (-3.2 * r, -3.4 * r, 4.6 * r), 185 * k, (1.0, 0.95, 0.88), 2.6 * r),
        ('relleno', (4.2 * r, -3.0 * r, 1.6 * r), 38 * k, (0.8, 0.88, 1.0), 3.5 * r),
        ('contra', (2.2 * r, 3.6 * r, 3.8 * r), 130 * k, (1.0, 0.97, 0.94), 2.0 * r),
    ):
        d = bpy.data.lights.new(f'previa_{nombre}', 'AREA')
        d.energy, d.color, d.size = energia, color, lado
        o = bpy.data.objects.new(f'previa_{nombre}', d)
        bpy.context.scene.collection.objects.link(o)
        o.location, o.rotation_euler = lugar, T.apuntar(lugar, (0, 0, 0.8 * r))


def tres_vistas(objs, vistas, ruta, muestras, dispositivo):
    """Las tres fotos de lo que haya en `objs`, pegadas en una tira."""
    lo, hi, _ = caja_de(objs)
    centro = (lo + hi) / 2
    radio = float(np.linalg.norm(hi - lo)) / 2
    estudio_de_fotos(radio)
    bandeja = bpy.data.objects.new('previa_bandeja', None)
    bpy.context.scene.collection.objects.link(bandeja)
    for o in raices(objs):
        o.parent = bandeja
    cycles(muestras, dispositivo)
    campo = 26
    dist = radio / math.sin(rad(campo) / 2) * 0.96
    fotos = []
    for k, (giro, altura) in enumerate(vistas):
        bandeja.rotation_euler = (0, 0, rad(giro))
        mira = (0.0, 0.0, float(centro[2]))
        lugar = (0.0, -dist * math.cos(rad(altura)), mira[2] + dist * math.sin(rad(altura)))
        cam = camara(f'previa_cam_{k}', lugar, mira, campo)
        fotos.append(foto(cam, os.path.join(SALIDA, f'_vista_{k}.png'), LADO, LADO))
        os.remove(os.path.join(SALIDA, f'_vista_{k}.png'))
    tira = al_lado(fotos)
    guardar(tira, ruta)
    return tira


def nueva_escena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    T.preparar_brillos()


def sola(clave, pieza, args, medidas):
    nueva_escena()
    modulo = importlib.import_module(pieza['modulo'])
    objs = modulo.construir(clave)
    lo, hi, tris = caja_de(objs)
    medidas.setdefault(clave, {})['propia'] = {
        'dims': [float(v) for v in hi - lo], 'lo': [float(v) for v in lo], 'hi': [float(v) for v in hi],
        'tris': tris, 'objetos': sum(1 for o in objs if o.type == 'MESH'),
    }
    print(f'[previa] {clave}: propia {tris} triángulos, caja {np.round(hi - lo, 4)}', flush=True)
    if not args.sin_fotos:
        tres_vistas(objs, pieza['vistas'], os.path.join(SALIDA, f'{clave}-sola.png'), args.muestras, args.dispositivo)


def importar_actual(archivo, carpeta):
    """El `.glb` de terceros como lo deja `poner()`: a su escala, centrado en x e y, apoyado en z 0."""
    with open(os.path.join(carpeta, 'objetos.json'), encoding='utf-8') as fh:
        m = json.load(fh).get(archivo, {'escala': 1, 'enderezar': 0})
    e = m['escala']
    s = (e[0], e[2], e[1]) if isinstance(e, list) else (e, e, e)
    previa = Matrix.Diagonal((*s, 1.0)) @ Matrix.Rotation(m['enderezar'], 4, 'Z')
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(carpeta, 'objetos', archivo))
    nuevos = [o for o in bpy.data.objects if o not in antes]
    for r in raices(nuevos):
        r.matrix_world = previa @ r.matrix_world
    bpy.context.view_layer.update()
    lo, hi, _ = caja_de(nuevos)
    medio = (lo + hi) / 2
    for r in raices(nuevos):
        r.matrix_world = Matrix.Translation((-medio[0], -medio[1], -lo[2])) @ r.matrix_world
    bpy.context.view_layer.update()
    return nuevos


def actual(clave, pieza, args, medidas, carpeta):
    nueva_escena()
    objs = importar_actual(pieza['archivo'], carpeta)
    lo, hi, tris = caja_de(objs)
    medidas.setdefault(clave, {})['actual'] = {'dims': [float(v) for v in hi - lo], 'tris': tris, 'archivo': pieza['archivo']}
    print(f'[previa] {clave}: actual {tris} triángulos, caja {np.round(hi - lo, 4)}', flush=True)
    if not args.sin_fotos:
        tres_vistas(objs, pieza['vistas'], os.path.join(SALIDA, f'{clave}-actual.png'), args.muestras, args.dispositivo)


# ---------------------------------------------------------------------------
# En el estudio


def sin_brillo():
    """Todo mate, como queda horneado: sin metal, sin reflejo, sin barniz."""
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        for nodo in m.node_tree.nodes:
            if nodo.type != 'BSDF_PRINCIPLED':
                continue
            for nombre in ('Metallic', 'Specular IOR Level', 'Coat Weight', 'Sheen Weight', 'Transmission Weight'):
                entrada = nodo.inputs.get(nombre)
                if entrada is None:
                    continue
                for enlace in list(entrada.links):
                    m.node_tree.links.remove(enlace)
                entrada.default_value = 0.0


def en_el_cuarto(nombre):
    return [o for o in bpy.data.objects if nombre in (o.get('ot_propia'), o.get('ot_pieza'))]


def base_de(objs):
    """El centro de la base, como lo pide `poner()`: el medio de la caja y su piso."""
    puntos = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in puntos) for i in range(3)])
    hi = Vector([max(p[i] for p in puntos) for i in range(3)])
    return Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))


def contexto(claves, args, carpeta):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(carpeta, 'cuarto.blend'))
    escena = bpy.context.scene
    cycles(args.muestras_cuarto, args.dispositivo)
    escena.view_settings.exposure = args.exposicion
    sin_brillo()
    gente = list(bpy.data.collections['Gente'].all_objects) if 'Gente' in bpy.data.collections else []

    tomas = []
    for clave in claves:
        for nombre, ref, desde, hacia, campo, con_gente in PIEZAS[clave]['tomas']:
            base = base_de(en_el_cuarto(ref))
            lugar = Vector(VISTA_EQUIPO) if desde is None else base + Vector(desde)
            cam = camara(f'previa_{clave}_{nombre}', lugar, base + Vector(hacia), campo)
            tomas.append((clave, nombre, cam, con_gente))

    def guardada(clave, nombre):
        """La mitad «actual» de una comparación ya hecha: las de terceros no cambian."""
        ruta = os.path.join(SALIDA, f'{clave}-{nombre}.png')
        if not (args.sin_actuales and os.path.exists(ruta)):
            return None
        px = leer(ruta)
        return px[-ALTO:, :ANCHO].copy() if px.shape[0] >= ALTO and px.shape[1] >= ANCHO else None

    def sacar(sufijo):
        fotos = {}
        for clave, nombre, cam, con_gente in tomas:
            vieja = guardada(clave, nombre) if sufijo == 'actual' else None
            if vieja is not None:
                fotos[(clave, nombre)] = vieja
                continue
            for o in gente:
                o.hide_render = not con_gente
            fotos[(clave, nombre)] = foto(cam, os.path.join(SALIDA, f'_{clave}-{nombre}-{sufijo}.png'), ANCHO, ALTO)
        return fotos

    antes = sacar('actual')
    if args.sin_propias:
        for (clave, nombre), px in antes.items():
            guardar(px, os.path.join(SALIDA, f'{clave}-{nombre}-actual.png'))
        return

    # Se esconden todas las de terceros y entran las cinco propias, cada copia en
    # la caja de la que reemplaza.
    col = bpy.data.collections.new('Propios')
    escena.collection.children.link(col)
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children['Propios']
    for clave, pieza in PIEZAS.items():
        modulo = importlib.import_module(pieza['modulo'])
        for ref, giro in pieza['puestas']:
            viejos = en_el_cuarto(ref)
            if not viejos:
                print(f'[previa] AVISO: en el estudio no está «{ref}»')
                continue
            base = base_de(viejos)
            for o in viejos:
                o.hide_render = True
            nuevos = modulo.construir(f'p_{ref}')
            lugar = Matrix.Translation(base) @ Matrix.Rotation(giro, 4, 'Z')
            for r in raices(nuevos):
                r.matrix_world = lugar @ r.matrix_world
    bpy.context.view_layer.update()
    sin_brillo()

    despues = sacar('propia')
    for clave, nombre, _, _ in tomas:
        par = con_rotulos([antes[(clave, nombre)], despues[(clave, nombre)]], ['ACTUAL (de terceros)', 'PROPIA'])
        guardar(par, os.path.join(SALIDA, f'{clave}-{nombre}.png'))
        for sufijo in ('actual', 'propia'):
            suelta = os.path.join(SALIDA, f'_{clave}-{nombre}-{sufijo}.png')
            if os.path.exists(suelta):
                os.remove(suelta)


# ---------------------------------------------------------------------------
# La hoja


def escribir_medidas(medidas):
    lineas = ['Las piezas propias del café contra las de terceros que reemplazan.', '',
              f'La caja va en cm (ancho × fondo × alto) y tiene que coincidir con la actual en ±{TOLERANCIA * 100:.0f} cm.', '']
    for clave, pieza in PIEZAS.items():
        m = medidas.get(clave, {})
        p, a = m.get('propia'), m.get('actual')
        lineas.append(f'{pieza["titulo"]} ({clave})')
        if a:
            lineas.append('  actual  ' + ' × '.join(f'{v * 100:6.1f}' for v in a['dims']) + f'   {a["tris"]:>6} triángulos   {a["archivo"]}')
        if p:
            lineas.append('  propia  ' + ' × '.join(f'{v * 100:6.1f}' for v in p['dims']) + f'   {p["tris"]:>6} triángulos   tope {pieza["tope"]}')
            avisos = []
            if p['tris'] > pieza['tope']:
                avisos.append('PASA EL TOPE DE TRIÁNGULOS')
            if a and any(abs(x - y) > TOLERANCIA + 1e-4 for x, y in zip(p['dims'], a['dims'])):
                avisos.append('LA CAJA NO COINCIDE')
            if abs(p['lo'][2]) > 0.001 or abs(p['lo'][0] + p['hi'][0]) > 0.004 or abs(p['lo'][1] + p['hi'][1]) > 0.004:
                avisos.append('NO ESTÁ CENTRADA O APOYADA EN Z 0')
            lineas.append('          ' + ('; '.join(avisos) if avisos else 'encaja'))
        lineas.append('')
    texto = '\n'.join(lineas)
    with open(os.path.join(SALIDA, 'medidas.txt'), 'w', encoding='utf-8') as fh:
        fh.write(texto)
    print('\n' + texto)


def hoja(medidas):
    """Todo en una página que se abre sola: las imágenes van adentro."""
    def img(nombre, ancho_max=2200):
        ruta = os.path.join(SALIDA, nombre)
        if not os.path.exists(ruta):
            return ''
        px = leer(ruta)
        paso = max(1, int(math.ceil(px.shape[1] / ancho_max)))
        if paso > 1:
            alto, ancho = px.shape[0] // paso * paso, px.shape[1] // paso * paso
            px = px[:alto, :ancho].reshape(alto // paso, paso, ancho // paso, paso, 4).mean(axis=(1, 3))
        jpg = os.path.join(SALIDA, '_hoja.jpg')
        guardar(px, jpg, 88)
        with open(jpg, 'rb') as fh:
            datos = base64.b64encode(fh.read()).decode('ascii')
        os.remove(jpg)
        return f'<img src="data:image/jpeg;base64,{datos}" alt="{nombre}">'

    cm = lambda d: ' × '.join(f'{v * 100:.1f}'.replace('.', ',') for v in d)  # noqa: E731
    miles = lambda n: f'{n:,}'.replace(',', '.')  # noqa: E731
    partes = []
    for clave, pieza in PIEZAS.items():
        m = medidas.get(clave, {})
        p, a = m.get('propia'), m.get('actual')
        filas = ''
        if a:
            filas += f'<tr><td>actual</td><td>{cm(a["dims"])} cm</td><td>{miles(a["tris"])}</td></tr>'
        if p:
            filas += f'<tr><td>propia</td><td>{cm(p["dims"])} cm</td><td>{miles(p["tris"])} <small>(tope {miles(pieza["tope"])})</small></td></tr>'
        tomas = ''.join(f'<figure>{img(f"{clave}-{n}.png")}<figcaption>En el estudio, toma «{n}»: la actual a la izquierda, la propia a la derecha.</figcaption></figure>'
                        for n, *_ in pieza['tomas'] if os.path.exists(os.path.join(SALIDA, f'{clave}-{n}.png')))
        solas = ''
        if os.path.exists(os.path.join(SALIDA, f'{clave}-sola.png')):
            solas += f'<figure>{img(f"{clave}-sola.png")}<figcaption>La propia, sola.</figcaption></figure>'
        if os.path.exists(os.path.join(SALIDA, f'{clave}-actual.png')):
            solas += f'<figure>{img(f"{clave}-actual.png")}<figcaption>La actual, sola, desde los mismos tres puntos.</figcaption></figure>'
        partes.append(f'<section><h2>{pieza["titulo"]}</h2><table><tr><th></th><th>caja (ancho × fondo × alto)</th><th>triángulos</th></tr>{filas}</table>{tomas}{solas}</section>')
    html = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Piezas propias del café</title>
<style>
:root {{ --fondo: #14151a; --papel: #1c1d24; --tinta: #ecebe6; --suave: #a3a39b; --raya: #33353f; --acento: #e0a35a; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; background: var(--fondo); color: var(--tinta); font: 16px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; }}
main {{ max-width: 1180px; margin: 0 auto; padding: 32px 16px 64px; }}
h1 {{ font-size: 28px; margin: 0 0 6px; letter-spacing: -0.01em; }}
h2 {{ font-size: 21px; margin: 0 0 12px; color: var(--acento); }}
p {{ color: var(--suave); margin: 0 0 28px; max-width: 70ch; }}
section {{ background: var(--papel); border: 1px solid var(--raya); border-radius: 10px; padding: 20px; margin: 0 0 24px; }}
table {{ border-collapse: collapse; margin: 0 0 16px; font-variant-numeric: tabular-nums; }}
th, td {{ text-align: left; padding: 4px 18px 4px 0; border-bottom: 1px solid var(--raya); }}
th {{ color: var(--suave); font-weight: 500; font-size: 13px; }}
small {{ color: var(--suave); }}
figure {{ margin: 0 0 16px; }}
img {{ display: block; width: 100%; height: auto; border-radius: 6px; }}
figcaption {{ color: var(--suave); font-size: 13px; padding-top: 6px; }}
</style></head><body><main>
<h1>Piezas propias del café</h1>
<p>Las cinco piezas modeladas en Blender para reemplazar a las de terceros. Las tomas en el estudio van sin brillo, como queda horneado en el sitio; las tres vistas de cada pieza sola sí lo llevan, para mirar el modelado.</p>
{''.join(partes)}
</main></body></html>"""
    with open(os.path.join(SALIDA, 'hoja.html'), 'w', encoding='utf-8') as fh:
        fh.write(html)
    print(f'[previa] hoja.html: {len(html) / 1e6:.1f} MB')


def hojas_en_imagen(medidas, claves):
    """Lo mismo que la página, en una imagen por pieza: para mirar sin abrir nada."""
    fondo = np.array((0.075, 0.078, 0.085, 1.0), np.float32)

    def mitad(px):
        alto, ancho = px.shape[0] // 2 * 2, px.shape[1] // 2 * 2
        return px[:alto, :ancho].reshape(alto // 2, 2, ancho // 2, 2, 4).mean(axis=(1, 3))

    cm = lambda d: ' × '.join(f'{v * 100:.1f}'.replace('.', ',') for v in d)  # noqa: E731
    miles = lambda n: f'{n:,}'.replace(',', '.')  # noqa: E731
    for clave in claves:
        pieza, m = PIEZAS[clave], medidas.get(clave, {})
        p, a = m.get('propia'), m.get('actual')
        filas = []
        for nombre, *_ in pieza['tomas']:
            ruta = os.path.join(SALIDA, f'{clave}-{nombre}.png')
            if os.path.exists(ruta):
                filas.append(mitad(leer(ruta)))
        for sufijo, texto in (('sola', 'PROPIA, sola'), ('actual', 'ACTUAL, sola, desde los mismos tres puntos')):
            ruta = os.path.join(SALIDA, f'{clave}-{sufijo}.png')
            if os.path.exists(ruta):
                filas.append((texto, mitad(leer(ruta))))
        if not filas:
            continue
        ancho = max((f[1] if isinstance(f, tuple) else f).shape[1] for f in filas)
        titulo = pieza['titulo'].upper()
        if p:
            titulo += f'  ·  propia: {miles(p["tris"])} triángulos (tope {miles(pieza["tope"])}), {cm(p["dims"])} cm'
        if a:
            titulo += f'  ·  actual: {miles(a["tris"])}, {cm(a["dims"])} cm'
        partes = [rotulo(titulo, ancho, alto=40, tinta=(0.88, 0.64, 0.35))]
        for f in filas:
            if isinstance(f, tuple):
                partes.append(rotulo(f[0], ancho, alto=24))
                f = f[1]
            if f.shape[1] < ancho:
                f = np.concatenate([f, np.zeros((f.shape[0], ancho - f.shape[1], 4), np.float32) + fondo], axis=1)
            partes.append(f)
        guardar(np.concatenate(partes, axis=0), os.path.join(SALIDA, f'hoja-{clave}.png'))
        print(f'[previa] hoja-{clave}.png', flush=True)


# ---------------------------------------------------------------------------


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--piezas', default=','.join(PIEZAS))
    p.add_argument('--pasos', default='sola,actual,contexto,hoja')
    p.add_argument('--muestras', type=int, default=64, help='de las tres vistas de la pieza sola')
    p.add_argument('--muestras-cuarto', type=int, default=96, help='de las tomas en el estudio')
    p.add_argument('--exposicion', type=float, default=0.0, help='diafragmas de más en las tomas del estudio')
    p.add_argument('--dispositivo', default='CPU', help='CPU o GPU')
    p.add_argument('--cuarto', default='', help='la carpeta de cuarto.blend, si no es la del checkout principal')
    p.add_argument('--sin-fotos', action='store_true', help='sólo mide')
    p.add_argument('--sin-propias', action='store_true', help='en el estudio, sólo las actuales')
    p.add_argument('--sin-actuales', action='store_true', help='en el estudio, la actual sale de la comparación anterior')
    args = p.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    claves = [c for c in args.piezas.split(',') if c]
    pasos = args.pasos.split(',')
    os.makedirs(SALIDA, exist_ok=True)
    carpeta = carpeta_del_cuarto(args.cuarto)

    ruta_medidas = os.path.join(SALIDA, 'medidas.json')
    medidas = {}
    if os.path.exists(ruta_medidas):
        with open(ruta_medidas, encoding='utf-8') as fh:
            medidas = json.load(fh)
    for clave in claves:
        if 'sola' in pasos:
            sola(clave, PIEZAS[clave], args, medidas)
        if 'actual' in pasos:
            actual(clave, PIEZAS[clave], args, medidas, carpeta)
    with open(ruta_medidas, 'w', encoding='utf-8') as fh:
        json.dump(medidas, fh, indent=1)
    if 'contexto' in pasos:
        contexto(claves, args, carpeta)
    escribir_medidas(medidas)
    if 'hoja' in pasos:
        nueva_escena()
        hoja(medidas)
        hojas_en_imagen(medidas, list(PIEZAS))


if __name__ == '__main__':
    main()
