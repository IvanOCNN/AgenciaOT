"""
Lo que comparten las tres piezas propias del living: materiales, cómo se arma
una malla con sus costuras, y cómo se pone y se mide una pieza.

Cada pieza es un módulo con `construir(nombre)`: la arma en metros, apoyada en
z 0 y centrada en x e y, **en la misma orientación que tenía la de terceros
antes del giro**. Así el reemplazo conservó centro y giro:

    sofa = comun.colocar(sillon.construir('sofa'), (4.15 + c, 2.55), 0, 0)
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]
from mathutils.bvhtree import BVHTree  # pyright: ignore[reportMissingImports]

_SCRIPTS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)

import taller as T  # noqa: E402
import texturas  # noqa: E402

# ---------------------------------------------------------------------------
# Materiales


def _tile(nombre):
    """`sup()` pide la textura ya generada; si el .blend la trae, se toma de ahí."""
    if nombre in T.IMAGENES:
        return
    img = bpy.data.images.get(f'tex_{nombre}')
    if img is None:
        raise RuntimeError(f'Falta la textura «{nombre}»: llamá antes a taller.preparar_texturas(carpeta).')
    T.IMAGENES[nombre], T.TILES[nombre] = img, texturas.TODAS[nombre][2]


def tela(nombre, tinte, rug=0.95):
    _tile('tela')
    return T.sup(nombre, 'tela', tinte, rug)


def madera(nombre, tinte, rug=0.5):
    _tile('madera')
    return T.sup(nombre, 'madera', tinte, rug)


def nogal_oscuro():
    """El nogal oscuro del cuarto (`materiales()` en armar-cuarto.py): la madera de las tres piezas."""
    return madera('nogal_osc', (0.16, 0.09, 0.055), 0.55)


def tela_ocre():
    """El acento del living: la tela del puff y la de la manta del sillón."""
    return tela('tela_ocre', (0.44, 0.27, 0.09))


def acero():
    """El hierro negro del cuarto."""
    _tile('hormigon')
    return T.sup('acero', 'hormigon', (0.03, 0.03, 0.034), 0.5)


def laton():
    return T.mat('laton', (0.55, 0.38, 0.14), 0.4)


# ---------------------------------------------------------------------------
# Mallas


def pieza(nombre, verts, caras, material, filos=(), veta=None, col=None, orientar=True, **props):
    """
    Una malla lisa con costuras: `filos` son pares de índices de vértice cuya
    arista corta el sombreado, que es como se lee una costura o un canto.
    Devuelve el objeto, ya con su UV si el material lleva textura.
    """
    bm = bmesh.new()
    vs = [bm.verts.new((float(v[0]), float(v[1]), float(v[2]))) for v in verts]
    bm.verts.index_update()
    for c in caras:
        bm.faces.new([vs[i] for i in c])
    if orientar:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    if filos:
        duros = {frozenset(par) for par in filos}
        for e in bm.edges:
            if frozenset((e.verts[0].index, e.verts[1].index)) in duros:
                e.smooth = False
    bm.normal_update()
    return T.objeto(nombre, bm, material, None, col, veta=veta, **props)


class Malla:
    """Junta vértices y caras de varias superficies en una sola malla."""

    def __init__(self):
        self.verts, self.caras, self.filos = [], [], set()

    def agregar(self, verts, caras, filos=()):
        base = len(self.verts)
        self.verts += [tuple(map(float, v)) for v in verts]
        self.caras += [tuple(base + i for i in c) for c in caras]
        self.filos |= {frozenset((base + a, base + b)) for a, b in filos}
        return base

    def rejilla(self, puntos, cerrar_u=False, cerrar_v=False, filos_v=(), filos_u=()):
        """
        Una superficie de `puntos[fila][columna]`. `filos_v` son las filas cuya
        arista a lo largo de u corta el sombreado; `filos_u`, las columnas.
        """
        p = np.asarray(puntos, dtype=float)
        nv, nu = p.shape[:2]
        base = self.agregar(p.reshape(-1, 3), [])
        cu, cv = nu if cerrar_u else nu - 1, nv if cerrar_v else nv - 1
        for j in range(cv):
            for i in range(cu):
                a, b = j * nu + i, j * nu + (i + 1) % nu
                c, d = ((j + 1) % nv) * nu + (i + 1) % nu, ((j + 1) % nv) * nu + i
                self.caras.append((base + a, base + b, base + c, base + d))
        for j in filos_v:
            j %= nv
            for i in range(cu):
                self.filos.add(frozenset((base + j * nu + i, base + j * nu + (i + 1) % nu)))
        for i in filos_u:
            i %= nu
            for j in range(cv):
                self.filos.add(frozenset((base + j * nu + i, base + ((j + 1) % nv) * nu + i)))
        return base

    def tapa(self, indices):
        """Cierra un contorno con una sola cara."""
        self.caras.append(tuple(indices))

    def cinta(self, contorno, filas, cerrado=True, filos_v=()):
        """
        Un contorno antihorario levantado en `filas` de (cuánto entra, altura):
        el canto de una tabla, un zócalo. Las caras miran hacia afuera.
        """
        puntos = []
        for d, z in filas:
            p = desplazar(contorno, d, cerrado) if d else np.asarray(contorno, float)
            puntos.append(np.column_stack([p, np.full(len(p), z)]))
        return self.rejilla(puntos, cerrar_u=cerrado, filos_v=filos_v)

    def correr(self, desde, hasta, delta):
        """Corre los vértices [desde, hasta) sin tocar el resto."""
        for i in range(desde, hasta):
            v = self.verts[i]
            self.verts[i] = (v[0] + delta[0], v[1] + delta[1], v[2] + delta[2])

    def arbol(self):
        """Para tirarle rayos a la malla antes de que sea un objeto."""
        return BVHTree.FromPolygons([Vector(v) for v in self.verts], [list(c) for c in self.caras])

    def objeto(self, nombre, material, **kw):
        # Las caras ya salen mirando hacia afuera: recalcular las normales da vuelta las mallas abiertas.
        kw.setdefault('orientar', False)
        return pieza(nombre, self.verts, self.caras, material, self.filos, **kw)


def redondear(esquinas, radios, pasos=3):
    """
    Un contorno antihorario con las esquinas redondeadas: `radios` trae el de
    cada una (0 la deja viva) y `pasos`, en cuántos tramos se parte el arco.
    Sirve igual para la esquina que entra que para la que sale.
    """
    p = np.asarray(esquinas, float)
    n = len(p)
    pasos = pasos if isinstance(pasos, (list, tuple)) else [pasos] * n
    sal = []
    for i in range(n):
        b, r = p[i], radios[i]
        if r <= 0:
            sal.append(b)
            continue
        d1, d2 = p[i - 1] - b, p[(i + 1) % n] - b
        d1, d2 = d1 / np.linalg.norm(d1), d2 / np.linalg.norm(d2)
        medio = math.acos(float(np.clip(d1 @ d2, -1, 1))) / 2
        bis = (d1 + d2) / np.linalg.norm(d1 + d2)
        c = b + bis * r / math.sin(medio)
        a, z = b + d1 * r / math.tan(medio), b + d2 * r / math.tan(medio)
        t0, t1 = math.atan2(*(a - c)[::-1]), math.atan2(*(z - c)[::-1])
        dt = (t1 - t0 + math.pi) % (2 * math.pi) - math.pi
        for k in range(pasos[i] + 1):
            t = t0 + dt * k / pasos[i]
            sal.append(c + r * np.array([math.cos(t), math.sin(t)]))
    return np.array(sal)


def desplazar(contorno, d, cerrado=True):
    """Corre un contorno antihorario `d` hacia adentro (a la izquierda del avance), con las esquinas a inglete."""
    p = np.asarray(contorno, float)
    n = len(p)
    sal = np.empty_like(p)
    for i in range(n):
        antes = p[i] - p[i - 1] if (cerrado or i > 0) else p[i + 1] - p[i]
        despues = p[(i + 1) % n] - p[i] if (cerrado or i < n - 1) else p[i] - p[i - 1]
        antes, despues = antes / np.linalg.norm(antes), despues / np.linalg.norm(despues)
        n1, n2 = np.array([-antes[1], antes[0]]), np.array([-despues[1], despues[0]])
        m = (n1 + n2) / np.linalg.norm(n1 + n2)
        sal[i] = p[i] + m * d / max(0.3, float(m @ n1))
    return sal


def suave(t):
    """De 0 a 1 sin esquinas."""
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def ondas(x, y, semilla, escala=0.3, octavas=3):
    """Un relieve suave y repetible, entre -1 y 1: lo que le saca la regla a un almohadón."""
    rng = np.random.default_rng(semilla)
    x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    total, peso, amp = np.zeros(np.broadcast(x, y).shape), 0.0, 1.0
    for k in range(octavas):
        for _ in range(3):
            ang, fase = rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi)
            f = (2 ** k) / escala
            total = total + amp * np.sin((x * math.cos(ang) + y * math.sin(ang)) * f + fase)
            peso += amp
        amp *= 0.5
    return total / peso


# ---------------------------------------------------------------------------
# Poner y medir


def colocar(objs, centro, z=0.0, giro=0.0, padre=None, **props):
    """
    Pone en su lugar una pieza ya construida: su
    centro va a `centro` (x, y del mundo), su base a `z`, girada `giro`.
    """
    m = Matrix.Translation((centro[0], centro[1], z)) @ Matrix.Rotation(giro, 4, 'Z')
    for o in objs:
        o.matrix_world = m @ o.matrix_world
        for k, v in props.items():
            o[k] = v
    bpy.context.view_layer.update()
    if padre is not None:
        for o in objs:
            mw = o.matrix_world.copy()
            o.parent = padre
            o.matrix_world = mw
    return objs


def _evaluadas(objs):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        yield ev.matrix_world.copy(), me
        ev.to_mesh_clear()


def triangulos(objs):
    """Los triángulos que salen al sitio: con los modificadores ya evaluados."""
    return sum(len(p.vertices) - 2 for _, me in _evaluadas(objs) for p in me.polygons)


def caja(objs):
    """(mínimo, máximo) en el mundo, con los modificadores evaluados."""
    puntos = [mw @ v.co for mw, me in _evaluadas(objs) for v in me.vertices]
    co = np.array([tuple(p) for p in puntos])
    return co.min(axis=0), co.max(axis=0)


def bvh(objs):
    verts, polys = [], []
    for mw, me in _evaluadas(objs):
        base = len(verts)
        verts += [mw @ v.co for v in me.vertices]
        polys += [[base + i for i in p.vertices] for p in me.polygons]
    return BVHTree.FromPolygons(verts, polys)


def al_reves(objs, ojos):
    """
    Caras que se ven desde alguno de los `ojos` y le dan la espalda. El sitio
    dibuja de un solo lado: cada una de esas sería un agujero. {objeto: cuántas}.
    """
    arbol = bvh(objs)
    malas = {}
    for o, (mw, me) in zip([o for o in objs if o.type == 'MESH'], _evaluadas(objs)):
        giro = mw.to_3x3().inverted().transposed()
        for p in me.polygons:
            c, n = mw @ p.center, (giro @ p.normal).normalized()
            for ojo in ojos:
                hacia = Vector(ojo) - c
                lejos = hacia.length
                toca = arbol.ray_cast(Vector(ojo), -hacia / lejos, lejos + 0.01)[0]
                if toca is not None and (toca - c).length < 2e-3 and hacia.dot(n) < 0:
                    malas[o.name] = malas.get(o.name, 0) + 1
                    break
    return malas


def rayo(arbol, origen, direccion, dist=6.0, que=None):
    """Dónde pega el rayo, o None. Con `que` tiene que pegar: si no, dice cuál falló."""
    punto = arbol.ray_cast(Vector(origen), Vector(direccion).normalized(), dist)[0]
    if punto is None and que:
        raise RuntimeError(f'El rayo de {que} no toca nada.')
    return None if punto is None else Vector(punto)
