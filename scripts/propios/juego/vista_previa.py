"""
Vista previa de las piezas propias del rincón de juego, solas y en el cuarto.

    blender --background --factory-startup --python scripts/propios/juego/vista_previa.py -- [pool] [silla] [setup] [opciones]

Sin nombrar ninguna, van las tres. Opciones:

    --sola          sólo la pieza suelta, en tres vistas
    --contexto      sólo la comparación adentro del cuarto
    --muestras 48   las de Cycles
    --cuarto RUTA   el cuarto.blend ya armado (si no, el de este checkout o el del principal)
    --sin-traspaso  no prueba a la gente contra la pieza
    --poses RUTA    la carpeta con el .glb de cada personaje, de donde salen las poses
                    (si no, `personajes/` al lado del cuarto; `personajes/referencia`
                    trae las mismas sin el ajuste de cada cuerpo)
    --reusar-actual no repite las tomas de la pieza de hoy si ya están
    --sin-fotos     no repite ninguna toma que ya esté: sólo mide, prueba y arma la hoja
    --look negro    otro look de la pieza, si su `construir` lo acepta; sale como <pieza>-negro-…
    --cpu           sin la placa: para cuando otro Blender la tiene ocupada

Deja en `blender/salida/propios/juego/`, por cada pieza:

    <pieza>-sola-1.png … -3.png    la pieza sola
    <pieza>-actual-N.png           la toma N del cuarto, con la pieza de hoy
    <pieza>-propia-N.png           la misma toma, con la propia en su lugar
    <pieza>-hoja.png               todo junto y rotulado
    <pieza>.txt                    triángulos, caja y traspasos

**El cuarto se abre y no se guarda nunca.** La pieza de hoy se esconde, la propia
se arma en su misma caja y la toma se repite desde el mismo punto.

Cada módulo dice cómo se lo mira en `PREVIA`; ver `mesa_pool.py`.
"""

import contextlib
import importlib
import importlib.util
import math
import os
import sys
import time

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(AQUI)))
sys.path.insert(0, os.path.join(RAIZ, 'scripts'))

from propios.juego import comun  # noqa: E402

T = comun.T
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'propios', 'juego')
PIEZAS = {'pool': 'mesa_pool', 'silla': 'silla_gamer', 'setup': 'setup_gamer'}
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ANCHO, ALTO = 1280, 720
#: Lo que `main` le suma a `construir` y al nombre de los archivos cuando se pide un look.
EXTRA, SUFIJO = {}, ''


def opcion(nombre, defecto=None):
    return ARGS[ARGS.index(nombre) + 1] if nombre in ARGS else defecto


def ruta_cuarto():
    """El cuarto armado. `blender/` está fuera de git: en un worktree no viaja, y
    se toma el del checkout principal, que es de donde cuelga el worktree."""
    dada = opcion('--cuarto')
    if dada:
        return dada
    propia = os.path.join(RAIZ, 'blender', 'salida', 'cuarto', 'cuarto.blend')
    git = os.path.join(RAIZ, '.git')
    if not os.path.exists(propia) and os.path.isfile(git):
        with open(git, encoding='utf-8') as fh:
            gitdir = fh.read().split('gitdir:')[-1].strip()
        principal = gitdir.replace('\\', '/').split('/.git/')[0]
        return os.path.join(principal, 'blender', 'salida', 'cuarto', 'cuarto.blend')
    return propia


def carpeta_poses():
    return opcion('--poses') or os.path.join(os.path.dirname(ruta_cuarto()), 'personajes')


def sello_poses():
    """Qué poses se probaron: la carpeta y de cuándo son. Se regeneran sin que el cuarto cambie."""
    carpeta = os.path.normpath(carpeta_poses())
    glbs = [os.path.join(carpeta, n) for n in os.listdir(carpeta) if n.endswith('.glb')] if os.path.isdir(carpeta) else []
    if not glbs:
        return f'{carpeta} (no están)'
    return f'{carpeta} (del {time.strftime("%Y-%m-%d %H:%M", time.localtime(max(map(os.path.getmtime, glbs))))})'


