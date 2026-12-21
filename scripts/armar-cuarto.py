"""
Arma en Blender el estudio de OT Web: un loft de esquina, de noche, con tres
zonas —cocina, oficina y estar—, los muebles propios y los cuatro adentro, y
avisa si alguno atraviesa algo.

    node scripts/preparar-cuarto.mjs
    blender --background --factory-startup --python scripts/armar-cuarto.py
    blender blender/salida/cuarto/cuarto.blend --background --python scripts/hornear-cuarto.py

**La pose manda sobre el mueble.** Primero se mide dónde caen las manos, la cola,
las rodillas y la espalda de los cuatro en todos los cuadros del clip, y recién
después se hacen la mesa, el teclado y la silla a esa medida. Es la regla de
`specs/escena.md`, sólo que acá no se adivina: se construye.

**Todo se modela acá, en Blender**, con sus herramientas: tornos, tubos sobre
curvas, cáscaras con espesor, subdivisión, biseles. Quién hace qué:

- `taller.py`: las herramientas y los materiales.
- `texturas.py`: madera, ladrillo, hormigón, tela, azulejo, terrazo.
- `obra.py`: piso, paredes, ventanales, techo.
- `cocina.py`, `mobiliario.py`, `plantas.py`, `utileria.py`: lo de adentro.
- `propios/`: las piezas grandes, una por módulo: living, juego y café.

Deja en `blender/salida/cuarto/`:

- `cuarto.blend`: para seguir moviendo cosas a mano. Después de tocarlo se
  vuelve a correr `chequear-traspaso.py` y `hornear-cuarto.py` sobre él.
- `vista-<lugar>.png`, `vista-planta.png` e `informe.txt`.

Con `-- --sin-render` no saca las fotos; con `-- --muestras 32`, las saca más rápido.
"""

import importlib.util
import json
import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, 'scripts'))
# Los módulos del café se importan entre sí por nombre suelto.
sys.path.append(os.path.join(RAIZ, 'scripts', 'propios', 'cafe'))

import cocina  # noqa: E402
import colgados  # noqa: E402
import mobiliario  # noqa: E402
import obra  # noqa: E402
import plantas  # noqa: E402
import taller as T  # noqa: E402
import utileria  # noqa: E402
from propios.cafe import mate as mate_termo, reloj, taza  # noqa: E402
from propios.juego import mesa_pool, setup_gamer, silla_gamer  # noqa: E402
from propios.living import comun as living_comun, mesa_ratona, puff, sillon  # noqa: E402

SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'cuarto')
PERSONAJES = os.path.join(SALIDA, 'personajes')
ORDEN = ['ivan', 'fabricio', 'joaquin', 'nilo']
#: Quién va en cada puesto: el `REPARTO_FIJO` de `src/scene/reparto.ts`. Los traspasos se cuentan así.
REPARTO = {'puesto_cafe': 'fabricio', 'puesto_gamer': 'nilo', 'puesto_sillon': 'joaquin', 'puesto_isla': 'ivan'}

ALTURA = 1.75  # la de quien no dice la suya (`ALTURA` en team.ts)
POSE = 'tipeando'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def _modulo(nombre, archivo):
    spec = importlib.util.spec_from_file_location(nombre, os.path.join(RAIZ, 'scripts', archivo))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


chequeo = _modulo('chequeo', 'chequear-traspaso.py')

# ---------------------------------------------------------------------------
# Medidas, en metros. El piso es z 0; el interior va de -X0 a X0 y de -Y0 a Y0.
# El fondo (+Y) y la derecha (+X) son los frentes vidriados.

X0, Y0, ALTO = 8.0, 5.0, 3.9
PARED = 0.2
#: La isla de escritorios, en el medio: la oficina.
ISLA = Vector((-0.6, 0.4))
#: Hasta dónde bajan los conos de las campanas de la isla. Desde *equipo* la línea a la
#: cara de quien se sienta pasa a 0,17 m del eje del cono, a 1,25–1,36 de alto: un cono
#: que llegara a la tapa la cruzaba siempre. A 1,48 se apaga por encima.
CONO_ISLA = 1.48
MESA_ANCHO, MESA_FONDO, MESA_GRUESO = 1.30, 0.70, 0.025
#: El teclado de mesa: 27,9 × 11,5 cm, y 11 mm hasta arriba de las teclas de atrás.
TECLADO = (0.279, 0.115, 0.011)
#: Cuánto juego deja el pool contra cada pared: un taco mide 1,47 m y hay que poder echarlo atrás.
JUEGO_POOL = 1.45
#: Su centro: la mesa mide 2,36 × 1,38 y va contra la esquina del frente a la derecha.
POOL = (X0 - JUEGO_POOL - 1.18, -Y0 + JUEGO_POOL + 0.69)
#: La PC gamer, contra el frente y en el medio: donde la vista de inicio la alcanza.
GAMER_X = 0.0
#: El rincón gamer con muebles de verdad: la mesa a 75 cm (antes salía de las manos, a 88,6) y de
#: 60 de fondo, para que el teclado y el mouse queden a mano con la espalda en el respaldo. La
#: cadera, 26 cm detrás del borde. El pistón baja la silla 5 cm, a 47: a 52 las rodillas pasaban la
#: mesa. Un apoyapiés bajo, de 10. Los apoyabrazos bajan 6 cm y pasan bajo la mesa, al alto del antebrazo.
GAMER_MESA, GAMER_FONDO, GAMER_CADERA, GAMER_RAIZ, GAMER_APOYAPIES = 0.75, 0.60, 0.2566, 0.2675, 0.10
GAMER_BRAZOS, GAMER_SILLA, GAMER_PISTON = -0.06, -0.02, 0.05
#: Los puestos del sillón (x, z) y del café (y), donde ya estaban: las poses se hacen contra el cuarto.
SILLON_PUESTO, CAFE_Y = (6.904, 0.0795), 3.6262
#: La biblioteca de nichos, contra la pared de la izquierda.
BIBLIOTECA = {'centro_y': -2.0, 'ancho': 5.2, 'alto': 3.0, 'fondo': 0.42}

#: Margen entre la parte más baja de la mano y la tecla: se ve apoyada y no entra.
AIRE_TECLA = 0.003
#: La tapa de la mesa gamer, en metros.
VIDRIO = 0.005
#: Cuánto se hunde la cola en el almohadón. Sin esto se lee flotando.
HUNDE_ASIENTO = 0.01

#: Las pantallas comparten una imagen de 4 × 2 azulejos: los cuatro monitores (0-3),
#: las dos notebooks (4, 5), el monitor gamer (6) y la tele (7). El sitio dibuja cada uno en
#: vivo, en `pantallasVivas.ts`, con este mismo orden.
AZULEJOS = (4, 2)


# ---------------------------------------------------------------------------
# Utilidades


def cuarto():
    return T.coleccion('Cuarto')


def textura_codigo(rng, ancho=128, alto=80):
    """Renglones de código de pocos píxeles: se leen igual a lo lejos."""
    px = np.zeros((alto, ancho, 4), np.float32)
    px[..., :3] = (0.01, 0.015, 0.03)
    px[..., 3] = 1
    colores = [(0.35, 0.75, 1.0), (0.9, 0.55, 0.95), (0.55, 0.95, 0.6), (1.0, 0.8, 0.4), (0.75, 0.75, 0.8)]
    fila = 5
    while fila < alto - 4:
        x = 4 + int(rng.integers(0, 4)) * 4
        for _ in range(int(rng.integers(1, 5))):
            largo = int(rng.integers(3, 15))
            if x + largo > ancho - 4:
                break
            y = alto - fila
            px[y - 2:y, x:x + largo, :3] = colores[int(rng.integers(len(colores)))]
            x += largo + 2
        fila += 5 if rng.random() > 0.15 else 10
    return px


