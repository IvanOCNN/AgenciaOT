"""
Vista previa de las piezas propias del living, sin tocar el estudio.

    blender --background --factory-startup --python scripts/propios/living/vista-previa.py
    ... -- mesa_ratona puff     sólo esas piezas (sillon, mesa_ratona, puff)
    ... -- --sola               sólo la pieza sola
    ... -- --contexto           sólo la pieza en el estudio
    ... -- --medir              sin fotos: la caja, los rayos y el traspaso
    ... -- --muestras 96 --cpu  más muestras; sin la placa
    ... -- --cuarto <ruta>      otro cuarto.blend

Deja en `blender/salida/propios/living/`:

- `<pieza>-sola.png`: la pieza sola, en tres vistas.
- `<pieza>-contexto.png`: en el estudio, la actual al lado de la propia, desde el mismo punto.
- `living-contexto.png`: todas a la vez, desde la vista «servicios» del sitio.
- `hoja.jpg`: todo junto, con lo que haya en la carpeta.
- `medidas.txt`: triángulos, la caja contra la de la actual y, del sillón, los
  rayos de `living()` y el chequeo de traspaso.
- Las tomas sueltas de las que sale lo anterior (`<pieza>-sola-1.png`,
  `<pieza>-contexto-actual.png`, `<pieza>-contexto-propia.png`) y `texturas/`.

El estudio se abre de `blender/salida/cuarto/cuarto.blend` **y no se guarda**.
En un worktree ese archivo no está: se busca en el checkout principal.
"""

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
for carpeta in (os.path.join(RAIZ, 'scripts'), AQUI):
    if carpeta not in sys.path:
        sys.path.insert(0, carpeta)

import comun  # noqa: E402

T = comun.T
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'propios', 'living')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ANCHO, ALTO = 1280, 720

#: Cada pieza: su módulo, cómo se llaman los objetos de la actual en el estudio,
#: el giro con que `living()` la pone, desde dónde se la mira sola —(hacia dónde
#: queda la cámara en x e y, grados de altura)— y la toma en el estudio.
PIEZAS = {
    'sillon': {
        'modulo': 'sillon', 'nombre': 'sofa', 'actual': 'sofa_', 'giro': 0.0, 'tope': 8000,
        'props': {'ot_tolerancia': 0.06, 'ot_resolucion': 1.6},
        'solas': [((-0.72, -0.70), 27), ((-1.0, -0.12), 18), ((-0.30, -0.95), 22)],
        'toma': ((4.9, -0.4, 1.55), (6.75, 2.6, 0.45), 58),
    },
    'mesa_ratona': {
        'modulo': 'mesa_ratona', 'nombre': 'mesa_ratona', 'actual': 'mesa_ratona_', 'giro': math.pi / 2, 'tope': 1500,
        'props': {'ot_resolucion': 1.6},
        'solas': [((-0.62, -0.78), 27), ((-1.0, -0.22), 14), ((-0.25, -0.97), 55)],
        'toma': ((5.3, -1.1, 1.6), (5.89, 2.3, 0.2), 30),
    },
    'puff': {
        'modulo': 'puff', 'nombre': 'puff', 'actual': 'puff_', 'giro': 0.0, 'tope': 1500,
        'props': {'ot_resolucion': 1.4},
        'solas': [((-0.70, -0.71), 24), ((0.90, -0.44), 14), ((-0.30, -0.95), 50)],
        'toma': ((6.3, 1.3, 1.35), (4.54, 3.6, 0.2), 40),
    },
}
#: La vista «servicios» del sitio: `VISTAS` en armar-cuarto.py, con su campo de 75°.
SERVICIOS = ((5.3, -1.1, 1.6), (6.3, 2.6, 0.75), 75)
#: Cuánto puede apartarse la caja de la de la actual.
HOLGURA = 0.02