@contextlib.contextmanager
def candado(espera=1800):
    """De a un render por vez: la placa tiene 4 GB y hay otros Blender corriendo."""
    os.makedirs(SALIDA, exist_ok=True)
    ruta = os.path.join(SALIDA, '.candado')
    desde = time.time()
    while True:
        try:
            os.mkdir(ruta)
            break
        except FileExistsError:
            try:
                viejo = time.time() - os.path.getmtime(ruta) > 300
            except OSError:
                continue
            if viejo or time.time() - desde > espera:
                with contextlib.suppress(OSError):
                    os.rmdir(ruta)
                continue
            time.sleep(2)
    try:
        yield ruta
    finally:
        with contextlib.suppress(OSError):
            os.rmdir(ruta)


# ---------------------------------------------------------------------------
# Render


def cycles(muestras):
    """Como `armar-cuarto.py`: Cycles en la placa, sin curva de película."""
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
    escena.cycles.device = 'CPU'
    if '--cpu' not in ARGS:
        pref = bpy.context.preferences.addons['cycles'].preferences
        for tipo in ('CUDA', 'OPTIX', 'HIP', 'ONEAPI'):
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
    escena.cycles.use_denoising = True
    escena.cycles.max_bounces, escena.cycles.diffuse_bounces = 5, 3
    escena.cycles.sample_clamp_indirect = 3.0
    escena.view_settings.view_transform = 'Standard'
    escena.view_settings.look = 'None'