def textura_musica(ancho=128, alto=80):
    """Un reproductor de música: tapa, título, barra y botones. En el sitio se anima."""
    px = np.zeros((alto, ancho, 4), np.float32)
    px[..., :3] = (0.07, 0.07, 0.08)
    px[..., 3] = 1
    px[alto - 60:alto - 12, 10:58, :3] = (0.85, 0.35, 0.55)
    for k, largo in enumerate((44, 30)):
        y = alto - 22 - k * 8
        px[y - 3:y, 66:66 + largo, :3] = (0.9, 0.9, 0.9) if k == 0 else (0.55, 0.55, 0.58)
    px[14:16, 10:118, :3] = (0.3, 0.3, 0.32)
    px[14:16, 10:62, :3] = (0.12, 0.8, 0.38)
    px[4:10, 60:68, :3] = (0.9, 0.9, 0.9)
    return px


def mat_emisor(nombre, img, fuerza):
    """Un material que sólo emite lo que dice su imagen: las pantallas."""
    m = bpy.data.materials.new(nombre)
    nodos = m.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
    tex = nodos.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = img, 'Closest'
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = fuerza
    return m


def mapear_uv(o, u0, v0, u1, v1):
    """Lleva el UV 0..1 de un plano al rectángulo de su azulejo."""
    uv = o.data.uv_layers[0].data
    for d in uv:
        d.uv = (u0 + d.uv[0] * (u1 - u0), v0 + d.uv[1] * (v1 - v0))


def azulejo(o, i):
    """
    Lleva el UV de la pantalla a su azulejo, **derecho para quien la mira**.

    No se fía del UV que trae: lo arma de nuevo desde dónde está cada vértice.
    Un plano que mira a +Y tiene la x al revés para el que lo mira de frente, y
    las pantallas salían espejadas: no se notaba en renglones de código, sí en
    un marcador.
    """
    bpy.context.view_layer.update()
    me, mundo = o.data, o.matrix_world
    normal = (mundo.to_3x3() @ sum((p.normal * p.area for p in me.polygons), Vector())).normalized()
    derecha = Vector((0, 0, 1)).cross(normal).normalized()
    arriba = normal.cross(derecha)
    capa = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
    puntos = [mundo @ me.vertices[lazo.vertex_index].co for lazo in me.loops]
    us, vs = [p.dot(derecha) for p in puntos], [p.dot(arriba) for p in puntos]
    u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    for d, u, v in zip(capa.data, us, vs):
        d.uv = ((u - u0) / max(u1 - u0, 1e-6), (v - v0) / max(v1 - v0, 1e-6))
    cx, cy = AZULEJOS
    tx, ty = i % cx, i // cx
    mapear_uv(o, tx / cx, ty / cy, (tx + 1) / cx, (ty + 1) / cy)
    o['ot_sin_choque'] = True


def bvh_de(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for o in objs:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        base = len(verts)
        verts += [ev.matrix_world @ v.co for v in me.vertices]
        polys += [[base + i for i in p.vertices] for p in me.polygons]
        ev.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys)


def fondo_de(objs):
    """La y más chica de la malla de verdad: la caja de un objeto girado dice de más."""
    return min((o.matrix_world @ v.co).y for o in objs if o.type == 'MESH' for v in o.data.vertices)


def rayo(bvh, origen, direccion, dist=5.0):
    punto = bvh.ray_cast(Vector(origen), Vector(direccion).normalized(), dist)[0]
    if punto is None:
        raise SystemExit(f'El rayo desde {tuple(origen)} hacia {tuple(direccion)} no tocó nada')
    return punto


def puesto_vacio(nombre, lugar, giro, pose):
    """El Empty de un puesto: dónde se para la persona, hacia dónde mira y con qué pose."""
    e = bpy.data.objects.new(nombre, None)
    e.empty_display_type, e.empty_display_size = 'SINGLE_ARROW', 0.4
    cuarto().objects.link(e)
    e.location, e.rotation_euler = lugar, (0, 0, giro)
    e['ot_pose'] = pose
    bpy.context.view_layer.update()
    return e


# ---------------------------------------------------------------------------
# Las piezas propias (`scripts/propios/`)


def propia(objs, nombre, **props):
    """Marca una pieza propia: `hornear-cuarto.py` no le saca triángulos."""
    bpy.context.view_layer.update()
    for o in objs:
        if o.type == 'MESH':
            o['ot_propia'] = nombre
            for k, v in props.items():
                o[k] = v
    return objs


def puesta(objs, nombre, centro, z=0.0, giro=0.0, padre=None, **props):
    """Lleva a su lugar una pieza armada en el origen: centrada en `centro`
    (x, y del mundo), apoyada en `z` y girada `giro`."""
    living_comun.colocar(objs, centro, z, giro, padre)
    return propia(objs, nombre, **props)


# ---------------------------------------------------------------------------
# La gente


def altura_de(id_):
    """Lo que mide cada uno en el sitio (`altura` en team.ts); lo deja `preparar-cuarto.mjs`."""
    ruta = os.path.join(PERSONAJES, 'alturas.json')
    if not os.path.exists(ruta):
        return ALTURA
    with open(ruta, encoding='utf-8') as f:
        return json.load(f).get(id_.split('_')[0], ALTURA)


def importar(id_):
    antes_obj, antes_acc = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PERSONAJES, f'{id_}.glb'))
    nuevos = set(bpy.data.objects) - antes_obj
    arm = next(o for o in nuevos if o.type == 'ARMATURE')
    malla = next(o for o in nuevos if o.type == 'MESH' and o.parent == arm)
    # El importador deja una esfera para dibujar los huesos: no es del cuarto.
    for o in nuevos - {arm, malla}:
        bpy.data.objects.remove(o)
    for b in arm.pose.bones:
        b.custom_shape = None
    for o in (arm, malla):
        for c in list(o.users_collection):
            c.objects.unlink(o)
        T.coleccion('Gente').objects.link(o)
    arm.name, malla.name = id_, f'{id_}_cuerpo'

    # Cada pose del sitio llega como una acción; el puesto dice cuál usa (`ot_pose`)
    # y `chequear-traspaso.py` la busca acá.
    acciones = {a.name.split('.')[0]: a for a in set(bpy.data.actions) - antes_acc}
    arm['ot_acciones'] = {k: a.name for k, a in acciones.items()}
    # Blender no guarda una acción que nadie usa: sin esto el .blend perdía tres de cuatro poses.
    for a in acciones.values():
        a.use_fake_user = True
    ad = arm.animation_data_create()
    for t in list(ad.nla_tracks):
        ad.nla_tracks.remove(t)

    # Las poses ya llegan como las muestra el sitio: recortadas, con la cadera
    # quieta y con el ajuste de cada cuerpo (`preparar-cuarto.mjs`).
    chequeo.usar_pose(arm, POSE)

    # Como `CharacterModel`: la escala sale de la caja en reposo, y se apoya en el piso.
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    co = chequeo.vertices_mundo(malla, bpy.context.evaluated_depsgraph_get())
    s = altura_de(id_) / (co[:, 2].max() - co[:, 2].min())
    apoyo = -co[:, 2].min() * s
    arm.data.pose_position = 'POSE'
    arm.scale = arm.scale * s
    arm.location = (0, 0, apoyo)
    return arm, malla


