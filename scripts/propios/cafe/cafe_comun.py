"""
Lo que comparten las piezas del café: la paleta y tres formas que `taller` no
trae hechas —un torno con más de un color, un caño de sección cualquiera y un
perfil extruido—. Las tres terminan en `taller.malla` o `taller.revolucion`.

Todo se crea en la colección activa, en metros y con el frente hacia -Y, que es
hacia donde miran los `.glb` que estas piezas reemplazan.
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

_SCRIPTS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

import taller as T  # noqa: E402

# ---------------------------------------------------------------------------
# La paleta. Acá no hay metal: horneado, un metal sale negro, así que el acero
# y el cromo son un gris con su rugosidad (ver AGENTS.md).

COLORES = {
    # nombre: (color, rugosidad)
    'esmalte': ((0.78, 0.70, 0.55), 0.35),      # el crema de las dos máquinas, primo del de la heladera
    'acero': ((0.40, 0.41, 0.42), 0.40),        # inoxidable cepillado
    'cromo': ((0.62, 0.63, 0.64), 0.18),        # lo pulido: grupos, lanzas, aros
    'grafito': ((0.075, 0.08, 0.085), 0.42),    # frentes oscuros, rejillas
    'negro': ((0.022, 0.022, 0.025), 0.45),     # baquelita, goma
    'nogal': ((0.17, 0.09, 0.045), 0.48),       # mangos
    'laton': ((0.58, 0.42, 0.17), 0.30),        # aros de los manómetros
    'esfera': ((0.88, 0.86, 0.80), 0.50),       # el fondo de un reloj o de un manómetro
    'loza': ((0.85, 0.83, 0.78), 0.28),         # la taza por dentro, el plato
    'verde': ((0.045, 0.20, 0.135), 0.30),      # el esmalte de la taza y del termo
    'cafe': ((0.20, 0.105, 0.045), 0.35),       # café en la taza o en la jarra
    'crema': ((0.46, 0.27, 0.11), 0.45),        # la superficie de un café con leche
    'espuma': ((0.86, 0.77, 0.61), 0.60),       # el dibujo de leche
    'vidrio': ((0.56, 0.63, 0.64), 0.08),       # la jarra: el horneado no sabe de transparencias
    'cuero': ((0.19, 0.09, 0.045), 0.62),
    'cuero_osc': ((0.09, 0.042, 0.022), 0.60),
    'alpaca': ((0.47, 0.47, 0.44), 0.28),       # la virola y la bombilla
    'alpaca_osc': ((0.17, 0.165, 0.15), 0.40),  # lo cincelado de la virola, ennegrecido
    'negro_mate': ((0.034, 0.035, 0.038), 0.70),  # el termo: acero pintado negro mate
    'cuero_negro': ((0.030, 0.027, 0.026), 0.60),  # el mate de Fabri
    'yerba': ((0.16, 0.19, 0.06), 0.95),
    'rojo': ((0.62, 0.07, 0.04), 0.35),
    'chapa': ((0.40, 0.41, 0.42), 0.40),        # el calientatazas: inoxidable perforado
    'roble_oscuro': ((0.105, 0.055, 0.03), 0.45),  # la caja del reloj: roble teñido, casi negro
    'terciopelo': ((0.20, 0.045, 0.035), 0.90),  # el fondo de la caja del péndulo
}


#: Los colores que piden textura, y cuál: las de `texturas.py`.
CON_TEXTURA = {'acero': 'acero_cepillado', 'chapa': 'chapa_perforada', 'esmalte': 'metal', 'cuero_negro': 'cuero',
               'roble_oscuro': 'madera'}
#: La media de cada textura, para que el tinte dé el color de la pieza; la omisión, 0,84.
MEDIA = {'cuero': 0.74}


def mat(clave):
    color, rug = COLORES[clave]
    tile = CON_TEXTURA.get(clave)
    if tile in T.IMAGENES:
        # La textura es clarita: el tinte la lleva al color de la pieza.
        return T.sup(f'cafe_{clave}', tile, tuple(min(1.0, c / MEDIA.get(tile, 0.84)) for c in color), rug)
    return T.mat(f'cafe_{clave}', color, rug)


def col():
    return bpy.context.collection


def con_brillos():
    """`taller.brillar` pide la paleta de brillos; `armar-cuarto.py` ya la arma."""
    if 'brilla' not in bpy.data.materials:
        T.preparar_brillos()


# ---------------------------------------------------------------------------
# Curvas


def curva(puntos, pasos=4, cerrada=False):
    """Una curva suave que pasa por `puntos` (Catmull-Rom), con `pasos` tramos entre cada par."""
    p = [Vector(q) for q in puntos]
    n = len(p)
    salida = []
    tramos = n if cerrada else n - 1
    for i in range(tramos):
        a = p[(i - 1) % n] if (cerrada or i > 0) else p[0] * 2 - p[1]
        b, c = p[i], p[(i + 1) % n]
        d = p[(i + 2) % n] if (cerrada or i + 2 < n) else p[-1] * 2 - p[-2]
        for k in range(pasos):
            t = k / pasos
            salida.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not cerrada:
        salida.append(p[-1].copy())
    return salida


def redondo(contorno, radio, pasos=3):
    """Un polígono 2D con las esquinas redondeadas. `radio` es uno para todas o uno por esquina (0: viva)."""
    n = len(contorno)
    radios = radio if isinstance(radio, (list, tuple)) else [radio] * n
    salida = []
    for i in range(n):
        p = Vector(contorno[i])
        u, v = Vector(contorno[i - 1]) - p, Vector(contorno[(i + 1) % n]) - p
        r = radios[i]
        if r <= 0:
            salida.append(tuple(p))
            continue
        lu, lv = u.length, v.length
        u, v = u / lu, v / lv
        medio = math.acos(max(-1.0, min(1.0, u.dot(v)))) / 2
        d = min(r / math.tan(medio), lu * 0.49, lv * 0.49)
        r = d * math.tan(medio)
        centro = p + (u + v).normalized() * (r / math.sin(medio))
        a, b = p + u * d - centro, p + v * d - centro
        giro = math.atan2(a.x * b.y - a.y * b.x, a.dot(b))
        for k in range(pasos + 1):
            t = giro * k / pasos
            salida.append((centro.x + a.x * math.cos(t) - a.y * math.sin(t), centro.y + a.x * math.sin(t) + a.y * math.cos(t)))
    return salida


def circulo(radio, lados, ancho=1.0, fase=0.0):
    """La sección de un caño: un polígono de `lados`, achatado `ancho` veces en su primer eje."""
    return [(radio * ancho * math.cos(fase + 2 * math.pi * k / lados), radio * math.sin(fase + 2 * math.pi * k / lados)) for k in range(lados)]


# ---------------------------------------------------------------------------
# Formas


def torno(nombre, perfil, materiales, lados=16, vivos=None, lugar=(0, 0, 0), rot=(0, 0, 0), **props):
    """
    `taller.revolucion` con más de un color. Cada punto del perfil es (radio, z)
    o (radio, z, m): desde ese punto en adelante las caras llevan el material
    `m` de la lista. Así la taza trae el café adentro y el termo su tapa, en
    una sola malla cerrada.

    `vivos` son los puntos del perfil que quedan como arista viva; el resto se
    alisa aunque doble mucho, que es lo que pide un labio hecho con dos tramos.
    Sin `vivos` decide el ángulo, como en `taller`.
    """
    materiales = materiales if isinstance(materiales, (list, tuple)) else [materiales]
    o = T.revolucion(nombre, [(p[0], p[1]) for p in perfil], list(materiales), col=col(), lados=lados, lugar=lugar, rot=rot, **props)
    actual, por_tramo = 0, []
    for a, b in zip(perfil, perfil[1:]):
        if len(a) > 2:
            actual = a[2]
        if a[0] <= 1e-6 and b[0] <= 1e-6:
            continue
        por_tramo.append(actual)
    for i, p in enumerate(o.data.polygons):
        p.material_index = por_tramo[min(i // lados, len(por_tramo) - 1)]
    if vivos is not None:
        anillo, k = {}, 0
        for i, p in enumerate(perfil):
            n = 1 if p[0] <= 1e-6 else lados
            if n > 1:
                anillo.update((v, i) for v in range(k, k + n))
            k += n
        aristas(o, lambda a, b: anillo.get(a, -1) == anillo.get(b, -2) and anillo[a] in vivos)
    return o


def aristas(o, viva):
    """Decide a mano qué aristas quedan vivas: `viva(a, b)` con los dos vértices de cada una."""
    me = o.data
    capa = me.attributes.get('sharp_edge') or me.attributes.new('sharp_edge', 'BOOLEAN', 'EDGE')
    capa.data.foreach_set('value', [bool(viva(*e.vertices)) for e in me.edges])
    for p in me.polygons:
        p.use_smooth = True
    return o


def barrido(nombre, camino, seccion, material, escalas=None, tapas=True, arriba=(0, 0, 1), suave=False, **props):
    """
    Un caño de sección cualquiera a lo largo de `camino`: un asa, una lanza de
    vapor, una bombilla. `seccion` es un polígono 2D (ver `circulo`); su primer
    eje cae hacia `arriba` y se transporta sin retorcerse. `escalas` afina o
    engorda cada anillo. Con `suave` el caño se sombrea redondo aunque tenga
    seis lados; si no, decide el ángulo, como en `taller`.
    """
    p = [Vector(q) for q in camino]
    n, m = len(p), len(seccion)
    tangentes = []
    for i in range(n):
        t = (p[min(i + 1, n - 1)] - p[max(i - 1, 0)]).normalized()
        tangentes.append(t)
    normal = Vector(arriba) - tangentes[0] * tangentes[0].dot(Vector(arriba))
    if normal.length < 1e-4:
        normal = tangentes[0].orthogonal()
    normal.normalize()
    vs, cs = [], []
    for i in range(n):
        if i:
            eje = tangentes[i - 1].cross(tangentes[i])
            if eje.length > 1e-7:
                normal = Matrix.Rotation(math.asin(min(1.0, eje.length)), 3, eje.normalized()) @ normal
            normal = (normal - tangentes[i] * tangentes[i].dot(normal)).normalized()
        lado = tangentes[i].cross(normal)
        e = 1.0 if escalas is None else escalas[i]
        ea, eb = e if isinstance(e, (list, tuple)) else (e, e)
        vs += [tuple(p[i] + normal * (a * ea) + lado * (b * eb)) for a, b in seccion]
    for i in range(n - 1):
        for k in range(m):
            a, b = i * m + k, i * m + (k + 1) % m
            cs.append((a, b, b + m, a + m))
    if tapas:
        cs.append(tuple(range(m - 1, -1, -1)))
        cs.append(tuple(range((n - 1) * m, n * m)))
    o = T.malla(nombre, vs, cs, material, col=col(), cerrada=True, **props)
    if suave:
        aristas(o, lambda a, b: tapas and a // m == b // m and a // m in (0, n - 1))
    return o


def piezas(nombre, partes, material, liso=False, **props):
    """Varias mallas sueltas en un solo objeto: las marcas de un reloj, una fila
    de botones. `partes` es [(vértices, caras)]. `liso` puede ser el ángulo, en
    grados, desde el que una arista queda viva."""
    vs, cs = [], []
    for v, c in partes:
        base = len(vs)
        vs += list(v)
        cs += [tuple(i + base for i in cara) for cara in c]
    o = T.malla(nombre, vs, cs, material, col=col(), liso=bool(liso), cerrada=True, **props)
    return T.alisar(o, liso) if liso and liso is not True else o


def cuna(contorno, z0, z1, giro=0.0, lugar=(0.0, 0.0), fondo=True, base=None):
    """Un contorno 2D extruido de z0 a z1, girado sobre Z y corrido: para `piezas`.
    Con `base` —una matriz— queda apoyado en otro plano: el frente inclinado de una máquina."""
    c, s = math.cos(giro), math.sin(giro)
    plano = [(lugar[0] + x * c - y * s, lugar[1] + x * s + y * c) for x, y in contorno]
    n = len(plano)
    vs = [(x, y, z0) for x, y in plano] + [(x, y, z1) for x, y in plano]
    if base is not None:
        vs = [tuple(base @ Vector(v)) for v in vs]
    cs = [tuple(range(n, 2 * n))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    if fondo:
        cs.append(tuple(range(n - 1, -1, -1)))
    return vs, cs


def plano_inclinado(abajo, arriba):
    """La base de una cara que sube de `abajo` a `arriba`, dos puntos (y, z) del
    perfil: x a lo ancho, y subiendo por la cara, z hacia afuera. Devuelve la
    matriz, centrada en la cara, y el alto de la cara."""
    (y0, z0), (y1, z1) = abajo, arriba
    largo = math.hypot(y1 - y0, z1 - z0)
    a, b = (y1 - y0) / largo, (z1 - z0) / largo
    return Matrix(((1, 0, 0, 0), (0, a, -b, (y0 + y1) / 2), (0, b, a, (z0 + z1) / 2), (0, 0, 0, 1))), largo


def en(o, base, u=0.0, v=0.0, w=0.0):
    """Lleva un objeto hecho sobre el eje Z al punto (u, v, w) de una base."""
    o.matrix_world = base @ Matrix.Translation((u, v, w)) @ o.matrix_world
    return o


def placa(nombre, contorno, eje, dentro, fuera, material, canto=0.004, pasos=2, **props):
    """
    Una placa gruesa con el borde de afuera redondeado: el costado esmaltado de
    una máquina. El contorno va como en `prisma`; `dentro` y `fuera` son las dos
    caras sobre el eje, y el redondeo cae del lado de `fuera`.
    """
    n = len(contorno)
    p = [Vector(q) for q in contorno]
    area = sum(p[i].x * p[(i + 1) % n].y - p[(i + 1) % n].x * p[i].y for i in range(n))
    signo = 1.0 if area > 0 else -1.0
    hacia, quiebre = [], []
    for i in range(n):
        a, b = (p[i] - p[i - 1]).normalized(), (p[(i + 1) % n] - p[i]).normalized()
        na, nb = Vector((-a.y, a.x)) * signo, Vector((-b.y, b.x)) * signo
        medio = na + nb
        medio = medio.normalized() if medio.length > 1e-6 else na
        hacia.append(medio / max(0.5, medio.dot(na)))
        quiebre.append(math.degrees(math.acos(max(-1.0, min(1.0, a.dot(b))))) > 40)
    lado = 1.0 if fuera > dentro else -1.0

    def punto(q, c):
        return {'x': (c, q.x, q.y), 'y': (q.x, c, q.y), 'z': (q.x, q.y, c)}[eje]

    anillos = [(dentro, 0.0), (fuera - lado * canto, 0.0)]
    anillos += [(fuera - lado * canto * (1 - math.sin(math.pi / 2 * k / pasos)), canto * (1 - math.cos(math.pi / 2 * k / pasos)))
                for k in range(1, pasos + 1)]
    vs = [punto(p[i] + hacia[i] * hundido, c) for c, hundido in anillos for i in range(n)]
    cs = [tuple(range(n)), tuple(range((len(anillos) - 1) * n, len(anillos) * n))]
    for r in range(len(anillos) - 1):
        cs += [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for i in range(n)]
    o = T.malla(nombre, vs, cs, material, col=col(), cerrada=True, **props)
    ultimo = len(anillos) - 1
    return aristas(o, lambda a, b: (a // n in (0, ultimo)) if a // n == b // n else quiebre[a % n])


def tubo(nombre, puntos, radio, material, lados=6, cerrado=False, curva=True, **props):
    """`taller.tubo` en la colección activa: una baranda, un caño con codos suaves."""
    return T.tubo(nombre, puntos, radio, material, col=col(), lados=lados, cerrado=cerrado, curva=curva, **props)


def unir(nombre, objs, **props):
    """Varios objetos en uno, cada cual donde está: las tres patas, las tazas de
    arriba de la máquina. Conserva los colores y las aristas vivas."""
    bpy.context.view_layer.update()
    bm = bmesh.new()
    mats = []
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        antes = len(bm.faces)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        indice = []
        for m in o.data.materials:
            if m not in mats:
                mats.append(m)
            indice.append(mats.index(m))
        bm.faces.ensure_lookup_table()
        for f in bm.faces[antes:]:
            f.material_index = indice[f.material_index]
    for o in objs:
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    return T.objeto(nombre, bm, mats, col=col(), **props)


def girar(objs, matriz):
    """Lleva la pieza de cómo conviene modelarla a cómo va puesta."""
    for o in objs:
        o.matrix_world = matriz @ o.matrix_world
    return objs


def prisma(nombre, contorno, eje, desde, hasta, material, bisel=0.0, liso=True, **props):
    """
    Un perfil 2D extruido a lo largo de `eje` ('x', 'y' o 'z'): el costado de una
    máquina con sus curvas, una bandeja. Con 'x' el contorno está en (y, z); con
    'y', en (x, z); con 'z', en (x, y).
    """
    def punto(a, b, c):
        return {'x': (c, a, b), 'y': (a, c, b), 'z': (a, b, c)}[eje]

    n = len(contorno)
    vs = [punto(a, b, desde) for a, b in contorno] + [punto(a, b, hasta) for a, b in contorno]
    cs = [tuple(range(n)), tuple(range(n, 2 * n))]
    cs += [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    o = T.malla(nombre, vs, cs, material, col=col(), liso=liso, cerrada=True, **props)
    return T.bisel(o, bisel, 1) if bisel else o


def caja(nombre, dims, lugar, material, b=0.0, segmentos=1, rot=(0, 0, 0), **props):
    """`taller.caja` en la colección activa; el bisel, de un solo paso salvo que se pida más."""
    o = T.caja(nombre, dims, lugar, material, col=col(), rot=rot, **props)
    return T.bisel(o, b, segmentos) if b else o


def cajas(nombre, lista, material, b=0.0, **props):
    o = T.cajas(nombre, lista, material, col=col(), **props)
    return T.bisel(o, b, 1) if b else o


def cilindro(nombre, r, alto, lugar, material, lados=12, rot=(0, 0, 0), r2=None, **props):
    return T.cilindro(nombre, r, alto, lugar, material, col=col(), lados=lados, rot=rot, r2=r2, **props)


# ---------------------------------------------------------------------------
# El cierre de cada pieza


def asentar(objs, centrar=True):
    """
    Deja la pieza como la espera quien la pone: cada malla sin giro propio —así
    su `bound_box` es su caja de verdad, que es con lo que `colocar()` centra y
    `barra_cafe` mide el frente—, apoyada en z 0 y centrada en x e y.
    """
    bpy.context.view_layer.update()
    for o in objs:
        if o.type == 'MESH':
            o.data.transform(o.matrix_world)
            o.matrix_world = Matrix.Identity(4)
    if not centrar:
        return objs
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        if len(me.vertices):
            co = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            lo, hi = np.minimum(lo, co.min(axis=0)), np.maximum(hi, co.max(axis=0))
        ev.to_mesh_clear()
    corrimiento = Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
    for o in objs:
        o.data.transform(corrimiento)
    return objs


def esfera(nombre, r, lugar, material, u=8, v=6, **props):
    return T.esfera(nombre, r, lugar, material, col=col(), u=u, v=v, **props)


def piloto(nombre, radio, alto, clave, base=None, u=0.0, v=0.0, w=0.0, lados=8, contorno=None):
    """Una lucecita —redonda, o con el `contorno` que se le pase—: lo único de
    estas piezas que en el sitio brilla."""
    con_brillos()
    o = piezas(nombre, [cuna(contorno or circulo(radio, lados), 0.0, alto, fondo=False)], mat('negro'), liso=50)
    if base is not None:
        en(o, base, u, v, w)
    return T.brillar(o, clave)


def pesar(o):
    """Normales pesadas por área, guardadas en la malla: las caras grandes quedan
    planas y el redondeo lo llevan las chicas. Es lo que deja redondo un labio
    hecho con dos tramos, sin que la pared de al lado se sombree torcida."""
    m = o.modifiers.new('normales', 'WEIGHTED_NORMAL')
    m.mode, m.weight, m.keep_sharp = 'FACE_AREA', 50, True
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    nueva = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    vieja, nombre = o.data, o.data.name
    o.modifiers.remove(m)
    o.data = nueva
    bpy.data.meshes.remove(vieja)
    nueva.name = nombre
    return o
