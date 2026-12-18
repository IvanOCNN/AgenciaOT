"""
Del integrante vestido en alta (`vestir-gente.py`) al de pocos polígonos con su
textura: pinta cada pieza, la reduce, despliega todo en un atlas y hornea en
Cycles el color con la luz pintada.

    blender --background --python scripts/hornear-gente.py -- fabricio

Lee `blender/salida/gente/<quien>-vestido.blend` y deja
`origen/personajes/<quien>.blend` y `<quien>-textura.png`, que publica
`publicar-ps1.py`. La cara sale de la foto de frente, en
`blender/fotos/<quien>/` (no se versiona). Ver specs/personajes.md, «Los cuatro
sobre MPFB».
"""
import importlib.util
import json
import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]
from mathutils.kdtree import KDTree  # pyright: ignore[reportMissingImports]

from bl_ext.user_default.mpfb.services.locationservice import LocationService  # pyright: ignore

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUIEN = ARGS[0]
SOLO_ALTA = '--alta' in ARGS
GENTE = os.path.join(RAIZ, 'blender', 'salida', 'gente')
FOTOS = os.path.join(RAIZ, 'blender', 'fotos', QUIEN)
ORIGEN = os.path.join(RAIZ, 'origen', 'personajes')
LADO = 1024

spec = importlib.util.spec_from_file_location('gente_mpfb', os.path.join(RAIZ, 'scripts', 'gente_mpfb.py'))
gente = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gente)
P = gente.GENTE[QUIEN]
T = P['textura']