def medir(arm, malla, pose=POSE):
    """Dónde cae cada parte en todos los cuadros de `pose`, con el personaje en el
    origen mirando a -Y. `f` es la distancia hacia adelante."""
    chequeo.usar_pose(arm, pose)
    dg = bpy.context.evaluated_depsgraph_get()
    partes = np.array(chequeo.partes(malla))
    es = lambda *nombres: np.array([any(p.startswith(n) for n in nombres) for p in partes])  # noqa: E731
    mano, torso, asiento = es('mano'), es('torso', 'cadera'), es('cadera', 'muslo')
    piernas, pies = es('muslo', 'pierna'), es('pie')

    m = {k: [] for k in ('mano_z', 'mano_f0', 'mano_f1', 'mano_x', 'mano_puntos', 'cola', 'rodilla', 'espalda', 'panza', 'ojos',
                         'pie_f', 'pie_f0', 'pie_z', 'pantorrilla_f0', 'pierna_puntos')}
    pantorrillas = es('pierna')
    # Cuadro por cuadro: de a tres se perdía el golpe de un dedo, y la tecla quedaba arriba de la yema.
    for f in chequeo.cuadros(arm, 1):
        bpy.context.scene.frame_set(f)
        co = chequeo.vertices_mundo(malla, dg)
        x, fw, z = co[:, 0], -co[:, 1], co[:, 2]
        cadera = arm.matrix_world @ arm.pose.bones['mixamorig:Hips'].head
        cab = arm.matrix_world @ arm.pose.bones['mixamorig:Head'].head
        fc = -cadera.y

        m['mano_z'].append(z[mano].min())
        m['mano_f0'].append(fw[mano].min())
        # Lo que lleva en la mano llega más lejos que los dedos.
        cosa = chequeo.en_la_mano(arm, pose)
        m['mano_f1'].append(max(fw[mano].max(), -cosa['puntos'][:, 1].min()) if cosa else fw[mano].max())
        m['mano_x'].append(x[mano].mean())
        m['mano_puntos'].append(np.stack([x[mano], fw[mano], z[mano]], axis=1))
        m['pierna_puntos'].append(np.stack([x[piernas], fw[piernas], z[piernas]], axis=1))
        sel = asiento & (fw > fc - 0.15) & (fw < fc + 0.25)
        m['cola'].append(z[sel].min() if sel.any() else z[asiento].min())
        rod = piernas & (fw > fc + 0.30)
        m['rodilla'].append(z[rod].max() if rod.any() else z[piernas].max())
        cola = m['cola'][-1]
        sel = torso & (z > cola + 0.15) & (z < cola + 0.70)
        m['espalda'].append(fw[sel].min())
        m['panza'].append(fw[sel].max())
        m['ojos'].append(cab.z + 0.08)
        m['pie_f'].append(fw[pies].max())
        m['pie_f0'].append(fw[pies].min())
        m['pie_z'].append(z[pies].min())
        sel = pantorrillas & (z < cola)
        m['pantorrilla_f0'].append(fw[sel].min() if sel.any() else fc)

    chequeo.usar_pose(arm, POSE)
    return {
        'pantorrilla_f0': min(m['pantorrilla_f0']),
        'pie_f0': min(m['pie_f0']),
        'pie_z': min(m['pie_z']),
        'mano_z': min(m['mano_z']),
        'mano_f0': min(m['mano_f0']),
        'mano_f1': max(m['mano_f1']),
        'mano_x': float(np.mean(m['mano_x'])),
        'mano_puntos': np.vstack(m['mano_puntos']),     # (x, adelante, alto) de cada vértice de las manos, en cada cuadro
        'pierna_puntos': np.vstack(m['pierna_puntos']),  # y de los muslos y las pantorrillas
        'cola': min(m['cola']),
        'rodilla': max(m['rodilla']),
        'espalda': min(m['espalda']),
        'panza': max(m['panza']),
        'ojos': float(np.mean(m['ojos'])),
        'pie_f': max(m['pie_f']),
    }


# ---------------------------------------------------------------------------
# Un puesto, a la medida de los cuatro


def medida_del_puesto(medidas):
    """
    El escritorio de la oficina con medidas de mueble de verdad: mesa a 74 cm,
    asiento a 46. Antes salía de la pose compartida de tipear, y con los
    cuerpos nuevos daba una mesa de 52 y un asiento de 31. Ahora cada uno tiene
    su secuencia hecha contra el mueble (`secuencias-mpfb.py`). En metros,
    desde la cadera de quien se sienta: `f` hacia adelante.
    """
    borde = 0.22
    return {
        'tapa': 0.74,
        'borde': borde,
        # El teclado 12 cm adentro de la mesa, la parte de las letras frente al cuerpo.
        'teclado_f': borde + 0.12,
        'teclado_x': 0.03,
        'asiento': 0.46,
        'respaldo': -0.15,
        'monitor_f': borde + MESA_FONDO - 0.20,
        'ojos': 1.22,
        'rodilla': 0.58,
    }


def marcar_mate_termo_equipo(piezas, giro, padre, col):
    # Al centrar el conjunto cambia el origen si la bombilla es más corta.
    # Volver a apoyar cada recipiente por su propio eje sobre la mesa.
    copa = Vector((0.4479, 0.7616, 0.74))
    for sufijo, apoyo in (('_mate', copa), ('_termo', Vector((0.5959, 0.7711, 0.74)))):
        cuerpo = next(o for o in piezas if o.name == 'mate_2' + sufijo)
        puntos = [cuerpo.matrix_world @ v.co for v in cuerpo.data.vertices]
        centro = (Vector(tuple(min(p[i] for p in puntos) for i in range(3))) +
                  Vector(tuple(max(p[i] for p in puntos) for i in range(3)))) / 2
        centro.z = min(p.z for p in puntos)
        for o in piezas:
            if ('_termo' in o.name) == (sufijo == '_termo'):
                matriz = o.matrix_world.copy()
                matriz.translation += apoyo - centro
                o.matrix_world = matriz
    T.vacio('ancla_mate_equipo', copa, giro + math.pi, col=col)
    bpy.context.view_layer.update()
    termo = []
    for o in piezas:
        if '_termo' in o.name:
            # Es inspeccionable pero quieto: conserva su sombra y su luz
            # en el atlas. Se separa recién al terminar el horneado.
            o['ot_termo_equipo'] = True
            termo.append(o)
        else:
            o['ot_suelto'] = 'mate_equipo'
    # El ancla es el medio de la base de la caja en los ejes propios del
    # termo, incluido el asa. El eje cilíndrico es otro: lo necesita la
    # impresión de los stickers para envolver la pared.
    R = Matrix.Rotation(giro, 3, 'Z')
    Ri = R.inverted()
    puntos = [Ri @ (o.matrix_world @ v.co) for o in termo for v in o.data.vertices]
    lo = Vector(tuple(min(v[i] for v in puntos) for i in range(3)))
    hi = Vector(tuple(max(v[i] for v in puntos) for i in range(3)))
    centro = (lo + hi) / 2
    centro.z = lo.z
    cuerpo = next(o for o in termo if o.name == 'mate_2_termo')
    vs = [Ri @ (cuerpo.matrix_world @ v.co) for v in cuerpo.data.vertices]
    eje = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2,
                  (min(v.y for v in vs) + max(v.y for v in vs)) / 2, lo.z))
    ancla = T.vacio('ancla_termo_equipo', R @ centro, giro, col=col)
    bpy.context.view_layer.update()
    matriz_ancla = ancla.matrix_world.copy()
    ancla.parent = padre
    ancla.matrix_world = matriz_ancla
    desplazamiento = eje - centro
    ancla['ot_eje_cilindro'] = [desplazamiento.x, desplazamiento.z, -desplazamiento.y]
    ancla['ot_costura_sticker_grados'] = 135
    return ancla


