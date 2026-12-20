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

Con `--orientar` no hornea: abre el `origen/personajes/<quien>.blend` que ya
hay y sólo da vuelta las caras de la ropa que miran para adentro.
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
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]
from mathutils.kdtree import KDTree  # pyright: ignore[reportMissingImports]

from bl_ext.user_default.mpfb.services.locationservice import LocationService  # pyright: ignore

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUIEN = ARGS[0]
SOLO_ALTA = '--alta' in ARGS
SOLO_ORIENTAR = '--orientar' in ARGS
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


def ruta_foto(nombre):
    """Una foto: en `blender/fotos/<quien>/` de este árbol o del repo de arriba
    (un worktree no las tiene: no se versionan), o una ruta desde la raíz."""
    carpeta = RAIZ
    for _ in range(6):
        for r in (os.path.join(carpeta, 'blender', 'fotos', QUIEN, nombre), os.path.join(carpeta, nombre)):
            if os.path.exists(r):
                return r
        carpeta = os.path.dirname(carpeta)
    raise SystemExit(f'[horno] falta la foto {nombre}')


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
    de la distancia entre pupilas y la inclinación con que se tomó. Una selfie
    trae además `distancia` (m, de la cámara a los ojos: lo de más atrás se ve
    más chico) y `giro` (grados que baja la línea de los ojos hacia su
    izquierda); `calce-cara.py` los mide."""
    f = T['foto']
    W, H = f['tamano']
    ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
    s = f['dip'] / abs(med['ojo_i'][0] - med['ojo_d'][0])
    inc = math.radians(f.get('inclinacion', 0.0))
    uc, vc = f['ojos']
    x, y, z = n.xyz()
    # Desde abajo, lo que está más atrás se ve más abajo. La pupila, 12 mm adelante del centro del ojo.
    dz, dy = n.mate('SUBTRACT', z, ojo.z), n.mate('SUBTRACT', y, ojo.y - 0.012)
    alto = n.mate('SUBTRACT', n.mate('MULTIPLY', dz, math.cos(inc)), n.mate('MULTIPLY', dy, math.sin(inc)))
    ancho = x
    if f.get('distancia'):
        prof = n.mate('ADD', n.mate('MULTIPLY', dy, math.cos(inc)), n.mate('MULTIPLY', dz, math.sin(inc)))
        k = n.mate('DIVIDE', f['distancia'], n.mate('ADD', prof, f['distancia']))
        alto, ancho = n.mate('MULTIPLY', alto, k), n.mate('MULTIPLY', x, k)
    g = math.radians(f.get('giro', 0.0))
    # En píxeles, con y hacia abajo: la línea de los ojos girada `giro`.
    pu = n.mate('ADD', n.mate('MULTIPLY', n.mate('ADD', n.mate('MULTIPLY', ancho, math.cos(g)),
                                                    n.mate('MULTIPLY', alto, math.sin(g))), s), uc)
    pv = n.mate('ADD', n.mate('MULTIPLY', n.mate('SUBTRACT', n.mate('MULTIPLY', ancho, math.sin(g)),
                                                    n.mate('MULTIPLY', alto, math.cos(g))), s), vc)
    u = n.mate('DIVIDE', pu, W)
    v = n.mate('SUBTRACT', 1.0, n.mate('DIVIDE', pv, H))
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


#: El surco entre los dedos: con los dedos juntos (el asa, el mouse), sin él la mano
#: era un bloque, una manopla. `costado` es cuánto oscurece el costado que mira al
#: dedo de al lado, `pliegue` cuánto cada pliegue de la palma y su ancho en metros, y
#: `tono` por qué se multiplica la piel. Sutil: que se lean los dedos, no dibujados.
SURCO = dict(costado=0.9, curva=1.2, pliegue=0.45, ancho=0.004, tono=(0.42, 0.28, 0.25))
DEDOS = ('Index', 'Middle', 'Ring', 'Pinky')


def surco_de_dedos(co, no, dom, hueso):
    """Cuánto surco lleva cada vértice, de 0 a 1; None si no hay dedos."""
    s = np.zeros(len(co))
    hay = False
    for lado in ('Left', 'Right'):
        for k, dedo in enumerate(DEDOS):
            vecino = DEDOS[k + 1] if k < 3 else DEDOS[2]
            for f in (1, 2, 3):
                nombre = f'{lado}Hand{dedo}{f}'
                idx = np.array([i for i, h in enumerate(dom) if h == nombre], int)
                if not len(idx):
                    continue
                hay = True
                # La punta no tiene hueso: la última falange sigue a la anterior.
                h0 = hueso(nombre)
                h1 = hueso(f'{lado}Hand{dedo}{f + 1}') if f < 3 else h0 + (h0 - hueso(f'{lado}Hand{dedo}2'))
                otro = hueso(f'{lado}Hand{vecino}{f}')
                eje = np.array(h1 - h0)
                largo = np.linalg.norm(eje)
                eje /= max(largo, 1e-6)
                al = np.array(otro - h0)
                al -= al.dot(eje) * eje
                al /= max(np.linalg.norm(al), 1e-6)
                # La palma: perpendicular al eje y al costado, hacia donde queda el pulgar. Con el
                # dedo vecino solo, el meñique (que mira al anular, al revés que los otros) y la
                # mano izquierda (espejada) la tenían en el dorso.
                palma = np.cross(eje, al)
                pulgar = np.array(hueso(f'{lado}HandThumb2') - h0)
                if palma.dot(pulgar) < 0:
                    palma = -palma
                nv = no[idx] - np.outer(no[idx] @ eje, eje)
                nv /= np.maximum(np.linalg.norm(nv, axis=1), 1e-6)[:, None]
                costado = np.abs(nv @ al) ** SURCO['curva'] * SURCO['costado']
                # El pliegue: al nacer la falange, del lado de la palma.
                t = (co[idx] - np.array(h0)) @ eje
                lado_palma = nv @ palma
                pliegue = np.clip(1 - np.abs(t) / SURCO['ancho'], 0, 1) * np.clip(lado_palma, 0, 1) * SURCO['pliegue']
                s[idx] = np.maximum(costado, pliegue)
    print(f'[surco] {int((s > 0.05).sum())} vértices con surco, el más hondo {s.max():.2f}')
    return s if hay else None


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
    # Con `tono`, de otra foto: la del cuerpo, cuando la de la cara es un retrato.
    cajas = f.get('brazos') or [f['mejilla']]
    if f.get('tono'):
        tono_foto = tono_de(f['tono']) * f['tono'].get('cuerpo', 1.0)
    else:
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
    # El surco de los dedos: oscuro sutil en los costados de cada dedo y en los pliegues.
    surco = surco_de_dedos(co, no, dom, hueso)
    if surco is not None:
        atributo(cuerpo, 'surco', surco)
        hondo = n.nodo('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
        hondo.inputs[0].default_value = 1.0
        n.une(color, hondo.inputs[6])
        hondo.inputs[7].default_value = (*SURCO['tono'], 1.0)
        color = n.mezcla(n.nodo('ShaderNodeAttribute', attribute_name='surco').outputs['Fac'], color, hondo.outputs[2])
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
    if 'brazos' in f or 'tono' in f:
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
    img = bpy.data.images.load(ruta_foto(f['archivo']), check_existing=True)
    W, H = img.size
    a = pixeles(img).copy()
    if f.get('gris'):
        a[..., :3] = colorear(a[..., :3], f['gris'], tono_de(f['tono']))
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
        vidrio = np.zeros(xx.shape, dtype=bool)
        for poli in m['lentes']:
            adentro = np.zeros(xx.shape, dtype=bool)
            lejos = np.full(xx.shape, 1e9, dtype=np.float32)
            for (ax, ay), (bx, by) in zip(poli, poli[1:] + poli[:1]):
                cruza = ((ay > yy) != (by > yy)) & (xx < ax + (bx - ax) * (yy - ay) / ((by - ay) or 1e-9))
                adentro ^= cruza
                t = np.clip(((xx - ax) * (bx - ax) + (yy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
                lejos = np.minimum(lejos, np.hypot(xx - ax - t * (bx - ax), yy - ay - t * (by - ay)))
            malo |= (lejos < m.get('grosor', 4.0)) | (adentro & (yy > m.get('reflejo', 1e9)))
            vidrio |= adentro
        if m.get('tinte'):
            (a0, b0, a1, b1), (c0, d0, c1, d1) = m['tinte']
            k = a[d0:d1, c0:c1, :3].reshape(-1, 3).mean(axis=0) / a[b0:b1, a0:a1, :3].reshape(-1, 3).mean(axis=0)
            c[vidrio] *= k.mean()  # parejo: por canal se iba al rojo
        for bx0, by0, bx1, by1 in m.get('cajas', []):
            malo |= (xx > bx0) & (xx < bx1) & (yy > by0) & (yy < by1)
        a[y0:y1, x0:x1, :3] = tapar(c, malo, crecer=0, alisar=m.get('alisar', 40))
    limpia = bpy.data.images.new(f'{QUIEN}-cara', W, H, alpha=False)
    limpia.pixels.foreach_set(np.ascontiguousarray(a[::-1]).ravel())
    limpia.filepath_raw = os.path.join(GENTE, f'{QUIEN}-cara.png')
    limpia.file_format = 'PNG'
    limpia.save()
    return limpia


def tono_de(t):
    """El tono de la piel en una foto a color: la mediana de lo que es piel en
    las cajas, con el blanco de esa foto llevado a neutro (`blanco`: la caja de
    algo blanco o gris). Cada foto tiene su luz; así los cuatro quedan parejos."""
    px = pixeles(bpy.data.images.load(ruta_foto(t['archivo']), check_existing=True))
    muestras = []
    for x0, y0, x1, y1 in t['cajas']:
        c = px[y0:y1, x0:x1, :3].reshape(-1, 3)
        piel = c[(c[:, 0] > c[:, 1] * 1.05) & (c[:, 1] > c[:, 2] * 0.98) & (c[:, 0] > 0.3)]
        muestras.append(piel if len(piel) > 8 else c)
    tono = lineal(np.median(np.vstack(muestras), axis=0))
    if t.get('blanco'):
        x0, y0, x1, y1 = t['blanco']
        b = lineal(np.median(px[y0:y1, x0:x1, :3].reshape(-1, 3), axis=0))
        # `blanco_cuanto`: si lo «blanco» de la foto no lo es del todo (una remera crema), a medias.
        print(f'[horno] tono de la piel, sin llevar a neutro: {np.round(tono, 3)}')
        tono = tono * (b.mean() / b) ** t.get('blanco_cuanto', 1.0)
    # Un solo tono sobre un retrato en gris queda más subido que la piel de verdad: `saturacion` lo baja.
    tono = tono.mean() + (tono - tono.mean()) * t.get('saturacion', 1.0)
    print(f'[horno] tono de la piel: {np.round(tono, 3)}')
    return tono


def colorear(a, g, tono):
    """Un retrato en blanco y negro, a color: cada píxel toma el tono de la
    piel (de la foto del cuerpo) con la luz del retrato, medida contra las
    mejillas (`mejilla`). Lo oscuro tira a rojo, como la piel en sombra; los
    labios se tiñen y el blanco de los ojos queda blanco."""
    H, W = a.shape[:2]
    luz = lineal(a.mean(axis=2))
    ref = float(np.mean([luz[y0:y1, x0:x1].mean() for x0, y0, x1, y1 in g['mejilla']]))
    tono = tono * g.get('brillo', 1.0)
    k = (luz / ref)[..., None]
    # Un retrato de estudio trae las sombras duras: `sombras` < 1 las levanta.
    k = np.where(k < 1, k ** g.get('sombras', 1.0), k)
    c = tono[None, None, :] * k
    # En sombra, más rojo; en lo más claro, sin quemar.
    c[..., 1:] *= np.clip(k, 0.05, 1.0) ** g.get('sombra_roja', 0.18)
    c = np.where(c > 0.6, 0.6 + (c - 0.6) / (1 + (c - 0.6) * 2.5), c)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    def mancha(cx, cy, rx, ry):
        d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
        return np.clip(1.6 - d * 1.6, 0, 1)[..., None]
    if g.get('boca'):
        m = mancha(*g['boca']) * g.get('labios_cuanto', 0.45)
        c = c * (1 - m) + c * np.array(g.get('labios', (1.0, 0.62, 0.66)))[None, None, :] * m
    for ojo in g.get('ojos', []):
        m = mancha(*ojo) * np.clip((k - 0.75) / 0.35, 0, 1)
        gris_ = np.repeat(luz[..., None] * 0.92, 3, axis=2)
        c = c * (1 - m) + gris_ * m
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def mat_ojos(o):
    n = Nodos(f'{QUIEN}_alta_ojos')
    datos = LocationService.get_user_data()
    n.color(n.imagen(os.path.join(datos, 'eyes', 'materials', T.get('ojos', 'brown') + '_eye.png'), borde='REPEAT').outputs[0])
    poner(o, n)


def mat_pelo(o, med=None):
    """Mechones: un ruido estirado a lo largo, entre dos tonos. Con `pelo_foto`,
    el frente toma lo claro y lo oscuro de la foto de la cara: los mechones de
    verdad, en los mismos dos tonos."""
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
    # Cerca de la coronilla las vetas, que salen de ella, se juntan en una estrella: ahí se
    # funden con un ruido sin dirección.
    sin_dir = n.nodo('ShaderNodeTexNoise')
    sin_dir.inputs['Scale'].default_value = 60.0
    sin_dir.inputs['Detail'].default_value = 2.0
    tc = n.nodo('ShaderNodeTexCoord')
    n.une(tc.outputs['Object'], sin_dir.inputs['Vector'])
    # Con poco contraste: con el de las vetas salía una roseta oscura.
    g = n.mate('ADD', n.mate('MULTIPLY', sin_dir.outputs[0], 0.6), 0.25, use_clamp=True)
    cerca = n.mate('SUBTRACT', 1.0, n.mate('DIVIDE', n.mate('SUBTRACT', largo, 0.025), 0.035, use_clamp=True), use_clamp=True)
    f = n.mezcla(cerca, f, g)
    pf = T.get('pelo_foto')
    if pf and med and bpy.data.images.get(f'{QUIEN}-cara'):
        ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
        foto = n.nodo('ShaderNodeTexImage', extension='CLIP', interpolation='Cubic')
        foto.image = bpy.data.images[f'{QUIEN}-cara']
        n.une(en_la_foto(n, med), foto.inputs[0])
        gris = n.nodo('ShaderNodeRGBToBW')
        n.une(foto.outputs[0], gris.inputs[0])
        a, b = pf['luz']
        de_foto = n.mate('DIVIDE', n.mate('SUBTRACT', gris.outputs[0], a), b - a, use_clamp=True)
        # Sólo lo que mira adelante, de la frente para arriba, y sin los costados.
        co = np.array([v.co for v in o.data.vertices])
        no = np.array([v.normal for v in o.data.vertices])
        dz = co[:, 2] - ojo.z
        peso = (np.clip((-no[:, 1] - 0.2) / 0.4, 0, 1) * np.clip((pf['alto'] - dz) / 0.02, 0, 1)
                * np.clip((pf['ancho'] - np.abs(co[:, 0])) / 0.015, 0, 1)) * pf.get('cuanto', 1.0)
        atributo(o, 'pelo_foto', peso)
        p = n.nodo('ShaderNodeAttribute', attribute_name='pelo_foto').outputs['Fac']
        # Lo claro de la foto no es pelo (la pared, la frente): ahí quedan las vetas.
        claro = pf.get('claro', (0.12, 0.25))
        es_pelo = n.mate('DIVIDE', n.mate('SUBTRACT', claro[1], gris.outputs[0]), claro[1] - claro[0], use_clamp=True)
        f = n.mezcla(n.mate('MULTIPLY', p, es_pelo), f, de_foto)
    color = n.mezcla(f, rgb(T['pelo'][0]), rgb(T['pelo'][1]))
    # La raya: una línea del color del cuero, de la frente hacia la coronilla, a `x` del medio.
    # En nodos y no en los vértices: entre columna y columna del pelo hay más de un centímetro.
    raya = P['pelo'].get('raya')
    if raya and med:
        ojo = (Vector(med['ojo_i']) + Vector(med['ojo_d'])) / 2
        frente = float(min(v.co.y for v in o.data.vertices))
        linea = n.mate('SUBTRACT', 1.0, n.mate('DIVIDE', n.mate('ABSOLUTE', n.mate('SUBTRACT', x, ojo.x + raya['x'])), raya['ancho']),
                       use_clamp=True)
        hasta = n.mate('DIVIDE', n.mate('SUBTRACT', frente + raya['largo'], y), 0.02, use_clamp=True)
        # Sólo lo que mira arriba: sobre el flequillo, que cuelga, la línea bajaba hasta la frente.
        tc = n.nodo('ShaderNodeTexCoord')
        nz = n.nodo('ShaderNodeSeparateXYZ')
        n.une(tc.outputs['Normal'], nz.inputs[0])
        arriba = n.mate('MULTIPLY', n.mate('DIVIDE', n.mate('SUBTRACT', z, ojo.z + 0.05), 0.02, use_clamp=True),
                        n.mate('DIVIDE', n.mate('SUBTRACT', nz.outputs[2], 0.35), 0.2, use_clamp=True))
        peso = n.mate('MULTIPLY', n.mate('MULTIPLY', linea, hasta), n.mate('MULTIPLY', arriba, raya.get('cuanto', 1.0)))
        color = n.mezcla(peso, color, rgb(raya['color']))
    n.color(color)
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


def mat_remera(o, cual):
    """Lisa, con la trama de la tela, el cuello y los ruedos cosidos, y el
    estampado propio si lleva. La camisa suma el puño doblado, más claro."""
    c, m = T[cual], P[cual]
    n = Nodos(f'{QUIEN}_alta_{cual}')
    x, y, z = n.xyz()
    ruido = n.nodo('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = c.get('grano', 45.0)
    ruido.inputs['Detail'].default_value = 3.0
    b = np.array(rgb(c['base'])[:3])
    g = c.get('grano_cuanto', 0.10)
    base = n.mezcla(ruido.outputs[0], tuple(b * (1 - g)) + (1.0,), tuple(np.minimum(b * (1 + g), 1.0)) + (1.0,))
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
    # Cada borde, por su distancia: el cuello, las mangas y el ruedo.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bordes = {'cuello': [], 'manga': [], 'ruedo': []}
    # Sólo los bordes de verdad: un agujerito suelto de la malla no es un ruedo.
    grupo = {}
    for v in bm.verts:
        if v.is_boundary and v not in grupo:
            cola, isla = [v], [v]
            grupo[v] = isla
            while cola:
                for e in cola.pop().link_edges:
                    w = e.verts[0] if e.verts[0] not in grupo else e.verts[1]
                    if e.is_boundary and w not in grupo:
                        grupo[w] = isla
                        isla.append(w)
                        cola.append(w)
    for v in bm.verts:
        if v.is_boundary and len(grupo[v]) >= 16:
            p = v.co
            cual_ = ('ruedo' if p.z < m['ruedo'] + 0.02 else
                     'cuello' if abs(p.x) < m['escote_ancho'] + 0.06 and p.z > m['pecho'] else 'manga')
            bordes[cual_].append(p.copy())
    bm.free()
    oscuro = tuple(b * c.get('costura_cuanto', 0.72)) + (1.0,)
    for nombre, pts in bordes.items():
        if not pts:
            continue
        kd = KDTree(len(pts))
        for i, p in enumerate(pts):
            kd.insert(p, i)
        kd.balance()
        atributo(o, f'borde_{nombre}', [kd.find(v.co)[2] for v in o.data.vertices])
        d = n.nodo('ShaderNodeAttribute', attribute_name=f'borde_{nombre}').outputs['Fac']
        if nombre == 'cuello' and c.get('cuello'):
            base = n.mezcla(n.mate('LESS_THAN', d, c.get('cuello_ancho', 0.018)), base, rgb(c['cuello']))
            base = n.mezcla(n.entre(d, c.get('cuello_ancho', 0.018), c.get('cuello_ancho', 0.018) + 0.005), base, oscuro)
        elif nombre == 'manga' and c.get('puno'):
            base = n.mezcla(n.mate('LESS_THAN', d, m['puno'][0]), base, rgb(c['puno']))
            base = n.mezcla(n.entre(d, m['puno'][0], m['puno'][0] + 0.006), base, oscuro)
        elif nombre != 'cuello':
            base = n.mezcla(n.entre(d, c.get('dobladillo', 0.016), c.get('dobladillo', 0.016) + 0.005), base, oscuro)
    n.color(base)
    poner(o, n)


def mat_jean(o):
    """El jean gastado: dos tonos en manchas largas, el ruedo doblado más claro
    y las costuras de los costados."""
    c, s = T['jean'], P['jean']
    n = Nodos(f'{QUIEN}_alta_jean')
    x, y, z = n.xyz()
    v = n.nodo('ShaderNodeCombineXYZ')
    n.une(n.mate('MULTIPLY', x, 26.0), v.inputs[0])
    n.une(n.mate('MULTIPLY', y, 26.0), v.inputs[1])
    n.une(n.mate('MULTIPLY', z, 5.0), v.inputs[2])
    ruido = n.nodo('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = 1.0
    ruido.inputs['Detail'].default_value = 4.0
    n.une(v.outputs[0], ruido.inputs['Vector'])
    f = n.mate('MULTIPLY', n.mate('SUBTRACT', ruido.outputs[0], 0.3), 2.2, use_clamp=True)
    base = n.mezcla(f, rgb(c['oscuro']), rgb(c['claro']))
    co = np.array([p.co for p in o.data.vertices])
    if c.get('gastado'):
        # Gastado al frente del muslo y la rodilla, oscuro a los costados y en
        # la corva: un jean de un solo tono, bajo una luz de color, queda plano.
        nor = np.array([p.normal for p in o.data.vertices])
        atributo(o, 'frente', np.clip(-nor[:, 1], 0.0, 1.0) * (co[:, 2] < s['cintura'] - 0.06))
        fr = n.nodo('ShaderNodeAttribute', attribute_name='frente').outputs['Fac']
        base = n.mezcla(n.mate('MULTIPLY', n.mate('SUBTRACT', fr, 0.45), 1.6, use_clamp=True), base, rgb(c['gastado']))
        base = n.mezcla(n.mate('MULTIPLY', n.mate('SUBTRACT', 0.4, fr), 2.0, use_clamp=True), base, rgb(c['pliegue']))
    # La costura de afuera de cada pierna: una raya fina, a lo largo.
    eje = np.where(co[:, 0] > 0, co[(co[:, 0] > 0) & (co[:, 2] < 0.5), 0].mean(), co[(co[:, 0] < 0) & (co[:, 2] < 0.5), 0].mean())
    ang = np.arctan2(co[:, 1] - co[co[:, 2] < 0.5, 1].mean(), np.abs(co[:, 0]) - np.abs(eje))
    atributo(o, 'costado', np.abs(ang))
    lat = n.nodo('ShaderNodeAttribute', attribute_name='costado').outputs['Fac']
    base = n.mezcla(n.mate('MULTIPLY', n.mate('LESS_THAN', lat, 0.07), n.mate('LESS_THAN', z, s['cintura'] - 0.12)),
                    base, rgb(c['costura']))
    # El ruedo doblado.
    if c.get('ruedo'):
        alto = c.get('ruedo_alto', 0.05)
        base = n.mezcla(n.mate('LESS_THAN', z, s['ruedo'] + alto), base, rgb(c['ruedo']))
        base = n.mezcla(n.entre(z, s['ruedo'] + alto, s['ruedo'] + alto + 0.006), base, rgb(c['costura']))
    n.color(base)
    poner(o, n)


def mat_short(o):
    """El short: el negro de un solo tono, sentado y de costado, se leía como un bloque.
    Más claro donde mira adelante (arriba del muslo, sentado), más oscuro atrás y en
    la corva, con la costura de afuera de cada pierna y el ruedo marcado."""
    c, s = T['short'], P['short']
    n = Nodos(f'{QUIEN}_alta_short')
    _, _, z = n.xyz()
    co = np.array([p.co for p in o.data.vertices])
    nor = np.array([p.normal for p in o.data.vertices])
    atributo(o, 'frente', np.clip(-nor[:, 1] * 0.5 + 0.5, 0.0, 1.0))
    fr = n.nodo('ShaderNodeAttribute', attribute_name='frente').outputs['Fac']
    base = n.mezcla(n.mate('MULTIPLY', n.mate('SUBTRACT', fr, 0.55), 2.2, use_clamp=True), rgb(c['base']), rgb(c['luz']))
    base = n.mezcla(n.mate('MULTIPLY', n.mate('SUBTRACT', 0.35, fr), 2.8, use_clamp=True), base, rgb(c['pliegue']))
    # La costura de afuera de cada pierna, como en el jean.
    piernas = co[:, 2] < s['cintura'] - 0.15
    eje = np.where(co[:, 0] > 0, co[piernas & (co[:, 0] > 0), 0].mean(), co[piernas & (co[:, 0] < 0), 0].mean())
    ang = np.arctan2(co[:, 1] - co[piernas, 1].mean(), np.abs(co[:, 0]) - np.abs(eje))
    atributo(o, 'costado', np.abs(ang))
    lat = n.nodo('ShaderNodeAttribute', attribute_name='costado').outputs['Fac']
    base = n.mezcla(n.mate('MULTIPLY', n.mate('LESS_THAN', lat, 0.09), n.mate('LESS_THAN', z, s['cintura'] - 0.10)),
                    base, rgb(c['costura']))
    # El ruedo: el dobladillo y su costura.
    alto = c.get('ruedo_alto', 0.025)
    piso = float(co[:, 2].min())
    base = n.mezcla(n.entre(z, piso + alto, piso + alto + 0.005), base, rgb(c['costura']))
    n.color(base)
    poner(o, n)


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
    mat_pelo(pieza('pelo'), med)
    if pieza('anteojos'):
        mat_liso(pieza('anteojos'), 'anteojos', P['anteojos']['color'])
    if pieza('short'):
        if isinstance(T['short'], dict):
            mat_short(pieza('short'))
        else:
            mat_liso(pieza('short'), 'short', T['short'])
    if pieza('musculosa'):
        mat_musculosa(pieza('musculosa'))
    for cual in ('remera', 'camisa'):
        if pieza(cual):
            mat_remera(pieza(cual), cual)
    if pieza('jean'):
        mat_jean(pieza('jean'))
    if pieza('ojotas'):
        mat_liso(pieza('ojotas'), 'ojotas', T['ojotas'])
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

#: La ropa que se pega al cuerpo: lo que tapa de cerca no se dibuja.
PEGADA = ('remera', 'camisa', 'musculosa', 'short', 'jean')


def bajo_la_ropa(o, encima=PEGADA, atras=0.03):
    """
    Los vértices del cuerpo que la ropa tapa de cerca: un rayo hacia afuera la
    encuentra a menos de 3 cm (en la espalda, `atras`), a más de 1,5 de sus bordes. Con el brazo arriba la piel
    del hombro y del muslo atravesaba la manga y el short; sin esa piel no hay
    qué asome. Cerca del borde (puños, ruedo) queda, o se vería el hueco.
    """
    dg = bpy.context.evaluated_depsgraph_get()
    arboles, bordes = [], []
    for n in encima:
        p = pieza(n)
        if p is None:
            continue
        me = p.evaluated_get(dg).to_mesh()
        mw = p.matrix_world
        vs = [mw @ v.co for v in me.vertices]
        arboles.append(BVHTree.FromPolygons(vs, [tuple(c.vertices) for c in me.polygons]))
        caras = {}
        for c in me.polygons:
            for k in c.edge_keys:
                caras[k] = caras.get(k, 0) + 1
        bordes += [vs[i] for k, c in caras.items() if c == 1 for i in k]
        p.evaluated_get(dg).to_mesh_clear()
    if not arboles:
        return set()
    kd = KDTree(max(len(bordes), 1))
    for i, v in enumerate(bordes):
        kd.insert(v, i)
    kd.balance()
    mw, m3 = o.matrix_world, o.matrix_world.to_3x3()
    tapados = set()
    for v in o.data.vertices:
        p, n = mw @ v.co, (m3 @ v.normal).normalized()
        for a in arboles:
            hit = a.ray_cast(p - n * 0.002, n, atras if n.y > 0.0 else 0.03)
            if hit[0] is not None and (not bordes or kd.find(hit[0])[2] > 0.015):
                tapados.add(v.index)
                break
    return tapados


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
    ropa = bajo_la_ropa(o)
    fuera = []
    for c in bm.faces:
        p = c.calc_center_median()
        hs = [dom[v.index] for v in c.verts]
        if any('Hand' in h or h in ('Head', 'Neck') for h in hs):
            continue
        if all(v.index in ropa for v in c.verts):
            fuera.append(c)
            continue
        if any('Arm' in h for h in hs):
            continue
        if any(z0 < p.z < z1 for z0, z1 in tapado):
            fuera.append(c)
    print(f'[cuerpo] {len(ropa)} vértices bajo la ropa; salen {len(fuera)} caras')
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


#: Hasta dónde busca la camisa sobre la cola del jean: la espalda cuelga a más de 3 cm, y
#: sentado la cola la atravesaba. Adelante no: la camisa se abre y quedaría un hueco.
ALCANCE_SOBRE_EL_JEAN = 0.06


def sin_lo_tapado(o, encima, atras=0.03):
    """Saca de una prenda lo que otra tapa de cerca: el pantalón bajo la camisa.
    Sentado, la cintura del jean atravesaba la espalda de la camisa de Nilo."""
    tapados = bajo_la_ropa(o, encima, atras)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    fuera = [c for c in bm.faces if all(v.index in tapados for v in c.verts)]
    bmesh.ops.delete(bm, geom=fuera, context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    print(f'[{o.name}] salen {len(fuera)} caras tapadas')


def orientar(o, piel):
    """
    Da vuelta las caras de una prenda que miran hacia el cuerpo. El sitio no
    dibuja la cara de atrás: una camisa con la espalda al revés se veía rota.
    Vota por paño —lo que queda entre dobleces, con el mismo sentido— porque
    cara por cara el borde de un ruedo cae para cualquier lado; el doblez de
    un cuello queda así con las dos caras a la vista. `piel` es la piel entera.
    """
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    mw, m3 = o.matrix_world, o.matrix_world.to_3x3()
    voto = {}
    for c in bm.faces:
        p = mw @ c.calc_center_median()
        cerca = piel.find_nearest(p)
        d = p - cerca[0] if cerca[0] is not None else Vector()
        voto[c] = (m3 @ c.normal).dot(d.normalized()) * c.calc_area() if d.length > 1e-4 else 0.0
    visto, vuelta = set(), []
    for semilla in bm.faces:
        if semilla in visto:
            continue
        pano, cola = [], [semilla]
        visto.add(semilla)
        while cola:
            c = cola.pop()
            pano.append(c)
            for e in c.edges:
                # Sigue por la arista si del otro lado el sentido es el mismo y no hay doblez.
                if not e.is_contiguous or e.calc_face_angle(0.0) > math.radians(120):
                    continue
                for v in e.link_faces:
                    if v not in visto:
                        visto.add(v)
                        cola.append(v)
        if sum(voto[c] for c in pano) < 0:
            vuelta += pano
    bmesh.ops.reverse_faces(bm, faces=vuelta)
    bm.to_mesh(o.data)
    bm.free()
    print(f'[{o.name}] {len(vuelta)} caras miraban para adentro')
    return len(vuelta)


def bajar():
    """Una copia reducida de cada pieza. Devuelve [(baja, alta)]."""
    piel = BVHTree.FromObject(pieza('alto'), bpy.context.evaluated_depsgraph_get())
    pares = [(cuerpo_bajo(pieza('alto')), pieza('alto'))]
    for n in ('pelo', 'anteojos', 'ojos', 'short', 'jean', 'musculosa', 'remera', 'camisa', 'zapatillas', 'ojotas'):
        alta = pieza(n)
        if alta is None:
            continue
        baja = copia(alta, f'{QUIEN}_{n}_baja')
        if n in ('short', 'jean'):
            sin_lo_tapado(baja, ('remera', 'camisa', 'musculosa'), ALCANCE_SOBRE_EL_JEAN if n == 'jean' else 0.03)
        if B.get(n) and tris(baja) > B[n]:
            # Las zapatillas cuidan el borde de la media: reducido, queda en serrucho.
            if n == 'zapatillas':
                reducir(baja, B[n], sin_borde, de_todo=True)
            else:
                reducir(baja, B[n])
        if n in PEGADA:
            orientar(baja, piel)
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


def solo_orientar():
    """Las prendas del archivo de origen, contra la piel entera del vestido en alta."""
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ORIGEN, f'{QUIEN}.blend'))
    clases = ('objects', 'meshes', 'armatures', 'materials', 'images', 'node_groups', 'actions', 'collections')
    habia = {c: set(getattr(bpy.data, c).keys()) for c in clases}
    with bpy.data.libraries.load(os.path.join(GENTE, f'{QUIEN}-vestido.blend')) as (de, a):
        a.objects = [n for n in de.objects if n == f'{QUIEN}_alto']
    alto = a.objects[0]
    bpy.context.scene.collection.objects.link(alto)
    bpy.context.view_layer.update()
    piel = BVHTree.FromObject(alto, bpy.context.evaluated_depsgraph_get())
    for n in PEGADA:
        if pieza(n):
            orientar(pieza(n), piel)
    # Lo que vino con la piel se va: el archivo de origen queda como estaba.
    for c in clases:
        for dato in [d for d in getattr(bpy.data, c) if d.name not in habia[c]]:
            getattr(bpy.data, c).remove(dato)
    bpy.ops.wm.save_mainfile()
    sobra = os.path.join(ORIGEN, f'{QUIEN}.blend1')
    if os.path.exists(sobra):
        os.remove(sobra)


def main():
    if SOLO_ORIENTAR:
        return solo_orientar()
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
            if a.name in ('cara', 'vivo', 'empeine', 'media', 'rapado', 'costado') or a.name.startswith(('tatuaje', 'borde_')):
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