def opcion(nombre, defecto=None):
    if nombre not in ARGS:
        return defecto
    i = ARGS.index(nombre) + 1
    if i == len(ARGS):
        raise SystemExit(f'{nombre} pide un valor.')
    return ARGS[i]


def pedidas():
    elegidas = [a for a in ARGS if a in PIEZAS]
    return elegidas or list(PIEZAS)


def modulo(pieza):
    return importlib.import_module(PIEZAS[pieza]['modulo'])


# ---------------------------------------------------------------------------
# Render


def cycles(muestras):
    """Cycles en la placa (CUDA: en la 1050 Ti el kernel de OptiX no compila), salvo con --cpu."""
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
    escena.cycles.device = 'CPU'
    if '--cpu' not in ARGS:
        pref = bpy.context.preferences.addons['cycles'].preferences
        try:
            pref.compute_device_type = 'CUDA'
            pref.get_devices()
            if any(d.type == 'CUDA' for d in pref.devices):
                for d in pref.devices:
                    d.use = d.type == 'CUDA'
                escena.cycles.device = 'GPU'
        except TypeError:
            pass
    escena.cycles.samples = muestras
    escena.cycles.use_denoising = True
    escena.cycles.max_bounces, escena.cycles.diffuse_bounces = 5, 3
    escena.cycles.sample_clamp_indirect = 3.0
    # Como el sitio: sin curva de película.
    escena.view_settings.view_transform = 'Standard'
    escena.view_settings.look = 'None'
    escena.render.resolution_x, escena.render.resolution_y = ANCHO, ALTO
    escena.render.resolution_percentage = 100
    escena.render.image_settings.file_format = 'PNG'
    escena.render.film_transparent = False


def camara(nombre, desde, hacia, campo):
    d = bpy.data.cameras.new(nombre)
    d.sensor_fit = 'VERTICAL'
    d.angle_y = math.radians(campo)
    d.clip_start = 0.05
    o = bpy.data.objects.new(nombre, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = desde
    o.rotation_euler = T.apuntar(desde, hacia)
    return o


def foto(cam, ruta):
    escena = bpy.context.scene
    escena.camera = cam
    escena.render.filepath = ruta
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f'[previa] {os.path.basename(ruta)} en {time.time() - t:.0f} s', flush=True)
    return ruta


# ---------------------------------------------------------------------------
# Imágenes: leer, pegar, rotular


def leer(ruta, ancho=None):
    """Una imagen como arreglo alto × ancho × 3, de arriba abajo."""
    img = bpy.data.images.load(ruta, check_existing=False)
    if ancho and ancho != img.size[0]:
        img.scale(ancho, round(img.size[1] * ancho / img.size[0]))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3].copy()


def guardar(a, ruta):
    h, w = a.shape[:2]
    img = bpy.data.images.new('hoja', w, h, alpha=False)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = a[::-1]
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = ruta
    img.file_format = 'JPEG' if ruta.lower().endswith('.jpg') else 'PNG'
    img.save(quality=90)
    bpy.data.images.remove(img)
    return ruta


def rotular(ruta, textos):
    """Escribe sobre una imagen ya guardada. `textos`: [(x, y desde arriba, texto, tamaño)]."""
    import blf  # pyright: ignore[reportMissingImports]
    import imbuf  # pyright: ignore[reportMissingImports]
    ib = imbuf.load(ruta)
    alto = ib.size[1]
    with blf.bind_imbuf(0, ib, display_name='sRGB'):
        for x, y, texto, tam in textos:
            blf.size(0, tam)
            for dx, dy, color in ((2, -2, (0, 0, 0, 1)), (0, 0, (1, 1, 1, 1))):
                blf.color(0, *color)
                blf.position(0, x + dx, alto - y - tam + dy, 0)
                blf.draw_buffer(0, texto)
    imbuf.write(ib, filepath=ruta)