def puesto(n, empty, p, mats, ocupado=True):
    """Mesa, silla, monitor y lo de cada uno, en el espacio del puesto: el
    personaje en el origen mirando a -Y."""
    P = lambda x, f, z: Vector((x, -f, z))  # noqa: E731
    sufijo = f'_{n}'
    col = cuarto()

    # Mesa: dos pórticos de caño de hierro, lejos de las rodillas. La tapa es una
    # sola para las cuatro: la arma `oficina`.
    f_mesa = p['borde'] + MESA_FONDO / 2
    alto_pata = p['tapa'] - MESA_GRUESO
    piezas = []
    for lado in (-1, 1):
        x = lado * (MESA_ANCHO / 2 - 0.05)
        for f in (p['borde'] + 0.07, p['borde'] + MESA_FONDO - 0.07):
            piezas.append(((0.04, 0.04, alto_pata), tuple(P(x, f, alto_pata / 2))))
        piezas.append(((0.04, MESA_FONDO - 0.1, 0.04), tuple(P(x, f_mesa, alto_pata - 0.02))))
        piezas.append(((0.04, MESA_FONDO - 0.1, 0.03), tuple(P(x, f_mesa, 0.015))))
    T.cajas(f'mesa_patas{sufijo}', piezas, mats['acero'], empty, b=0.003)
    T.caja(f'mesa_faldon{sufijo}', (MESA_ANCHO - 0.2, 0.018, 0.22), P(0, p['borde'] + MESA_FONDO - 0.04, alto_pata - 0.11),
           mats['acero'], empty)

    # Teclado y mouse bajo las manos; mirando a -Y, la derecha queda del lado -X.
    utileria.teclado(f'teclado{sufijo}', P(p['teclado_x'], p['teclado_f'], p['tapa']), 0, empty, col, mats['teclados'])
    utileria.mouse(f'mouse{sufijo}', P(p['teclado_x'] - 0.3, p['teclado_f'], p['tapa']), 0, empty, col)

    # Un monitor de 24" de bisel fino por mesa. Su pantalla es un azulejo de la imagen
    # compartida que el sitio anima; se sigue llamando `imac_<n>_pantalla`, el nombre
    # que conoce la sesión de las pantallas.
    utileria.monitor(f'imac{sufijo}', P(0, p['monitor_f'], p['tapa']), 0, empty, col, mats['pantallas'])
    azulejo(bpy.data.objects[f'imac{sufijo}_pantalla'], n - 1)

    # Lo de cada uno, a la izquierda y lejos del mouse: la notebook al lado en dos, una
    # suculenta en los otros dos. En todo el estudio hay dos cafés y dos mates: acá
    # va el café de quien trabaja y el mate de la mesa de al lado.
    mundo = empty.matrix_world
    if n in (1, 3):
        # De cara a la silla: girada -25° le daba la espalda, casi de perfil.
        x_nb, f_nb = 0.47, p['monitor_f'] - 0.08
        utileria.notebook(f'macbook{sufijo}', P(x_nb, f_nb, p['tapa']), math.atan2(x_nb, f_nb), empty, col,
                          mats['pantallas'], mats['teclados'])
        azulejo(bpy.data.objects[f'macbook{sufijo}_pantalla'], 4 + (n == 3))
    else:
        utileria.maceta_suculenta(f'suculenta_mesa{sufijo}', P(-0.5, p['borde'] + 0.5, p['tapa']), 0, empty, col, n)
    if n == 1:
        puesta(taza.construir(f'taza{sufijo}', esmalte='verde'), f'taza{sufijo}',
               (mundo @ P(-0.52, p['borde'] + 0.2, 0)).xy, p['tapa'], empty.rotation_euler.z, empty, ot_resolucion=2.0)
    elif n == 2:
        giro = empty.rotation_euler.z + math.radians(30)
        piezas = puesta(mate_termo.construir(f'mate{sufijo}', bombilla_interior=True), f'mate{sufijo}',
                        (mundo @ P(0.5, p['borde'] + 0.3, 0)).xy, p['tapa'], giro, empty, ot_resolucion=2.0)
        marcar_mate_termo_equipo(piezas, giro, empty, col)

    # La silla cuelga de su propio Empty: en las mesas vacías queda corrida y
    # girada, como la deja quien se levanta.
    silla = T.vacio(f'silla{sufijo}', (0, 0, 0), 0, empty)
    if not ocupado:
        rng = np.random.default_rng(n)
        silla.location = (float(rng.uniform(-0.15, 0.15)), float(rng.uniform(0.15, 0.3)), 0)
        silla.rotation_euler.z = float(rng.uniform(-0.5, 0.5))
    mobiliario.silla_oficina(f'silla{sufijo}', silla, p['asiento'], p['respaldo'], mats)


# ---------------------------------------------------------------------------
# Las zonas


def oficina(p, mats):
    """La isla: dos mesas contra dos, sobre su alfombra y bajo dos campanas.
    Trabaja uno solo; las otras tres quedaron con la silla corrida."""
    borde_isla = p['borde'] + MESA_FONDO
    e = None
    for n, (dx, dy, giro) in enumerate([(-0.65, borde_isla, 0), (0.65, borde_isla, 0),
                                        (-0.65, -borde_isla, math.pi), (0.65, -borde_isla, math.pi)], 1):
        lugar = (ISLA.x + dx, ISLA.y + dy, 0)
        if n == 1:
            e = puesto_vacio('puesto_isla', lugar, giro, POSE)
            base = e
        else:
            base = T.vacio(f'mesa_{n}', lugar, giro)
            bpy.context.view_layer.update()
        puesto(n, base, p, mats, ocupado=(n == 1))

    # Una sola tapa de roble para las cuatro mesas. Eran cuatro apoyadas borde con
    # borde, y con PS1 la cruz de las juntas dejaba una fila de puntos negros.
    # Se llama como la del puesto 1 y cuelga de él: `poses-mpfb.py` la mide por ese nombre.
    T.bisel(T.caja('mesa_tapa_1', (2 * MESA_ANCHO, 2 * MESA_FONDO, MESA_GRUESO),
                   (MESA_ANCHO / 2, -borde_isla, p['tapa'] - MESA_GRUESO / 2), mats['roble'], e, veta=0, ot_resolucion=1.4), 0.004)

    alfombra = T.caja('alfombra_isla', (4.0, 4.4, 0.012), (ISLA.x, ISLA.y, 0.006), mats['alfombra'], quitar='-z', ot_tolerancia=0.02)
    T.uv_recorte(alfombra, 0.0, 0.0, 1.0, 0.5)
    for k, dx in enumerate((-0.65, 0.65)):
        mobiliario.colgante(f'colgante_isla_{k}', (ISLA.x + dx, ISLA.y, 1.98), ALTO, mats, energia=85, cono=p['tapa'], corta=CONO_ISLA)
    return e


def biblioteca(mats):
    """La pared de nichos, con una cosa por nicho y su luz: sin relleno."""
    col = cuarto()
    b = BIBLIOTECA
    e, nichos = mobiliario.estanteria('biblioteca', (-X0 + b['fondo'], b['centro_y'], 0), -math.pi / 2,
                                      b['ancho'], b['alto'], b['fondo'], 7, 4, mats)
    u = utileria
    hondo = -0.2  # el medio del nicho, de adelante hacia atrás

    # Una pieza por nicho. El horneado conserva su origen y su malla por separado.
    def pieza(nombre, c, f, giro, aumento, construir, material=col, **opciones):
        x, z, _, _ = nichos[(c, f)]
        lugar = (x, hondo, z)
        construir(nombre, lugar, giro, e, material, **opciones)
        raiz = next(o for o in e.children if o.name == nombre)
        raiz.scale *= aumento
        bpy.context.view_layer.update()
        # El origen de las metabolas no siempre cae en la base. Asentar todo el conjunto, incluidos ojos y pico.
        partes = [o for o in raiz.children_recursive if o.type == 'MESH']
        raiz.location.z += z - min((o.matrix_world @ v.co).z for o in partes for v in o.data.vertices)
        T.vacio('ancla_' + nombre, lugar, giro, e)
        for parte in partes:
            parte['ot_suelto'] = nombre

    pieza('tocadiscos', 1, 1, 0, 1.1, u.tocadiscos)
    pieza('pato', 3, 2, 0.4, 2.1, u.pato, escala=1.5)
    pieza('camara', 5, 1, -0.3, 2.8, mobiliario.camara, mats)
    # Kaneki ocupa el nicho (0, 3): publicar-cuarto.mjs lo añade con su atlas
    # y luz propios, tomando la posición de objetos.ts.
    pieza('consola', 3, 3, 0, 2.8, u.consola_portatil)
    pieza('rubik', 6, 3, 0.3, 4.5, u.cubo_rubik)
    return e


