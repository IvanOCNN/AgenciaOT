"""
El setup gamer: torre, monitor, teclado mecánico, mouse y auriculares.

Diseño propio, sin marcas: un equipo negro con luces magenta y celeste. La
torre va de costado contra la pared, como se la pone para lucirla: el vidrio
mira a quien se sienta y el frente, con sus tres ventiladores, al cuarto, que
es desde donde la ve la cámara del sitio.

La torre va a la izquierda de quien se sienta (+X), del otro lado del monitor
que la cámara de inicio: del lado -X tapaba la pantalla viva. Desde inicio el
monitor se ve casi de canto, así que el frente sigue a la vista.

El color se cambia de un solo lugar: `LOOK` elige entre los de `LOOKS` (negro,
el que eligió Fabri, o blanco), y `construir(..., look='blanco')` lo pisa para
una vez.

Quien lo usa está del lado +Y: la pantalla mira a +Y, como la de hoy en el
cuarto. El origen es el centro de la caja de hoy, y la base va en z = 0, que es
la tapa de la mesa. Lo que no se toca, medido en `cuarto.blend`:

- Caja: 0,573 de fondo × 0,590 de alto, ±2 cm; de ancho medía 0,987 y con la
  torre a la izquierda mide 1,4. La pared del frente queda en y = PARED: la de
  hoy se mete 2,5 cm; la propia no.
- La pantalla viva (`<nombre>_pantalla`, azulejo 6): centro PANTALLA, 0,465 ×
  0,265, inclinada 7,6° hacia atrás.
- Las teclas (`<nombre>_teclas`, una sola malla): `rincon_gamer` lleva el centro
  de su caja bajo las manos, y su z máxima a la altura de las manos. Con
  ALTO_TECLAS = 4,1 cm la base cae justo en la tapa de hoy (0,788).
"""

import math

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

from .comun import Pieza, T, piel, rect_redondo

PARED = -0.261
PANTALLA = (0.244, -0.2335, 0.323)
PANTALLA_ANCHO, PANTALLA_ALTO, PANTALLA_INCLINA = 0.465, 0.265, 7.6
TECLAS = (0.297, 0.221)
ALTO_TECLAS = 0.041
#: La alfombrilla, de punta a punta bajo el teclado y el mouse: x0, x1, y0, y1.
PAD = (-0.245, 0.490, 0.035, 0.300)
ALTO_PAD = 0.003
#: El centro de la torre, 3 cm a la izquierda del monitor (que mide 47,5 de ancho). Mide
#: 46 de fondo (en x), 22,5 de ancho y 57,8 de alto.
TORRE = (0.7415, -0.1415)
#: La cara de la torre que mira al monitor, por donde entran los cables.
TORRE_X0 = TORRE[0] - 0.23
#: Dónde cuelgan los auriculares: de un gancho bajo la mesa, a la izquierda de quien
#: juega. Parados sobre la mesa quedaban, desde la cámara gamer, junto a su cara.
AURICULARES = (0.90, 0.10)

#: Cada look: el gabinete y los periféricos, las teclas, las aspas, el color de
#: acento (auriculares, ribete, teclas sueltas) y las dos luces, que son claves
#: de `taller.brillar`. Con `luz_horneada` alumbra adentro de la torre.
LOOKS = {
    'blanco': {'gabinete': (0.6, 0.6, 0.62), 'teclas': (0.7, 0.7, 0.72), 'aspas': (0.4, 0.4, 0.43),
               'acento': (0.3, 0.07, 0.42), 'luz': 'acento4', 'luz_fria': 'frio', 'luz_horneada': (1.0, 0.28, 0.82)},
    'negro': {'gabinete': (0.045, 0.046, 0.052), 'teclas': (0.07, 0.072, 0.08), 'aspas': (0.1, 0.1, 0.11),
              'acento': (0.3, 0.07, 0.42), 'luz': 'acento4', 'luz_fria': 'frio', 'luz_horneada': (1.0, 0.28, 0.82)},
}
LOOK = 'negro'

PREVIA = {
    'nombre': 'setup',
    'titulo': 'SETUP GAMER',
    'actual': 'setup_',
    'tris': 9000,
    'puesto': 'puesto_gamer',
    'azulejo': 6,
    'sola': [((0.95, 1.25, 0.8), (-0.03, -0.02, 0.2), 35), ((-1.55, 0.55, 0.8), (-0.05, 0.0, 0.22), 35),
             ((-0.05, 0.95, 1.45), (-0.02, 0.02, 0.12), 35)],
    'contexto': [((-1.35, -3.55, 1.45), (-0.27, -4.75, 1.0), 45), ((-2.5, -4.35, 1.55), (-0.3, -4.72, 1.05), 40)],
}


def ubicar(lo, hi):
    """El centro de la caja de hoy, apoyado en la tapa de la mesa (`gamer_mesa`)."""
    return (-0.268, -4.739, 0.788), 0.0


# ---------------------------------------------------------------------------
# Materiales