def fila(imagenes, margen=6):
    alto = max(i.shape[0] for i in imagenes)
    ancho = sum(i.shape[1] for i in imagenes) + margen * (len(imagenes) - 1)
    lienzo = np.full((alto, ancho, 3), 0.04, np.float32)
    x = 0
    for i in imagenes:
        lienzo[:i.shape[0], x:x + i.shape[1]] = i
        x += i.shape[1] + margen
    return lienzo


def columna(imagenes, margen=6):
    ancho = max(i.shape[1] for i in imagenes)
    alto = sum(i.shape[0] for i in imagenes) + margen * (len(imagenes) - 1)
    lienzo = np.full((alto, ancho, 3), 0.04, np.float32)
    y = 0
    for i in imagenes:
        lienzo[y:y + i.shape[0], :i.shape[1]] = i
        y += i.shape[0] + margen
    return lienzo


# ---------------------------------------------------------------------------
# La pieza sola


def escena_sola(muestras):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    T.IMAGENES.clear()
    T.TILES.clear()
    T.preparar_texturas(os.path.join(SALIDA, 'texturas'))
    cycles(muestras)
    mundo = bpy.data.worlds.new('previa')
    mundo.use_nodes = True
    fondo = mundo.node_tree.nodes['Background']
    fondo.inputs['Color'].default_value = (0.21, 0.215, 0.23, 1)
    fondo.inputs['Strength'].default_value = 0.55
    bpy.context.scene.world = mundo
    T.caja('previa_piso', (30, 30, 0.02), (0, 0, -0.01), T.mat('previa_piso', (0.30, 0.295, 0.29), 0.85))


def luces_solas(radio):
    """Tres luces de estudio, a la escala de la pieza."""
    quitar = [o for o in bpy.data.objects if o.type == 'LIGHT']
    for o in quitar:
        bpy.data.objects.remove(o)
    k = radio * radio
    for nombre, lugar, energia, color, lado in (
        ('principal', (-2.2, -2.6, 2.9), 300, (1.0, 0.93, 0.84), 1.6),
        ('relleno', (2.8, -1.6, 1.5), 90, (0.82, 0.90, 1.0), 2.2),
        ('contra', (0.8, 3.0, 2.4), 170, (1.0, 0.96, 0.9), 1.4),
    ):
        p = tuple(c * radio for c in lugar)
        T.luz(f'previa_{nombre}', 'AREA', p, energia * k, color, rot=T.apuntar(p, (0, 0, radio * 0.25)), size=lado * radio)