def living(mats, medidas):
    """
    El sillón en L con alguien mirando la tele. El asiento y el respaldo no se
    escriben: se miden tirando rayos contra el sillón, y la persona se apoya ahí
    con la pose `viendo`.
    """
    # El sillón va contra el frente vidriado de la derecha, 6 cm separado de sus pilares.
    c = X0 - 5.5 - 0.06
    sofa = puesta(sillon.construir('sofa'), 'sofa', (4.15 + c, 2.55), ot_tolerancia=0.06, ot_resolucion=1.6)  # almohadones: ceden
    bvh = bvh_de(sofa)
    y = 2.3
    asiento = rayo(bvh, (4.85 + c, y, 1.5), (0, 0, -1)).z
    respaldo = rayo(bvh, (4.0 + c, y, asiento + 0.25), (1, 0, 0)).x
    frente = rayo(bvh, (3.0 + c, y, asiento - 0.08), (1, 0, 0)).x
    # El zócalo puede no existir a esa altura: entre las patas el rayo pasa de largo.
    zocalos = [bvh.ray_cast(Vector((3.0 + c, y, h)), Vector((1, 0, 0)), 5.0)[0] for h in (0.17, 0.12, 0.06)]
    zocalo = min((p.x for p in zocalos if p is not None), default=None)
    v = list(medidas.values())
    # El puesto queda fijo: la pose se hace contra el sillón (`secuencias-mpfb.py`) y
    # mide desde acá. Si saliera de la pose, cada clip nuevo correría el puesto.
    x, z = SILLON_PUESTO
    e = puesto_vacio('puesto_sillon', (x, y, z), -math.pi / 2, 'viendo')

    # La tele enfrente, a dos metros y medio, mirándolo: una de tubo, con su
    # gabinete de madera, sobre un aparador. Su pantalla es el azulejo 7.
    xt = x - 2.5
    mobiliario.aparador('aparador', (xt - 0.05, y, 0), -math.pi / 2, mats)
    mobiliario.tele_retro('tele', (xt + 0.12, y + 0.15, 0.52), -math.pi / 2, mats, mats['pantallas'])
    azulejo(bpy.data.objects['tele_pantalla'], 7)
    plantas.mata('mata_aparador', (xt - 0.05, y - 0.5, 0.52), 0, None, mats, semilla=11, color='grafito', tam=0.06, cuantas=20)
    # La mesa ratona, en el medio.
    ratona = puesta(mesa_ratona.construir('mesa_ratona'), 'mesa_ratona', (x - 1.25, y), 0, math.pi / 2, ot_resolucion=1.6)
    bandeja = rayo(bvh_de(ratona), (x - 1.25, y - 0.35, 1.0), (0, 0, -1)).z
    # Sobre la mesa ratona queda el termo, suelto. El mate lo tiene en la mano quien mira la tele.
    for o in puesta(mate_termo.construir('mate_living'), 'mate_living', (x - 1.25, y - 0.35), bandeja, math.radians(-20), ot_resolucion=2.0):
        if o.name.startswith('mate_living_termo'):
            o['ot_suelto'] = 'termo'
        else:
            bpy.data.objects.remove(o)
    puesta(puff.construir('puff'), 'puff', (x - 2.6, y + 1.3), ot_resolucion=1.4)
    alfombra = T.caja('alfombra_living', (3.4, 3.2, 0.012), (x - 1.3, y + 0.2, 0.006), mats['alfombra'], quitar='-z', ot_tolerancia=0.02)
    T.uv_recorte(alfombra, 0.0, 0.5, 1.0, 1.0)
    mobiliario.lampara_pie('lampara_pie', (X0 - 0.5, 0.62, 0), mats)
    plantas.monstera('monstera', (X0 - 0.75, -0.55, 0), mats, semilla=2)
    return e, {'asiento': asiento, 'respaldo': respaldo, 'raiz': z, 'pies': z + min(m['pie_z'] for m in v), 'tele': (xt + 0.12, y + 0.15)}


def rincon_gamer(mats, medidas):
    """
    La PC gamer contra el frente, con medidas de muebles de verdad: la silla gamer
    tiene su altura, la mesa la suya y debajo va un apoyapiés. La pose de jugar
    se hace contra este set (`secuencias-mpfb.py`), no al revés.
    """
    gx = GAMER_X
    fondo = GAMER_FONDO
    # La cadera, GAMER_CADERA detrás del borde de la mesa.
    ry = -Y0 + fondo + GAMER_CADERA

    # 13 cm detrás de la cadera: con 10, la pantorrilla de Nilo rozaba el frente del asiento.
    silla = propia(silla_gamer.construir('silla_gamer', lugar=(gx, ry + GAMER_SILLA, 0), col=cuarto(), brazos=GAMER_BRAZOS,
                                          baja=GAMER_PISTON), 'silla_gamer')
    asiento = rayo(bvh_de(silla), (gx, ry + GAMER_SILLA - 0.11, 1.0), (0, 0, -1)).z
    rz = GAMER_RAIZ

    # El set, con la base en la tapa de la mesa y el fondo contra la pared.
    setup = propia(setup_gamer.construir('setup', lugar=(gx - 0.268, -Y0 - setup_gamer.PARED, GAMER_MESA), col=cuarto(),
                                         ot_resolucion=1.6), 'setup')
    # Su pantalla es el azulejo 6: el reproductor de música.
    azulejo(next(o for o in setup if o.name.endswith('_pantalla')), 6)
    # El mouse lo mueve la mano: no es un obstáculo ni va en el horneado del cuarto.
    for o in setup:
        if o.type == 'MESH' and o.name.startswith('setup_mouse_'):
            o['ot_suelto'], o['ot_suelto_mano'] = 'mouse', True
    bpy.context.view_layer.update()
    e = puesto_vacio('puesto_gamer', (gx, ry, rz), 0, 'jugando')
    tapa = GAMER_MESA
    pared = fondo_de(setup) + Y0

    # Tapa de vidrio templado, fina.
    negro = T.mat('vidrio_negro', cocina.VIDRIO_NEGRO, 0.1)
    T.caja('gamer_mesa', (1.6, fondo, VIDRIO), (gx, -Y0 + fondo / 2, tapa - VIDRIO / 2), negro)
    T.cajas('gamer_patas', [((0.04, fondo - 0.05, tapa - VIDRIO), (gx + lado * 0.76, -Y0 + fondo / 2, (tapa - VIDRIO) / 2)) for lado in (-1, 1)],
            mats['acero'], b=0.003)
    # La tira va bajo el vidrio, metida 8 cm y mirando al piso: en el canto cruzaba
    # la panza de quien juega, y con el halo se leía como un tajo rojo.
    T.brillar(T.caja('gamer_led', (1.4, 0.015, 0.004), (gx, -Y0 + fondo - 0.08, tapa - VIDRIO - 0.003), negro), 'rojo')
    T.luz('gamer_luz', 'POINT', (gx, -Y0 + 0.6, 0.62), 12, (1.0, 0.2, 0.12), shadow_soft_size=0.3)

    # Un apoyapiés bajo, adelante: los pies van estirados hacia la mesa, con la pantorrilla lejos del asiento.
    pies = GAMER_APOYAPIES
    T.caja('gamer_apoyapies', (0.46, 0.45, pies - 0.004), (gx, ry - 0.52, (pies - 0.004) / 2), mats['plastico'], b=0.004)

    return e, {'asiento': asiento, 'raiz': rz, 'tapa': tapa, 'pies': pies, 'pared': pared}


def barra_cafe(medidas, sanremo):
    """De pie y de espaldas al cuarto, frente a la máquina de espresso mientras sale el café."""
    v = list(medidas.values())
    puntos = [o.matrix_world @ Vector(c) for o in sanremo if o.type == 'MESH' for c in o.bound_box]
    # El medio de la máquina, no el promedio de sus piezas: tiene más cosas de un lado que del otro.
    cx = (min(p.x for p in puntos) + max(p.x for p in puntos)) / 2
    frente = min(p.y for p in puntos)
    # Fijo, como el del sillón: la secuencia del café se hace contra la máquina.
    ry = CAFE_Y
    e = puesto_vacio('puesto_cafe', (cx, ry, 0), math.pi, 'cafe')
    return e, {'raiz': ry}


def juegos(mats):
    """El pool en la esquina del frente, con su lámpara, y lo que cuelga de esa pared."""
    propia(mesa_pool.construir('pool', lugar=(*POOL, 0), col=cuarto()), 'pool')
    mobiliario.lampara_pool('lampara_pool', POOL, 1.65, ALTO, mats, cono=mesa_pool.PANO)
    posters(mats)
    mobiliario.puerta('puerta', (3.2, -Y0, 0), 0, mats)
    # El regulador gótico, colgado del pilar de la izquierda de la puerta: el que se ve desde el pool.
    # El péndulo va suelto, para que el sitio lo haga oscilar (`pendulo.ts`).
    piezas = puesta(reloj.construir('reloj'), 'reloj', (-1.6, -Y0 + 0.14 + reloj.FONDO / 2), 1.55, math.pi, ot_resolucion=2.0)
    for o in piezas:
        if '_pendulo_' in o.name:
            o['ot_suelto'] = 'pendulo'
    plantas.sansevieria('sansevieria_puerta', (1.2, -Y0 + 0.3, 0), mats, alto=0.95, hojas=14, semilla=3, radio=0.17, maceta_alto=0.34,
                        color='grafito')
    plantas.ficus('ficus_pool', (X0 - 0.55, -Y0 + 0.55, 0), mats, alto=1.75, semilla=4, color='barro')