def _materiales(look):
    """Lisos y sin metal: un metal se hornea negro. Los que ya tiene el cuarto se toman por nombre."""
    return {
        'look': look,
        'gabinete': T.mat('gamer_gabinete', look['gabinete'], 0.45),
        'tecla': T.mat('gamer_tecla', look['teclas'], 0.55),
        'grafito': T.mat('gamer_grafito', (0.05, 0.052, 0.058), 0.5),
        'negro': T.mat('plastico', (0.025, 0.025, 0.028), 0.5),
        'pad': T.mat('gamer_pad', (0.085, 0.088, 0.096), 0.95),
        'pcb': T.mat('gamer_pcb', (0.014, 0.016, 0.02), 0.45),
        'aluminio': T.mat('inox', (0.42, 0.43, 0.45), 0.35),
        'cromo': T.mat('cromo', (0.55, 0.56, 0.58), 0.3),
        'violeta': T.mat('gamer_acento', look['acento'], 0.5),
        'aspa': T.mat('gamer_aspa', look['aspas'], 0.4),
        'goma': T.mat('gamer_goma', (0.018, 0.018, 0.02), 0.85),
    }


def _material_pantalla():
    """El de las pantallas del cuarto; suelta, un reproductor de música de mentira."""
    m = bpy.data.materials.get('pantallas') or bpy.data.materials.get('pantalla_previa')
    if m:
        return m
    px = np.zeros((80, 128, 4), np.float32)
    px[..., :3], px[..., 3] = (0.07, 0.07, 0.08), 1
    px[20:68, 10:58, :3] = (0.85, 0.35, 0.55)
    px[58:61, 66:110, :3] = (0.9, 0.9, 0.9)
    px[50:53, 66:96, :3] = (0.55, 0.55, 0.58)
    px[14:16, 10:118, :3] = (0.3, 0.3, 0.32)
    px[14:16, 10:62, :3] = (0.12, 0.8, 0.38)
    m = bpy.data.materials.new('pantalla_previa')
    nodos = m.node_tree.nodes
    bsdf = nodos['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
    tex = nodos.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = T.imagen('pantalla_previa', px), 'Closest'
    m.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 2.5
    return m


# ---------------------------------------------------------------------------
# Formas sueltas, todas alrededor de Z; `_Malla` las orienta y las junta


def _orientar(v, eje, centro):
    x, y, z = v
    if eje == 'x':
        x, y, z = z, x, y
    elif eje == 'y':
        x, y, z = y, z, x
    return (x + centro[0], y + centro[1], z + centro[2])


class _Malla:
    """Junta formas en una sola malla: menos objetos y menos islas al hornear."""

    def __init__(self):
        self.vs, self.cs = [], []

    def sumar(self, forma, eje='z', centro=(0, 0, 0)):
        vs, cs = forma
        base = len(self.vs)
        self.vs += [_orientar(v, eje, centro) for v in vs]
        self.cs += [tuple(base + i for i in c) for c in cs]
        return self


def _caja(dims, centro=(0, 0, 0)):
    dx, dy, dz = (d / 2 for d in dims)
    cx, cy, cz = centro
    vs = [(cx + sx * dx, cy + sy * dy, cz + sz * dz) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    return vs, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]


def _anillo(r0, r1, a0, a1, lados=16, adentro=True, abajo=True):
    """Un aro de sección rectangular: de r0 a r1 y de a0 a a1."""
    vs, cs = [], []
    for k in range(lados):
        c, s = math.cos(2 * math.pi * k / lados), math.sin(2 * math.pi * k / lados)
        vs += [(r0 * c, r0 * s, a0), (r1 * c, r1 * s, a0), (r1 * c, r1 * s, a1), (r0 * c, r0 * s, a1)]
    for k in range(lados):
        a, b = 4 * k, 4 * ((k + 1) % lados)
        cs += [(a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b + 3, a + 3)]
        if adentro:
            cs.append((b, a, a + 3, b + 3))
        if abajo:
            cs.append((b + 1, a + 1, a, b))
    return vs, cs


def _tambor(r, a0, a1, lados=12, arriba=True, abajo=True, r1=None):
    r1 = r if r1 is None else r1
    vs, cs = [], []
    for k in range(lados):
        c, s = math.cos(2 * math.pi * k / lados), math.sin(2 * math.pi * k / lados)
        vs += [(r * c, r * s, a0), (r1 * c, r1 * s, a1)]
    for k in range(lados):
        a, b = 2 * k, 2 * ((k + 1) % lados)
        cs.append((a, b, b + 1, a + 1))
    if arriba:
        cs.append(tuple(2 * k + 1 for k in range(lados)))
    if abajo:
        cs.append(tuple(2 * k for k in range(lados - 1, -1, -1)))
    return vs, cs


def _marco_ventilador(lado, r, a0, a1, lados=16):
    """El marco de un ventilador: cuadrado por fuera, con las esquinas matadas, y redondo por dentro."""
    vs, cs = [], []
    for k in range(lados):
        t = math.pi / 4 + 2 * math.pi * k / lados
        c, s = math.cos(t), math.sin(t)
        q = lado / 2 / max(abs(c), abs(s)) * (0.94 if k % (lados // 4) == 0 else 1.0)
        vs += [(r * c, r * s, a0), (q * c, q * s, a0), (q * c, q * s, a1), (r * c, r * s, a1)]
    for k in range(lados):
        a, b = 4 * k, 4 * ((k + 1) % lados)
        cs += [(a + 1, b + 1, b + 2, a + 2), (a + 2, b + 2, b + 3, a + 3), (b + 1, a + 1, a, b), (b, a, a + 3, b + 3)]
    return vs, cs


def _aspas(n, r0, r1, alto, doble=True, fase=0.0, base=0.0, espesor=0.0008):
    """
    Las aspas: cada una, un cuadrilátero torcido. `doble` las hace de dos caras,
    separadas `espesor`: encimadas en el mismo lugar, el render elige cualquiera
    de las dos y `revisar.py` las da por agujeros.
    """
    vs, cs = [], []
    paso = 2 * math.pi / n
    for k in range(n):
        f = fase + k * paso
        pts = [(r0, f, base - alto / 2), (r0, f + 0.6 * paso, base + alto / 2),
               (r1, f + 0.95 * paso, base + alto / 2), (r1, f + 0.28 * paso, base - alto / 2)]
        pts = np.array([(r * math.cos(t), r * math.sin(t), z) for r, t, z in pts])
        # La normal de la cara que mira a +Z; la otra es su espejo.
        normal = np.cross(pts[3] - pts[0], pts[1] - pts[0])
        normal /= np.linalg.norm(normal)
        for vuelta in range(2 if doble else 1):
            i = len(vs)
            corrida = pts + normal * (espesor / 2 if doble else 0.0) * (1 if vuelta == 0 else -1)
            vs += [tuple(v) for v in corrida]
            cs.append((i, i + 3, i + 2, i + 1) if vuelta == 0 else (i, i + 1, i + 2, i + 3))
    return vs, cs


def _contorno(ancho, fondo, radio, z, centro=(0, 0), pasos=3):
    return [(centro[0] + x, centro[1] + y, z) for x, y in rect_redondo(ancho, fondo, radio, pasos)]


def _placa(anillos):
    """Una placa apoyada: las paredes entre `anillos` y la tapa de arriba, sin la de abajo."""
    vs, cs = piel(anillos, tapas=False)
    n = len(anillos[0])
    cs.append(tuple(range((len(anillos) - 1) * n, len(anillos) * n)))
    return vs, cs


# ---------------------------------------------------------------------------
# La alfombrilla


def _alfombrilla(p, m):
    x0, x1, y0, y1 = PAD
    centro, ancho, fondo = ((x0 + x1) / 2, (y0 + y1) / 2), x1 - x0, y1 - y0
    borde = 0.003
    vs, cs = _placa([_contorno(ancho - 2 * borde, fondo - 2 * borde, 0.011, 0.0015, centro),
                     _contorno(ancho - 2 * borde, fondo - 2 * borde, 0.011, ALTO_PAD, centro)])
    p.malla('pad', vs, cs, m['pad'], cerrada=True)
    # El ribete cosido, de color.
    vs, cs = piel([_contorno(ancho, fondo, 0.014, 0.0, centro), _contorno(ancho, fondo, 0.014, 0.002, centro),
                   _contorno(ancho - 2 * borde, fondo - 2 * borde, 0.011, 0.002, centro)], tapas=False)
    p.malla('pad_ribete', vs, cs, m['violeta'], cerrada=True)


# ---------------------------------------------------------------------------
# El monitor


def _monitor(p, m):
    a = math.radians(PANTALLA_INCLINA)
    eje = p.vacio('monitor', PANTALLA)
    eje.rotation_euler = (a, 0, 0)
    sw, sh = PANTALLA_ANCHO, PANTALLA_ALTO
    material = _material_pantalla()
    pantalla = p.plano('pantalla', sw, sh, (0, 0, 0), material, padre=eje, ot_sin_choque=True)
    if material.name == 'pantalla_previa':
        # Un plano que mira a +Y tiene la x al revés para quien lo mira.
        for d in pantalla.data.uv_layers[0].data:
            d.uv = (1 - d.uv[0], d.uv[1])

    borde, menton, radio = 0.005, 0.016, 0.006
    w, h, zc = sw + 2 * borde, sh + borde + menton, (borde - menton) / 2

    def anillo(ancho, alto, r, y, z0=0.0):
        return [(x, y, z + z0) for x, z in rect_redondo(ancho, alto, r, 2)]

    # El marco: un labio hasta el panel, el frente y el canto.
    vs, cs = piel([anillo(sw, sh, 0.0008, 0.0), anillo(sw, sh, 0.0008, 0.003),
                   anillo(w, h, radio, 0.003, zc), anillo(w, h, radio, -0.0005, zc)], tapas=False)
    p.malla('monitor_marco', vs, cs, m['negro'], padre=eje, cerrada=True)

    def pared(z):
        """Hasta dónde se puede ir para atrás a la altura z del panel: a 5 mm de la pared."""
        return (PARED + 0.005 - PANTALLA[1] + z * math.sin(a)) / math.cos(a)

    # La carcasa: fina en el canto, con la panza abajo, que es donde hay lugar.
    canto = -0.004
    bz0, bz1, bx = -0.125, 0.07, 0.19
    panza = [(x, pared(z), z) for x, _, z in anillo(2 * bx - 0.02, bz1 - bz0 - 0.02, 0.012, 0.0, (bz0 + bz1) / 2)]
    vs, cs = _placa([anillo(w, h, radio, -0.0005, zc), anillo(w, h, radio, canto, zc),
                     anillo(2 * bx, bz1 - bz0, 0.02, canto, (bz0 + bz1) / 2), panza])
    # Lo que mira a la pared, a medio centímetro, no lo ve nadie.
    p.malla('monitor_carcasa', vs, cs, m['gabinete'], padre=eje, cerrada=True, ot_quitar='-y')

    # El pie: una columna que entra en la panza y una base redondeada.
    cx = PANTALLA[0]
    cy = PARED + 0.007 + 0.014
    by = PARED + 0.007 + 0.095
    pie = _Malla()
    pie.sumar(piel([_contorno(0.075, 0.028, 0.008, 0.008, (cx, cy), 2), _contorno(0.062, 0.028, 0.008, 0.06, (cx, cy), 2),
                    _contorno(0.054, 0.026, 0.008, 0.215, (cx, cy), 2)], tapas=False))
    pie.sumar(_placa([_contorno(0.26, 0.19, 0.03, 0.0, (cx, by)), _contorno(0.26, 0.19, 0.03, 0.008, (cx, by)),
                      _contorno(0.252, 0.182, 0.026, 0.012, (cx, by))]))
    p.malla('monitor_pie', pie.vs, pie.cs, m['gabinete'], cerrada=True)


# ---------------------------------------------------------------------------
# El teclado


def _distribucion():
    """Un teclado sin pad numérico: [(x, y, ancho, acento)] en unidades de tecla,
    desde la esquina de atrás; `x` es el borde de la tecla e `y` su centro."""
    nav = [(15.25 + k, 1) for k in range(3)]
    filas = [
        [(0, 1)] + [(2 + k, 1) for k in range(4)] + [(6.5 + k, 1) for k in range(4)] + [(11 + k, 1) for k in range(4)] + nav,
        [(k, 1) for k in range(13)] + [(13, 2)] + nav,
        [(0, 1.5)] + [(1.5 + k, 1) for k in range(12)] + [(13.5, 1.5)] + nav,
        [(0, 1.75)] + [(1.75 + k, 1) for k in range(11)] + [(12.75, 2.25)],
        [(0, 2.25)] + [(2.25 + k, 1) for k in range(10)] + [(12.25, 2.75), (16.25, 1)],
        [(0, 1.25), (1.25, 1.25), (2.5, 1.25), (3.75, 6.25), (10, 1.25), (11.25, 1.25), (12.5, 1.25), (13.75, 1.25)] + nav,
    ]
    teclas = []
    for f, (fila, y) in enumerate(zip(filas, (0.5, 1.75, 2.75, 3.75, 4.75, 5.75))):
        for x, ancho in fila:
            acento = (f == 0 and x == 0) or (f == 3 and x == 12.75) or (f == 4 and x == 16.25) or (f == 5 and x >= 15)
            teclas.append((x, y, ancho, acento))
    return teclas


def _teclado(p, m):
    u, hueco, meter = 0.019, 0.0028, 0.0019
    h0, h1 = 0.0035, 0.012
    a = math.radians(5.0)
    ancho_u, fondo_u = 18.25, 6.25

    def sobre(x, y, h, o=(0, 0, 0)):
        """Del plano inclinado del teclado al setup: `y` hacia quien teclea, `h` sobre la placa."""
        return (o[0] + x, o[1] + y * math.cos(a) + h * math.sin(a), o[2] - y * math.sin(a) + h * math.cos(a))

    vs, cs, acentos = [], [], []
    for x, y, ancho, acento in _distribucion():
        # Para quien teclea, mirando a -Y, la derecha es -X: el teclado va espejado.
        kx, ky = -(x + ancho / 2 - ancho_u / 2) * u, (y - fondo_u / 2) * u
        bx, by = ancho * u / 2 - hueco / 2, u / 2 - hueco / 2
        b = len(vs)
        vs += [(kx + sx * bx, ky + sy * by, h0) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        vs += [(kx + sx * (bx - meter), ky + sy * (by - meter), h1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        acentos += [acento] * 5
        cs.append((b + 4, b + 5, b + 6, b + 7))
        cs += [(b + i, b + (i + 1) % 4, b + 4 + (i + 1) % 4, b + 4 + i) for i in range(4)]

    # El centro de la caja de las teclas va a TECLAS, y lo más alto a ALTO_TECLAS.
    crudo = np.array([sobre(*v) for v in vs])
    lo, hi = crudo.min(axis=0), crudo.max(axis=0)
    o = (TECLAS[0] - (lo[0] + hi[0]) / 2, TECLAS[1] - (lo[1] + hi[1]) / 2, ALTO_TECLAS - hi[2])
    teclas = p.malla('teclas', [sobre(*v, o) for v in vs], cs, [m['tecla'], m['violeta']], liso=False)
    for cara, acento in zip(teclas.data.polygons, acentos):
        cara.material_index = 1 if acento else 0

    # La carcasa: una cuña apoyada en la alfombrilla, con un reborde alrededor de la placa.
    wc, dc = ancho_u * u + 0.012, (fondo_u * u + 0.012) * math.cos(a)

    def placa_z(y):
        return o[2] - (y - o[1]) * math.tan(a)

    def aro(meter_, altura):
        return [(o[0] + x, o[1] + y, altura(o[1] + y)) for x, y in rect_redondo(wc - 2 * meter_, dc - 2 * meter_, 0.009 - meter_, 2)]

    vs, cs = piel([aro(0.002, lambda y: ALTO_PAD), aro(0.0, lambda y: ALTO_PAD + 0.003), aro(0.0, lambda y: placa_z(y) - 0.001),
                   aro(0.0015, lambda y: placa_z(y) + 0.002), aro(0.0045, lambda y: placa_z(y) + 0.002),
                   aro(0.0045, placa_z)], tapas=False)
    p.malla('teclado', vs, cs, m['gabinete'], cerrada=True)

    # La placa, que es la que alumbra entre las teclas: tres tramos, de magenta a celeste.
    x0, x1 = o[0] - wc / 2 + 0.0045, o[0] + wc / 2 - 0.0045
    y0, y1 = o[1] - dc / 2 + 0.0045, o[1] + dc / 2 - 0.0045
    for k, clave in enumerate((m['look']['luz_fria'], 'acento1', m['look']['luz'])):
        xa, xb = x0 + (x1 - x0) * k / 3, x0 + (x1 - x0) * (k + 1) / 3
        luz = p.malla(f'teclado_luz_{k}', [(xa, y0, placa_z(y0)), (xb, y0, placa_z(y0)), (xb, y1, placa_z(y1)), (xa, y1, placa_z(y1))],
                      [(0, 1, 2, 3)], m['negro'], liso=False)
        T.brillar(luz, clave)
    return o


# ---------------------------------------------------------------------------
# El mouse


def _mouse(p, m):
    e = p.vacio('mouse', (-0.105, 0.185, ALTO_PAD), math.radians(-7))
    largo, n = 0.122, 9
    # A lo largo, de la punta a la cola: (posición, medio ancho, alto).
    estaciones = np.array([(0.0, 0.012, 0.004), (0.03, 0.0215, 0.0115), (0.09, 0.0265, 0.0175), (0.22, 0.0295, 0.0255),
                           (0.42, 0.0288, 0.033), (0.62, 0.0305, 0.038), (0.8, 0.03, 0.0335), (0.92, 0.026, 0.024),
                           (0.975, 0.021, 0.015), (1.0, 0.012, 0.006)])

    def corte(t, escala=1.0, desde=0, hasta=n):
        w = float(np.interp(t, estaciones[:, 0], estaciones[:, 1])) * escala
        h = float(np.interp(t, estaciones[:, 0], estaciones[:, 2])) * escala
        return [(w * math.cos(math.pi * k / (n - 1)), (t - 0.5) * largo, h * math.sin(math.pi * k / (n - 1)) ** 0.6)
                for k in range(desde, hasta)]

    vs, cs = piel([corte(t) for t in estaciones[:, 0]])
    p.malla('mouse_cuerpo', vs, cs, m['gabinete'], padre=e, cerrada=True)

    alto = float(np.interp(0.2, estaciones[:, 0], estaciones[:, 2]))
    rueda = _Malla().sumar(_tambor(0.0105, -0.0034, 0.0034, 10), 'x', (0, (0.2 - 0.5) * largo, alto - 0.0055))
    p.malla('mouse_rueda', rueda.vs, rueda.cs, m['goma'], padre=e)

    # Una tira de luz que le da la vuelta a la cola.
    vs, cs = piel([corte(0.84, 1.025, 1, n - 1), corte(0.89, 1.025, 1, n - 1)], cerrado=False, tapas=False)
    T.brillar(p.malla('mouse_luz', vs, cs, m['negro'], padre=e, cerrada=True), m['look']['luz'])


# ---------------------------------------------------------------------------
# La torre


def _chasis():
    """
    El gabinete, de una pieza: una caja con el hueco de adentro abierto hacia el
    vidrio (+Y) y una ventana en el frente (-X) por donde se ven los ventiladores.
    """
    X0, X1, Y0, Y1, Z0, Z1 = -0.23, 0.23, -0.1125, 0.1125, 0.018, 0.578
    cx, cy0, cz = (-0.218, 0.218), -0.0775, (0.03, 0.566)
    wy, wz = (-0.068, 0.068), (0.145, 0.545)
    vs = [(x, y, z) for x in (X0, X1) for y in (Y0, Y1) for z in (Z0, Z1)]
    vs += [(x, Y1, z) for x in cx for z in cz]
    vs += [(x, cy0, z) for x in cx for z in cz]
    vs += [(X0, y, z) for y in wy for z in wz]
    vs += [(cx[0], y, z) for y in wy for z in wz]
    b = lambda i, j, k: i * 4 + j * 2 + k  # noqa: E731
    o = lambda i, k: 8 + i * 2 + k  # noqa: E731
    f = lambda i, k: 12 + i * 2 + k  # noqa: E731
    wo = lambda j, k: 16 + j * 2 + k  # noqa: E731
    wi = lambda j, k: 20 + j * 2 + k  # noqa: E731
    cs = [
        # Por fuera: la cara de la pared, la de atrás, el techo y el piso.
        (b(0, 0, 0), b(1, 0, 0), b(1, 0, 1), b(0, 0, 1)), (b(1, 0, 0), b(1, 1, 0), b(1, 1, 1), b(1, 0, 1)),
        (b(0, 0, 1), b(1, 0, 1), b(1, 1, 1), b(0, 1, 1)), (b(0, 0, 0), b(0, 1, 0), b(1, 1, 0), b(1, 0, 0)),
        # El marco del lado del vidrio.
        (b(0, 1, 0), b(1, 1, 0), o(1, 0), o(0, 0)), (b(1, 1, 0), b(1, 1, 1), o(1, 1), o(1, 0)),
        (b(1, 1, 1), b(0, 1, 1), o(0, 1), o(1, 1)), (b(0, 1, 1), b(0, 1, 0), o(0, 0), o(0, 1)),
        # El frente, alrededor de la ventana.
        (b(0, 0, 0), b(0, 1, 0), wo(1, 0), wo(0, 0)), (b(0, 1, 0), b(0, 1, 1), wo(1, 1), wo(1, 0)),
        (b(0, 1, 1), b(0, 0, 1), wo(0, 1), wo(1, 1)), (b(0, 0, 1), b(0, 0, 0), wo(0, 0), wo(0, 1)),
        # El hueco: la bandeja del fondo, la pared de atrás, el cielo y el piso.
        (f(0, 0), f(1, 0), f(1, 1), f(0, 1)), (o(1, 0), o(1, 1), f(1, 1), f(1, 0)),
        (o(0, 1), o(1, 1), f(1, 1), f(0, 1)), (o(0, 0), o(1, 0), f(1, 0), f(0, 0)),
        # La pared del frente por dentro, alrededor de la ventana.
        (f(0, 0), o(0, 0), wi(1, 0), wi(0, 0)), (o(0, 0), o(0, 1), wi(1, 1), wi(1, 0)),
        (o(0, 1), f(0, 1), wi(0, 1), wi(1, 1)), (f(0, 1), f(0, 0), wi(0, 0), wi(0, 1)),
        # El espesor de la ventana.
        (wo(0, 0), wo(1, 0), wi(1, 0), wi(0, 0)), (wo(1, 0), wo(1, 1), wi(1, 1), wi(1, 0)),
        (wo(1, 1), wo(0, 1), wi(0, 1), wi(1, 1)), (wo(0, 1), wo(0, 0), wi(0, 0), wi(0, 1)),
    ]
    return vs, cs


def _ventilador(marcos, aspas, aros, centro, eje, lado=0.12, grosor=0.025, fase=0.0):
    """Un ventilador de gabinete: marco, maza, siete aspas y el aro de luz."""
    marcos.sumar(_marco_ventilador(lado, lado * 0.468, -grosor / 2, grosor / 2), eje, centro)
    marcos.sumar(_tambor(lado * 0.16, -grosor * 0.36, grosor * 0.36, 10), eje, centro)
    aspas.sumar(_aspas(7, lado * 0.155, lado * 0.385, grosor * 0.3, fase=fase), eje, centro)
    aros.sumar(_anillo(lado * 0.39, lado * 0.462, -grosor * 0.42, grosor * 0.42, 16), eje, centro)


def _torre(p, m, luces):
    e = p.vacio('torre', (TORRE[0], TORRE[1], 0))
    vs, cs = _chasis()
    T.bisel(p.malla('torre_chasis', vs, cs, m['gabinete'], padre=e, cerrada=True), 0.0025, 2)

    chapa, negro, aspas, aluminio, placa = _Malla(), _Malla(), _Malla(), _Malla(), _Malla()
    magenta, frio = _Malla(), _Malla()

    # Las patas.
    patas = _Malla()
    for sx in (-1, 1):
        for sy in (-1, 1):
            patas.sumar(_tambor(0.024, 0.0, 0.019, 12, arriba=False, r1=0.027), 'z', (sx * 0.185, sy * 0.078, 0))
    p.malla('torre_patas', patas.vs, patas.cs, m['grafito'], padre=e)

    # El vidrio templado no se puede hacer (en el sitio no hay transparencia): se
    # sugiere con su borde negro y los cuatro tornillos.
    def cuadro(ancho, alto, r, y):
        return [(x, y, 0.298 + z) for x, z in rect_redondo(ancho, alto, r, 2)]

    vs, cs = piel([cuadro(0.454, 0.554, 0.008, 0.1125), cuadro(0.454, 0.554, 0.008, 0.1165),
                   cuadro(0.424, 0.524, 0.004, 0.1165), cuadro(0.424, 0.524, 0.004, 0.1125)], tapas=False)
    p.malla('torre_vidrio', vs, cs, m['negro'], padre=e, cerrada=True)
    tornillos = _Malla()
    for sx in (-1, 1):
        for sz in (-1, 1):
            tornillos.sumar(_tambor(0.0065, 0.1165, 0.1205, 8, abajo=False), 'y', (sx * 0.2195, 0, 0.298 + sz * 0.2695))
    p.malla('torre_tornillos', tornillos.vs, tornillos.cs, m['cromo'], padre=e)

    # Arriba: el filtro, el botón con su aro de luz y dos puertos.
    vs, cs = _placa([_contorno(0.33, 0.16, 0.012, 0.578, (0.035, 0)), _contorno(0.33, 0.16, 0.012, 0.5805, (0.035, 0))])
    p.malla('torre_filtro', vs, cs, m['grafito'], padre=e, cerrada=True)
    frio.sumar(_tambor(0.0125, 0.578, 0.5802, 12, abajo=False), 'z', (-0.192, 0, 0))
    boton = _Malla().sumar(_tambor(0.0085, 0.578, 0.5825, 10, abajo=False), 'z', (-0.192, 0, 0))
    p.malla('torre_boton', boton.vs, boton.cs, m['cromo'], padre=e)
    for sy in (-1, 1):
        negro.sumar(_caja((0.007, 0.014, 0.0022), (-0.192, sy * 0.036, 0.5791)))
    # Las rejillas del frente, a los lados de la ventana.
    for sy in (-1, 1):
        negro.sumar(_caja((0.0022, 0.012, 0.39), (-0.2311, sy * 0.091, 0.345)))

    # La caja de la fuente, abajo, con una tira de luz en el canto.
    T.bisel(p.caja('torre_fuente', (0.436, 0.182, 0.095), (0, 0.0135, 0.0775), m['gabinete'], padre=e, quitar='-x+x-y-z'), 0.003, 1)
    magenta.sumar(_caja((0.4, 0.004, 0.004), (0, 0.098, 0.127)))

    # Los tres ventiladores del frente y el de atrás.
    for k, z in enumerate((0.225, 0.345, 0.465)):
        _ventilador(chapa, aspas, magenta, (-0.2055, 0, z), 'x', fase=k * 0.4)
    _ventilador(chapa, aspas, frio, (0.2055, 0.01, 0.47), 'x', fase=0.2)

    # La placa madre contra la bandeja, con sus disipadores y las memorias.
    placa.sumar(_caja((0.245, 0.005, 0.305), (0.0775, -0.075, 0.3975)))
    for k in range(4):
        x = 0.012 - k * 0.009
        placa.sumar(_caja((0.006, 0.038, 0.135), (x, -0.0535, 0.4575)))
        magenta.sumar(_caja((0.0062, 0.006, 0.135), (x, -0.0315, 0.4575)))
    p.malla('torre_placa', placa.vs, placa.cs, m['pcb'], padre=e)
    aluminio.sumar(_caja((0.11, 0.026, 0.03), (0.075, -0.0595, 0.53)))
    aluminio.sumar(_caja((0.03, 0.026, 0.105), (0.155, -0.0595, 0.455)))
    aluminio.sumar(_caja((0.09, 0.009, 0.07), (0.015, -0.068, 0.325)))
    T.bisel(p.malla('torre_disipadores', aluminio.vs, aluminio.cs, m['aluminio'], padre=e, liso=False), 0.003, 1)
    negro.sumar(_caja((0.036, 0.045, 0.15), (0.182, -0.05, 0.47)))

    # La bomba de la refrigeración líquida, con su aro, y el radiador contra el techo.
    negro.sumar(_tambor(0.033, -0.0725, -0.03, 16, abajo=False), 'y', (0.075, 0, 0.455))
    frio.sumar(_anillo(0.02, 0.029, -0.031, -0.0282, 16, abajo=False), 'y', (0.075, 0, 0.455))
    negro.sumar(_caja((0.37, 0.12, 0.027), (0.015, 0.015, 0.5525)))
    chapa.sumar(_caja((0.37, 0.12, 0.025), (0.015, 0.015, 0.5265)))
    for k in range(3):
        magenta.sumar(_caja((0.1, 0.002, 0.006), (-0.105 + k * 0.12, 0.076, 0.5265)))

    # La placa de video, parada de cara al vidrio, con sus tres ventiladores.
    T.bisel(p.caja('torre_grafica', (0.315, 0.042, 0.125), (-0.0075, 0.041, 0.2125), m['grafito'], padre=e), 0.004, 2)
    for x in (-0.1125, -0.0075, 0.0975):
        c = (x, 0.062, 0.2125)
        negro.sumar(_anillo(0.043, 0.047, 0.0, 0.003, 12, abajo=False), 'y', c)
        negro.sumar(_tambor(0.013, 0.0, 0.0035, 8, abajo=False), 'y', c)
        aspas.sumar(_aspas(9, 0.013, 0.042, 0.0016, doble=False, base=0.0016), 'y', c)
    frio.sumar(_caja((0.26, 0.004, 0.004), (-0.0075, 0.058, 0.277)))
    for x in (-0.1, 0.085):
        negro.sumar(_caja((0.03, 0.02, 0.025), (x, 0.041, 0.1375)))

    p.malla('torre_ventiladores', chapa.vs, chapa.cs, m['gabinete'], padre=e)
    p.malla('torre_aspas', aspas.vs, aspas.cs, m['aspa'], padre=e)
    p.malla('torre_negro', negro.vs, negro.cs, m['negro'], padre=e)
    T.brillar(p.malla('torre_luz_magenta', magenta.vs, magenta.cs, m['negro'], padre=e), m['look']['luz'])
    T.brillar(p.malla('torre_luz_frio', frio.vs, frio.cs, m['negro'], padre=e), m['look']['luz_fria'])

    # Las mangueras de la bomba al radiador, y los cables de la placa y de la gráfica.
    for k in range(2):
        d = k * 0.017
        p.tubo(f'torre_manguera_{k}', [(0.1, -0.05, 0.47 + d), (0.15 + d * 0.6, -0.012, 0.485 + d), (0.178 + d * 0.5, 0.01, 0.539)],
               0.0065, m['negro'], padre=e, lados=6, definicion=4)
    p.tubo('torre_cable_placa', [(-0.04, -0.066, 0.42), (-0.072, -0.04, 0.42), (-0.1, -0.058, 0.42), (-0.102, -0.0775, 0.42)],
           0.011, m['gabinete'], padre=e, lados=6, definicion=3)
    p.tubo('torre_cable_grafica', [(-0.12, 0.041, 0.27), (-0.14, 0.03, 0.31), (-0.15, -0.03, 0.325), (-0.15, -0.0775, 0.31)],
           0.008, m['gabinete'], padre=e, lados=6, definicion=3)

    if luces:
        # Lo que hornea el resplandor de adentro: los aros solos alumbran poco.
        p.luz('torre_luz_frente', 'POINT', (-0.15, 0.02, 0.345), 1.6, m['look']['luz_horneada'], padre=e, shadow_soft_size=0.04)
        p.luz('torre_luz_bomba', 'POINT', (0.075, 0.0, 0.455), 0.7, (0.55, 0.78, 1.0), padre=e, shadow_soft_size=0.03)


# ---------------------------------------------------------------------------
# Los auriculares, colgados bajo la mesa


def _auriculares(p, m):
    # La vincha apoya en el gancho; el gancho se atornilla bajo el vidrio con un disco.
    bajo_mesa = -0.005 - 0.321
    e = p.vacio('auriculares', (AURICULARES[0], AURICULARES[1], bajo_mesa), math.radians(90))
    p.revolucion('soporte_base', [(0, 0), (0.02, 0), (0.023, 0.002), (0.023, 0.008), (0, 0.008)], m['gabinete'],
                 padre=e, lados=16, lugar=(0, -0.035, 0.313))
    p.tubo('soporte_cano', [(0, -0.035, 0.315), (0, -0.035, 0.28), (0, -0.026, 0.267), (0, 0.0, 0.264), (0, 0.03, 0.267),
                            (0, 0.04, 0.279)], 0.005, m['gabinete'], padre=e, lados=8, definicion=4)

    radio, zc = 0.085, 0.194

    def tramo(angulo, ancho, grosor, r):
        c, s = math.cos(angulo), math.sin(angulo)
        return [((r + dr) * c, dy, zc + (r + dr) * s) for dy, dr in ((-ancho / 2, -grosor / 2), (ancho / 2, -grosor / 2),
                                                                      (ancho / 2, grosor / 2), (-ancho / 2, grosor / 2))]

    # La vincha y, por dentro, su almohadilla.
    angulos = [math.radians(-12 + k * 204 / 12) for k in range(13)]
    vs, cs = piel([tramo(t, 0.022 + 0.01 * math.sin(max(0.0, t)) , 0.005, radio) for t in angulos])
    p.malla('auriculares_vincha', vs, cs, m['violeta'], padre=e, cerrada=True)
    vs, cs = piel([tramo(math.radians(50 + k * 80 / 4), 0.026, 0.008, radio - 0.0062) for k in range(5)])
    p.malla('auriculares_almohadilla', vs, cs, m['goma'], padre=e, cerrada=True)

    # Las dos copas: la tapa de color por fuera y la almohadilla hacia la oreja.
    tapas, almohadillas = _Malla(), _Malla()
    for lado in (-1, 1):
        centro = (lado * 0.083, 0, zc - 0.062)
        giro = 'x'
        tapa = _perfil_torneado([(0.0, 0.034), (0.026, 0.034), (0.038, 0.03), (0.044, 0.02), (0.044, 0.006)], 14)
        # Termina en el eje: la tela que tapa el parlante. Sin ella, por el hueco se ve la tapa del revés.
        almohadilla = _perfil_torneado([(0.044, 0.006), (0.047, 0.0), (0.045, -0.012), (0.034, -0.016), (0.024, -0.012), (0.024, 0.004),
                                        (0.0, 0.004)], 14)
        for malla, forma in ((tapas, tapa), (almohadillas, almohadilla)):
            vs, cs = forma
            malla.sumar(([(x, y * 1.12, z * lado) for x, y, z in vs], cs), giro, centro)
        # La horquilla que la cuelga de la vincha.
        tapas.sumar(_caja((0.006, 0.012, 0.05), (lado * 0.0855, 0, zc - 0.03)))
    p.malla('auriculares_copas', tapas.vs, tapas.cs, m['violeta'], padre=e, cerrada=True)
    p.malla('auriculares_orejeras', almohadillas.vs, almohadillas.cs, m['goma'], padre=e, cerrada=True)


def _perfil_torneado(perfil, lados):
    """Un torno alrededor de Z: `perfil` es [(radio, z)]. Radio 0 cierra en el eje."""
    vs, cs, anillos = [], [], []
    for r, z in perfil:
        if r <= 1e-6:
            anillos.append([len(vs)])
            vs.append((0.0, 0.0, z))
        else:
            anillos.append(list(range(len(vs), len(vs) + lados)))
            vs += [(r * math.cos(2 * math.pi * k / lados), r * math.sin(2 * math.pi * k / lados), z) for k in range(lados)]
    for a, b in zip(anillos, anillos[1:]):
        for i in range(lados):
            j = (i + 1) % lados
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                cs.append((a[0], b[i], b[j]))
            elif len(b) == 1:
                cs.append((a[i], a[j], b[0]))
            else:
                cs.append((a[i], a[j], b[j], b[i]))
    return vs, cs


# ---------------------------------------------------------------------------
# Los cables, que son los que hacen que parezca usado


def _cables(p, m, teclado):
    kx, ky = teclado[0], teclado[1]
    # El del teclado va a la torre por detrás del teclado y por fuera del pie del monitor.
    p.tubo('cable_teclado', [(kx, ky - 0.066, 0.02), (kx + 0.02, ky - 0.13, 0.0065), (0.42, -0.02, 0.0035), (0.465, -0.12, 0.0035),
                             (TORRE_X0 - 0.002, -0.2, 0.012)], 0.0028, m['gabinete'], lados=4, definicion=4)
    # El mouse es inalámbrico: en el sitio lo mueve la mano, y un cable quedaría tirado donde estaba.


def construir(nombre='setup', lugar=(0, 0, 0), giro=0.0, col=None, luces=True, look=None, **props):
    """
    Arma el setup y devuelve sus objetos, con el Empty primero. `luces` cuelga
    adentro de la torre las dos luces que hornean su resplandor. `look` es una
    clave de `LOOKS` o un diccionario con la misma forma; sin él, va `LOOK`. Lo que
    venga en `props` (`ot_resolucion=1.6`) se anota en cada malla.
    """
    p = Pieza(nombre, lugar, giro, col)
    look = look or LOOK
    m = _materiales(LOOKS[look] if isinstance(look, str) else look)
    _alfombrilla(p, m)
    _monitor(p, m)
    teclado = _teclado(p, m)
    _mouse(p, m)
    _torre(p, m, luces)
    _auriculares(p, m)
    _cables(p, m, teclado)
    for o in p.objetos:
        if o.type == 'MESH':
            for k, v in props.items():
                o[k] = v
    return p.objetos
