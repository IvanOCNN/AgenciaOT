"""
La ciudad que se ve por los ventanales del estudio: modelada en Blender y
sacada como un panorama. El sitio la dibuja detrás del vidrio, con la lluvia
encima; en Blender es el fondo del mundo, así los renders ya la muestran.

    blender --background --factory-startup --python scripts/ciudad.py [-- --muestras 96 --ancho 4096]

**Qué se ve.** El estudio está en un octavo piso, en esquina. Por el fondo, los
techos mojados de las casas bajas, la costanera y el río, con el puente
Chaco–Corrientes iluminado a lo lejos. Por la derecha, el centro: torres con
las ventanas prendidas y carteles de neón.

**Por qué un panorama y no edificios en el sitio.** Detrás de un vidrio
empañado la ciudad se ve borrosa, y nítida sólo a través de cada gota. Eso pide
leer el fondo como una imagen —con más o menos desenfoque— y no dibujarlo. Una
textura y una llamada de dibujo para toda la ciudad.

Deja en `blender/salida/cuarto/`:

- `ciudad.png`: la franja que usa el sitio, de -35° a 45° de altura.
- `ciudad-mundo.png`: la esfera entera, para el fondo de `cuarto.blend`.
- `ciudad.blend`: la ciudad, para tocarla a mano.
"""

import math
import os
import sys

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Vector  # pyright: ignore[reportMissingImports]

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'blender', 'salida', 'cuarto')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def _arg(nombre, omision):
    return int(ARGS[ARGS.index(nombre) + 1]) if nombre in ARGS else omision


#: El piso del estudio es z 0: la calle queda 26 m abajo y el río, dos más.
CALLE = -26.0
RIO = -28.0
#: Cada cuánto hay un edificio. El sombreador cuenta con esto para saber a cuál pertenece cada punto.
PASO = 34.0
#: La franja de alturas que se saca, en grados. La usa también el sitio: `LAT` en `lluvia.ts`.
LAT = (-35.0, 45.0)
#: A qué distancia la bruma se come el 63% de lo que hay detrás.
BRUMA = 900.0
COLOR_BRUMA = (0.030, 0.032, 0.058)
#: Dónde nace el puente, hacia dónde va y qué tan lejos está el medio.
PUENTE = {'inicio': (40.0, 175.0), 'rumbo': (0.447, 0.894), 'medio': 420.0, 'largo': 1150.0}


# ---------------------------------------------------------------------------
# Nodos, sin escribir cada enlace a mano