#: El medio del paño de ladrillo entre los pilares del frente de x -4,825 y -1,6.
PANO_FRENTE = -3.2125


def estante_frente(mats):
    """La estantería baja bajo Soda Stereo: libros, discos y un potus."""
    col = cuarto()
    fondo = 0.32
    # La espalda 2 cm adelante de la pared: el zócalo mide 1,4.
    e, nichos = mobiliario.estanteria('estante_frente', (PANO_FRENTE, -Y0 + 0.02 + fondo, 0), 0, 2.3, 1.0, fondo, 4, 2, mats,
                                      cerradas=0)
    hondo = -0.17

    def en(c, f, dx=0.0, dy=0.0):
        x, z, _, _ = nichos[(c, f)]
        return (x + dx, hondo + dy, z)

    mobiliario.libros('libros_frente_a', en(0, 0, -0.24, 0.08), 0, e, 12, 31)
    utileria.vinilos('vinilos_frente', en(1, 0, -0.2, 0.08), 0, e, col, cantidad=9, semilla=40)
    mobiliario.libros('libros_frente_b', en(1, 0, 0.1, 0.08), 0, e, 4, 33, acostados=True)
    mobiliario.libros('libros_frente_c', en(2, 0, -0.24, 0.08), 0, e, 11, 34)
    mobiliario.libros('libros_frente_d', en(3, 0, -0.24, 0.08), 0, e, 7, 35)
    mobiliario.libros('libros_frente_e', en(3, 0, 0.1, 0.08), 0, e, 3, 36, acostados=True)
    # Las guías cortas: más largas caían sobre los libros de abajo.
    plantas.potus('potus_frente', en(0, 1, 0.0, 0.1), 0, e, mats, guias=3, largo=0.22, semilla=6)
    mobiliario.libros('libros_frente_f', en(1, 1, -0.24, 0.08), 0, e, 8, 37)
    utileria.vinilo_de_frente('tapa_frente', en(2, 1, 0.0, -0.08), 0, e, col, 44)
    mobiliario.libros('libros_frente_g', en(3, 1, -0.1, 0.08), 0, e, 5, 38, acostados=True)
    mobiliario.parlante('parlante_frente', en(3, 1, 0.16, 0.15), -0.15, e, mats)
    return e


def posters(mats):
    """Los pósters, donde los ven los lugares de la cámara. Los de artistas los eligió Fabri."""
    frente = -Y0
    # El paño de ladrillo entre los dos pilares del frente: Soda Stereo, grande y con su luz,
    # sobre una estantería baja. Ahí iban cuatro pósters de programación sueltos y, en el paño
    # de al lado, un cuadro que el pilar tapaba desde el pool (pedido de Fabri del 2026-12-20).
    colgados.poster('poster_soda', (PANO_FRENTE, frente, 1.86), 0, 0.84, 'soda', mats, perfil=0.03, luz=4)
    estante_frente(mats)
    # El bucle de café y código centrado sobre la mesa gamer.
    colgados.poster('poster_bucle', (GAMER_X, frente, 2.02), 0, 0.46, 'bucle', mats)
    # Junto al pool, donde iba el cuadro.
    colgados.poster('poster_king_of_pop', (6.35, frente, 1.92), 0, 0.72, 'king-of-pop', mats, marco='laton', perfil=0.028, luz=5)
    # En los pilares del fondo, a los lados del ventanal del medio, cada uno con su luz.
    pilar = Y0 - 0.14
    colgados.poster('poster_nirvana', (-1.6, pilar, 1.95), math.pi, 0.37, 'nirvana', mats, perfil=0.016, luz=3)
    colgados.poster('poster_beatles', (1.6, pilar, 1.95), math.pi, 0.37, 'beatles', mats, marco='nogal', perfil=0.016, luz=3)
    colgados.poster('poster_binario', (-4.825, pilar, 2.0), math.pi, 0.36, 'binario', mats, perfil=0.016, luz=2.5)
    # Y en el machón de la derecha, al lado del sillón.
    colgados.poster('poster_bieber', (X0 - 0.04, 1.65, 1.95), math.pi / 2, 0.37, 'bieber', mats, marco='blanco', perfil=0.016, luz=3)


def verde_y_cartel(mats):
    """Las plantas de piso, las de los alféizares y el cartel de la cocina."""
    plantas.ficus('ficus', (-4.3, Y0 - 0.5, 0), mats, alto=2.1, semilla=1)
    plantas.strelitzia('strelitzia', (1.85, Y0 - 0.55, 0), mats, alto=2.2, semilla=6)
    plantas.sansevieria('sansevieria', (-1.6, Y0 - 0.42, 0), mats, alto=0.9, semilla=9, color='azul')
    e = T.vacio('alfeizares', (0, 0, 0))
    z = 0.505
    plantas.cactus('cactus_a', (-3.95, Y0 + 0.03, z), 0, e, mats, alto=0.22, semilla=1)
    plantas.mata('mata_a', (-2.5, Y0 + 0.03, z), 0, e, mats, semilla=5, color='blanca')
    plantas.mata('mata_b', (-0.75, Y0 + 0.03, z), 0, e, mats, semilla=6, color='mostaza', tam=0.05)
    plantas.cactus('cactus_b', (0.6, Y0 + 0.03, z), 0, e, mats, alto=0.16, semilla=2, color='grafito')
    plantas.cactus('cactus_c', (3.9, Y0 + 0.03, z), 0, e, mats, alto=0.26, semilla=3, color='blanca')
    plantas.mata('mata_c', (5.8, Y0 + 0.03, z), 0, e, mats, semilla=7, color='azul')
    plantas.mata('mata_d', (X0 + 0.03, 0.55, z), 0, e, mats, semilla=8)
    plantas.cactus('cactus_d', (X0 + 0.03, -0.7, z), 0, e, mats, alto=0.2, semilla=4, color='mostaza')

    # El logo en neón, sobre el ladrillo, arriba de la heladera: se ve desde todo el cuarto.
    colgados.neon_logo('neon_logo', (-X0, 1.78, 3.0), -math.pi / 2, 1.15, mats)


def rieles(mats):
    """Los rieles de focos: uno baña la pared del frente; el otro, la biblioteca."""
    z = ALTO - 0.55
    frente = -Y0 + 0.02
    obra.riel('riel_frente', (-7.0, -3.6, z), (7.2, -3.6, z),
              [(-6.0, frente, 1.85), (-3.0, frente, 1.7), (GAMER_X, frente, 1.95), (3.2, frente, 1.4), (6.35, frente, 1.85)], ALTO, mats)
    xb = -X0 + BIBLIOTECA['fondo']
    obra.riel('riel_biblioteca', (-6.3, -4.3, 2.98), (-6.3, 0.3, 2.98), [(xb, -3.6, 1.7), (xb, -2.0, 1.7), (xb, -0.4, 1.7)], ALTO, mats,
              energia=120)


#: Cuánto queda del relleno —la ciudad, el reflector de la calle, el mundo y los
#: rieles de focos— al hornear. Con 1 el cuarto quedaba parejo; con casi nada
#: manda la luz de cada lámpara. Lo eligió Fabri mirando; ver `specs/escena.md`.
RELLENO = 0.05


