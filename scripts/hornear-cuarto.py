"""
Hornea el estudio y lo exporta listo para la web.

    blender blender/salida/cuarto/cuarto.blend --background --python scripts/hornear-cuarto.py -- --muestras 384

Es el truco grande de basement: en el navegador no se calcula ni una luz. Cada
superficie lleva pintado cómo la ilumina el cuarto —sombras suaves, rebotes, el
charco cálido bajo cada lámpara— y la placa sólo multiplica dos texturas.

**La luz va en seis atlas, uno por zona** (`ZONAS`): lo que muestran de cerca
Servicios y Equipo lleva más téxeles por metro que el techo o el pool. Cada
malla del sitio sigue siendo una sola; el atlas de cada cara lo dice su UV
`Horneado`, corrido dos unidades por zona, y `publicar-cuarto.mjs` lo pasa a un
atributo. Ver `specs/rendimiento.md`, "El horneado por zonas".

**El color y la luz van por separado, y de ahí sale la definición.**

- Las superficies grandes —piso, ladrillo, madera, tela— toman su color de una
  textura chica que se repite: cuatro píxeles por centímetro, a cualquier
  distancia. Son las mallas `sup_<textura>`, con dos UV: el de la textura y el
  del atlas.
- El atlas guarda **la luz** de todo, y además el tinte de esas superficies y
  el color de lo chico (`props`, `hojas`), que no tiene textura propia.

Antes todo —color y luz— iba en el atlas, y en un atlas un píxel es un
centímetro y medio: de cerca se veía lavado.

Qué hace, sin tocar `cuarto.blend`:

1. Copia cada cosa quieta ya en coordenadas del mundo, con sus modificadores
   aplicados, y le saca las caras que nadie ve: las de `ot_quitar` y las que
   miran al piso desde abajo de 0,8 m (siguen haciendo sombra).
2. Reparte en zonas: lo grande se corta por los bordes de zona.
3. Arma el UV `Horneado` y lo empaca zona por zona.
4. Hornea tres veces con Cycles: la luz (directa y rebotada), el color y el AO.
   Rellena los huecos entre islas, limpia el granulado y multiplica las tres.
5. Junta todo por malla del sitio y exporta con los `puesto_*` y `vista_*`.

Deja en `blender/salida/cuarto/`: `cuarto.glb`, `cuarto-luz-<zona>.png`,
`cuarto-luz.json` (las zonas, en orden), `cuarto-obra.glb`,
`cuarto-horneado.blend` y `sueltos.glb`.

**Lo suelto (`ot_suelto`) no entra al atlas**: el termo, el mouse gamer, los
portafiltros. Lo mueve una pose, y horneado en el cuarto quedaría también
donde estaba. Lleva la luz en los vértices, como la consola, horneada con el
cuarto alrededor y sin lo suelto, que así no deja sombra. Lo quieto va en
`cuarto.glb` como `suelto_<nombre>`; lo que lleva una mano
(`ot_suelto_mano`), sólo en `sueltos.glb`, de donde lo toma `poses-mpfb.py`.

Para probar rápido: `--muestras 32 --escala 0.5`. Con `--zonas` sólo dice
cuántos téxeles por metro le tocan a cada zona, sin hornear.

Para comparar luces sin tocar `cuarto.blend`: `--relleno 6.6 --lamparas 1.25
--nombre b` hornea con el relleno a un tercio —los factores van sobre el 5% que
ya trae `cuarto.blend`— y deja `cuarto-b.glb` y `cuarto-luz-<zona>-b.png`;
`publicar-cuarto.mjs --variante b` lo lleva al sitio, que lo abre con
`?horneado=b`.
"""

import argparse
import json
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import CON_VETA, atenuar  # noqa: E402
from texturas import TODAS  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'cuarto')
UV = 'Horneado'
EMITEN = ('brilla', 'pantallas')
#: Lo que viaja sin hornear: lo que emite, el vidrio y los conos de luz.
SIN_HORNEAR = (*EMITEN, 'vidrio', 'cono')
#: El atlas guarda la luz dividida por esto: cerca de una lámpara pasa de 1 y un
#: PNG no llega. El sitio la multiplica de vuelta: `ESCALA_LUZ` en `Cuarto.tsx`.
ESCALA_LUZ = 4.0
#: Lo que entra al plano en líneas de la carga: el edificio, no lo que hay adentro.
OBRA = ('piso', 'techo', 'pared_', 'fondo_', 'derecha_', 'vigas', 'pilares_frente', 'cocina_bajo', 'cocina_mesada',
        'cocina_torre', 'isla_cuerpo', 'isla_tapa', 'biblioteca_parantes', 'biblioteca_estantes', 'conducto_tubo', 'mesa_tapa')
#: Lo que cada copia hereda de su original.
MARCAS = ('ot_resolucion',)
DIRECCIONES = {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1), '-z': (0, 0, -1)}

#: Las zonas, cada una con su atlas cuadrado: (nombre, lado). El orden es el número
#: de zona que lee el sitio. Lados en potencias de dos: con otros, los mipmaps chicos
#: de una textura comprimida no caen en bloques de 4; y apaisados, el empacado no
#: puede girar las islas y aprovecha la mitad. Entre las seis tienen menos píxeles
#: que el atlas único de 2048 de antes. Por qué estos, en `specs/rendimiento.md`.
ZONAS = (('estar', 1024), ('oficina', 1024), ('cocina', 1024), ('gamer', 512), ('pool', 512), ('techo', 512))
#: Los bordes de zona, en metros. El techo es lo que queda arriba de `TECHO`.
X_COCINA, X_ESTAR, Y_ESTAR, Y_GAMER, TECHO = -3.6, 3.6, 0.2, -2.2, 2.7
#: Lo que pasa de esta medida —piso, paredes, vigas— se corta por los bordes de
#: zona; lo demás va entero a la zona de su centro.
GRANDE = 2.4
#: Píxeles entre islas. Con el `margin_method` de fábrica (SCALED) se multiplicaban.
MARGEN = 2
#: El AO: hasta dónde mira, en metros, y cuánto oscurece. Sólo agrega el contacto:
#: la sombra grande ya la trae la luz rebotada.
AO_DISTANCIA, AO_FUERZA = 0.35, 0.6
#: Con menos AO que esto, la cara está tapada: el vidrio bajo una hornalla, el
#: escritorio bajo un teclado. Se rellena como un vacío. Ver `tapado`.
TAPADO = 0.02