def camara(nombre, lugar, mira, fov):
    d = bpy.data.cameras.new(nombre)
    d.sensor_fit = 'VERTICAL'
    d.angle_y = math.radians(fov)
    d.clip_start = 0.05
    o = bpy.data.objects.new(nombre, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = lugar
    o.rotation_euler = T.apuntar(lugar, mira)
    return o


def foto(cam, nombre, llave, reusar=False):
    if (reusar or '--sin-fotos' in ARGS) and os.path.exists(os.path.join(SALIDA, nombre)):
        return os.path.join(SALIDA, nombre)
    desde = time.time()
    with contextlib.suppress(OSError):
        os.utime(llave)
    escena = bpy.context.scene
    escena.camera = cam
    escena.render.resolution_x, escena.render.resolution_y = ANCHO, ALTO
    escena.render.resolution_percentage = 100
    escena.render.image_settings.file_format = 'PNG'
    escena.render.filepath = os.path.join(SALIDA, nombre)
    bpy.ops.render.render(write_still=True)
    print(f'[previa] {nombre}  {time.time() - desde:.0f} s', flush=True)
    return os.path.join(SALIDA, nombre)


# ---------------------------------------------------------------------------
# La pieza sola


def estudio():
    """Un piso gris, una luz principal, un relleno y un contraluz: que se lea la forma."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    T.IMAGENES.clear()
    T.TILES.clear()
    comun.preparar(os.path.join(SALIDA, 'texturas'))
    escena = bpy.context.scene
    mundo = bpy.data.worlds.new('estudio')
    if not mundo.node_tree:
        mundo.use_nodes = True
    fondo = mundo.node_tree.nodes['Background']
    fondo.inputs['Color'].default_value = (0.2, 0.21, 0.23, 1)
    fondo.inputs['Strength'].default_value = 0.6
    escena.world = mundo
    T.caja('piso_estudio', (40, 40, 0.02), (0, 0, -0.01), T.mat('piso_estudio', (0.16, 0.16, 0.17), 0.85), col=escena.collection)
    return escena


def luces_estudio(centro, tam):
    k = tam * tam
    for nombre, desde, energia, color, lado in (
            ('principal', (-1.5, -1.8, 2.2), 85, (1.0, 0.95, 0.88), 1.2),
            ('relleno', (2.2, -1.0, 1.0), 28, (0.8, 0.88, 1.0), 1.6),
            ('contraluz', (0.8, 2.2, 1.8), 60, (1.0, 0.97, 0.92), 1.0)):
        lugar = Vector(centro) + Vector(desde) * tam
        T.luz(f'estudio_{nombre}', 'AREA', lugar, energia * k, color, rot=T.apuntar(lugar, centro), size=lado * tam)


def sola(clave, mod, muestras, llave):
    P = mod.PREVIA
    escena = estudio()
    objs = mod.construir(P['nombre'], col=escena.collection, **EXTRA)
    tris, lo, hi = comun.medir(objs)
    luces_estudio(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), max(1.0, float(max(hi - lo))))
    cycles(muestras)
    fotos = [foto(camara(f'cam_{k}', desde, hacia, fov), f'{clave}{SUFIJO}-sola-{k}.png', llave)
             for k, (desde, hacia, fov) in enumerate(P['sola'], 1)]
    return {'tris': tris, 'lo': lo, 'hi': hi, 'fotos': fotos, 'desglose': comun.desglose(objs)}


# ---------------------------------------------------------------------------
# La pieza en el cuarto


def azulejo(o, i, cuadricula=(4, 2)):
    """El UV de una pantalla llevado a su azulejo, derecho para quien la mira:
    lo mismo que hace `azulejo()` en `armar-cuarto.py`."""
    bpy.context.view_layer.update()
    me, mundo = o.data, o.matrix_world
    normal = (mundo.to_3x3() @ sum((p.normal * p.area for p in me.polygons), Vector())).normalized()
    derecha = Vector((0, 0, 1)).cross(normal).normalized()
    arriba = normal.cross(derecha)
    capa = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
    puntos = [mundo @ me.vertices[lazo.vertex_index].co for lazo in me.loops]
    us, vs = [p.dot(derecha) for p in puntos], [p.dot(arriba) for p in puntos]
    u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    cx, cy = cuadricula
    tx, ty = i % cx, i // cx
    for d, u, v in zip(capa.data, us, vs):
        d.uv = ((tx + (u - u0) / max(u1 - u0, 1e-6)) / cx, (ty + (v - v0) / max(v1 - v0, 1e-6)) / cy)


def _curvas(accion):
    for capa in accion.layers:
        for tira in capa.strips:
            for bolsa in tira.channelbags:
                yield from bolsa.fcurves


def restaurar_poses(chequeo):
    """
    Devuelve a cada personaje las acciones que `cuarto.blend` no guardó. Al
    guardar, Blender tira las que no tienen usuario: cada uno conserva sólo la
    que tiene puesta y `usar_pose` falla callada para las demás (Nilo queda
    parado con el teléfono en el medio de la silla, y la prueba no vale nada).
    Se leen del .glb de cada uno, con la limpieza de `importar` en
    `armar-cuarto.py`: la cadera sube y baja pero no camina.
    """
    carpeta = carpeta_poses()
    for arm, _ in chequeo.personajes():
        faltan = {pose: n for pose, n in dict(arm.get('ot_acciones', {})).items() if n not in bpy.data.actions}
        ruta = os.path.join(carpeta, f'{arm.name}.glb')
        if not faltan or not os.path.exists(ruta):
            continue
        objetos, acciones = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=ruta)
        nuevas = {a.name.split('.')[0]: a for a in set(bpy.data.actions) - acciones}
        for o in set(bpy.data.objects) - objetos:
            bpy.data.objects.remove(o)
        hueso = arm.data.bones['mixamorig:Hips']
        rot = arm.matrix_world.to_3x3() @ hueso.matrix_local.to_3x3()
        vertical = max(range(3), key=lambda i: abs(rot.col[i].z))
        utiles = {}
        for pose, a in nuevas.items():
            if pose in faltan:
                a.name = f'__tmp_{arm.name}_{pose}'
                utiles[pose] = a
            else:
                bpy.data.actions.remove(a)
        for pose, a in utiles.items():
            for fc in _curvas(a):
                if fc.data_path == 'pose.bones["mixamorig:Hips"].location' and fc.array_index != vertical:
                    v0 = fc.keyframe_points[0].co[1]
                    for k in fc.keyframe_points:
                        k.co[1] = k.handle_left[1] = k.handle_right[1] = v0
                    fc.update()
            a.name = faltan[pose]
            a.use_fake_user = True


def traspasos(puesto, propios):
    """A los cuatro en `puesto`, con su pose, sólo contra la pieza propia."""
    spec = importlib.util.spec_from_file_location('chequeo', os.path.join(RAIZ, 'scripts', 'chequear-traspaso.py'))
    chequeo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(chequeo)
    lugar = bpy.data.objects.get(puesto)
    if lugar is None:
        return [f'  no hay {puesto} en el cuarto']
    restaurar_poses(chequeo)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    gente = chequeo.personajes()
    mias = set(propios)
    obs = [ob for ob in chequeo.obstaculos(dg, {m for _, m in gente}) if ob['obj'] in mias]
    lineas = []
    for armadura, malla in gente:
        padre = armadura.parent
        accion = armadura.animation_data.action if armadura.animation_data else None
        armadura.parent = lugar
        bpy.context.view_layer.update()
        con_pose = chequeo.usar_pose(armadura, lugar.get('ot_pose'))
        peor = chequeo.probar(armadura, malla, obs, dg, 4, chequeo.partes(malla)) if con_pose else {}
        estado = 'MAL' if peor else 'OK ' if con_pose else '???'
        lineas.append(f'  {estado}  {armadura.name} en {puesto} ({lugar.get("ot_pose")}{"" if con_pose else ": no tiene esa pose, sin probar"})')
        for nombre, (dist, parte, f) in sorted(peor.items(), key=lambda kv: -kv[1][0]):
            lineas.append(f'         {parte} {chequeo.cm(dist)} cm adentro de {nombre} (cuadro {f})')
        armadura.parent = padre
        if accion:
            armadura.animation_data.action = accion
            if len(accion.slots):
                armadura.animation_data.action_slot = accion.slots[0]
        bpy.context.view_layer.update()
    return lineas


def contexto(clave, mod, muestras, llave):
    P = mod.PREVIA
    ruta = ruta_cuarto()
    if not os.path.exists(ruta):
        print(f'[previa] No está {ruta}: sin comparación en el cuarto', flush=True)
        return None
    bpy.ops.wm.open_mainfile(filepath=ruta)
    T.IMAGENES.clear()
    T.TILES.clear()
    escena = bpy.context.scene
    escena.frame_set(60)
    cycles(muestras)

    prefijos = tuple(P['actual']) if isinstance(P['actual'], (list, tuple)) else (P['actual'],)
    actuales = [o for o in bpy.data.objects if o.name.startswith(prefijos)]
    tris_a, lo_a, hi_a = comun.medir(actuales)
    camaras = [camara(f'previa_{k}', desde, hacia, fov) for k, (desde, hacia, fov) in enumerate(P['contexto'], 1)]
    antes = [foto(cam, f'{clave}-actual-{k}.png', llave, '--reusar-actual' in ARGS) for k, cam in enumerate(camaras, 1)]

    for o in actuales:
        o.hide_render = True
        o.hide_viewport = True
    comun.preparar()
    lugar, giro = mod.ubicar(lo_a, hi_a) if hasattr(mod, 'ubicar') else (((lo_a[0] + hi_a[0]) / 2, (lo_a[1] + hi_a[1]) / 2, lo_a[2]), 0.0)
    propios = mod.construir(P['nombre'], lugar=lugar, giro=giro, col=bpy.data.collections['Cuarto'], **EXTRA)
    bpy.context.view_layer.update()
    for o in propios:
        if o.type == 'MESH' and o.name.endswith('_pantalla'):
            if 'azulejo' in P:
                azulejo(o, P['azulejo'])
            # El brillo que `luces()` le pone a cada pantalla en `armar-cuarto.py`.
            ida = o.matrix_world.to_3x3() @ Vector((0, 1, 0))
            T.luz(f'brillo_{o.name}', 'AREA', o.matrix_world.translation + ida * 0.05, 6, (0.55, 0.7, 1.0),
                  rot=ida.to_track_quat('-Z', 'Y').to_euler(), size=0.45)
    tris_p, lo_p, hi_p = comun.medir(propios)
    despues = [foto(cam, f'{clave}{SUFIJO}-propia-{k}.png', llave) for k, cam in enumerate(camaras, 1)]

    choques = []
    if P.get('puesto') and '--sin-traspaso' not in ARGS:
        choques = traspasos(P['puesto'], propios)
    return {'tris_a': tris_a, 'lo_a': lo_a, 'hi_a': hi_a, 'tris': tris_p, 'lo': lo_p, 'hi': hi_p,
            'antes': antes, 'despues': despues, 'traspasos': choques}


# ---------------------------------------------------------------------------
# La hoja


def leer(ruta):
    """Una imagen como arreglo alto × ancho × 4, con la fila 0 arriba."""
    img = bpy.data.images.load(ruta, check_existing=False)
    ancho, alto = img.size
    px = np.empty(ancho * alto * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(alto, ancho, 4)[::-1].copy()


def escalar(px, ancho, alto):
    """Bilineal, promediando antes si achica mucho."""
    h, w = px.shape[:2]
    ys = (np.arange(alto) + 0.5) * h / alto - 0.5
    xs = (np.arange(ancho) + 0.5) * w / ancho - 0.5
    y0, x0 = np.clip(np.floor(ys).astype(int), 0, h - 1), np.clip(np.floor(xs).astype(int), 0, w - 1)
    y1, x1 = np.clip(y0 + 1, 0, h - 1), np.clip(x0 + 1, 0, w - 1)
    fy, fx = np.clip(ys - y0, 0, 1)[:, None, None], np.clip(xs - x0, 0, 1)[None, :, None]
    arriba = px[y0][:, x0] * (1 - fx) + px[y0][:, x1] * fx
    abajo = px[y1][:, x0] * (1 - fx) + px[y1][:, x1] * fx
    return arriba * (1 - fy) + abajo * fy


def rotulo(texto, alto=30):
    """El texto como máscara alto × ancho, 0..1, dibujado con la tipografía de Blender."""
    import blf  # pyright: ignore[reportMissingImports]
    import imbuf  # pyright: ignore[reportMissingImports]
    blf.size(0, alto)
    ancho = int(blf.dimensions(0, texto)[0]) + 8
    lienzo = imbuf.new((ancho, int(alto * 1.5)))
    with blf.bind_imbuf(0, lienzo):
        blf.size(0, alto)
        blf.position(0, 4, alto * 0.4, 0)
        blf.color(0, 1, 1, 1, 1)
        blf.draw_buffer(0, texto)
    ruta = os.path.join(SALIDA, '.rotulo.png')
    imbuf.write(lienzo, filepath=ruta)
    px = leer(ruta)
    os.remove(ruta)
    return px[..., :3].max(axis=2) * px[..., 3]


def escribir(lienzo, texto, x, y, alto=30, color=(1, 1, 1), fondo=(0.05, 0.05, 0.06)):
    m = rotulo(texto, alto)
    h, w = m.shape
    h, w = min(h, lienzo.shape[0] - y), min(w, lienzo.shape[1] - x)
    zona = lienzo[y:y + h, x:x + w, :3]
    if fondo is not None:
        zona[:] = zona * 0.25 + np.array(fondo, np.float32) * 0.75
    zona[:] = zona * (1 - m[:h, :w, None]) + np.array(color, np.float32) * m[:h, :w, None]


def guardar(px, ruta):
    alto, ancho = px.shape[:2]
    img = bpy.data.images.new('hoja', ancho, alto, alpha=False)
    img.pixels.foreach_set(np.clip(px[::-1], 0, 1).astype(np.float32).ravel())
    img.filepath_raw, img.file_format = ruta, 'PNG'
    img.save()
    bpy.data.images.remove(img)


def cm(v):
    return ' x '.join(f'{c:.3f}'.replace('.', ',') for c in v)


def miles(n):
    return f'{n:,}'.replace(',', '.')


def hoja(clave, mod, s, c):
    """Arriba la pieza sola en tres vistas; abajo, cada toma del cuarto: la de hoy y la propia."""
    P = mod.PREVIA
    tercio = (ANCHO * 2 // 3, ALTO * 2 // 3)
    cabeza = 64
    filas = len(c['antes']) if c else 0
    lienzo = np.zeros((cabeza + (tercio[1] if s else 0) + filas * ALTO, ANCHO * 2, 4), np.float32)
    lienzo[..., :3], lienzo[..., 3] = (0.05, 0.05, 0.06), 1
    m = s or c
    titulo = f'{P["titulo"]}{" (" + EXTRA["look"] + ")" if EXTRA else ""}   propia: {miles(m["tris"])} triángulos (tope {miles(P["tris"])}), caja {cm(m["hi"] - m["lo"])} m'
    if c:
        titulo += f'   |   actual: {miles(c["tris_a"])} triángulos, caja {cm(c["hi_a"] - c["lo_a"])} m'
    escribir(lienzo, titulo, 16, 12, 30, fondo=None)
    y = cabeza
    if s:
        for k, ruta in enumerate(s['fotos']):
            lienzo[y:y + tercio[1], k * tercio[0]:(k + 1) * tercio[0]] = escalar(leer(ruta), *tercio)
        escribir(lienzo, 'PROPIA, SOLA', 16, y + 12, 26)
        y += tercio[1]
    for k in range(filas):
        lienzo[y:y + ALTO, :ANCHO] = leer(c['antes'][k])
        lienzo[y:y + ALTO, ANCHO:] = leer(c['despues'][k])
        lienzo[y:y + ALTO, ANCHO - 2:ANCHO + 2, :3] = (0.05, 0.05, 0.06)
        escribir(lienzo, 'ACTUAL (de terceros)', 16, y + 12, 26, color=(1.0, 0.75, 0.55))
        escribir(lienzo, 'PROPIA', ANCHO + 16, y + 12, 26, color=(0.6, 1.0, 0.7))
        y += ALTO
    guardar(lienzo, os.path.join(SALIDA, f'{clave}{SUFIJO}-hoja.png'))


def informe(clave, mod, s, c):
    P = mod.PREVIA
    f = lambda v: '(' + ', '.join(f'{x:.3f}' for x in v) + ')'  # noqa: E731
    lineas = [P['titulo'], '']
    if s:
        lineas += [f'propia: {s["tris"]} triángulos (tope {P["tris"]}){"" if s["tris"] <= P["tris"] else "  <-- SE PASA"}',
                   f'  caja {f(s["hi"] - s["lo"])}  de {f(s["lo"])} a {f(s["hi"])}', '  quién se lleva los triángulos:']
        lineas += [f'    {t:6d}  {n}' for t, n in s['desglose'][:14]]
    if c:
        da, dp = c['hi_a'] - c['lo_a'], c['hi'] - c['lo']
        lineas += ['', f'actual, en el cuarto: {c["tris_a"]} triángulos',
                   f'  caja {f(da)}  de {f(c["lo_a"])} a {f(c["hi_a"])}',
                   f'propia, en el cuarto: {c["tris"]} triángulos',
                   f'  caja {f(dp)}  de {f(c["lo"])} a {f(c["hi"])}',
                   f'  diferencia de caja (cm): {", ".join(f"{(b - a) * 100:+.1f}" for a, b in zip(da, dp))}',
                   f'  corrimiento del mínimo (cm): {", ".join(f"{(b - a) * 100:+.1f}" for a, b in zip(c["lo_a"], c["lo"]))}',
                   f'  corrimiento del máximo (cm): {", ".join(f"{(b - a) * 100:+.1f}" for a, b in zip(c["hi_a"], c["hi"]))}']
        if c['traspasos']:
            lineas += ['', 'traspasos contra la pieza propia,', f'con las poses de {sello_poses()}:'] + c['traspasos']
    texto = '\n'.join(lineas)
    print('\n' + texto + '\n', flush=True)
    with open(os.path.join(SALIDA, f'{clave}{SUFIJO}.txt'), 'w', encoding='utf-8') as fh:
        fh.write(texto + '\n')


def main():
    claves = [a for a in ARGS if a in PIEZAS] or list(PIEZAS)
    muestras = int(opcion('--muestras', 48))
    hacer_sola = '--contexto' not in ARGS
    hacer_contexto = '--sola' not in ARGS
    os.makedirs(SALIDA, exist_ok=True)
    with candado() as llave:
        for clave in claves:
            mod = importlib.import_module(f'propios.juego.{PIEZAS[clave]}')
            look = opcion('--look')
            EXTRA.clear()
            if look and 'look' in mod.construir.__code__.co_varnames:
                EXTRA['look'] = look
            globals()['SUFIJO'] = f'-{look}' if EXTRA else ''
            s = sola(clave, mod, muestras, llave) if hacer_sola else None
            c = contexto(clave, mod, muestras, llave) if hacer_contexto else None
            informe(clave, mod, s, c)
            if s or c:
                hoja(clave, mod, s, c)


if __name__ == '__main__':
    main()