def luces(vidrios, tele):
    """Las que hornean y no van pegadas a un mueble: la ciudad que entra por los
    ventanales, la tele y el brillo de cada pantalla."""
    for k, v in enumerate(vidrios):
        cx, cy, cz = v['centro']
        if v['eje'] == 'x':  # el fondo: el resplandor azul de la ciudad
            T.luz(f'ciudad_{k}', 'AREA', (cx, cy + 0.45, cz), 34 * v['ancho'] * v['alto'] / 7.5, (0.42, 0.6, 1.0),
                  rot=(math.radians(-90), 0, 0), shape='RECTANGLE', size=v['ancho'] * 0.9, size_y=v['alto'] * 0.9, relleno=True)
        else:  # la derecha: da a la avenida, y entra el rosa de un cartel
            T.luz(f'ciudad_{k}', 'AREA', (cx + 0.45, cy, cz), 30, (1.0, 0.42, 0.62),
                  rot=(0, math.radians(90), 0), shape='RECTANGLE', size=v['alto'] * 0.9, size_y=v['ancho'] * 0.9, relleno=True)
    # Un reflector de la calle, bajo y de costado: dibuja la cuadrícula de los
    # ventanales en el piso, como los rectángulos de luz de basement.
    T.luz('calle', 'SUN', (2, 6, 4), 1.5, (0.62, 0.75, 1.0), rot=(math.radians(-58), 0, math.radians(22)), angle=0.02, relleno=True)
    T.luz('tele_luz', 'AREA', (tele[0] + 0.3, tele[1], 0.8), 14, (0.5, 0.65, 1.0), rot=(0, math.radians(-90), 0), size=0.45)
    for o in bpy.data.objects:
        # Las pantallas de las lámparas se llaman igual y no son un monitor.
        if (o.type == 'MESH' and o.name.endswith('_pantalla') and o.name != 'tele_pantalla'
                and not o.name.startswith(('lampara_', 'colgante_'))):
            ida = o.matrix_world.to_3x3() @ Vector((0, 1, 0))
            T.luz(f'brillo_{o.name}', 'AREA', o.matrix_world.translation + ida * 0.05, 6, (0.55, 0.7, 1.0),
                  rot=ida.to_track_quat('-Z', 'Y').to_euler(), size=0.45)

    w = bpy.context.scene.world or bpy.data.worlds.new('noche')
    bpy.context.scene.world = w
    fondo = w.node_tree.nodes['Background']
    fondo.inputs['Color'].default_value = (0.006, 0.009, 0.02, 1)
    # La ciudad, de fondo: el panorama que saca `ciudad.py`. Así se ve por los
    # ventanales en cualquier render y entra su resplandor.
    ruta = os.path.join(SALIDA, 'ciudad-mundo.png')
    if os.path.exists(ruta):
        tex = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
        tex.image = bpy.data.images.load(ruta)
        w.node_tree.links.new(tex.outputs['Color'], fondo.inputs['Color'])
    else:
        print('[armar] AVISO: falta ciudad-mundo.png; corré antes scripts/ciudad.py')
    T.atenuar(RELLENO)


# ---------------------------------------------------------------------------
# Cámaras y fotos


#: El campo de visión de las vistas de antes del 2026-12-17 (`?camaras=antes`):
#: vertical, en grados. Los lugares del sitio traen cada uno el suyo.
FOV = 75

#: Desde dónde y hacia dónde. El punto que se mira queda en el .glb como
#: `vista_<id>`, y de esos puntos y los `puesto_*` cuelgan los lugares del sitio
#: (`estudio.ts`, con su FOV). Las cámaras de acá son las de `?camaras=antes`:
#: sirven para ver si algo tapa, no son los encuadres del sitio. Ver specs/camaras.md.
VISTAS = {
    'inicio': ((-4.6, -4.5, 2.3), (1.5, 1.5, 1.0)),
    'servicios': ((5.3, -1.1, 1.6), (6.3, 2.6, 0.75)),
    'equipo': ((-0.2, -2.7, 1.75), (-1.8, 0.6, 0.95)),
}


def camara(nombre, lugar, mira):
    d = bpy.data.cameras.new(nombre)
    d.sensor_fit = 'VERTICAL'
    d.angle_y = math.radians(FOV)
    d.clip_start = 0.05
    o = bpy.data.objects.new(nombre, d)
    T.coleccion('Render').objects.link(o)
    o.location = lugar
    o.rotation_euler = T.apuntar(lugar, mira)
    return o


def cycles(muestras):
    """Cycles en la placa. CUDA antes que OptiX: en la 1050 Ti el kernel de OptiX no compila."""
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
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
    # Como el sitio: sin curva de película, los valores tal cual.
    escena.view_settings.view_transform = 'Standard'
    escena.view_settings.look = 'None'


def sacar_foto(cam, ruta, ancho, alto):
    escena = bpy.context.scene
    escena.camera = cam
    escena.render.resolution_x, escena.render.resolution_y = ancho, alto
    escena.render.resolution_percentage = 100
    escena.render.filepath = ruta
    bpy.ops.render.render(write_still=True)


def para_el_sitio():
    """Las vistas pasadas a lo que pide un `Lugar`: distancia, altura y giro
    respecto del punto mirado, en coordenadas de three (x, z, -y)."""
    lineas = []
    for nombre, (desde, hacia) in VISTAS.items():
        dx, dy, dz = (desde[i] - hacia[i] for i in range(3))
        lineas.append(f'  {nombre:<10} distancia {math.hypot(dx, dy):.3f}  altura {dz:.3f}  giro {math.atan2(dx, -dy):.4f}'
                      f'  miraHorneada [{hacia[0]:.2f}, {hacia[2]:.2f}, {-hacia[1]:.2f}]')
    return lineas