def rgb(h):
    """'#rrggbb' a lineal."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def pieza(n):
    return bpy.data.objects.get(f'{QUIEN}_{n}')


# ── Los materiales de la alta ──────────────────────────────────────────────

class Nodos:
    """Un material difuso y los atajos para armarle el color con nodos."""

    def __init__(self, nombre):
        self.m = bpy.data.materials.new(nombre)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.salida = self.t.nodes.new('ShaderNodeOutputMaterial')
        self.difuso = self.t.nodes.new('ShaderNodeBsdfDiffuse')
        # Parte del color va sin luz: la sombra pintada no llega a negro.
        self.propio = self.t.nodes.new('ShaderNodeEmission')
        mezcla = self.t.nodes.new('ShaderNodeMixShader')
        mezcla.inputs[0].default_value = P['textura'].get('sombra', 0.6)
        self.t.links.new(self.propio.outputs[0], mezcla.inputs[1])
        self.t.links.new(self.difuso.outputs[0], mezcla.inputs[2])
        self.t.links.new(mezcla.outputs[0], self.salida.inputs[0])

    def nodo(self, tipo, **k):
        n = self.t.nodes.new(tipo)
        for a, v in k.items():
            setattr(n, a, v)
        return n

    def une(self, a, b):
        self.t.links.new(a, b)

    def color(self, salida):
        for n in (self.difuso, self.propio):
            if isinstance(salida, tuple):
                n.inputs['Color'].default_value = salida
            else:
                self.une(salida, n.inputs['Color'])

    def mate(self, op, a, b=None, **k):
        n = self.nodo('ShaderNodeMath', operation=op, **k)
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                self.une(x, n.inputs[i])
        return n.outputs[0]

    def mezcla(self, fac, a, b):
        n = self.nodo('ShaderNodeMix', data_type='RGBA')
        for nombre, x in (('Factor', fac), ('A', a), ('B', b)):
            en = next(i for i in n.inputs if i.name == nombre and (nombre == 'Factor' or i.type == 'RGBA'))
            if isinstance(x, (int, float, tuple)):
                en.default_value = x
            else:
                self.une(x, en)
        return next(o for o in n.outputs if o.type == 'RGBA')

    def xyz(self):
        co = self.nodo('ShaderNodeTexCoord')
        s = self.nodo('ShaderNodeSeparateXYZ')
        self.une(co.outputs['Object'], s.inputs[0])
        return s.outputs

    def imagen(self, ruta, vector=None, borde='CLIP'):
        n = self.nodo('ShaderNodeTexImage', extension=borde, interpolation='Cubic')
        n.image = bpy.data.images.load(ruta, check_existing=True)
        if vector is not None:
            self.une(vector, n.inputs[0])
        return n

    def uv_plano(self, u, v):
        c = self.nodo('ShaderNodeCombineXYZ')
        self.une(u, c.inputs[0])
        self.une(v, c.inputs[1])
        return c.outputs[0]

    def entre(self, x, a, b):
        """1 si a < x < b."""
        return self.mate('MULTIPLY', self.mate('GREATER_THAN', x, a), self.mate('LESS_THAN', x, b))


CRUDO = None


def poner(o, n):
    o.data.materials.clear()
    o.data.materials.append(n.m)


def atributo(o, nombre, valores):
    a = o.data.attributes.get(nombre) or o.data.attributes.new(nombre, 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.asarray(valores, dtype=np.float32))


def lineal(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def pixeles(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)[::-1]


def tabla(t, x):
    xs, ys = zip(*t)
    return np.interp(x, xs, ys)


def sobre_el_borde(co, med):
    """Cuánto queda cada punto por arriba del borde del pelo (m) y su ángulo
    desde adelante, con el mismo centro que usa `pelo` en vestir-gente.py."""
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    todo = np.array([v.co for v in pieza('alto').data.vertices])
    cab = todo[todo[:, 2] > ojo.z - 0.05]
    cy = (cab[:, 1].min() + cab[:, 1].max()) / 2 + 0.01
    ang = np.degrees(np.arctan2(co[:, 0], -(co[:, 1] - cy)))
    return co[:, 2] - ojo.z - tabla(P['pelo']['borde'], ang), ang


def tapar(c, malo, crecer=2, alisar=0):
    """Rellena lo marcado con el color de lo de al lado, de afuera hacia adentro."""
    for _ in range(crecer):
        malo = malo | np.roll(malo, 1, 0) | np.roll(malo, -1, 0) | np.roll(malo, 1, 1) | np.roll(malo, -1, 1)
    bueno = ~malo
    color = c * bueno[..., None]
    for _ in range(80):
        if bueno.all():
            break
        suma = np.zeros_like(color)
        cuenta = np.zeros(bueno.shape, dtype=np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            suma += np.roll(color, (dy, dx), axis=(0, 1))
            cuenta += np.roll(bueno, (dy, dx), axis=(0, 1))
        nuevos = ~bueno & (cuenta > 0)
        color[nuevos] = suma[nuevos] / cuenta[nuevos][:, None]
        bueno = bueno | nuevos
    # Y se alisa adentro: sin las rayas que deja rellenar de a un píxel.
    for _ in range(alisar):
        medio = sum(np.roll(color, d, axis=(0, 1)) for d in ((0, 1), (0, -1), (1, 0), (-1, 0))) / 4
        color[malo] = medio[malo]
    return color


def en_la_foto(n, med):
    """Dónde cae cada punto en la foto de frente: por los ojos, con la escala
    de la distancia entre pupilas y la inclinación con que se tomó."""
    f = T['foto']
    W, H = f['tamano']
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    s = f['dip'] / abs(med['ojo_i'][0] - med['ojo_d'][0])
    inc = math.radians(f.get('inclinacion', 0.0))
    uc, vc = f['ojos']
    x, y, z = n.xyz()
    # Desde abajo, lo que está más atrás se ve más abajo. La pupila, 12 mm adelante del centro del ojo.
    alto = n.mate('SUBTRACT', n.mate('MULTIPLY', n.mate('SUBTRACT', z, ojo.z), math.cos(inc)),
                  n.mate('MULTIPLY', n.mate('SUBTRACT', y, ojo.y - 0.012), math.sin(inc)))
    u = n.mate('DIVIDE', n.mate('ADD', n.mate('MULTIPLY', x, s), uc), W)
    v = n.mate('SUBTRACT', 1.0, n.mate('DIVIDE', n.mate('SUBTRACT', vc, n.mate('MULTIPLY', alto, s)), H))
    return n.uv_plano(u, v)


def afinar_cabeza(cuerpo, med):
    """El cráneo de MakeHuman trae caras de 2 a 3 cm: lo que se pinta por
    vértice (el rapado) no entra. Se parte la cabeza alta; la baja ya salió
    de la malla sin partir (`CRUDO`)."""
    ojo_z = (med['ojo_i'][2] + med['ojo_d'][2]) / 2
    dom = dominante(cuerpo)
    bm = bmesh.new()
    bm.from_mesh(cuerpo.data)
    aristas = [e for e in bm.edges if all(dom[v.index] in ('Head', 'Neck') and v.co.z > ojo_z - 0.10 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=aristas, cuts=T.get('afinar', 3), use_grid_fill=True)
    bm.to_mesh(cuerpo.data)
    bm.free()


def mat_piel(cuerpo, med):
    """La piel de MakeHuman teñida al tono de la foto, y la cara de la foto de
    frente proyectada, donde la malla mira adelante."""
    if T.get('rapado'):
        afinar_cabeza(cuerpo, med)
    datos = LocationService.get_user_data()
    n = Nodos(f'{QUIEN}_alta_piel')
    piel = n.imagen(os.path.join(datos, 'skins', T['piel'][0], T['piel'][1]), borde='REPEAT')
    f = T['foto']
    foto = foto_limpia()
    f['tamano'] = tuple(foto.size)
    px = pixeles(foto)
    # El tono: los brazos de la foto (o la mejilla) contra la piel de MakeHuman en el mismo lugar.
    cajas = f.get('brazos') or [f['mejilla']]
    tono_foto = np.mean([lineal(px[y0:y1, x0:x1, :3].reshape(-1, 3).mean(axis=0)) for x0, y0, x1, y1 in cajas], axis=0)
    pp = pixeles(piel.image)
    tenida = n.nodo('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    tenida.inputs[0].default_value = 1.0
    n.une(piel.outputs[0], tenida.inputs[6])
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    cara = n.nodo('ShaderNodeTexImage', extension='CLIP', interpolation='Cubic')
    cara.image = foto
    n.une(en_la_foto(n, med), cara.inputs[0])
    cuanto = n.nodo('ShaderNodeAttribute', attribute_name='cara')
    color = n.mezcla(cuanto.outputs['Fac'], tenida.outputs[2], cara.outputs[0])
    me = cuerpo.data
    co = np.array([v.co for v in me.vertices])
    no = np.array([v.normal for v in me.vertices])
    dom = dominante(cuerpo)
    x, y, z = n.xyz()
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

    def hueso(nombre):
        return arm.matrix_world @ arm.data.bones['mixamorig:' + nombre].head_local
    # El rapado: bajo el borde del pelo la piel se oscurece en una franja; debajo del pelo, del todo.
    if T.get('rapado'):
        r = T['rapado']
        sobre, ang = sobre_el_borde(co, med)
        # Desde la punta más baja de los mechones, que tapa lo de arriba.
        sobre = sobre + tabla(P['pelo']['puntas'], np.abs(ang))
        ancho = tabla(r['ancho'], np.abs(ang))
        # Parejo desde el borde y se va en el último tramo de la franja (`degrade`).
        franja = np.clip((sobre + ancho) / (ancho * r.get('degrade', 1.0)), 0, 1) ** r.get('caida', 1.6) * r.get('cuanto', 0.75)
        cabeza = np.array([h in ('Head', 'Neck') for h in dom])
        atributo(cuerpo, 'rapado', np.where(sobre > 0, 1.0, franja) * cabeza)
        rap = n.nodo('ShaderNodeAttribute', attribute_name='rapado').outputs['Fac']
        color = n.mezcla(rap, color, rgb(r['color']))
    # El cordón: donde un plano inclinado, de la nuca al pecho, corta el cuello.
    if T.get('collar'):
        c = T['collar']
        base = hueso('Neck')
        (y0, z0), (y1, z1) = c['atras'], c['frente']
        largo = math.hypot(y1 - y0, z1 - z0)
        ny, nz = -(z1 - z0) / largo, (y1 - y0) / largo
        d = n.mate('ABSOLUTE', n.mate('ADD', n.mate('MULTIPLY', n.mate('SUBTRACT', y, base.y + y0), ny),
                                      n.mate('MULTIPLY', n.mate('SUBTRACT', z, base.z + z0), nz)))
        donde = n.mate('MULTIPLY', n.mate('LESS_THAN', d, c['ancho'] / 2),
                       n.mate('MULTIPLY', n.mate('LESS_THAN', n.mate('ABSOLUTE', x), c['x']),
                              n.entre(z, base.z + min(z0, z1) - 0.03, base.z + max(z0, z1) + 0.02)))
        color = n.mezcla(donde, color, rgb(c['color']))
    # Los tatuajes: cada dibujo, proyectado de costado sobre su lado.
    for i, t in enumerate(T.get('tatuajes', [])):
        (an, al) = t['medida']
        if 'a_lo_largo' in t:
            # De frente, sobre un hueso: la u va a lo largo, a tantos metros de su cabeza.
            b = arm.data.bones['mixamorig:' + t['hueso']]
            p0, p1 = arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local
            eje = Vector((p1.x - p0.x, 0, p1.z - p0.z)).normalized()
            c0 = p0 + eje * t['a_lo_largo']
            dx, dz_ = n.mate('SUBTRACT', x, c0.x), n.mate('SUBTRACT', z, c0.z)
            u = n.mate('ADD', n.mate('DIVIDE', n.mate('ADD', n.mate('MULTIPLY', dx, eje.x), n.mate('MULTIPLY', dz_, eje.z)), an), 0.5)
            v = n.mate('ADD', n.mate('DIVIDE', n.mate('ADD', n.mate('MULTIPLY', dx, -eje.z), n.mate('MULTIPLY', dz_, eje.x)), al), 0.5)
            mira = t.get('mira', -1)
            aca_va = np.array([h == t['hueso'] for h in dom]) & (no[:, 1] * mira > 0.25)
        else:
            ref = hueso(t['hueso']) if t.get('hueso') else Vector((0, ojo.y, ojo.z))
            (cy, cz), lado = t['centro'], t['lado']
            u = n.mate('ADD', n.mate('MULTIPLY', n.mate('SUBTRACT', y, ref.y + cy), lado / an), 0.5)
            v = n.mate('ADD', n.mate('MULTIPLY', n.mate('SUBTRACT', z, ref.z + cz), 1 / al), 0.5)
            if t.get('hueso'):
                zona = np.array([t['hueso'].replace('Right', '').replace('Left', '') in h and 'Fore' not in h for h in dom])
            else:
                zona = np.array([h in ('Head', 'Neck') for h in dom])
            aca_va = zona & (co[:, 0] * lado > 0.02) & (no[:, 0] * lado > 0.25)
        dibujo = n.imagen(os.path.join(ORIGEN, t['imagen']), n.uv_plano(u, v))
        atributo(cuerpo, f'tatuaje{i}', aca_va)
        de_este_lado = n.nodo('ShaderNodeAttribute', attribute_name=f'tatuaje{i}').outputs['Fac']
        color = n.mezcla(n.mate('MULTIPLY', n.mate('MULTIPLY', dibujo.outputs['Alpha'], de_este_lado), t.get('cuanto', 0.85)),
                         color, rgb(T.get('tinta', '#22262c')))
    n.color(color)
    # Dónde va la foto: lo que mira adelante, de la frente al mentón, sin las orejas.
    arriba, abajo, ancho = f['zona']
    dz = co[:, 2] - ojo.z

    def rampa(a, b, t):
        return np.clip((t - a) / (b - a), 0, 1)
    peso = (rampa(0.3, 0.72, -no[:, 1]) * rampa(abajo - 0.012, abajo + 0.012, dz) * (1 - rampa(arriba - 0.01, arriba + 0.02, dz))
            * (1 - rampa(ancho - 0.012, ancho + 0.004, np.abs(co[:, 0]))) * (co[:, 1] < ojo.y + 0.06))
    atributo(cuerpo, 'cara', peso * f.get('cuanto', 1.0))
    # El tinte: el tono de la piel de MakeHuman donde cae la mejilla, al de la foto.
    uv = me.uv_layers[0].data
    ph, pw = pp.shape[:2]
    if 'brazos' in f:
        aca = np.array([h in ('LeftArm', 'RightArm') for h in dom])
    else:
        aca = (peso > 0.9) & (dz > -0.07) & (dz < -0.02)
    muestras = [pp[min(ph - 1, int((1 - uv[l.index].uv.y) * ph)), min(pw - 1, int(uv[l.index].uv.x * pw)), :3]
                for l in me.loops if aca[l.vertex_index]]
    tono_piel = lineal(np.mean(muestras, axis=0))
    tenida.inputs[7].default_value = tuple(float(x) for x in tono_foto / tono_piel * T.get('brillo_piel', 1.0)) + (1.0,)
    poner(cuerpo, n)
    # Los ojos llevan la misma foto: son los de la persona.
    if pieza('ojos'):
        n2 = Nodos(f'{QUIEN}_alta_ojos')
        ojos = n2.nodo('ShaderNodeTexImage', extension='CLIP', interpolation='Cubic')
        ojos.image = foto
        n2.une(en_la_foto(n2, med), ojos.inputs[0])
        n2.color(ojos.outputs[0])
        poner(pieza('ojos'), n2)


def foto_limpia():
    """La foto de la cara sin los reflejos de los vidrios: dentro de cada caja,
    lo que brilla o tira a verde o azul (la piel es más roja) se rellena con lo
    de al lado. Queda en blender/salida/gente/, que no se versiona."""
    f = T['foto']
    img = bpy.data.images.load(os.path.join(FOTOS, f['archivo']), check_existing=True)
    W, H = img.size
    a = pixeles(img).copy()
    for x0, y0, x1, y1 in f.get('vidrios', []):
        c = a[y0:y1, x0:x1, :3]
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        malo = (g > r * 0.93) & (g + b > 0.75) | (c.min(axis=2) > 0.78)
        a[y0:y1, x0:x1, :3] = tapar(c, malo)
    # El marco de los anteojos va modelado: en la foto se borra por su dibujo
    # (el contorno de cada vidrio, el puente y las patillas), y con él la parte
    # de abajo de los vidrios, que es donde reflejan.
    m = f.get('marco')
    if m:
        x0, y0, x1, y1 = m['caja']
        c = a[y0:y1, x0:x1, :3]
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32) + 0.5
        malo = np.zeros(xx.shape, dtype=bool)
        for poli in m['lentes']:
            adentro = np.zeros(xx.shape, dtype=bool)
            lejos = np.full(xx.shape, 1e9, dtype=np.float32)
            for (ax, ay), (bx, by) in zip(poli, poli[1:] + poli[:1]):
                cruza = ((ay > yy) != (by > yy)) & (xx < ax + (bx - ax) * (yy - ay) / ((by - ay) or 1e-9))
                adentro ^= cruza
                t = np.clip(((xx - ax) * (bx - ax) + (yy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
                lejos = np.minimum(lejos, np.hypot(xx - ax - t * (bx - ax), yy - ay - t * (by - ay)))
            malo |= (lejos < m.get('grosor', 4.0)) | (adentro & (yy > m.get('reflejo', 1e9)))
        for bx0, by0, bx1, by1 in m.get('cajas', []):
            malo |= (xx > bx0) & (xx < bx1) & (yy > by0) & (yy < by1)
        a[y0:y1, x0:x1, :3] = tapar(c, malo, crecer=0, alisar=m.get('alisar', 40))
    limpia = bpy.data.images.new(f'{QUIEN}-cara', W, H, alpha=False)
    limpia.pixels.foreach_set(np.ascontiguousarray(a[::-1]).ravel())
    limpia.filepath_raw = os.path.join(GENTE, f'{QUIEN}-cara.png')
    limpia.file_format = 'PNG'
    limpia.save()
    return limpia


def mat_ojos(o):
    n = Nodos(f'{QUIEN}_alta_ojos')
    datos = LocationService.get_user_data()
    n.color(n.imagen(os.path.join(datos, 'eyes', 'materials', T.get('ojos', 'brown') + '_eye.png'), borde='REPEAT').outputs[0])
    poner(o, n)


def mat_pelo(o):
    """Mechones: un ruido estirado a lo largo, entre dos tonos."""
    n = Nodos(f'{QUIEN}_alta_pelo')
    # Las vetas salen de la coronilla: el ruido va por el ángulo alrededor de
    # ella (en seno y coseno, sin costura) y casi no cambia a lo largo.
    x, y, z = n.xyz()
    k = o.get('coronilla', (0.0, 0.0, 0.0))
    dx, dy, dz = n.mate('SUBTRACT', x, k[0]), n.mate('SUBTRACT', y, k[1]), n.mate('SUBTRACT', z, k[2])
    ang = n.mate('ARCTAN2', dx, dy)
    largo = n.mate('SQRT', n.mate('ADD', n.mate('ADD', n.mate('MULTIPLY', dx, dx), n.mate('MULTIPLY', dy, dy)), n.mate('MULTIPLY', dz, dz)))
    v = n.nodo('ShaderNodeCombineXYZ')
    vetas = T.get('vetas', (14.0, 12.0))
    n.une(n.mate('MULTIPLY', n.mate('COSINE', ang), vetas[0]), v.inputs[0])
    n.une(n.mate('MULTIPLY', n.mate('SINE', ang), vetas[0]), v.inputs[1])
    n.une(n.mate('MULTIPLY', largo, vetas[1]), v.inputs[2])
    ruido = n.nodo('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = 1.0
    ruido.inputs['Detail'].default_value = 3.0
    n.une(v.outputs[0], ruido.inputs['Vector'])
    f = n.mate('MULTIPLY', n.mate('SUBTRACT', ruido.outputs[0], 0.35), 3.0, use_clamp=True)
    n.color(n.mezcla(f, rgb(T['pelo'][0]), rgb(T['pelo'][1])))
    poner(o, n)


def mat_liso(o, nombre, color):
    n = Nodos(f'{QUIEN}_alta_{nombre}')
    n.color(rgb(color))
    poner(o, n)


def mat_musculosa(o):
    """Negra, con los paneles blancos de los costados, el vivo en el escote y
    las sisas, y los estampados propios: sin las marcas de la de verdad."""
    c = T['musculosa']
    m = P['musculosa']
    n = Nodos(f'{QUIEN}_alta_musculosa')
    x, y, z = n.xyz()
    ax = n.mate('ABSOLUTE', x)
    # El panel: una franja a cada costado, de la sisa al ruedo.
    yc, medio = c['panel']
    panel = n.mate('MULTIPLY', n.entre(y, yc - medio, yc + medio),
                   n.mate('MULTIPLY', n.mate('GREATER_THAN', ax, 0.07), n.mate('LESS_THAN', z, m['sisa'][1][0])))
    base = n.mezcla(panel, rgb(c['base']), rgb(c['panel_color']))
    # Los estampados: adelante, la x de la persona va como la de la imagen; atrás, al revés.
    for lado, signo in (('frente', 1), ('espalda', -1)):
        e = c.get(lado)
        if not e:
            continue
        ancho, (z0, z1) = e['ancho'], e['z']
        u = n.mate('ADD', n.mate('MULTIPLY', x, signo / ancho), 0.5)
        v = n.mate('DIVIDE', n.mate('SUBTRACT', z, z0), z1 - z0)
        img = n.imagen(os.path.join(ORIGEN, e['imagen']), n.uv_plano(u, v))
        de_este_lado = n.mate('LESS_THAN' if lado == 'frente' else 'GREATER_THAN', y, m['centro_y'])
        base = n.mezcla(n.mate('MULTIPLY', img.outputs['Alpha'], de_este_lado), base, img.outputs[0])
    # El vivo: blanco con una raya negra al medio, por la distancia al borde.
    d = n.nodo('ShaderNodeAttribute', attribute_name='vivo').outputs['Fac']
    g = c['vivo']
    raya = n.entre(d, g * 0.34, g * 0.66)
    vivo = n.mezcla(raya, rgb(c['vivo_color']), rgb(c['base']))
    n.color(n.mezcla(n.mate('LESS_THAN', d, g), base, vivo))
    poner(o, n)
    # La distancia de cada vértice al borde del escote o de una sisa (no al ruedo).
    bm = bmesh.new()
    bm.from_mesh(o.data)
    borde = [v.co.copy() for v in bm.verts if v.is_boundary and v.co.z > m['ruedo'] + 0.01]
    bm.free()
    kd = KDTree(len(borde))
    for i, p in enumerate(borde):
        kd.insert(p, i)
    kd.balance()
    atributo(o, 'vivo', [kd.find(v.co)[2] for v in o.data.vertices])


def mat_zapatillas(o):
    """Los colores son propios (la textura del modelo CC0 trae una marca): la
    media por arriba del tobillo, la suela por abajo y la capellada entre las
    dos, con la puntera más clara y los cordones."""
    c = T['zapatillas']
    n = Nodos(f'{QUIEN}_alta_zapatillas')
    _, y, z = n.xyz()
    co = np.array([v.co for v in o.data.vertices])
    punta = float(co[:, 1].min())
    color = n.mezcla(n.mate('LESS_THAN', y, punta + c['puntera_largo']), rgb(c['capellada']), rgb(c['puntera']))
    # Los cordones: rayas atravesadas sobre el empeine.
    paso = c['cordon_paso']
    raya = n.mate('LESS_THAN', n.mate('FRACT', n.mate('DIVIDE', y, paso)), 0.38)
    empeine = n.mate('MULTIPLY', n.entre(y, punta + c['cordones'][0], punta + c['cordones'][1]),
                     n.nodo('ShaderNodeAttribute', attribute_name='empeine').outputs['Fac'])
    color = n.mezcla(n.mate('MULTIPLY', raya, n.mate('GREATER_THAN', empeine, 0.5)), color, rgb(c['cordon']))
    color = n.mezcla(n.mate('LESS_THAN', z, float(co[:, 2].min()) + c['suela_alto']), color, rgb(c['suela']))
    media = n.nodo('ShaderNodeAttribute', attribute_name='media').outputs['Fac']
    color = n.mezcla(n.mate('GREATER_THAN', media, 0.5), color, rgb(c['media']))
    n.color(color)
    # La media: en la UV del modelo es el cuadro de abajo a la derecha.
    uv = o.data.uv_layers[0].data
    es_media = np.zeros(len(co))
    for l in o.data.loops:
        if uv[l.index].uv.x > 0.75 and uv[l.index].uv.y < 0.16:
            es_media[l.vertex_index] = 1.0
    atributo(o, 'media', es_media)
    poner(o, n)
    # El empeine: lo de arriba de cada zapatilla, cerca de su eje.
    no = np.array([v.normal for v in o.data.vertices])
    eje = np.where(co[:, 0] > 0, co[co[:, 0] > 0, 0].mean(), co[co[:, 0] < 0, 0].mean())
    atributo(o, 'empeine', (no[:, 2] > 0.55) & (np.abs(co[:, 0] - eje) < c['cordon_ancho']) & (es_media < 0.5))


def pintar(med):
    mat_piel(pieza('alto'), med)
    if pieza('ojos') and not T.get('foto'):
        mat_ojos(pieza('ojos'))
    mat_pelo(pieza('pelo'))
    if pieza('anteojos'):
        mat_liso(pieza('anteojos'), 'anteojos', P['anteojos']['color'])
    if pieza('short'):
        mat_liso(pieza('short'), 'short', T['short'])
    if pieza('musculosa'):
        mat_musculosa(pieza('musculosa'))
    if pieza('zapatillas'):
        mat_zapatillas(pieza('zapatillas'))


def mundo():
    """La luz pintada: el cielo parejo (da la oclusión) y más claro desde arriba."""
    w = bpy.data.worlds.new('horno')
    w.use_nodes = True
    t = w.node_tree
    fondo = t.nodes['Background']
    co = t.nodes.new('ShaderNodeTexCoord')
    s = t.nodes.new('ShaderNodeSeparateXYZ')
    t.links.new(co.outputs['Generated'], s.inputs[0])
    r = t.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value = -1
    r.inputs['From Max'].default_value = 1
    r.inputs['To Min'].default_value = T.get('luz_abajo', 0.62)
    r.inputs['To Max'].default_value = T.get('luz_arriba', 1.12)
    t.links.new(s.outputs['Z'], r.inputs['Value'])
    t.links.new(r.outputs[0], fondo.inputs['Strength'])
    fondo.inputs['Color'].default_value = (1, 1, 1, 1)
    bpy.context.scene.world = w


# ── La baja ────────────────────────────────────────────────────────────────

def dominante(o):
    nombres = {g.index: g.name.split(':')[-1] for g in o.vertex_groups}
    return [nombres[max(v.groups, key=lambda g: g.weight).group] if v.groups else '' for v in o.data.vertices]


def copia(o, nombre):
    c = o.copy()
    c.data = o.data.copy()
    c.name = c.data.name = nombre
    bpy.context.scene.collection.objects.link(c)
    return c


def solo(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def sin_borde(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    r = [not v.is_boundary for v in bm.verts]
    bm.free()
    return r


def reducir(o, cuantos, zona=None, de_todo=False):
    """Colapsa hasta `cuantos` triángulos. Con `zona` (un booleano por
    vértice) sólo colapsa ahí, y `cuantos` es lo que le queda a la zona (o a
    la pieza entera, con `de_todo`)."""
    solo(o)
    for _ in range(3):
        total = tris(o)
        m = o.modifiers.new('reducir', 'DECIMATE')
        m.use_collapse_triangulate = True
        if zona is None:
            if total <= cuantos * 1.02:
                o.modifiers.remove(m)
                break
            m.ratio = cuantos / total
        else:
            z = zona(o)
            en_zona = sum(len(p.vertices) - 2 for p in o.data.polygons if all(z[i] for i in p.vertices))
            if de_todo:
                cuantos, de_todo = max(8, cuantos - (total - en_zona)), False
            if en_zona <= cuantos * 1.03:
                o.modifiers.remove(m)
                break
            g = o.vertex_groups.new(name='zona')
            g.add([i for i, x in enumerate(z) if x], 1.0, 'REPLACE')
            # Fuera del grupo el costo de colapsar es enorme: no se toca.
            m.vertex_group = 'zona'
            m.vertex_group_factor = 1000.0
            m.ratio = (total - en_zona + cuantos) / total
        bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
        bpy.ops.object.modifier_apply(modifier=m.name)
        if zona is not None:
            o.vertex_groups.remove(o.vertex_groups['zona'])


B = P['baja']


def cuerpo_bajo(alto):
    """El cuerpo sin lo que la ropa tapa del todo, reducido cuidando cara y manos."""
    o = copia(alto, f'{QUIEN}_cuerpo')
    if CRUDO is not None:
        o.data = CRUDO.copy()
    dom = dominante(o)
    tapado = B['tapado']
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    fuera = []
    for c in bm.faces:
        p = c.calc_center_median()
        hs = [dom[v.index] for v in c.verts]
        if any('Arm' in h or 'Hand' in h for h in hs):
            continue
        if any(z0 < p.z < z1 for z0, z1 in tapado):
            fuera.append(c)
    # Ni el cuero que el pelo tapa: lo que queda bien adentro del borde.
    if pieza('pelo'):
        med = json.loads(alto['medidas'])
        sobre, _ = sobre_el_borde(np.array([v.co for v in bm.verts]), med)
        ya = set(fuera)
        fuera += [c for c in bm.faces if c not in ya and all(sobre[v.index] > B.get('bajo_el_pelo', 0.018) for v in c.verts)
                  and all(dom[v.index] == 'Head' for v in c.verts)]
    bmesh.ops.delete(bm, geom=fuera, context='FACES')
    for v in [v for v in bm.verts if not v.link_faces]:
        bm.verts.remove(v)
    bm.to_mesh(o.data)
    bm.free()
    # Por zonas, cada una con su cuenta: la cabeza y las manos no pagan lo del resto.
    def cabeza(h):
        return h in ('Head', 'Neck')

    def mano(h):
        return 'Hand' in h
    for cual, cuantos in (('resto', lambda h: not cabeza(h) and not mano(h)), ('cabeza', cabeza), ('manos', mano)):
        reducir(o, B['cuerpo'][cual], lambda ob, f=cuantos: [f(h) for h in dominante(ob)])
    return o


def bajar():
    """Una copia reducida de cada pieza. Devuelve [(baja, alta)]."""
    pares = [(cuerpo_bajo(pieza('alto')), pieza('alto'))]
    for n in ('pelo', 'anteojos', 'ojos', 'short', 'musculosa', 'zapatillas'):
        alta = pieza(n)
        if alta is None:
            continue
        baja = copia(alta, f'{QUIEN}_{n}_baja')
        if B.get(n) and tris(baja) > B[n]:
            # Las zapatillas cuidan el borde de la media: reducido, queda en serrucho.
            if n == 'zapatillas':
                reducir(baja, B[n], sin_borde, de_todo=True)
            else:
                reducir(baja, B[n])
        pares.append((baja, alta))
    return pares


def islas(me):
    """A qué isla de UV pertenece cada cara."""
    uv = me.uv_layers['UVMap'].data
    padre = list(range(len(me.polygons)))

    def raiz(i):
        while padre[i] != i:
            padre[i] = padre[padre[i]]
            i = padre[i]
        return i
    vistas = {}
    for p in me.polygons:
        ls = list(p.loop_indices)
        for k, l in enumerate(ls):
            l2 = ls[(k + 1) % len(ls)]
            a = (me.loops[l].vertex_index, round(uv[l].uv.x, 5), round(uv[l].uv.y, 5))
            b = (me.loops[l2].vertex_index, round(uv[l2].uv.x, 5), round(uv[l2].uv.y, 5))
            clave = (min(a, b), max(a, b))
            if clave in vistas:
                padre[raiz(p.index)] = raiz(vistas[clave])
            else:
                vistas[clave] = p.index
    return [raiz(i) for i in range(len(me.polygons))]


def desplegar(pares):
    """Un atlas para todo: cada pieza se despliega sola y después se empaquetan
    juntas. La cara va de frente en una isla sola, y más grande."""
    med = json.loads(pieza('alto')['medidas'])
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    arriba, abajo, ancho = T['foto']['zona']
    for baja, _ in pares:
        solo(baja)
        while baja.data.uv_layers:
            baja.data.uv_layers.remove(baja.data.uv_layers[0])
        baja.data.uv_layers.new(name='UVMap')
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(B.get('angulo', 66)), island_margin=0.0, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        if baja.name.endswith('_cuerpo'):
            # La cara: proyección de frente, una isla.
            bm = bmesh.new()
            bm.from_mesh(baja.data)
            uv = bm.loops.layers.uv.verify()
            for c in bm.faces:
                p = c.calc_center_median()
                if (c.normal.y < -0.25 and abajo - 0.02 < p.z - ojo.z < arriba + 0.03 and abs(p.x) < ancho + 0.01
                        and p.y < ojo.y + 0.05):
                    for l in c.loops:
                        l[uv].uv = (l.vert.co.x + 5.0, l.vert.co.z)
            bm.to_mesh(baja.data)
            bm.free()
    # Todas juntas: el tamaño de cada isla según su área, y la cara y las manos, más.
    bajas = [b for b, _ in pares]
    bpy.ops.object.select_all(action='DESELECT')
    for b in bajas:
        b.select_set(True)
    bpy.context.view_layer.objects.active = bajas[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in bajas:
        escala = B['texel'].get(b.name.replace(f'{QUIEN}_', '').replace('_baja', ''), 1.0)
        uvs = b.data.uv_layers['UVMap'].data
        a = np.empty(len(uvs) * 2, dtype=np.float32)
        uvs.foreach_get('uv', a)
        a = a.reshape(-1, 2)
        if b.name.endswith('_cuerpo'):
            # Cada isla entera, a la escala de lo que más área tiene: partirla la deforma.
            dom = dominante(b)
            isla = islas(b.data)
            area = {}
            for p in b.data.polygons:
                hs = [dom[v] for v in p.vertices]
                if a[p.loop_start, 0] > 4.0:
                    clase = 'cara'
                elif sum('Hand' in h for h in hs) >= 2:
                    clase = 'manos'
                elif sum(h in ('Head', 'Neck') for h in hs) >= 2:
                    clase = 'cabeza'
                else:
                    clase = 'cuerpo'
                area.setdefault(isla[p.index], {}).setdefault(clase, 0.0)
                area[isla[p.index]][clase] += p.area
            for p in b.data.polygons:
                clases = area[isla[p.index]]
                k = B['texel'].get(max(clases, key=clases.get), 1.0)
                ls = list(p.loop_indices)
                a[ls] *= k
        else:
            a *= escala
        uvs.foreach_set('uv', a.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=B.get('margen', 0.004),
                            shape_method='CONCAVE', scale=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def hornear(pares):
    """Cada pieza baja recibe el color y la luz de su pieza alta; las demás
    altas siguen en escena y le dan sombra."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = B.get('muestras', 96)
    sc.cycles.use_denoising = False
    try:
        pref = bpy.context.preferences.addons['cycles'].preferences
        pref.compute_device_type = 'CUDA'
        pref.get_devices()
        for d in pref.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('[horno] sin placa:', e)
    img = bpy.data.images.new(f'{QUIEN}-textura', LADO, LADO, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    mat = bpy.data.materials.new(f'{QUIEN}_ps1')
    mat.use_nodes = True
    mat.use_backface_culling = False
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = img
    mat.node_tree.links.new(tex.outputs[0], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    mat.node_tree.nodes.active = tex
    for baja, _ in pares:
        baja.data.materials.clear()
        baja.data.materials.append(mat)
        baja.hide_render = True
    bk = sc.render.bake
    bk.use_selected_to_active = True
    bk.use_cage = False
    bk.margin = 0
    bk.use_clear = False
    bk.use_pass_direct = bk.use_pass_indirect = bk.use_pass_color = True
    bk.use_pass_diffuse = True
    bk.use_pass_glossy = bk.use_pass_transmission = False
    bk.use_pass_emit = True
    for baja, alta in pares:
        distancia = B['rayo'].get(baja.name.replace(f'{QUIEN}_', '').replace('_baja', ''), B['rayo']['resto'])
        bk.cage_extrusion = distancia
        bk.max_ray_distance = distancia * 2.5
        baja.hide_render = False
        # El pelo y los anteojos no le dan sombra a la piel: de tan cerca, la dejan negra.
        for n in ('pelo', 'anteojos'):
            if pieza(n):
                pieza(n).visible_shadow = not baja.name.endswith('_cuerpo')
        bpy.ops.object.select_all(action='DESELECT')
        alta.select_set(True)
        baja.select_set(True)
        bpy.context.view_layer.objects.active = baja
        bpy.ops.object.bake(type='COMBINED')
        baja.hide_render = True
        print(f'[horno] {baja.name}: {tris(baja)} triángulos')
    return img, mat


def rellenar(img):
    """Sin píxeles muertos: lo que no recibió color toma el del vecino horneado
    más cercano, hasta llenar el atlas."""
    a = np.empty(LADO * LADO * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(LADO, LADO, 4)
    hecho = a[..., 3] > 0.5
    color = a[..., :3] * hecho[..., None]
    faltan = int((~hecho).sum())
    for _ in range(LADO):
        if hecho.all():
            break
        suma = np.zeros_like(color)
        cuenta = np.zeros(hecho.shape, dtype=np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            suma += np.roll(color, (dy, dx), axis=(0, 1))
            cuenta += np.roll(hecho, (dy, dx), axis=(0, 1))
        nuevos = ~hecho & (cuenta > 0)
        color[nuevos] = suma[nuevos] / cuenta[nuevos][:, None]
        hecho |= nuevos
    a[..., :3] = color
    a[..., 3] = 1.0
    img.pixels.foreach_set(a.ravel())
    return faltan


def main():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(GENTE, f'{QUIEN}-vestido.blend'))
    med = json.loads(pieza('alto')['medidas'])
    global P, T, B, CRUDO
    P = gente.con_piso(P, min(v.co.z for v in pieza('alto').data.vertices))
    T, B = P['textura'], P['baja']
    # La malla del cuerpo antes de pintarla: de ahí sale la baja.
    CRUDO = pieza('alto').data.copy()
    pintar(med)
    mundo()
    if SOLO_ALTA:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(GENTE, f'{QUIEN}-pintado.blend'))
        return
    pares = bajar()
    desplegar(pares)
    img, mat = hornear(pares)
    faltan = rellenar(img)
    png = os.path.join(ORIGEN, f'{QUIEN}-textura.png')
    img.filepath_raw = png
    img.file_format = 'PNG'
    img.save()
    # El archivo de origen: sólo la baja y su esqueleto.
    bajas = [b for b, _ in pares]
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o not in bajas:
            bpy.data.objects.remove(o, do_unlink=True)
    for b in bajas:
        b.hide_render = False
        if b.name.endswith('_baja'):
            b.name = b.data.name = b.name[:-5]
        for a in list(b.data.attributes):
            if a.name in ('cara', 'vivo', 'empeine', 'media', 'rapado') or a.name.startswith('tatuaje'):
                b.data.attributes.remove(a)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.name = f'{QUIEN}_rig'
    total = sum(tris(b) for b in bajas)
    print(f'[horno] {QUIEN}: {total} triángulos, {faltan} píxeles sin hornear rellenados')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ORIGEN, f'{QUIEN}.blend'))
    # La ruta de la textura, relativa al archivo ya guardado en su lugar.
    img.filepath = f'//{QUIEN}-textura.png'
    bpy.ops.wm.save_mainfile()
    for sobra in (os.path.join(ORIGEN, f'{QUIEN}.blend1'),):
        if os.path.exists(sobra):
            os.remove(sobra)


main()