class Grafo:
    def __init__(self, arbol):
        self.arbol, self.nodos = arbol, arbol.nodes

    def nodo(self, tipo, **props):
        n = self.nodos.new(tipo)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def une(self, valor, entrada):
        if hasattr(valor, 'is_output'):
            self.arbol.links.new(valor, entrada)
        else:
            entrada.default_value = valor

    def mate(self, op, a, b=None, c=None):
        n = self.nodo('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.une(v, n.inputs[i])
        return n.outputs[0]

    def xyz(self, vector):
        n = self.nodo('ShaderNodeSeparateXYZ')
        self.une(vector, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def vector(self, x, y, z):
        n = self.nodo('ShaderNodeCombineXYZ')
        for v, e in zip((x, y, z), n.inputs):
            self.une(v, e)
        return n.outputs[0]

    def azar(self, vector):
        n = self.nodo('ShaderNodeTexWhiteNoise', noise_dimensions='3D')
        self.une(vector, n.inputs['Vector'])
        r, g, b = self.xyz(n.outputs['Color'])
        return n.outputs['Value'], r, g, b

    def mezcla(self, factor, a, b):
        n = self.nodo('ShaderNodeMix', data_type='RGBA')
        entrada = {s.identifier: s for s in n.inputs}
        self.une(factor, entrada['Factor_Float'])
        self.une(a, entrada['A_Color'])
        self.une(b, entrada['B_Color'])
        return next(s for s in n.outputs if s.identifier == 'Result_Color')

    def con_bruma(self, superficie):
        """Envuelve un sombreador: cuanto más lejos, más se lo come la bruma."""
        camara = self.nodo('ShaderNodeCameraData')
        queda = self.mate('EXPONENT', self.mate('MULTIPLY', camara.outputs['View Distance'], -1.0 / BRUMA))
        bruma = self.nodo('ShaderNodeEmission')
        bruma.inputs['Color'].default_value = (*COLOR_BRUMA, 1)
        mezcla = self.nodo('ShaderNodeMixShader')
        self.une(queda, mezcla.inputs[0])
        self.arbol.links.new(bruma.outputs[0], mezcla.inputs[1])
        self.arbol.links.new(superficie, mezcla.inputs[2])
        salida = self.nodos.get('Material Output') or self.nodo('ShaderNodeOutputMaterial')
        self.arbol.links.new(mezcla.outputs[0], salida.inputs['Surface'])


def material(nombre):
    m = bpy.data.materials.new(nombre)
    return m, Grafo(m.node_tree), m.node_tree.nodes['Principled BSDF']


def mat_fachada():
    """
    Las fachadas: una grilla de ventanas en metros, y cada ventana decide sola
    si está prendida y de qué color. Todos los edificios son una sola malla; a
    cuál pertenece un punto sale de su posición, así cada uno tiene su ancho de
    ventana, su altura de piso y cuánta gente despierta.
    """
    m, g, bsdf = material('fachada')
    geo = g.nodo('ShaderNodeNewGeometry')
    x, y, z = g.xyz(geo.outputs['Position'])
    nx, _, nz = g.xyz(geo.outputs['Normal'])
    cx = g.mate('FLOOR', g.mate('ADD', g.mate('DIVIDE', x, PASO), 0.5))
    cy = g.mate('FLOOR', g.mate('ADD', g.mate('DIVIDE', y, PASO), 0.5))
    tono, r1, r2, r3 = g.azar(g.vector(cx, cy, 3.0))
    ancho = g.mate('ADD', 1.3, g.mate('MULTIPLY', r1, 1.2))
    piso = g.mate('ADD', 2.9, g.mate('MULTIPLY', r2, 0.7))
    despiertos = g.mate('ADD', 0.05, g.mate('MULTIPLY', g.mate('MULTIPLY', r3, r3), 0.42))

    de_costado = g.mate('GREATER_THAN', g.mate('ABSOLUTE', nx), 0.5)
    u = g.mate('ADD', g.mate('MULTIPLY', x, g.mate('SUBTRACT', 1.0, de_costado)), g.mate('MULTIPLY', y, de_costado))
    U, V = g.mate('DIVIDE', u, ancho), g.mate('DIVIDE', g.mate('SUBTRACT', z, CALLE), piso)
    fu, fv = g.mate('FRACT', U), g.mate('FRACT', V)
    ventana = g.mate('MULTIPLY', g.mate('MULTIPLY', g.mate('GREATER_THAN', fu, 0.2), g.mate('LESS_THAN', fu, 0.8)),
                     g.mate('MULTIPLY', g.mate('GREATER_THAN', fv, 0.3), g.mate('LESS_THAN', fv, 0.8)))
    quien, c1, c2, c3 = g.azar(g.vector(g.mate('ADD', g.mate('FLOOR', U), g.mate('MULTIPLY', de_costado, 57.0)), g.mate('FLOOR', V),
                                       g.mate('ADD', g.mate('MULTIPLY', cx, 13.1), g.mate('MULTIPLY', cy, 7.7))))
    prendida = g.mate('LESS_THAN', quien, despiertos)
    pared = g.mate('SUBTRACT', 1.0, g.mate('GREATER_THAN', g.mate('ABSOLUTE', nz), 0.5))
    # La persiana, a medio bajar en cada ventana a su manera: corta la luz desde arriba.
    persiana = g.mate('LESS_THAN', fv, g.mate('SUBTRACT', 0.8, g.mate('MULTIPLY', g.mate('MULTIPLY', c3, c3), 0.38)))
    fuerza = g.mate('MULTIPLY', g.mate('MULTIPLY', g.mate('MULTIPLY', ventana, persiana), prendida),
                    g.mate('MULTIPLY', pared, g.mate('ADD', 0.35, g.mate('MULTIPLY', g.mate('MULTIPLY', c2, c2), 1.6))))

    # Casi todas cálidas; algunas de tubo, blancas; alguna tele, azul.
    luz = g.mezcla(g.mate('GREATER_THAN', c1, 0.62), (1.0, 0.62, 0.30, 1), (1.0, 0.84, 0.64, 1))
    luz = g.mezcla(g.mate('GREATER_THAN', c1, 0.9), luz, (0.62, 0.8, 1.0, 1))
    muro = g.mezcla(tono, (0.022, 0.024, 0.03, 1), (0.075, 0.062, 0.055, 1))
    base = g.mezcla(ventana, muro, (0.012, 0.016, 0.022, 1))
    g.une(base, bsdf.inputs['Base Color'])
    g.une(g.mate('SUBTRACT', 0.8, g.mate('MULTIPLY', ventana, 0.65)), bsdf.inputs['Roughness'])
    g.une(luz, bsdf.inputs['Emission Color'])
    g.une(fuerza, bsdf.inputs['Emission Strength'])
    g.con_bruma(bsdf.outputs[0])
    return m


def mat_liso(nombre, color, rug=0.7, emite=None, fuerza=0.0):
    m, g, bsdf = material(nombre)
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rug
    if emite:
        bsdf.inputs['Emission Color'].default_value = (*emite, 1)
        bsdf.inputs['Emission Strength'].default_value = fuerza
    g.con_bruma(bsdf.outputs[0])
    return m


def mat_mojado(nombre, color, rug, escala, estira=(1, 1, 1), relieve=0.2):
    """Asfalto, techos y río: oscuros y brillantes, con charcos u ondas que parten el reflejo."""
    m, g, bsdf = material(nombre)
    coord = g.nodo('ShaderNodeTexCoord')
    mapa = g.nodo('ShaderNodeMapping')
    mapa.inputs['Scale'].default_value = estira
    g.une(coord.outputs['Object'], mapa.inputs['Vector'])
    ruido = g.nodo('ShaderNodeTexNoise')
    ruido.inputs['Scale'].default_value = escala
    ruido.inputs['Detail'].default_value = 3.0
    g.une(mapa.outputs['Vector'], ruido.inputs['Vector'])
    bulto = g.nodo('ShaderNodeBump')
    bulto.inputs['Strength'].default_value = relieve
    g.une(ruido.outputs['Fac'] if 'Fac' in ruido.outputs else ruido.outputs[0], bulto.inputs['Height'])
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rug
    g.une(bulto.outputs['Normal'], bsdf.inputs['Normal'])
    g.con_bruma(bsdf.outputs[0])
    return m


def mundo():
    """El cielo: nubes bajas que la ciudad tiñe desde abajo, más claro contra el horizonte."""
    w = bpy.data.worlds.new('noche')
    bpy.context.scene.world = w
    g = Grafo(w.node_tree)
    fondo = w.node_tree.nodes['Background']
    coord = g.nodo('ShaderNodeTexCoord')
    _, _, z = g.xyz(coord.outputs['Generated'])
    sube = g.mate('POWER', g.mate('MINIMUM', g.mate('MAXIMUM', g.mate('MULTIPLY', z, 2.6), 0.0), 1.0), 0.55)
    nubes = g.nodo('ShaderNodeTexNoise')
    nubes.inputs['Scale'].default_value = 2.4
    nubes.inputs['Detail'].default_value = 5.0
    g.une(coord.outputs['Generated'], nubes.inputs['Vector'])
    tinte = g.mezcla(nubes.outputs[0], (0.016, 0.018, 0.034, 1), (0.085, 0.06, 0.085, 1))
    cielo = g.mezcla(sube, (0.12, 0.075, 0.095, 1), tinte)
    g.une(cielo, fondo.inputs['Color'])
    fondo.inputs['Strength'].default_value = 1.0


# ---------------------------------------------------------------------------
# Geometría: todo lo de una clase va en una sola malla


class Montón:
    """Junta cajas y cilindros en un bmesh y los entrega como un objeto."""

    def __init__(self, nombre, material):
        self.nombre, self.material, self.bm = nombre, material, bmesh.new()

    def caja(self, centro, dims):
        hecho = bmesh.ops.create_cube(self.bm, size=1.0)
        for v in hecho['verts']:
            v.co = Vector((v.co.x * dims[0] + centro[0], v.co.y * dims[1] + centro[1], v.co.z * dims[2] + centro[2]))

    def cilindro(self, centro, radio, alto, lados=8):
        hecho = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=lados, radius1=radio, radius2=radio, depth=alto)
        for v in hecho['verts']:
            v.co = v.co + Vector(centro)

    def bola(self, centro, radio):
        hecho = bmesh.ops.create_icosphere(self.bm, subdivisions=1, radius=radio)
        for v in hecho['verts']:
            v.co = v.co + Vector(centro)

    def viga(self, a, b, grosor):
        """Una barra de `a` a `b`: las patas del puente, los tensores."""
        a, b = Vector(a), Vector(b)
        giro = (b - a).to_track_quat('Z', 'Y').to_matrix()
        largo = (b - a).length
        hecho = bmesh.ops.create_cube(self.bm, size=1.0)
        for v in hecho['verts']:
            v.co = giro @ Vector((v.co.x * grosor, v.co.y * grosor, v.co.z * largo)) + (a + b) / 2

    def cerrar(self):
        me = bpy.data.meshes.new(self.nombre)
        self.bm.to_mesh(me)
        self.bm.free()
        o = bpy.data.objects.new(self.nombre, me)
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.append(self.material)
        return o


def edificios(rng):
    """Los lotes: bajos hacia el río, torres hacia el centro. Cada uno con lo que hay en un techo."""
    fachada = Montón('edificios', mat_fachada())
    techos = Montón('techos', mat_mojado('techo_mojado', (0.02, 0.021, 0.026), 0.22, 0.6, relieve=0.12))
    balizas = Montón('balizas', mat_liso('baliza', (0, 0, 0), emite=(1.0, 0.08, 0.05), fuerza=40.0))
    lotes = []
    for i in range(-19, 16):
        for j in range(-9, 13):
            x, y = i * PASO, j * PASO
            if x < 28 and y < 28:  # atrás nuestro, y nuestro propio edificio: no se ve
                continue
            if y > 165 and x < 700:  # el río
                continue
            if rng.random() < 0.08:  # una plaza, un baldío
                continue
            # Hacia el río y el puente, casas bajas: es por donde se mira lejos.
            corredor = 28 < y < 165 and -130 < x < 340
            centro = (x > 28 and y < 28) or x > 340
            if corredor:
                alto = float(rng.uniform(7, 16))
            elif centro:
                alto = float(np.clip(rng.lognormal(math.log(40), 0.55), 14, 135))
            else:
                alto = float(rng.uniform(9, 24)) if rng.random() < 0.6 else float(rng.uniform(30, 72))
            # La primera fila frente a nosotros, baja: que no tape todo.
            if math.hypot(x, y) < 75:
                alto = min(alto, float(rng.uniform(10, 21)))
            ancho, fondo = float(rng.uniform(17, 26)), float(rng.uniform(17, 26))
            lotes.append((x, y, ancho, fondo, alto))
            fachada.caja((x, y, CALLE + alto / 2), (ancho, fondo, alto))
            cima = CALLE + alto
            techos.caja((x, y, cima + 0.05), (ancho - 0.6, fondo - 0.6, 0.1))
            for dx, dy, w, d in ((0, fondo / 2 - 0.15, ancho, 0.3), (0, -fondo / 2 + 0.15, ancho, 0.3),
                                 (ancho / 2 - 0.15, 0, 0.3, fondo), (-ancho / 2 + 0.15, 0, 0.3, fondo)):
                fachada.caja((x + dx, y + dy, cima + 0.45), (w, d, 0.9))
            # La sala de máquinas, el tanque, los equipos de aire.
            sx, sy = float(rng.uniform(-ancho / 4, ancho / 4)), float(rng.uniform(-fondo / 4, fondo / 4))
            techos.caja((x + sx, y + sy, cima + 1.5), (4.5, 5.5, 3.0))
            if rng.random() < 0.6:
                tx, ty = x - sx * 0.8 + 3, y - sy * 0.8 - 3
                techos.cilindro((tx, ty, cima + 3.4), 1.3, 2.6, 10)
                for ex, ey in ((-0.9, -0.9), (0.9, -0.9), (0.9, 0.9), (-0.9, 0.9)):
                    techos.caja((tx + ex, ty + ey, cima + 1.05), (0.15, 0.15, 2.1))
            for _ in range(int(rng.integers(1, 5))):
                techos.caja((x + float(rng.uniform(-ancho / 2.6, ancho / 2.6)), y + float(rng.uniform(-fondo / 2.6, fondo / 2.6)), cima + 0.55),
                            (1.1, 0.9, 0.9))
            if alto > 55 or rng.random() < 0.1:
                mastil = float(rng.uniform(5, 14))
                techos.caja((x + sx, y + sy, cima + 3.0 + mastil / 2), (0.25, 0.25, mastil))
                balizas.bola((x + sx, y + sy, cima + 3.2 + mastil), 0.55)
    fachada.cerrar()
    techos.cerrar()
    balizas.cerrar()
    return lotes


def calles(rng, lotes):
    """El asfalto mojado, los faroles en cada esquina y los autos."""
    suelo = Montón('calles', mat_mojado('asfalto', (0.012, 0.012, 0.014), 0.16, 0.25, relieve=0.1))
    suelo.caja((0, 0, CALLE - 0.5), (2600, 1200, 1.0))
    suelo.cerrar().location.y = -420
    sodio = Montón('faroles', mat_liso('farol', (0, 0, 0), emite=(1.0, 0.58, 0.24), fuerza=55.0))
    postes = Montón('postes', mat_liso('poste', (0.02, 0.02, 0.022)))
    blancas = Montón('autos_luz', mat_liso('auto_luz', (0, 0, 0), emite=(1.0, 0.93, 0.82), fuerza=30.0))
    rojas = Montón('autos_cola', mat_liso('auto_cola', (0, 0, 0), emite=(1.0, 0.06, 0.04), fuerza=18.0))
    esquinas = {(x + sx * PASO / 2, y + sy * PASO / 2) for x, y, *_ in lotes for sx in (-1, 1) for sy in (-1, 1)}
    for x, y in esquinas:
        if math.hypot(x, y) > 520:
            continue
        sodio.bola((x, y, CALLE + 8.5), 0.42)
        postes.caja((x, y, CALLE + 4.2), (0.18, 0.18, 8.4))
    for x, y, *_ in lotes:
        if rng.random() < 0.55 and math.hypot(x, y) < 420:
            # Un auto en la calle de al lado, con las dos luces de adelante o las de atrás.
            por_x = rng.random() < 0.5
            ax, ay = (x + float(rng.uniform(-12, 12)), y + PASO / 2 - 2.5) if por_x else (x + PASO / 2 - 2.5, y + float(rng.uniform(-12, 12)))
            luces = blancas if rng.random() < 0.5 else rojas
            for lado in (-0.75, 0.75):
                luces.bola((ax + (0 if por_x else lado), ay + (lado if por_x else 0), CALLE + 0.7), 0.16)
    for monton in (sodio, postes, blancas, rojas):
        monton.cerrar()


def rio_y_puente(rng):
    """El río, la costanera con su fila de faroles y el puente, con sus dos torres en A."""
    agua = Montón('rio', mat_mojado('agua', (0.004, 0.008, 0.013), 0.07, 0.18, estira=(1.0, 0.22, 1.0), relieve=0.3))
    agua.caja((0, 1500, RIO - 0.5), (7000, 2660, 1.0))
    agua.cerrar()
    costa = Montón('costanera', mat_mojado('vereda', (0.03, 0.03, 0.033), 0.3, 0.8, relieve=0.1))
    costa.caja((-50, 168.5, CALLE - 0.4), (1300, 7, 1.2))
    costa.cerrar()
    faroles = Montón('costanera_faroles', mat_liso('farol_costa', (0, 0, 0), emite=(1.0, 0.8, 0.55), fuerza=45.0))
    for x in np.arange(-680, 600, 13.0):
        faroles.bola((float(x), 169.5, CALLE + 4.5), 0.34)
    # La otra orilla: una línea de luces chiquitas, Resistencia.
    lejos = Montón('otra_orilla', mat_liso('lejos', (0, 0, 0), emite=(1.0, 0.72, 0.45), fuerza=260.0))
    for _ in range(520):
        lejos.bola((float(rng.uniform(-2600, 2600)), float(rng.uniform(1560, 2100)), RIO + float(rng.uniform(4, 30))), 1.6)
    faroles.cerrar()
    lejos.cerrar()

    # Las torres van iluminadas desde abajo; el tablero, apenas.
    hormigon = Montón('puente', mat_liso('puente_hormigon', (0.11, 0.1, 0.09), 0.8, emite=(1.0, 0.74, 0.48), fuerza=0.12))
    torres = Montón('puente_torres', mat_liso('puente_torre', (0.11, 0.1, 0.09), 0.8, emite=(1.0, 0.76, 0.5), fuerza=0.4))
    tensores = Montón('puente_tensores', mat_liso('tensor', (0, 0, 0), emite=(0.7, 0.85, 1.0), fuerza=7.0))
    luces = Montón('puente_luces', mat_liso('puente_luz', (0, 0, 0), emite=(1.0, 0.86, 0.66), fuerza=55.0))
    balizas = Montón('puente_balizas', mat_liso('puente_baliza', (0, 0, 0), emite=(1.0, 0.08, 0.05), fuerza=320.0))
    o, r = Vector((*PUENTE['inicio'], 0)), Vector((*PUENTE['rumbo'], 0)).normalized()
    lado = Vector((-r.y, r.x, 0))
    tablero = RIO + 35.0
    en = lambda s, t=0.0, z=0.0: o + r * s + lado * t + Vector((0, 0, z))  # noqa: E731
    hormigon.viga(en(-60, 0, tablero - 1.2), en(PUENTE['largo'], 0, tablero - 1.2), 1.0)
    for v in list(hormigon.bm.verts):  # el tablero es ancho y chato, no cuadrado
        d = v.co - o
        v.co = o + r * d.dot(r) + lado * d.dot(lado) * 14.0 + Vector((0, 0, tablero - 1.2 + (v.co.z - (tablero - 1.2)) * 2.4))
    for s in np.arange(-40, PUENTE['largo'], 62.0):
        if abs(s - PUENTE['medio']) < 110:  # el tramo central no tiene pilas: cuelga
            continue
        hormigon.caja(tuple(en(float(s), 0, RIO + (tablero - RIO) / 2 - 1.5)), (3.0, 3.0, tablero - RIO - 2.4))
    for s in np.arange(-50, PUENTE['largo'], 21.0):
        for t in (-6.6, 6.6):
            luces.bola(tuple(en(float(s), t, tablero + 7.5)), 0.62)
    for s_torre in (PUENTE['medio'] - 122, PUENTE['medio'] + 122):
        cima = en(s_torre, 0, RIO + 86)
        for t in (-11.5, 11.5):
            torres.viga(en(s_torre, t, RIO), cima, 3.4)
        hormigon.viga(en(s_torre, -8.5, tablero - 3.5), en(s_torre, 8.5, tablero - 3.5), 2.6)
        balizas.bola(tuple(cima + Vector((0, 0, 2.5))), 1.5)
        for k in range(1, 9):
            for sentido in (-1, 1):
                for t in (-6.2, 6.2):
                    tensores.viga(cima - Vector((0, 0, 4.0 + k * 1.6)), en(s_torre + sentido * k * 14.0, t, tablero), 0.5)
    for monton in (hormigon, torres, tensores, luces, balizas):
        monton.cerrar()


def carteles(lotes):
    """El neón del centro: lo que tiñe de rosa y celeste los techos mojados.
    Cada cartel va sobre el edificio más cercano a donde se lo pide, del lado que nos mira."""
    def cartel(texto, tam, cerca, color, fuerza, vertical=False):
        x, y, ancho, fondo, alto = min(lotes, key=lambda l: math.hypot(l[0] - cerca[0], l[1] - cerca[1]))
        hacia = Vector((-x, -y, 0)).normalized()
        alto_cartel = tam * (len(texto) * 0.85 if vertical else 1.0)
        lugar = (x + hacia.x * ancho * 0.45, y + hacia.y * fondo * 0.45, CALLE + alto + 1.2 + alto_cartel / 2)
        mira = (hacia.x, hacia.y)
        cu = bpy.data.curves.new(texto, 'FONT')
        cu.body = '\n'.join(texto) if vertical else texto
        cu.size, cu.extrude, cu.align_x, cu.align_y, cu.space_line = tam, tam * 0.08, 'CENTER', 'CENTER', 0.85
        o = bpy.data.objects.new(f'cartel_{texto}', cu)
        bpy.context.scene.collection.objects.link(o)
        o.location = lugar
        # Las letras nacen acostadas mirando a +Z: se paran y se giran hacia donde estamos.
        o.rotation_euler = (math.pi / 2, 0, math.atan2(mira[1], mira[0]) + math.pi / 2)
        o.data.materials.append(mat_liso(f'neon_{texto}', (0, 0, 0), emite=color, fuerza=fuerza))

    cartel('HOTEL', 4.6, (70.0, -34.0), (1.0, 0.1, 0.25), 9.0, vertical=True)
    cartel('BAR', 3.6, (68.0, 34.0), (0.15, 0.85, 1.0), 8.0)
    cartel('CINE', 6.0, (136.0, 0.0), (1.0, 0.35, 0.75), 10.0)
    cartel('CAFE', 3.0, (-68.0, 68.0), (1.0, 0.62, 0.2), 8.0)
    cartel('24 HS', 2.8, (34.0, 102.0), (0.2, 1.0, 0.55), 7.0)
    cartel('OT WEB', 7.0, (204.0, 68.0), (1.0, 0.95, 0.88), 9.0)


# ---------------------------------------------------------------------------
# La foto


def placa(muestras):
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
    escena.cycles.max_bounces, escena.cycles.glossy_bounces, escena.cycles.diffuse_bounces = 4, 3, 2
    escena.cycles.sample_clamp_indirect = 4.0
    escena.cycles.sample_clamp_direct = 12.0
    escena.view_settings.view_transform = 'Standard'
    escena.view_settings.look = 'None'
    escena.render.image_settings.file_format = 'PNG'


def camara_panoramica():
    d = bpy.data.cameras.new('panorama')
    d.type = 'PANO'
    destino = d if hasattr(d, 'panorama_type') else d.cycles
    destino.panorama_type = 'EQUIRECTANGULAR'
    destino.latitude_min, destino.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
    destino.longitude_min, destino.longitude_max = -math.pi, math.pi
    d.clip_start, d.clip_end = 1.0, 6000.0
    o = bpy.data.objects.new('panorama', d)
    bpy.context.scene.collection.objects.link(o)
    # Mirando a +X: así la foto coincide con la convención de las texturas de entorno de Blender.
    o.location, o.rotation_euler = (0, 0, 1.7), (math.pi / 2, 0, -math.pi / 2)
    bpy.context.scene.camera = o
    return o


def sacar(ruta, ancho, alto):
    escena = bpy.context.scene
    escena.render.resolution_x, escena.render.resolution_y, escena.render.resolution_percentage = ancho, alto, 100
    escena.render.filepath = ruta
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(ruta, check_existing=False)
    px = np.empty(ancho * alto * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(alto, ancho, 4)


def comprobar_rumbo(ruta):
    """Una esfera verde hacia +Y tiene que caer a un cuarto del ancho: es la
    cuenta que el sitio hace para saber qué parte de la ciudad mira cada vidrio."""
    testigo = Montón('testigo', mat_liso('testigo', (0, 0, 0), emite=(0, 1, 0), fuerza=4000.0))
    testigo.bola((0, 420, 150), 40)
    o = testigo.cerrar()
    muestras = bpy.context.scene.cycles.samples
    bpy.context.scene.cycles.samples = 4
    px = sacar(ruta, 512, 128)
    bpy.context.scene.cycles.samples = muestras
    bpy.data.objects.remove(o)
    verde = px[..., 1] - (px[..., 0] + px[..., 2]) / 2
    fila, columna = np.unravel_index(np.argmax(verde), verde.shape)
    u, v = (columna + 0.5) / 512, (fila + 0.5) / 128
    altura = math.degrees(math.atan2(150 - 1.7, 420))
    v_esperado = (altura - LAT[0]) / (LAT[1] - LAT[0])
    print(f'[ciudad] el testigo cae en u {u:.3f} (se espera 0.250) y v {v:.3f} (se espera {v_esperado:.3f})')
    if abs(u - 0.25) > 0.02 or abs(v - v_esperado) > 0.04:
        raise SystemExit('[ciudad] ERROR: el panorama no está orientado como espera el sitio')


def resplandor(px):
    """El halo de las luces en la bruma: lo brillante se desparrama un poco."""
    def borroso(img, sigma):
        alto, ancho = img.shape[:2]
        fy, fx = np.fft.fftfreq(alto)[:, None], np.fft.fftfreq(ancho)[None, :]
        filtro = np.exp(-2 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
        return np.stack([np.fft.ifft2(np.fft.fft2(img[..., c]) * filtro).real for c in range(3)], axis=-1)

    rgb = px[..., :3].astype(np.float32)
    # Se trabaja en luz, no en sRGB: un halo sumado en sRGB sale gris.
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    brillo = np.clip(lin - 0.35, 0, None)
    # Arriba y abajo no son vecinos: se acolcha antes de filtrar.
    margen = 48
    acolchado = np.pad(brillo, ((margen, margen), (0, 0), (0, 0)), mode='edge')
    halo = 0.9 * borroso(acolchado, 3.0) + 0.7 * borroso(acolchado, 12.0)
    lin = np.clip(lin + halo[margen:-margen], 0, 1)
    rgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    fuera = px.copy()
    fuera[..., :3] = rgb
    fuera[..., 3] = 1
    return fuera


def guardar(px, ruta):
    alto, ancho = px.shape[:2]
    img = bpy.data.images.new(os.path.basename(ruta), ancho, alto)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.filepath_raw, img.file_format = ruta, 'PNG'
    img.save()
    bpy.data.images.remove(img)


def esfera_entera(px):
    """La franja puesta en su lugar dentro de la esfera completa: lo que Blender
    quiere como textura de entorno. Arriba sigue el cielo; abajo, la calle."""
    alto, ancho = px.shape[:2]
    alto_total = ancho // 2
    f0 = round((LAT[0] + 90) / 180 * alto_total)
    f1 = round((LAT[1] + 90) / 180 * alto_total)
    filas = np.clip(np.round(np.linspace(0, alto - 1, f1 - f0)).astype(int), 0, alto - 1)
    todo = np.empty((alto_total, ancho, 4), np.float32)
    todo[f0:f1] = px[filas]
    todo[f1:] = px[-1:].mean(axis=1, keepdims=True)
    todo[:f0] = px[:1] * 0.5
    todo[..., 3] = 1
    return todo


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(SALIDA, exist_ok=True)
    rng = np.random.default_rng(11)
    mundo()
    lotes = edificios(rng)
    calles(rng, lotes)
    rio_y_puente(rng)
    carteles(lotes)
    camara_panoramica()
    placa(_arg('--muestras', 96))
    print(f'[ciudad] {len(lotes)} edificios')

    comprobar_rumbo(os.path.join(SALIDA, 'ciudad-testigo.png'))
    ancho = _arg('--ancho', 4096)
    px = resplandor(sacar(os.path.join(SALIDA, 'ciudad-cruda.png'), ancho, ancho // 4))
    guardar(px, os.path.join(SALIDA, 'ciudad.png'))
    guardar(esfera_entera(px), os.path.join(SALIDA, 'ciudad-mundo.png'))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SALIDA, 'ciudad.blend'))
    print(f'[ciudad] listo en {SALIDA}')


main()