def materiales():
    T.preparar_texturas(os.path.join(SALIDA, 'texturas'))
    T.preparar_brillos()
    rng = np.random.default_rng(3)
    # Lo que muestra cada azulejo en el horneado; en el sitio se anima encima.
    cod = lambda: textura_codigo(rng)  # noqa: E731
    azul = [cod(), textura_musica(), cod(), cod(), cod(), cod(), textura_musica(), cod()]
    # La primera fila de la imagen es la de abajo: los azulejos 0-3.
    pantallas = np.concatenate([np.concatenate(azul[0:4], axis=1), np.concatenate(azul[4:8], axis=1)], axis=0)
    return {
        # Con textura que se repite: el color lo pone la textura y el tinte.
        'piso': T.sup('piso', 'piso', (1.15, 1.15, 1.15), 0.4),
        'ladrillo': T.sup('ladrillo', 'ladrillo', (1, 1, 1), 0.9),
        'hormigon': T.sup('hormigon', 'hormigon', (0.5, 0.5, 0.5), 0.85),
        'techo': T.sup('techo', 'hormigon', (0.13, 0.13, 0.14), 0.9),
        'acero': T.sup('acero', 'metal', (0.03, 0.03, 0.034), 0.5),
        'chapa': T.sup('chapa', 'metal', (0.3, 0.31, 0.33), 0.45),
        'chapa_pintada': T.sup('chapa_pintada', 'metal', (0.05, 0.055, 0.06), 0.5),
        'roble': T.sup('roble', 'madera', (0.62, 0.43, 0.26), 0.5),
        'nogal': T.sup('nogal', 'madera', (0.3, 0.17, 0.095), 0.5),
        'nogal_osc': T.sup('nogal_osc', 'madera', (0.16, 0.09, 0.055), 0.55),
        'tela_silla': T.sup('tela_silla', 'tela', (0.09, 0.095, 0.105), 0.95),
        'mimbre': T.sup('mimbre', 'tela', (0.5, 0.36, 0.2), 0.9),
        'azulejo': T.sup('azulejo', 'azulejo', (1, 1, 1), 0.2),
        'piedra': T.sup('piedra', 'piedra', (1, 1, 1), 0.35),
        'alfombra': T.sup('alfombra', 'alfombra', (1, 1, 1), 1.0),
        'teclados': T.sup('teclados', 'teclados', (1, 1, 1), 0.5),
        'posters': T.sup('posters', 'posters', (1, 1, 1), 0.8),
        # Lisos.
        'plastico': T.mat('plastico', (0.025, 0.025, 0.028), 0.5),
        'cromo': T.mat('cromo', (0.55, 0.56, 0.58), 0.3),
        'inox': T.mat('inox', (0.42, 0.43, 0.45), 0.35),
        'laton': T.mat('laton', (0.55, 0.38, 0.14), 0.4),
        # La laca de la cocina es pintura sobre madera: la piel y los rayones del metal pintado.
        'laca': T.sup('laca', 'metal', (0.043, 0.122, 0.091), 0.45),
        'esmalte': T.mat('esmalte', (0.03, 0.03, 0.034), 0.4),
        'esmalte_blanco': T.mat('esmalte_blanco', (0.8, 0.78, 0.72), 0.5),
        'esmalte_verde': T.mat('esmalte_verde', (0.02, 0.16, 0.08), 0.35),
        'pantallas': mat_emisor('pantallas', T.imagen('pantallas', pantallas), 2.5),
    }


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(SALIDA, exist_ok=True)
    bpy.context.scene.render.fps = 24

    gente = {}
    for id_ in ORDEN:
        ruta = os.path.join(PERSONAJES, f'{id_}.glb')
        if not os.path.exists(ruta):
            raise SystemExit(f'Falta {ruta}: corré antes `node scripts/preparar-cuarto.mjs`.')
        gente[id_] = importar(id_)
    # Cada uno sabe cuál es su puesto y qué poses son clips suyos: lo lee `chequear-traspaso.py`.
    propios = {}
    if os.path.exists(os.path.join(PERSONAJES, 'propios.json')):
        with open(os.path.join(PERSONAJES, 'propios.json'), encoding='utf-8') as fh:
            propios = json.load(fh)
    reemplaza = {}
    if os.path.exists(os.path.join(PERSONAJES, 'reemplaza.json')):
        with open(os.path.join(PERSONAJES, 'reemplaza.json'), encoding='utf-8') as fh:
            reemplaza = json.load(fh)
    for puesto, id_ in REPARTO.items():
        gente[id_][0]['ot_puesto'] = puesto
        gente[id_][0]['ot_propias'] = propios.get(id_, [])
        # Lo suelto del cuarto que su clip lleva él, por pose: como texto, que una propiedad no guarda listas de nombres.
        gente[id_][0]['ot_reemplaza'] = json.dumps(reemplaza.get(id_, {}))

    medidas = {id_: medir(arm, malla) for id_, (arm, malla) in gente.items()}
    viendo = {id_: medir(arm, malla, 'viendo') for id_, (arm, malla) in gente.items()}
    de_pie = {id_: medir(arm, malla, 'cafe') for id_, (arm, malla) in gente.items()}
    p = medida_del_puesto(medidas)

    # Las piezas del café se arman en la colección activa.
    bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[cuarto().name]
    mats = materiales()
    vidrios = obra.construir(X0, Y0, ALTO, PARED, mats)
    isla = oficina(p, mats)
    sanremo = cocina.construir(X0, Y0, ALTO, mats, puesta)
    biblioteca(mats)
    sillon, m_sillon = living(mats, viendo)
    gamer, m_gamer = rincon_gamer(mats, medidas)
    cafe, m_cafe = barra_cafe(de_pie, sanremo)
    juegos(mats)
    verde_y_cartel(mats)
    rieles(mats)
    puestos = [isla, sillon, gamer, cafe]

    for e in puestos:
        arm = gente[REPARTO[e.name]][0]
        arm.parent = e
        chequeo.usar_pose(arm, e['ot_pose'])
    for nombre, (_, mira) in VISTAS.items():
        T.vacio(f'vista_{nombre}', mira)
    bpy.context.view_layer.update()

    lineas, malos = chequeo.chequear(cada=4)
    de_cuerpo, malos_de_cuerpo, _ = chequeo.chequear_cuerpos(cada=4)
    vecinos, malos_vecinos = chequeo.chequear_vecinos(cada=4)
    paredes, malos_paredes = chequeo.chequear_paredes()
    malos += malos_de_cuerpo + malos_vecinos + malos_paredes

    cm = chequeo.cm
    informe = ['El estudio: la pose manda sobre el mueble.', '',
               'Personajes a su altura, como en el sitio.', '',
               'Tecleando, medido en todos los cuadros (cm sobre el piso, o hacia adelante desde la cadera):']
    informe.append('  quién       manos  cola  rodilla  espalda  panza')
    for id_, m in medidas.items():
        informe.append(f'  {id_:<10} {cm(m["mano_z"]):>6} {cm(m["cola"]):>5} {cm(m["rodilla"]):>8} {cm(m["espalda"]):>8} {cm(m["panza"]):>6}')
    informe += ['', 'La isla:',
                f'  tapa de la mesa   {cm(p["tapa"])} cm',
                f'  teclado (arriba)  {cm(p["tapa"] + TECLADO[2])} cm',
                f'  asiento           {cm(p["asiento"])} cm',
                f'  bajo la tapa      {cm(p["tapa"] - MESA_GRUESO)} cm, con la rodilla más alta en {cm(p["rodilla"])}', '',
                'El sillón (pose viendo):',
                f'  asiento medido {cm(m_sillon["asiento"])} cm; la raíz queda en {cm(m_sillon["raiz"])} y los pies en {cm(m_sillon["pies"])}', '',
                'La PC gamer (silla y set propios):',
                f'  asiento {cm(m_gamer["asiento"])} cm, mesa {cm(m_gamer["tapa"])} cm, apoyapiés a {cm(m_gamer["pies"])} cm; la raíz en {cm(m_gamer["raiz"])}',
                f'  el fondo del set queda {cm(m_gamer["pared"])} cm delante del ladrillo', '',
                'Los puestos, en el mundo (x, y, z):']
    informe += [f'  {e.name:<14} {e.location.x:6.2f} {e.location.y:6.2f} {e.location.z:6.2f}' for e in puestos]
    informe += ['', 'Las vistas de antes, para `LUGARES_ANTES` en `encuadres.ts` (`?camaras=antes`):'] + para_el_sitio()
    informe += ['', 'Traspasos, cada uno en cada puesto con la pose de ese puesto. Cuenta el reparto fijo; lo demás (--) sólo se ve con ?reparto=:'] + lineas
    informe += ['', 'Cada uno contra sí mismo y contra lo que lleva en la mano, en cada pose (cuenta la de su puesto):'] + de_cuerpo
    informe += ['', 'Entre puestos, con quien le toca en cada uno:'] + vecinos
    informe += ['', 'Los muebles de cada puesto contra las paredes:'] + paredes
    informe.append(f'\n{malos} casos con traspaso.' if malos else '\nNadie atraviesa nada.')
    texto = '\n'.join(informe)
    print('\n' + texto)
    with open(os.path.join(SALIDA, 'informe.txt'), 'w', encoding='utf-8') as fh:
        fh.write(texto + '\n')

    luces(vidrios, m_sillon['tele'])
    bpy.context.scene.frame_set(60)
    camaras = {n: camara(f'cam_{n}', desde, hacia) for n, (desde, hacia) in VISTAS.items()}
    planta = camara('cam_planta', (0, 0, 20), (0, 0.001, 0))
    planta.data.type, planta.data.ortho_scale = 'ORTHO', 2 * X0 + 0.6
    tris = sum(len(p.vertices) - 2 for o in cuarto().all_objects if o.type == 'MESH' for p in o.data.polygons)
    print(f'[armar] {len(cuarto().all_objects)} objetos, {tris} triángulos antes de los modificadores')

    muestras = int(ARGS[ARGS.index('--muestras') + 1]) if '--muestras' in ARGS else 96
    cycles(muestras)
    if '--sin-render' not in ARGS:
        for n, cam in camaras.items():
            sacar_foto(cam, os.path.join(SALIDA, f'vista-{n}.png'), 1280, 720)
        # La planta, sin techo y con colores planos: para saber qué hay dónde.
        tapan = [o for o in bpy.data.objects if o.name.startswith(('techo', 'vigas', 'colgante', 'conducto', 'riel', 'lampara_pool',
                                                                 'globo_isla', 'fondo_dintel', 'derecha_dintel'))]
        for o in tapan:
            o.hide_render = True
        escena = bpy.context.scene
        escena.render.engine = 'BLENDER_WORKBENCH'
        escena.display.shading.color_type = 'MATERIAL'
        escena.camera = planta
        escena.render.resolution_x, escena.render.resolution_y = 1280, 800
        escena.render.filepath = os.path.join(SALIDA, 'vista-planta.png')
        bpy.ops.render.render(write_still=True)
        for o in tapan:
            # Los conos de luz siguen sin dibujarse: no son parte del mueble.
            o.hide_render = o.name.endswith('_cono') or '_cono_' in o.name
        cycles(muestras)

    bpy.context.scene.camera = camaras['inicio']
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SALIDA, 'cuarto.blend'))
    print(f'\nListo en {SALIDA}')


if __name__ == '__main__':
    main()