def zona_de(p):
    """La zona de un punto del mundo. Ver la planta en `specs/rendimiento.md`."""
    if p.z > TECHO:
        return 'techo'
    if p.x < X_COCINA:
        return 'cocina'
    if p.x >= X_ESTAR:
        return 'estar' if p.y >= Y_ESTAR else 'pool'
    return 'gamer' if p.y < Y_GAMER else 'oficina'


def argumentos():
    p = argparse.ArgumentParser()
    p.add_argument('--muestras', type=int, default=384)
    p.add_argument('--escala', type=float, default=1.0, help='multiplica el lado de cada atlas; 0.5 para probar')
    p.add_argument('--dispositivo', default='')
    p.add_argument('--islas', action='store_true', help='cuenta las islas de UV de cada cosa y sale, sin hornear')
    p.add_argument('--zonas', action='store_true', help='dice los téxeles por metro de cada zona y sale, sin hornear')
    p.add_argument('--relleno', type=float, default=1.0, help='multiplica el relleno que trae cuarto.blend')
    p.add_argument('--lamparas', type=float, default=1.0, help='multiplica las lámparas')
    p.add_argument('--nombre', default='', help='una variante: deja cuarto-<nombre>.glb y no toca lo demás')
    return p.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])


def coleccion(nombre):
    c = bpy.data.collections.get(nombre) or bpy.data.collections.new(nombre)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


def material_de(o):
    """El material de sus caras: después de partir, cada copia usa uno solo."""
    me = o.data
    if not me.polygons or not me.materials:
        return None
    return me.materials[me.polygons[0].material_index]


def grupo_de(material):
    """A qué malla del sitio va lo que lleva este material."""
    if material is None:
        return 'props'
    if material.get('ot_termo_equipo'):
        return 'termo_equipo'
    if material.name in SIN_HORNEAR:
        return material.name
    if material.get('ot_tile'):
        return f"sup_{material['ot_tile']}"
    return 'hojas' if material.get('ot_doble') else 'props'


def soldar(me):
    """
    Une los vértices que están en el mismo lugar. Partidos, cada pedazo suelto es
    una isla de UV, y cada isla paga su margen en el atlas. El UV original no se
    toca: vive en las caras.
    """
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    try:
        me.set_sharp_from_angle(angle=math.radians(40))
    except Exception:  # noqa: BLE001
        pass


def uv_del_mundo(me):
    """
    Lo que no tiene veta —ladrillo, azulejo, hormigón, tela— toma el UV de su
    textura del mundo y no de cada pieza: así las hiladas siguen de un machón al
    otro. Proyecta cada cara sobre el plano al que más mira, en metros.
    """
    if not me.polygons:
        return
    metros = []
    for m in me.materials:
        tile = m.get('ot_tile') if m else None
        t = TODAS.get(tile)
        metros.append(t[2] if t and t[2] and tile not in CON_VETA else 0.0)
    if not any(metros):
        return
    # Una pieza que mezcla liso y textura puede haber llegado sin UV.
    capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        k = metros[p.material_index] if p.material_index < len(metros) else 0.0
        if not k:
            continue
        eje = max(range(3), key=lambda i: abs(p.normal[i]))
        a, b = [i for i in range(3) if i != eje]
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            capa.data[li].uv = (c[a] / k, c[b] / k)


def copiar(o, col, dg):
    """La malla con sus modificadores aplicados, sin las caras que nadie ve y en
    coordenadas del mundo."""
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    quitar = o.get('ot_quitar')
    if quitar:
        dirs = [Vector(DIRECCIONES[quitar[i:i + 2]]) for i in range(0, len(quitar), 2)]
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        fuera = [f for f in bm.faces if any(f.normal.dot(d) > 0.99 for d in dirs)]
        bmesh.ops.delete(bm, geom=fuera, context='FACES')
        bm.to_mesh(me)
        bm.free()
    me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0:
        me.flip_normals()
    uv_del_mundo(me)
    copia = bpy.data.objects.new(f'h_{o.name}', me)
    col.objects.link(copia)
    for k in MARCAS:
        if k in o:
            copia[k] = o[k]
    return copia


def partir(copia):
    """Si mezcla materiales que van a mallas distintas del sitio, una copia por material."""
    grupos = {grupo_de(s.material) for s in copia.material_slots}
    if len(grupos) <= 1:
        return [copia]
    seleccionar([copia])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    partes = list(bpy.context.selected_objects)
    for p in partes:
        for k in MARCAS:
            if k in copia:
                p[k] = copia[k]
    return partes