def sola(pieza, muestras, fotos=True):
    """Construye la pieza en el origen y la retrata tres veces. Devuelve (rutas, objetos)."""
    datos = PIEZAS[pieza]
    objs = modulo(pieza).construir(datos['nombre'])
    if not fotos:
        return [], objs
    lo, hi = comun.caja(objs)
    centro = (lo + hi) / 2
    radio = float(np.linalg.norm(hi - lo)) / 2
    luces_solas(radio)
    rutas = []
    campo = 26
    esquinas = [Vector((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    mira = Vector(centro)
    tv = math.tan(math.radians(campo) / 2)
    th = tv * ANCHO / ALTO
    for k, ((dx, dy), altura) in enumerate(datos['solas'], 1):
        e = math.radians(altura)
        n = math.hypot(dx, dy)
        direccion = Vector((dx / n * math.cos(e), dy / n * math.cos(e), math.sin(e)))
        # La distancia justa para que la caja entre en el cuadro, con un margen.
        adelante = -direccion
        derecha = adelante.cross(Vector((0, 0, 1))).normalized()
        arriba = derecha.cross(adelante)
        distancia = max(max(abs((c - mira).dot(derecha)) / th, abs((c - mira).dot(arriba)) / tv) - (c - mira).dot(adelante)
                        for c in esquinas) * 1.1
        cam = camara(f'sola_{pieza}_{k}', mira + direccion * distancia, mira, campo)
        rutas.append(foto(cam, os.path.join(SALIDA, f'{pieza}-sola-{k}.png')))
    return rutas, objs


# ---------------------------------------------------------------------------
# La pieza en el estudio


def ruta_cuarto():
    pedida = opcion('--cuarto')
    if pedida:
        return pedida
    relativa = os.path.join('blender', 'salida', 'cuarto', 'cuarto.blend')
    propia = os.path.join(RAIZ, relativa)
    if os.path.exists(propia):
        return propia
    # En un worktree `.git` es un archivo que dice dónde está el repositorio de verdad.
    git = os.path.join(RAIZ, '.git')
    if os.path.isfile(git):
        with open(git, encoding='utf-8') as fh:
            destino = fh.read().split('gitdir:')[-1].strip()
        principal = destino.replace('\\', '/').split('/.git/')[0]
        otra = os.path.join(principal, relativa)
        if os.path.exists(otra):
            return otra
    raise SystemExit(f'No encuentro {relativa}: armá el estudio (scripts/armar-cuarto.py) o pasá --cuarto <ruta>.')


def rayos_living(objs):
    """Los rayos con que `living()` sienta a la gente, sobre el sillón ya puesto en el estudio."""
    arbol = comun.bvh(objs)
    c, y = 8.0 - 5.5 - 0.06, 2.3
    asiento = comun.rayo(arbol, (4.85 + c, y, 1.5), (0, 0, -1), que='el asiento').z
    respaldo = comun.rayo(arbol, (4.0 + c, y, asiento + 0.25), (1, 0, 0), que='el respaldo').x
    frente = comun.rayo(arbol, (3.0 + c, y, asiento - 0.08), (1, 0, 0), que='el frente').x
    zocalos = [comun.rayo(arbol, (3.0 + c, y, h), (1, 0, 0)) for h in (0.17, 0.12, 0.06)]
    zocalo = min((p.x for p in zocalos if p is not None), default=float('nan'))
    return {'asiento': asiento, 'respaldo': respaldo, 'frente': frente, 'zocalo': zocalo}


def asegurar_pose(armadura, pose, carpeta):
    """
    El .blend guardado conserva de cada uno sólo la acción que estaba usando;
    las demás se traen de su .glb, igual que `importar()` en armar-cuarto.py.
    Sin esto, tres de los cuatro se prueban en el sillón con la pose de teclear.
    """
    nombre = dict(armadura.get('ot_acciones', {})).get(pose)
    if nombre and bpy.data.actions.get(nombre):
        return True
    ruta = os.path.join(carpeta, f'{armadura.name}.glb')
    if not os.path.exists(ruta):
        return False
    antes_obj, antes_acc = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=ruta)
    nuevos = set(bpy.data.objects) - antes_obj
    arm = next(o for o in nuevos if o.type == 'ARMATURE')
    acciones = {a.name.split('.')[0]: a for a in set(bpy.data.actions) - antes_acc}
    # Como en el sitio: la cadera sube y baja pero no se corre.
    rot = arm.matrix_world.to_3x3() @ arm.data.bones['mixamorig:Hips'].matrix_local.to_3x3()
    vertical = max(range(3), key=lambda i: abs(rot.col[i].z))
    for accion in acciones.values():
        accion.use_fake_user = True
        for capa in accion.layers:
            for tira in capa.strips:
                for bolsa in tira.channelbags:
                    for fc in bolsa.fcurves:
                        if fc.data_path == 'pose.bones["mixamorig:Hips"].location' and fc.array_index != vertical:
                            v0 = fc.keyframe_points[0].co[1]
                            for k in fc.keyframe_points:
                                k.co[1] = k.handle_left[1] = k.handle_right[1] = v0
                            fc.update()
    for o in nuevos:
        bpy.data.objects.remove(o)
    armadura['ot_acciones'] = {k: a.name for k, a in acciones.items()}
    return pose in acciones


def traspaso_en_sillon(carpeta):
    """A los cuatro, sentados en el sillón con la pose `viendo`: lo que hace `armar-cuarto.py` con ese puesto."""
    spec = importlib.util.spec_from_file_location('chequeo', os.path.join(RAIZ, 'scripts', 'chequear-traspaso.py'))
    chequeo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(chequeo)
    lugar = bpy.data.objects.get('puesto_sillon')
    if lugar is None:
        return ['  (no hay puesto_sillon en este .blend)']
    gente = chequeo.personajes()
    con_pose = {a.name: asegurar_pose(a, lugar.get('ot_pose'), carpeta) for a, _ in gente}
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    obs = chequeo.obstaculos(dg, {m for _, m in gente})
    lineas = []
    for armadura, malla in gente:
        partes = chequeo.partes(malla)
        padre, accion = armadura.parent, armadura.animation_data.action if armadura.animation_data else None
        armadura.parent = lugar
        bpy.context.view_layer.update()
        chequeo.usar_pose(armadura, lugar.get('ot_pose'))
        peor = chequeo.probar(armadura, malla, obs, dg, 4, partes)
        sin = '' if con_pose[armadura.name] else '  (sin su pose: no vale)'
        lineas.append(f"  {'MAL' if peor else 'OK '}  {armadura.name} en puesto_sillon ({lugar.get('ot_pose')}){sin}")
        for nombre, (dist, parte, f) in sorted(peor.items(), key=lambda kv: -kv[1][0]):
            lineas.append(f'         {parte} {dist * 100:.1f} cm adentro de {nombre} (cuadro {f})')
        armadura.parent = padre
        if accion:
            armadura.animation_data.action = accion
            if len(accion.slots):
                armadura.animation_data.action_slot = accion.slots[0]
        bpy.context.view_layer.update()
    return lineas


def contexto(piezas, muestras, informe, fotos=True):
    cuarto = ruta_cuarto()
    personajes = os.path.join(os.path.dirname(cuarto), 'personajes')
    bpy.ops.wm.open_mainfile(filepath=cuarto)
    T.IMAGENES.clear()
    T.TILES.clear()
    cycles(muestras)
    bpy.context.scene.frame_set(60)
    actuales = {p: [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(PIEZAS[p]['actual'])] for p in piezas}
    for p in piezas:
        if not actuales[p]:
            raise SystemExit(f'En el estudio no hay ningún objeto que empiece con «{PIEZAS[p]["actual"]}».')
    camaras = {p: camara(f'toma_{p}', *PIEZAS[p]['toma']) for p in piezas} if fotos else {}
    if fotos:
        camaras['living'] = camara('toma_living', *SERVICIOS)
    rutas = {}
    for p, cam in camaras.items():
        rutas[p] = [foto(cam, os.path.join(SALIDA, f'{p}-contexto-actual.png'))]
    antes_traspaso = traspaso_en_sillon(personajes) if 'sillon' in piezas else []
    bpy.context.scene.frame_set(60)

    propias = {}
    for p in piezas:
        datos = PIEZAS[p]
        lo, hi = comun.caja(actuales[p])
        # Lo que mide `living()` sobre el sillón de hoy, antes de esconderlo.
        antes = rayos_living(actuales[p]) if p == 'sillon' else None
        for o in actuales[p]:
            o.hide_render = True
            o.hide_viewport = True
        objs = modulo(p).construir(datos['nombre'])
        comun.colocar(objs, ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2), lo[2], datos['giro'], **datos['props'])
        propias[p] = objs
        mlo, mhi = comun.caja(objs)
        tris = comun.triangulos(objs)
        peor = max(float(np.abs(mlo - lo).max()), float(np.abs(mhi - hi).max()))
        informe += ['', f'{p}: {tris} triángulos (tope {datos["tope"]}){"" if tris <= datos["tope"] else "  << SE PASA"}',
                    f'  caja actual  {np.round(lo, 3)} a {np.round(hi, 3)}  ({np.round(hi - lo, 3)})',
                    f'  caja propia  {np.round(mlo, 3)} a {np.round(mhi, 3)}  ({np.round(mhi - mlo, 3)})',
                    f'  diferencia mayor {peor * 100:.1f} cm{"" if peor <= HOLGURA else "  << FUERA DE LA HOLGURA"}']
        if p == 'sillon':
            ahora = rayos_living(objs)
            informe.append('  rayos de living() (m): actual → propia')
            informe += [f'    {k:<9} {antes[k]:.4f} → {ahora[k]:.4f}  ({(ahora[k] - antes[k]) * 1000:+.1f} mm)' for k in antes]
    for p, cam in camaras.items():
        rutas[p].append(foto(cam, os.path.join(SALIDA, f'{p}-contexto-propia.png')))
    if 'sillon' in piezas:
        informe += ['', 'Traspaso en el sillón, con el puesto donde está hoy y cada uno con su pose `viendo`.',
                    'Con el sillón de terceros:'] + antes_traspaso + ['Con el propio:'] + traspaso_en_sillon(personajes)

    for p, (a, b) in rutas.items():
        destino = guardar(fila([leer(a), leer(b)]), os.path.join(SALIDA, f'{p}-contexto.png'))
        rotular(destino, [(24, 20, 'ACTUAL', 34), (ANCHO + 30, 20, 'PROPIA', 34)])


# ---------------------------------------------------------------------------


def main():
    os.makedirs(SALIDA, exist_ok=True)
    piezas = pedidas()
    muestras = int(opcion('--muestras', 64))
    medir = '--medir' in ARGS
    # Con una de las dos opciones se hace sólo esa mitad; con las dos o con ninguna, todo.
    hacer_sola = '--sola' in ARGS or '--contexto' not in ARGS
    hacer_contexto = '--contexto' in ARGS or '--sola' not in ARGS
    informe = ['Piezas propias del living.']

    if hacer_sola:
        escena_sola(muestras)
        informe += ['', 'Sola, en el origen (m):']
        for p in piezas:
            rutas, objs = sola(p, muestras, fotos=not medir)
            lo, hi = comun.caja(objs)
            informe.append(f'  {p:<12} {comun.triangulos(objs):5d} triángulos, {len(objs)} objetos; caja {np.round(lo, 4)} a {np.round(hi, 4)}')
            # Desde donde puede estar la cámara del sitio: nunca por debajo de 1,5 m.
            ojos = [(4 * math.cos(a), 4 * math.sin(a), h) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False) for h in (1.5, 3.2)]
            malas = comun.al_reves(objs, ojos)
            informe.append(f'  {"":<12} caras a la vista que miran para adentro: {malas or "ninguna"}')
            if rutas:
                guardar(fila([leer(r) for r in rutas]), os.path.join(SALIDA, f'{p}-sola.png'))
            for o in objs:
                bpy.data.objects.remove(o)
    if hacer_contexto:
        contexto(piezas, muestras, informe, fotos=not medir)

    texto = '\n'.join(informe)
    print('\n' + texto, flush=True)
    with open(os.path.join(SALIDA, 'medidas.txt'), 'w', encoding='utf-8') as fh:
        fh.write(texto + '\n')

    # La hoja: el living entero y, por pieza, la comparación arriba y las tres vistas abajo.
    # Entra lo que haya en la carpeta: una corrida parcial no repite las tomas que no cambiaron.
    if not medir:
        nombres = ['living-contexto'] + [f'{p}-{vista}' for p in PIEZAS for vista in ('contexto', 'sola')]
        rutas = [r for r in (os.path.join(SALIDA, f'{n}.png') for n in nombres) if os.path.exists(r)]
        if rutas:
            guardar(columna([leer(r, 2 * ANCHO + 6) for r in rutas], 14), os.path.join(SALIDA, 'hoja.jpg'))
    print(f'\n[previa] listo en {SALIDA}')


main()
