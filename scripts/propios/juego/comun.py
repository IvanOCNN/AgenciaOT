"""
Lo que comparten las tres piezas propias del rincón de juego: la mesa de pool,
la silla gamer y el setup gamer.

Cada pieza es un módulo con `construir(nombre, lugar, giro, col)`. La arma con
las herramientas de `taller.py`, colgada de un Empty, en metros, apoyada en
z = 0 y centrada en x e y, y devuelve la lista de sus objetos: el Empty primero.
"""

import math
import os
import sys

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

SCRIPTS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if SCRIPTS not in sys.path:
    sys.path.insert(0, SCRIPTS)

import taller as T  # noqa: E402
import texturas  # noqa: E402


def preparar(carpeta=None):
    """
    Deja listo lo que `taller` pide antes de modelar: las texturas que se
    repiten y la paleta de brillos. En el cuarto ya armado las toma del .blend;
    suelta, las lee de `carpeta` o las genera ahí.
    """
    if 'brilla' not in bpy.data.materials:
        T.preparar_brillos()
    faltan = [n for n in texturas.TODAS if n not in T.IMAGENES]
    for n in list(faltan):
        img = bpy.data.images.get(f'tex_{n}')
        ruta = os.path.join(carpeta, f'{n}.png') if carpeta else ''
        if img is None and os.path.exists(ruta):
            img = bpy.data.images.load(ruta)
            img.name = f'tex_{n}'
            img.pack()
        if img is not None:
            T.IMAGENES[n], T.TILES[n] = img, texturas.TODAS[n][2]
            faltan.remove(n)
    if faltan:
        if not carpeta:
            raise SystemExit(f'Faltan texturas ({", ".join(faltan)}) y no hay carpeta donde generarlas')
        T.preparar_texturas(carpeta)


class Pieza:
    """
    Una pieza en armado: su Empty, su colección y la lista de lo que la forma.

    Cualquier herramienta de `taller` se llama desde acá sin repetir el nombre
    de la pieza, el padre ni la colección: `p.caja('tapa', dims, lugar, mat)`
    crea `<pieza>_tapa`, hija del Empty.
    """

    def __init__(self, nombre, lugar=(0, 0, 0), giro=0.0, col=None):
        self.nombre = nombre
        self.col = col or bpy.context.collection
        self.raiz = T.vacio(nombre, lugar, giro, col=self.col)
        self.objetos = [self.raiz]

    def __getattr__(self, herramienta):
        hacer = getattr(T, herramienta)

        def con_nombre(sufijo, *args, **kw):
            kw.setdefault('padre', self.raiz)
            o = hacer(f'{self.nombre}_{sufijo}', *args, col=self.col, **kw)
            self.objetos.append(o)
            return o

        return con_nombre

    def luz(self, sufijo, tipo, lugar, energia, color, **kw):
        """Una luz de las que hornean, colgada de la pieza: se mueve con ella."""
        kw.setdefault('padre', self.raiz)
        o = T.luz(f'{self.nombre}_{sufijo}', tipo, lugar, energia, color, **kw)
        self.objetos.append(o)
        return o


# ---------------------------------------------------------------------------
# Formas


def piel(anillos, cerrado=True, tapas=True):
    """
    Vértices y caras de una piel tendida entre `anillos`: listas de puntos, todas
    del mismo largo. Va a `T.malla(..., cerrada=True)`, que orienta las caras.
    `cerrado` une el último punto de cada anillo con el primero; `tapas` cierra
    los dos extremos.
    """
    n = len(anillos[0])
    vs = [tuple(p) for a in anillos for p in a]
    cs = []
    for j in range(len(anillos) - 1):
        for i in range(n if cerrado else n - 1):
            a, b = j * n + i, j * n + (i + 1) % n
            cs.append((a, b, b + n, a + n))
    if tapas:
        cs.append(tuple(range(n - 1, -1, -1)))
        cs.append(tuple(range((len(anillos) - 1) * n, len(anillos) * n)))
    return vs, cs


def rect_redondo(ancho, fondo, radio, pasos=3):
    """El contorno de un rectángulo de esquinas redondas, antihorario: [(x, y)]."""
    radio = min(radio, ancho / 2 - 1e-4, fondo / 2 - 1e-4)
    pts = []
    for (sx, sy), a0 in (((1, 1), 0), ((-1, 1), 90), ((-1, -1), 180), ((1, -1), 270)):
        cx, cy = sx * (ancho / 2 - radio), sy * (fondo / 2 - radio)
        for k in range(pasos + 1):
            a = math.radians(a0 + 90 * k / pasos)
            pts.append((cx + radio * math.cos(a), cy + radio * math.sin(a)))
    return pts


def uv_torno(o, eje=2):
    """
    El UV de algo torneado: la veta corre a lo largo de `eje` y la textura da la
    vuelta entera. El de fábrica proyecta en caja y deja cuatro costuras.
    """
    me = o.data
    tile = me.materials[0].get('ot_tile') if me.materials and me.materials[0] else None
    metros = T.TILES.get(tile)
    if not metros:
        return o
    a, b = [i for i in range(3) if i != eje]
    capa = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    radio = max(math.hypot(v.co[a], v.co[b]) for v in me.vertices)
    for p in me.polygons:
        base = None
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            ang = math.atan2(c[b], c[a]) if math.hypot(c[a], c[b]) > 1e-6 else (base or 0.0)
            if base is None:
                base = ang
            # Dentro de una cara el ángulo no salta de -π a π.
            ang = base + (ang - base + math.pi) % (2 * math.pi) - math.pi
            capa.data[li].uv = (c[eje] / metros, ang * radio / metros)
    return o


# ---------------------------------------------------------------------------
# Medir


def mallas(objs):
    return [o for o in objs if o.type == 'MESH']


def evaluada(o):
    """(vértices en el mundo, triángulos) con los modificadores aplicados."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    co = np.empty(len(me.vertices) * 3, np.float64)
    me.vertices.foreach_get('co', co)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    mw = np.array(ev.matrix_world)
    ev.to_mesh_clear()
    return co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3], tris


def medir(objs):
    """(triángulos, mínimo, máximo) de las mallas de `objs`, evaluadas y en el mundo."""
    bpy.context.view_layer.update()
    total, lo, hi = 0, np.full(3, np.inf), np.full(3, -np.inf)
    for o in mallas(objs):
        co, tris = evaluada(o)
        total += tris
        if len(co):
            lo, hi = np.minimum(lo, co.min(axis=0)), np.maximum(hi, co.max(axis=0))
    return total, lo, hi


def desglose(objs):
    """[(triángulos, nombre)] de mayor a menor: quién se lleva el presupuesto."""
    bpy.context.view_layer.update()
    return sorted(((evaluada(o)[1], o.name) for o in mallas(objs)), reverse=True)