def triangulos(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def separar_caras(o, clave_de_cara):
    """Parte una copia según una clave por cara: {clave: objeto}. Con una sola
    clave devuelve la misma copia."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    bm.faces.index_update()
    por_clave = {}
    for f in bm.faces:
        por_clave.setdefault(clave_de_cara(f), set()).add(f.index)
    bm.free()
    if len(por_clave) == 1:
        return {next(iter(por_clave)): o}
    partes = {}
    for clave, caras in por_clave.items():
        malla = o.data.copy()
        b = bmesh.new()
        b.from_mesh(malla)
        b.faces.ensure_lookup_table()
        bmesh.ops.delete(b, geom=[f for f in b.faces if f.index not in caras], context='FACES')
        b.to_mesh(malla)
        b.free()
        p = bpy.data.objects.new(f'{o.name}.{clave}', malla)
        for c in o.users_collection:
            c.objects.link(p)
        for k in o.keys():
            p[k] = o[k]
        partes[clave] = p
    bpy.data.objects.remove(o)
    return partes


def sin_lo_de_abajo(copias, sombras):
    """
    Saca del atlas las caras que miran al piso desde abajo de 0,8 m —la base del
    sillón, el revés de una tapa—: ninguna cámara baja de 1,2 m, así que no se
    ven. Horneadas eran negras, y el filtrado las corría a la cara de al lado:
    la cuña oscura de la tela contra el piso. Quedan en `sombras`, que tapa la
    luz igual pero no se hornea.
    """
    quedan = []
    for o in copias:
        def abajo(f):
            return f.normal.z < -0.99 and max(v.co.z for v in f.verts) < 0.8
        partes = separar_caras(o, abajo)
        if True in partes:
            for c in partes[True].users_collection:
                c.objects.unlink(partes[True])
            sombras.objects.link(partes[True])
        if False in partes:
            quedan.append(partes[False])
    return quedan


def repartir(o):
    """
    La zona de cada cosa. Lo chico va entero a la de su centro: partido, una
    costura de luz le cruzaría el medio. Lo grande se corta por los bordes de
    zona y cada pedazo va a la suya.
    """
    if max(o.dimensions) <= GRANDE:
        o['ot_zona'] = zona_de(sum((Vector(c) for c in o.bound_box), Vector()) / 8)
        return [o]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for eje, valores in ((0, (X_COCINA, X_ESTAR)), (1, (Y_GAMER, Y_ESTAR)), (2, (TECHO,))):
        normal = Vector([1.0 if i == eje else 0.0 for i in range(3)])
        for v in valores:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=normal * v, plane_no=normal)
    bm.to_mesh(o.data)
    bm.free()
    partes = separar_caras(o, lambda f: zona_de(f.calc_center_median()))
    for zona, p in partes.items():
        p['ot_zona'] = zona
    return list(partes.values())


def seleccionar(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]




def proyectar_plano(o):
    """El UV del atlas, mirando la pieza desde su lado más flaco: una sola isla por
    pedazo. Adelante y atrás comparten píxeles; en algo de diez centímetros no se nota."""
    me = o.data
    # Los cantos quedan de perfil y sin área en el UV. Sueltos eran una isla propia,
    # y el escalado de islas la inflaba: una letra del póster se llevaba medio atlas.
    soldar(me)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    ejes = np.argsort(co.max(axis=0) - co.min(axis=0))[1:]
    indices = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', indices)
    me.uv_layers[UV].data.foreach_set('uv', co[indices][:, np.sort(ejes)].ravel())




def armar_uv(copias, tamanos):
    """El UV `Horneado`: desplegado todo junto, a la misma escala, y empacado
    zona por zona en su atlas."""
    for o in copias:
        capa = o.data.uv_layers.new(name=UV)
        # La activa es donde escribe el horneado; la de render sigue siendo la
        # original, que es con la que se leen las texturas que se repiten.
        o.data.uv_layers.active = capa
        if len(o.data.uv_layers) == 1:
            capa.active_render = True

    seleccionar(copias)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    # 66° está medido: subirlo da islas más irregulares y peor empacadas.
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Lo chico y enredado —los tornillos de la cafetera, las letras de un póster—
    # daba miles de islas de un par de píxeles. Se proyecta de plano: una isla por pieza.
    planos = 0
    for o in copias:
        if len(o.data.polygons) < 30:
            continue
        area = sum(p.area for p in o.data.polygons)
        if area < 1.0:
            islas = contar_islas(o)
            if islas > 30 and area / islas < 0.0008:
                proyectar_plano(o)
                planos += 1
    print(f'[hornear] {planos} piezas chicas, proyectadas de plano', flush=True)

    seleccionar(copias)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    # Lo que tiene `ot_resolucion` se agranda antes de empacar: el empacado
    # respeta los tamaños relativos, así que se lleva más píxeles de su atlas.
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in copias:
        k = float(o.get('ot_resolucion', 1))
        if k == 1:
            continue
        uv = np.empty(len(o.data.loops) * 2, np.float32)
        o.data.uv_layers[UV].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        centro = uv.mean(axis=0)
        o.data.uv_layers[UV].data.foreach_set('uv', ((uv - centro) * k + centro).ravel())

    for zona, lado in tamanos.items():
        objs = [o for o in copias if o['ot_zona'] == zona]
        if not objs:
            continue
        seleccionar(objs)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        # FRACTION: el margen en fracción del atlas, o sea en píxeles fijos.
        bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, shape_method='CONCAVE',
                                margin_method='FRACTION', margin=MARGEN / lado)
        bpy.ops.object.mode_set(mode='OBJECT')
        meter_en_el_atlas(objs, zona)


def meter_en_el_atlas(objs, zona):
    """`pack_islands` con CONCAVE a veces deja una isla un poco afuera del
    cuadrado (el 2026-12-19, una alfombra hasta u = 1,026) y `publicar-cuarto.mjs`
    la rechaza. Si pasa, la zona entera se achica hasta entrar."""
    capas = [o.data.uv_layers[UV].data for o in objs]
    uvs = []
    for capa in capas:
        uv = np.empty(len(capa) * 2, np.float32)
        capa.foreach_get('uv', uv)
        uvs.append(uv.reshape(-1, 2))
    todo = np.concatenate(uvs)
    bajo, alto = todo.min(axis=0), todo.max(axis=0)
    if bajo.min() >= 0 and alto.max() <= 1:
        return
    k = 1.0 / float((alto - bajo).max())
    print(f'[zonas] {zona}: el empacado salía de {bajo.round(3)} a {alto.round(3)}; se achica a {k:.3f}')
    for capa, uv in zip(capas, uvs):
        capa.foreach_set('uv', ((uv - bajo) * min(k, 1.0)).ravel())


def informe_de_zonas(copias, tamanos):
    """Cuántos téxeles por metro le tocan a cada zona, con el empacado ya hecho."""
    for zona, lado in tamanos.items():
        mundo = uv = 0.0
        for o in (o for o in copias if o['ot_zona'] == zona):
            me = o.data
            capa = me.uv_layers[UV].data
            for p in me.polygons:
                mundo += p.area
                pts = [capa[li].uv for li in p.loop_indices]
                uv += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1]))) / 2
        if mundo:
            print(f'[zonas] {zona:<8} {lado:>5}px {mundo:7.1f} m2  {math.sqrt(uv * lado * lado / mundo):5.0f} téxeles/m  '
                  f'{uv * 100:4.1f}% del atlas usado')


def correr_uv(copias, zona, orden):
    """Corre el UV `Horneado` dos unidades por número de zona: así viaja la zona
    de cada cara hasta `publicar-cuarto.mjs`, que la pasa a un atributo. El
    número es el lugar en `orden`, la lista de `cuarto-luz.json`."""
    k = 2.0 * orden.index(zona)
    for o in copias:
        capa = o.data.uv_layers[UV].data
        uv = np.empty(len(capa) * 2, np.float32)
        capa.foreach_get('uv', uv)
        uv[0::2] += k
        capa.foreach_set('uv', uv)


def contar_islas(o):
    """Cuántos pedazos sueltos tiene el UV del atlas de un objeto."""
    me = o.data
    uv = me.uv_layers[UV].data
    padre = list(range(len(me.polygons)))

    def raiz(i):
        while padre[i] != i:
            padre[i] = padre[padre[i]]
            i = padre[i]
        return i

    visto = {}
    for p in me.polygons:
        for li in p.loop_indices:
            u, v = uv[li].uv
            clave = (me.loops[li].vertex_index, round(u, 5), round(v, 5))
            otro = visto.setdefault(clave, p.index)
            if otro != p.index:
                padre[raiz(p.index)] = raiz(otro)
    return len({raiz(i) for i in range(len(me.polygons))})


def informe_de_islas(copias):
    """Qué es lo que desmenuza el atlas: cada isla paga su margen, por chica que sea."""
    filas = sorted(((contar_islas(o), len(o.data.polygons), sum(p.area for p in o.data.polygons), o.name) for o in copias), reverse=True)
    print(f'[islas] {sum(f[0] for f in filas)} islas en {len(filas)} objetos')
    for islas, caras, area, nombre in filas[:40]:
        print(f'[islas] {islas:6d} islas {caras:6d} caras {area:7.2f} m2  {nombre}')
    familias = {}
    for islas, _, area, nombre in filas:
        f = familias.setdefault(nombre.split('_')[1], [0, 0.0])
        f[0] += islas
        f[1] += area
    print('[islas] por familia:')
    for nombre, (islas, area) in sorted(familias.items(), key=lambda kv: -kv[1][0])[:30]:
        print(f'[islas] {islas:6d} islas {area:7.2f} m2  {nombre}')


def dispositivo(args):
    """CUDA antes que OptiX: en la 1050 Ti el kernel de OptiX no compila y el
    horneado sale negro sin avisar."""
    escena = bpy.context.scene
    escena.render.engine = 'CYCLES'
    if args.dispositivo == 'CPU':
        escena.cycles.device = 'CPU'
        return 'CPU'
    pref = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ((args.dispositivo,) if args.dispositivo else ('CUDA', 'OPTIX', 'HIP', 'ONEAPI')):
        try:
            pref.compute_device_type = tipo
        except TypeError:
            continue
        pref.get_devices()
        if any(d.type == tipo for d in pref.devices):
            for d in pref.devices:
                d.use = d.type in (tipo, 'CPU')
            escena.cycles.device = 'GPU'
            return tipo
    return 'CPU'


def sin_metal(materiales):
    """
    Un metal no tiene color difuso: horneado sale negro. Y un vidrio, lo mismo.
    Acá todo es pintura mate —el brillo no se hornea—, así que el metal vale 0.
    """
    for mat in materiales:
        for nodo in mat.node_tree.nodes:
            if nodo.type != 'BSDF_PRINCIPLED':
                continue
            for nombre in ('Metallic', 'Transmission Weight', 'Transmission'):
                entrada = nodo.inputs.get(nombre)
                if entrada is None:
                    continue
                for enlace in list(entrada.links):
                    mat.node_tree.links.remove(enlace)
                entrada.default_value = 0.0


def leer(imagen, canales=3):
    ancho, alto = imagen.size
    px = np.empty(ancho * alto * 4, np.float32)
    imagen.pixels.foreach_get(px)
    return px.reshape(alto, ancho, 4)[..., :canales]


def correr(a, dy, dx):
    """Como `np.roll`, pero lo que sale por un borde no entra por el otro."""
    alto, ancho = a.shape[:2]
    b = np.zeros_like(a)
    b[max(dy, 0):alto + min(dy, 0), max(dx, 0):ancho + min(dx, 0)] = \
        a[max(-dy, 0):alto + min(-dy, 0), max(-dx, 0):ancho + min(-dx, 0)]
    return b


def dilatar(img, hecho, pasos):
    """Corre el borde de cada isla de a un píxel: cada vacío toma el promedio de
    sus vecinos llenos."""
    img, hecho = img.copy(), hecho.copy()
    for _ in range(pasos):
        suma = np.zeros_like(img)
        cuenta = np.zeros(hecho.shape, np.float32)
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            v = correr(hecho, *d)
            suma += correr(img, *d) * v[..., None]
            cuenta += v
        nuevos = ~hecho & (cuenta > 0)
        if not nuevos.any():
            break
        img[nuevos] = suma[nuevos] / cuenta[nuevos, None]
        hecho |= nuevos
    return img, hecho


def empujar(img, hecho):
    """Llena el resto de los vacíos desde una versión más chica de la imagen."""
    alto, ancho = hecho.shape
    if hecho.all() or not hecho.any() or alto < 2 or ancho < 2:
        return img
    peso = hecho.astype(np.float32)
    p2 = peso.reshape(alto // 2, 2, ancho // 2, 2).sum((1, 3))
    i2 = (img * peso[..., None]).reshape(alto // 2, 2, ancho // 2, 2, -1).sum((1, 3))
    chica = empujar(i2 / np.maximum(p2, 1e-8)[..., None], p2 > 0)
    return np.where(hecho[..., None], img, chica.repeat(2, 0).repeat(2, 1))


def rellenar(img, mascara):
    """
    **Lo que trae la costura negra.** Entre isla e isla el atlas queda vacío, y
    todo lo que mezcla píxeles vecinos —el filtrado de la placa, los mipmaps, el
    limpiado de OIDN— mete ese negro en el borde. Se llenan los vacíos con el
    borde más cercano: ocho píxeles de a uno, y lo que queda desde lejos.
    """
    img, hecho = dilatar(img, mascara, 8)
    return empujar(img, hecho)


def tapado(ao):
    """
    **Lo que nadie ve, horneado negro.** La cara de abajo de algo apoyado —el
    vidrio bajo una hornalla, el escritorio bajo un teclado— no recibe luz ni
    AO. Con PS1 los vértices se corren a la grilla del búfer chico, y una pieza
    a 2 mm de la otra pierde el z-buffer a ratos: asomaba el negro. Esos
    téxeles se tratan como vacíos y `rellenar` les pone el borde vecino.
    """
    return ao.max(axis=-1) < TAPADO


def limpiar(px, nombre):
    """
    Saca el granulado con el denoiser de Cycles (OIDN), vía el compositor.

    **El horneado no se limpia solo.** `use_denoising` vale para los renders,
    no para `bake`. Y se limpia la luz sola, antes de multiplicarla por el
    color: limpiar las dos juntas borronea las texturas de los muebles.
    """
    escena = bpy.context.scene
    alto, ancho = px.shape[:2]
    cruda, limpia = os.path.join(SALIDA, f'{nombre}-cruda.exr'), os.path.join(SALIDA, f'{nombre}-limpia.exr')
    img = bpy.data.images.new(f'{nombre}-cruda', ancho, alto, alpha=False, float_buffer=True)
    todo = np.ones((alto, ancho, 4), np.float32)
    todo[..., :3] = px
    img.pixels.foreach_set(todo.ravel())
    img.filepath_raw, img.file_format = cruda, 'OPEN_EXR'
    img.save()
    try:
        if hasattr(escena, 'compositing_node_group'):  # Blender 5
            arbol = bpy.data.node_groups.new('limpiar', 'CompositorNodeTree')
            escena.compositing_node_group = arbol
            salida = arbol.nodes.new('NodeGroupOutput')
            arbol.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
            entrada_salida = salida.inputs[0]
        else:
            escena.use_nodes = True
            arbol = escena.node_tree
            salida = arbol.nodes.new('CompositorNodeComposite')
            entrada_salida = salida.inputs['Image']
        nodo = arbol.nodes.new('CompositorNodeImage')
        nodo.image = bpy.data.images.load(cruda, check_existing=False)
        ruido = arbol.nodes.new('CompositorNodeDenoise')
        arbol.links.new(nodo.outputs['Image'], ruido.inputs['Image'])
        arbol.links.new(ruido.outputs['Image'], entrada_salida)

        motor = escena.render.engine
        escena.render.engine = 'BLENDER_WORKBENCH'
        escena.render.resolution_x, escena.render.resolution_y = ancho, alto
        escena.render.resolution_percentage = 100
        formato = escena.render.image_settings
        previo = (formato.file_format, formato.color_depth)
        formato.file_format, formato.color_depth = 'OPEN_EXR', '32'
        bpy.ops.render.render()
        bpy.data.images['Render Result'].save_render(limpia)
        formato.file_format, formato.color_depth = previo
        escena.render.engine = motor
        # Si queda prendido, cualquier render que siga devuelve este atlas en vez de la escena.
        if hasattr(escena, 'compositing_node_group'):
            escena.compositing_node_group = None
        else:
            escena.use_nodes = False
        return leer(bpy.data.images.load(limpia, check_existing=False))
    except Exception as e:  # noqa: BLE001
        print(f'[hornear] AVISO: no se pudo limpiar {nombre} ({e}); queda con granulado')
        return px


def por_zona(copias):
    """
    Un material por zona: Cycles escribe en la imagen activa de cada material, y
    cada zona tiene la suya. Así las seis se hornean en una sola pasada.
    """
    copias_de, destinos = {}, {}
    for o in copias:
        zona = o['ot_zona']
        for s in o.material_slots:
            if s.material is None:
                continue
            clave = (s.material.name, zona)
            if clave not in copias_de:
                m = s.material.copy()
                m.name = f'{s.material.name}.{zona}'
                nodo = m.node_tree.nodes.new('ShaderNodeTexImage')
                nodo.name = 'destino_horneado'
                m.node_tree.nodes.active = nodo
                copias_de[clave] = m
                destinos.setdefault(zona, []).append(nodo)
            s.material = copias_de[clave]
    return list(copias_de.values()), destinos


def hornear(copias_de_zona, tamanos, args):
    """
    Hornea las zonas y deja un PNG por zona. Devuelve las imágenes y las mallas
    horneadas, una por zona: Cycles arranca de cero con cada objeto, y con mil
    sueltos eran veinte minutos por pasada.
    """
    for o in copias_de_zona:
        if not o.data.materials:
            # Juntado sin material, tomaría el de otra malla: va con `props`.
            o.data.materials.append(bpy.data.materials.get('sin_material') or bpy.data.materials.new('sin_material'))
    materiales, destinos = por_zona(copias_de_zona)
    # Por zona antes de juntar: lo que se junta deja de existir.
    de_zona = {z: [o for o in copias_de_zona if o['ot_zona'] == z] for z in destinos}
    copias = []
    for zona, objs in de_zona.items():
        unida = juntar(objs, f'zona_{zona}')
        unida['ot_zona'] = zona
        capas = unida.data.uv_layers
        capas.active = capas[UV]
        (capas.get('UVMap') or capas[UV]).active_render = True
        copias.append(unida)
    sin_metal(materiales)
    zonas = [z for z in tamanos if z in destinos]
    pasadas = {}
    for zona in zonas:
        ancho = alto = tamanos[zona]
        pasadas[zona] = {p: bpy.data.images.new(f'{p}-{zona}', ancho, alto, alpha=True, float_buffer=True) for p in ('luz', 'color', 'ao')}
        for img in pasadas[zona].values():
            # Lo que no se hornea queda con alfa 0: es la máscara de las islas.
            img.pixels.foreach_set(np.zeros(ancho * alto * 4, np.float32))

    escena = bpy.context.scene
    print(f'[hornear] dispositivo: {dispositivo(args)}', flush=True)
    # Menos rebotes y sin luciérnagas: en un cuarto oscuro el cuarto rebote no se ve y cuesta.
    escena.cycles.max_bounces, escena.cycles.diffuse_bounces = 4, 3
    escena.cycles.sample_clamp_indirect = 3.0
    # Sin margen: los vacíos los llena `rellenar`, que no los pisa entre islas.
    escena.render.bake.margin = 0
    seleccionar(copias)

    def pasada(nombre, muestras, tipo='DIFFUSE', directa=False, color=False):
        print(f'[hornear] {nombre}: {len(copias)} mallas, {muestras} muestras…', flush=True)
        for zona in zonas:
            for nodo in destinos[zona]:
                nodo.image = pasadas[zona][nombre]
        escena.cycles.samples = muestras
        escena.render.bake.use_pass_direct = escena.render.bake.use_pass_indirect = directa
        escena.render.bake.use_pass_color = color
        bpy.ops.object.bake(type=tipo)

    pasada('luz', args.muestras, directa=True)
    if max(leer(pasadas[z]['luz']).max() for z in zonas) <= 0:
        raise SystemExit('[hornear] ERROR: la luz salió en cero. Probá con --dispositivo CPU.')
    if escena.world:
        escena.world.light_settings.distance = AO_DISTANCIA
    pasada('ao', max(16, args.muestras // 3), tipo='AO')
    # El color: de lo chico, el suyo; de las superficies con textura, sólo el
    # tinte —la textura la pone el sitio—. Para eso se apaga `ot_textura`.
    for mat in materiales:
        llave = mat.node_tree.nodes.get('ot_textura')
        if llave:
            next(s for s in llave.inputs if s.identifier == 'Factor_Float').default_value = 0.0
    pasada('color', 4, color=True)

    atlas = {}
    for zona in zonas:
        ancho = alto = tamanos[zona]
        mascara = leer(pasadas[zona]['color'], 4)[..., 3] > 0.5
        ao_crudo = leer(pasadas[zona]['ao'])
        vista = mascara & ~tapado(ao_crudo)
        luz = limpiar(rellenar(leer(pasadas[zona]['luz']), vista), f'luz-{zona}')
        ao = limpiar(rellenar(ao_crudo, vista), f'ao-{zona}')
        ao = 1 - AO_FUERZA * (1 - np.clip(ao, 0, 1))
        lineal = np.clip(rellenar(luz * leer(pasadas[zona]['color']) * ao / ESCALA_LUZ, mascara), 0, 1)
        print(f'[hornear] {zona}: {(mascara & ~vista).sum()} téxeles tapados, rellenados', flush=True)
        print(f'[hornear] {zona}: {mascara.mean() * 100:.0f}% de islas, luz media {lineal[mascara].mean() * ESCALA_LUZ:.3f}, '
              f'{(lineal[mascara] >= 1).mean() * 100:.2f}% toca el tope', flush=True)
        srgb = np.where(lineal <= 0.0031308, lineal * 12.92, 1.055 * np.power(lineal, 1 / 2.4) - 0.055)
        # Medio escalón de ruido antes de pasar a 8 bits: sin eso, en lo oscuro se ven los escalones.
        srgb = np.clip(srgb + (np.random.default_rng(1).random(srgb.shape, dtype=np.float32) - 0.5) / 255, 0, 1)
        img = bpy.data.images.new(f'cuarto-luz-{zona}', ancho, alto, alpha=False)
        px = np.ones((alto, ancho, 4), np.float32)
        px[..., :3] = srgb
        img.pixels.foreach_set(px.ravel())
        img.filepath_raw, img.file_format = os.path.join(SALIDA, f'cuarto-luz-{zona}{sufijo(args)}.png'), 'PNG'
        img.save()
        atlas[zona] = img
    return atlas, copias


def sufijo(args):
    return f'-{args.nombre}' if args.nombre else ''


def juntar(objs, nombre):
    seleccionar(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = nombre
    return o


def material_final(nombre, imagen, capa, luz=None):
    """
    El material con el que viaja cada malla: su textura, leída con su UV.

    Con `luz`, el atlas va además en la emisión, leído con el UV `Horneado`.
    No es que emita: es la forma de que el exportador de glTF lleve los dos UV
    y diga cuál es cuál. `publicar-cuarto.mjs` lo pasa a donde lo espera el sitio.
    """
    m = bpy.data.materials.new(nombre)
    nodos, enlazar = m.node_tree.nodes, m.node_tree.links.new
    bsdf = nodos['Principled BSDF']
    for img, nombre_capa, entrada in ((imagen, capa, 'Base Color'), (luz, UV, 'Emission Color')):
        if img is None:
            continue
        uv = nodos.new('ShaderNodeUVMap')
        uv.uv_map = nombre_capa
        tex = nodos.new('ShaderNodeTexImage')
        tex.image = img
        enlazar(uv.outputs['UV'], tex.inputs['Vector'])
        enlazar(tex.outputs['Color'], bsdf.inputs[entrada])
    if luz is not None:
        bsdf.inputs['Emission Strength'].default_value = 1.0
    bsdf.inputs['Roughness'].default_value = 1.0
    return m


def preparar_termo_equipo(cuarto):
    """La pieza quieta se hornea con el resto del atlas, pero se reconoce por
    sus materiales hasta después del juntado por zona. Las copias son sólo
    de este termo: el del sillón y el resto de los materiales quedan iguales.
    """
    ancla = bpy.data.objects.get('ancla_termo_equipo')
    piezas = [o for o in cuarto.all_objects if o.type == 'MESH' and
              (o.get('ot_termo_equipo') or o.name.startswith('mate_2_termo'))]
    if len(piezas) != 4 or not ancla or 'ot_eje_cilindro' not in ancla or 'ot_costura_sticker_grados' not in ancla:
        raise SystemExit('[hornear] Falta el termo de Equipo o su ancla. Volvé a armar cuarto.blend con armar-cuarto.py.')
    cuerpo = next(o for o in piezas if o.name == 'mate_2_termo')
    color = cuerpo.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    ancla['ot_color_pared_lineal'] = list(color[:3])
    materiales = {}
    for o in piezas:
        # También acepta un .blend armado con la marca de suelto anterior.
        if o.get('ot_suelto') == 'termo_equipo':
            del o['ot_suelto']
        for s in o.material_slots:
            original = s.material
            if original not in materiales:
                m = original.copy()
                m.name = original.name + '_termo_equipo'
                m['ot_termo_equipo'] = True
                materiales[original] = m
            s.material = materiales[original]
    return ancla


def uv_termo_equipo(o, ancla):
    """Segundo UV, de la pared cilíndrica. El primero sigue siendo Horneado.

    Los UV viven por esquina, así que el exportador separa por sí solo la
    costura y las aristas de la tapa. U=-1 marca lo que no se estampa; la
    publicación lo convierte en máscara y UV neutro antes de cuantizar.
    """
    dx, dy, dz = ancla['ot_eje_cilindro']
    eje = Vector((dx, -dz, dy))
    inversa = ancla.matrix_world.inverted() @ o.matrix_world
    costura = math.radians(ancla['ot_costura_sticker_grados'])
    me = o.data
    if len(me.uv_layers) != 1 or me.uv_layers[0].name != UV:
        raise SystemExit('[hornear] El termo de Equipo debe conservar el atlas en el primer UV.')
    capa = me.uv_layers.new(name='StickerTermo')
    puntos = [inversa @ v.co - eje for v in me.vertices]
    caras = 0
    for p in me.polygons:
        vs = [puntos[i] for i in p.vertices]
        pared = min(v.z for v in vs) < .005 and max(v.z for v in vs) > .265 and all(
            abs(math.hypot(v.x, v.y) - .043) < .0006 for v in vs)
        if pared:
            caras += len(p.vertices) - 2
            us = [((math.atan2(v.x, -v.y) - costura) / (2 * math.pi)) % 1 for v in vs]
            us = [0 if min(u, 1-u) < .002 else u for u in us]
            if max(us) - min(us) > .5:
                us = [u+1 if u < .5 else u for u in us]
            if max(us) - min(us) >= .05:
                raise SystemExit('[hornear] La costura de stickers del termo cruza una cara.')
            for li, u, v in zip(p.loop_indices, us, vs):
                capa.data[li].uv = (u, 1 - min(1, max(0, (.2661-v.z) / .270)))
        else:
            for li in p.loop_indices:
                capa.data[li].uv = (-1, 0)
    if caras != 48:
        raise SystemExit(f'[hornear] Se esperaban 48 triángulos de pared del termo; hay {caras}. Revisá el cilindro.')
    me.uv_layers.active = me.uv_layers[UV]
    me.uv_layers[UV].active_render = True
    centro = ancla.matrix_world @ eje
    base = ancla.matrix_world.translation
    caja = [max(v[k] for v in puntos) - min(v[k] for v in puntos) for k in (0, 2, 1)]
    o['ot_termo_equipo'] = {
        'colorParedLineal': list(ancla['ot_color_pared_lineal']),
        'origenCilindro': [centro.x, centro.z, -centro.y],
        'ancla': [base.x, base.z, -base.y],
        'caja': caja,
        'giro': ancla.matrix_world.to_euler().z,
        'radio': .043,
        'piso': centro.z,
        'costuraStickerGrados': ancla['ot_costura_sticker_grados'],
        'canalSticker': 1,
        'atributoPared': '_termo_pared',
    }
    print(f'[hornear] termo de Equipo: {caras} triángulos de pared, segundo UV de stickers', flush=True)


def mallas_de_salida(grupos, atlas, ancla_termo):
    unidos = []
    final_props = None
    cualquiera = next(iter(atlas.values()))
    for clave in sorted(grupos):
        unido = juntar(grupos[clave], 'suelto_termo_equipo' if clave == 'termo_equipo' else f'cuarto_{clave}')
        unidos.append(unido)
        if clave not in SIN_HORNEAR:
            # Para la web: las sup_* llevan dos UV; lo demás lee sólo el
            # atlas, salvo el termo de Equipo que suma su segundo UV.
            capas = unido.data.uv_layers
            if clave.startswith('sup_'):
                final = material_final(clave, bpy.data.images[f"tex_{clave[4:]}"], 'UVMap', cualquiera)
                sobran = [c.name for c in capas if c.name not in ('UVMap', UV)]
            else:
                if clave in ('props', 'termo_equipo'):
                    if final_props is None:
                        final_props = material_final('props', cualquiera, UV)
                    final = final_props
                else:
                    final = material_final(clave, cualquiera, UV)
                sobran = [c.name for c in capas if c.name != UV]
            for nombre in sobran:
                capas.remove(capas[nombre])
            unido.data.polygons.foreach_set('material_index', np.zeros(len(unido.data.polygons), np.int32))
            unido.data.materials.clear()
            unido.data.materials.append(final)
            if clave == 'termo_equipo':
                uv_termo_equipo(unido, ancla_termo)
        print(f'[hornear]   cuarto_{clave:<14} {triangulos(unido):>7} triángulos', flush=True)
    return unidos


def copiar_anclas(col):
    nuevos = []
    for o in [o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith(('puesto_', 'vista_', 'ancla_'))]:
        # Primero se libera el nombre: si no, Blender le pone .001 al nuevo.
        nombre = o.name
        o.name = f'{nombre}_original'
        nuevo = bpy.data.objects.new(nombre, None)
        nuevo.matrix_world = o.matrix_world
        nuevo['ot_pose'] = o.get('ot_pose', '')
        if nombre == 'ancla_termo_equipo':
            for k in ('ot_eje_cilindro', 'ot_costura_sticker_grados', 'ot_color_pared_lineal'):
                nuevo[k] = o[k]
        col.objects.link(nuevo)
        nuevos.append(nuevo)
    return nuevos




#: Muestras por vértice de lo suelto: son mallas chicas y no pasan por el denoiser.
MUESTRAS_SUELTOS = 1024


def copiar_sueltos(originales, dg):
    """Una copia por cosa suelta, sus piezas juntas, en coordenadas del mundo."""
    col = coleccion('Sueltos')
    por_nombre = {}
    for o in originales:
        por_nombre.setdefault(o['ot_suelto'], []).append(o)
    copias = []
    for nombre, piezas in sorted(por_nombre.items()):
        unido = juntar([copiar(o, col, dg) for o in piezas], f'suelto_{nombre}')
        unido['ot_suelto_mano'] = any(bool(o.get('ot_suelto_mano')) for o in piezas)
        for capa in list(unido.data.uv_layers):
            unido.data.uv_layers.remove(capa)
        copias.append(unido)
    return copias


def hornear_sueltos(sueltos):
    """
    Color × luz × AO en los vértices, dividido por `ESCALA_LUZ` como el atlas,
    más lo que emite. Las mismas cuentas que `hornear`: así no queda ni más
    claro ni más oscuro que lo de al lado.
    """
    escena = bpy.context.scene
    materiales = {s.material for o in sueltos for s in o.material_slots if s.material}
    sin_metal(materiales)
    for mat in materiales:
        llave = mat.node_tree.nodes.get('ot_textura')
        if llave:
            next(s for s in llave.inputs if s.identifier == 'Factor_Float').default_value = 0.0
    capas = ('luz', 'ao', 'color', 'emite')
    for o in sueltos:
        for nombre in capas:
            o.data.color_attributes.new(nombre, 'FLOAT_COLOR', 'CORNER')
    escena.render.bake.target = 'VERTEX_COLORS'

    def pasada(nombre, tipo, muestras, directa=False, color=False):
        print(f'[hornear] sueltos, {nombre}: {len(sueltos)} mallas, {muestras} muestras…', flush=True)
        for o in sueltos:
            o.data.color_attributes.active_color = o.data.color_attributes[nombre]
        escena.cycles.samples = muestras
        escena.render.bake.use_pass_direct = escena.render.bake.use_pass_indirect = directa
        escena.render.bake.use_pass_color = color
        seleccionar(sueltos)
        bpy.ops.object.bake(type=tipo)

    pasada('luz', 'DIFFUSE', MUESTRAS_SUELTOS, directa=True)
    pasada('ao', 'AO', MUESTRAS_SUELTOS // 4)
    pasada('color', 'DIFFUSE', 4, color=True)
    pasada('emite', 'EMIT', 1)
    escena.render.bake.target = 'IMAGE_TEXTURES'

    final = bpy.data.materials.new('suelto')
    final.use_nodes = True
    nodos = final.node_tree.nodes
    atributo = nodos.new('ShaderNodeVertexColor')
    atributo.layer_name = 'Col'
    final.node_tree.links.new(atributo.outputs['Color'], nodos['Principled BSDF'].inputs['Base Color'])
    for o in sueltos:
        attrs = o.data.color_attributes

        def leer_capa(nombre):
            px = np.empty(len(attrs[nombre].data) * 4, np.float32)
            attrs[nombre].data.foreach_get('color', px)
            return px.reshape(-1, 4)[:, :3]

        ao = 1 - AO_FUERZA * (1 - np.clip(leer_capa('ao'), 0, 1))
        lineal = np.clip((leer_capa('luz') * leer_capa('color') * ao + leer_capa('emite')) / ESCALA_LUZ, 0, 1)
        px = np.ones((len(lineal), 4), np.float32)
        px[:, :3] = lineal
        col = attrs.new('Col', 'FLOAT_COLOR', 'CORNER')
        col.data.foreach_set('color', px.ravel())
        for nombre in capas:
            attrs.remove(attrs[nombre])
        attrs.active_color_index = attrs.render_color_index = attrs.find('Col')
        o.data.materials.clear()
        o.data.materials.append(final)
        print(f'[hornear]   {o.name:<24} {triangulos(o):>5} triángulos, luz media {lineal.mean() * ESCALA_LUZ:.3f}'
              f'{" (en la mano)" if o["ot_suelto_mano"] else ""}', flush=True)


def main():
    args = argumentos()
    cuarto = bpy.data.collections['Cuarto']
    ancla_termo = preparar_termo_equipo(cuarto)
    atenuar(args.relleno, args.lamparas)
    # Potencia de dos: la piden el mip y `empujar`, que parte a la mitad.
    tamanos = {z: max(64, 1 << round(math.log2(n * args.escala))) for z, n in ZONAS}
    dg = bpy.context.evaluated_depsgraph_get()
    quietos = [o for o in cuarto.all_objects if o.type == 'MESH' and o.visible_get()]
    de_sueltos = [o for o in quietos if o.get('ot_suelto')]
    quietos = [o for o in quietos if not o.get('ot_suelto')]

    # El plano de la carga: la obra sola, sin muebles. `hornear-contorno.mjs`
    # le saca las aristas.
    if not args.nombre and not (args.islas or args.zonas):
        obra = [copiar(o, coleccion('Obra'), dg) for o in quietos if o.name.startswith(OBRA)]
        seleccionar(obra)
        bpy.ops.export_scene.gltf(filepath=os.path.join(SALIDA, 'cuarto-obra.glb'), export_format='GLB', use_selection=True,
                                  export_materials='NONE', export_lights=False, export_cameras=False)
        for o in obra:
            bpy.data.objects.remove(o)

    col = coleccion('Exportar')
    grupos = {}
    for o in quietos:
        for parte in partir(copiar(o, col, dg)):
            if parte.data.polygons:
                grupos.setdefault(grupo_de(material_de(parte)), []).append(parte)
            else:
                bpy.data.objects.remove(parte)

    sueltos = copiar_sueltos(de_sueltos, dg)
    # Lo que se hornea no puede estar dos veces: el original taparía a su copia.
    # Y lo suelto, ni original ni copia: se mueve, y su sombra quedaría donde estaba.
    for o in list(quietos) + de_sueltos + sueltos + list(bpy.data.collections['Gente'].all_objects):
        o.hide_render = True
        o.hide_set(True)
    sombras = coleccion('Sombras')
    for clave in [c for c in grupos if c not in SIN_HORNEAR]:
        grupos[clave] = [p for o in sin_lo_de_abajo(grupos[clave], sombras) for p in repartir(o)]
    horneados = [o for clave, objs in grupos.items() if clave not in SIN_HORNEAR for o in objs]
    armar_uv(horneados, tamanos)
    if args.islas:
        informe_de_islas(horneados)
        return
    informe_de_zonas(horneados, tamanos)
    if args.zonas:
        return

    for clave, objs in grupos.items():
        for o in objs:
            if clave in EMITEN:
                # Sigue alumbrando, pero no hace sombra: adentro tiene la luz de verdad.
                o.visible_shadow = False
            elif clave in ('vidrio', 'cono'):
                o.hide_render = True
    atlas, zonas = hornear(horneados, tamanos, args)
    for o in sueltos:
        o.hide_render = False
        o.hide_set(False)
    if sueltos:
        hornear_sueltos(sueltos)
    orden = [z for z in tamanos if z in atlas]
    for o in zonas:
        correr_uv([o], o['ot_zona'], orden)
    for o in list(sombras.objects):
        bpy.data.objects.remove(o)
    with open(os.path.join(SALIDA, f'cuarto-luz{sufijo(args)}.json'), 'w', encoding='utf8') as f:
        json.dump({'zonas': [{'nombre': z, 'lado': tamanos[z], 'archivo': f'cuarto-luz-{z}{sufijo(args)}.png'}
                             for z in orden]}, f, indent=2)

    # De vuelta, una malla por textura: cada zona se parte por material y cada
    # pedazo va a la malla del sitio que le toca.
    for clave in [c for c in grupos if c not in SIN_HORNEAR]:
        del grupos[clave]
    for o in zonas:
        seleccionar([o])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.separate(type='MATERIAL')
        bpy.ops.object.mode_set(mode='OBJECT')
        for parte in list(bpy.context.selected_objects):
            grupos.setdefault(grupo_de(material_de(parte)), []).append(parte)

    unidos = mallas_de_salida(grupos, atlas, ancla_termo)
    unidos += copiar_anclas(col)

    # Lo suelto que queda quieto viaja con el cuarto; todo, además, en `sueltos.glb`.
    if sueltos and not args.nombre:
        seleccionar(sueltos)
        bpy.ops.export_scene.gltf(filepath=os.path.join(SALIDA, 'sueltos.glb'), export_format='GLB', use_selection=True,
                                  export_apply=True, export_lights=False, export_cameras=False, export_extras=True)
    unidos += [o for o in sueltos if not o['ot_suelto_mano']]

    mallas = [o for o in unidos if o.type == 'MESH']
    print(f'[hornear] para la web: {len(mallas)} mallas, {sum(triangulos(o) for o in mallas)} triángulos')

    if not args.nombre:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SALIDA, 'cuarto-horneado.blend'))
    seleccionar(unidos)
    bpy.ops.export_scene.gltf(filepath=os.path.join(SALIDA, f'cuarto{sufijo(args)}.glb'), export_format='GLB', use_selection=True,
                              export_apply=True, export_lights=False, export_cameras=False, export_extras=True)
    print(f'[hornear] listo en {SALIDA}')


if __name__ == '__main__':
    main()
