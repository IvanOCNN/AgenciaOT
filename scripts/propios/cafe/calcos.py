"""
Los calcos de la espresso: lo que va dibujado y no modelado. La escala de los
manómetros, los íconos de los botones, la placa y el logo de OT, las ranuras
de la rejilla y de los costados, los tornillos.

Cada hoja es un dibujo plano, en metros, de una cara de la máquina. Se arma
con formas de Blender —polígonos y texto—, se saca de frente con fondo
transparente y las cinco van a un solo atlas. `uv(hoja, a, b)` dice en qué
punto del atlas cae un punto de una hoja: con eso `espresso_objeto` le da a
cada cara su UV `calco`.

Ninguna marca ajena: el logo es el de `src/sitio/Marca.tsx`.
"""

import math
import os

import bmesh  # pyright: ignore[reportMissingImports]
import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

import cafe_comun as C
import espresso as E
import espresso_objeto as O

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

#: nombre: (a0, a1, b0, b1, píxeles por metro)
HOJAS = {
    'tablero': (-0.49, 0.49, -0.056, 0.056, 4100),
    'arriba': (-0.49, 0.49, -0.30, 0.30, 2000),
    'costado_der': (-0.30, 0.30, 0.0, 0.46, 1650),
    'costado_izq': (-0.30, 0.30, 0.0, 0.46, 1650),
    'espalda': (-0.49, 0.49, 0.0, 0.46, 1500),
}
ANCHO, SEP = 4096, 16

TINTA = (0.80, 0.76, 0.66)      # la serigrafía crema sobre lo oscuro
OSCURO = (0.016, 0.016, 0.018)
ROJO = (0.50, 0.04, 0.025)
VERDE = (0.08, 0.36, 0.17)
GRAFITO = C.COLORES['grafito'][0]


def plano():
    """Dónde cae cada hoja en el atlas: {nombre: (x, y, ancho, alto)}, desde abajo, y el alto total."""
    x, y, fila, lugares = SEP, SEP, 0, {}
    for nombre, (a0, a1, b0, b1, ppm) in HOJAS.items():
        w, h = round((a1 - a0) * ppm), round((b1 - b0) * ppm)
        if x + w + SEP > ANCHO:
            x, y, fila = SEP, y + fila + SEP, 0
        lugares[nombre] = (x, y, w, h)
        x, fila = x + w + SEP, max(fila, h)
    return lugares, y + fila + SEP


def uv(hoja, a, b):
    """El punto (a, b) de una hoja, en el atlas. Sin hoja, la esquina vacía."""
    lugares, alto = plano()
    if hoja is None:
        return (4 / ANCHO, 4 / alto)
    a0, _, b0, _, ppm = HOJAS[hoja]
    x, y, _, _ = lugares[hoja]
    return ((x + (a - a0) * ppm) / ANCHO, (y + (b - b0) * ppm) / alto)


# ---------------------------------------------------------------------------
# El lienzo


def _fuente():
    """La tipografía del sitio si Blender la lee; si no, la suya."""
    if 'calcos' not in _fuente.__dict__:
        _fuente.calcos = None
        for ruta in ('public/fonts/jetbrains-mono/jetbrains-mono-latin.woff2', 'public/fonts/helvena/helvena-variable.woff2'):
            try:
                _fuente.calcos = bpy.data.fonts.load(os.path.join(RAIZ, ruta))
                break
            except RuntimeError:
                continue
        print(f'[calcos] letra: {_fuente.calcos.name if _fuente.calcos else "la de Blender"}', flush=True)
    return _fuente.calcos


def polar(c, r, a):
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))


class Lienzo:
    """Formas planas, una encima de otra en el orden en que se dibujan."""

    def __init__(self):
        self.bm = bmesh.new()
        self.color = self.bm.loops.layers.float_color.new('Col')
        self.z = 0.0

    def poli(self, puntos, color):
        self.z += 1e-4
        f = self.bm.faces.new([self.bm.verts.new((x, y, self.z)) for x, y in puntos])
        for l in f.loops:
            l[self.color] = (*color, 1.0)

    def disco(self, c, r, color, n=48):
        self.poli([polar(c, r, 2 * math.pi * k / n) for k in range(n)], color)

    def anillo(self, c, r0, r1, color, a0=0.0, a1=2 * math.pi, n=64):
        a0, a1 = min(a0, a1), max(a0, a1)
        pasos = max(2, round(n * (a1 - a0) / (2 * math.pi)))
        for k in range(pasos):
            a, b = a0 + (a1 - a0) * k / pasos, a0 + (a1 - a0) * (k + 1) / pasos
            self.poli([polar(c, r0, a), polar(c, r1, a), polar(c, r1, b), polar(c, r0, b)], color)

    def linea(self, a, b, ancho, color):
        dx, dy = b[0] - a[0], b[1] - a[1]
        largo = math.hypot(dx, dy)
        nx, ny = -dy / largo * ancho / 2, dx / largo * ancho / 2
        self.poli([(a[0] + nx, a[1] + ny), (a[0] - nx, a[1] - ny), (b[0] - nx, b[1] - ny), (b[0] + nx, b[1] + ny)], color)

    def caja(self, c, dims, color, radio=0.0):
        w, h = dims[0] / 2, dims[1] / 2
        marco = [(c[0] - w, c[1] - h), (c[0] + w, c[1] - h), (c[0] + w, c[1] + h), (c[0] - w, c[1] + h)]
        self.poli(C.redondo(marco, radio) if radio else marco, color)

    def marca(self, c, ancho, color):
        """El logo: los dos triángulos de `Marca.tsx`, en su caja de 313 × 237."""
        s = ancho / 313
        for tri in (((206, 0), (313, 187), (159, 119)), ((0, 235), (201, 5), (104, 157))):
            self.poli([(c[0] + (x - 156.5) * s, c[1] - (y - 118.5) * s) for x, y in tri], color)

    def texto(self, s, c, alto, color, giro=0.0, espaciado=1.0):
        """Un renglón centrado en `c`; `alto` es el de las mayúsculas."""
        cu = bpy.data.curves.new('letra', 'FONT')
        cu.body, cu.size, cu.align_x, cu.space_character, cu.resolution_u = s, alto / 0.73, 'CENTER', espaciado, 4
        if _fuente():
            cu.font = _fuente()
        o = bpy.data.objects.new('letra', cu)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        co, si = math.cos(giro), math.sin(giro)
        for p in me.polygons:
            pts = [me.vertices[i].co for i in p.vertices]
            self.poli([(c[0] + q.x * co - (q.y - alto / 2) * si, c[1] + q.x * si + (q.y - alto / 2) * co) for q in pts], color)
            self.z -= 1e-4
        self.z += 1e-4
        bpy.data.meshes.remove(me)
        bpy.data.objects.remove(o)
        bpy.data.curves.remove(cu)

    def foto(self, hoja, ruta):
        """La hoja de frente, con fondo transparente: (alto, ancho, 4) desde abajo."""
        a0, a1, b0, b1, ppm = HOJAS[hoja]
        w, h = round((a1 - a0) * ppm), round((b1 - b0) * ppm)
        me = bpy.data.meshes.new(f'calco_{hoja}')
        self.bm.to_mesh(me)
        self.bm.free()
        m = bpy.data.materials.new(f'calco_{hoja}')
        t = m.node_tree
        t.nodes.clear()
        atributo, emision, salida = (t.nodes.new(k) for k in ('ShaderNodeAttribute', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial'))
        atributo.attribute_name = 'Col'
        t.links.new(atributo.outputs['Color'], emision.inputs['Color'])
        t.links.new(emision.outputs[0], salida.inputs['Surface'])
        me.materials.append(m)

        esc = bpy.data.scenes.new(f'calco_{hoja}')
        esc.collection.objects.link(bpy.data.objects.new(f'calco_{hoja}', me))
        d = bpy.data.cameras.new(f'calco_{hoja}')
        d.type, d.ortho_scale, d.clip_end = 'ORTHO', max(a1 - a0, b1 - b0), 100
        cam = bpy.data.objects.new(f'calco_{hoja}_cam', d)
        cam.location = ((a0 + a1) / 2, (b0 + b1) / 2, 10)
        esc.collection.objects.link(cam)
        esc.camera = cam
        esc.render.engine, esc.cycles.device, esc.cycles.samples = 'CYCLES', 'CPU', 24
        esc.cycles.use_denoising, esc.cycles.use_adaptive_sampling = False, False
        esc.render.film_transparent = True
        esc.view_settings.view_transform, esc.view_settings.look = 'Standard', 'None'
        esc.render.resolution_x, esc.render.resolution_y, esc.render.resolution_percentage = w, h, 100
        esc.render.image_settings.file_format, esc.render.image_settings.color_mode = 'PNG', 'RGBA'
        esc.render.filepath = ruta
        bpy.ops.render.render(write_still=True, scene=esc.name)
        bpy.data.scenes.remove(esc)
        img = bpy.data.images.load(ruta)
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        return px.reshape(h, w, 4)


# ---------------------------------------------------------------------------
# Los dibujos


def _manometro(l, c, tope, mayores, menores, aguja, verde, rojo):
    """Una esfera de 270°: de abajo a la izquierda, por arriba, hasta abajo a la derecha."""
    def ang(t):
        return math.radians(225 - 270 * t)

    l.disco(c, O.R_ARO, C.COLORES['esfera'][0])
    l.anillo(c, 0.0236, 0.0258, VERDE, ang(verde[1]), ang(verde[0]))
    l.anillo(c, 0.0236, 0.0258, ROJO, ang(rojo[1]), ang(rojo[0]))
    l.anillo(c, 0.0222, 0.0230, OSCURO, ang(1), ang(0))
    for k in range(mayores * menores + 1):
        t, mayor = k / (mayores * menores), k % menores == 0
        l.linea(polar(c, 0.0176 if mayor else 0.0200, ang(t)), polar(c, 0.0229, ang(t)), 0.0013 if mayor else 0.0006, OSCURO)
        if mayor:
            l.texto(str(round(tope * t)), polar(c, 0.0132, ang(t)), 0.0050, OSCURO)
    l.texto('bar', (c[0], c[1] - 0.0128), 0.0032, OSCURO)
    l.marca((c[0], c[1] + 0.0072), 0.0062, OSCURO)
    a = ang(aguja)
    punta, cola = polar(c, 0.0212, a), polar(c, -0.0062, a)
    lado = (-math.sin(a) * 0.0012, math.cos(a) * 0.0012)
    l.poli([(cola[0] + lado[0], cola[1] + lado[1]), (cola[0] - lado[0], cola[1] - lado[1]), punta], ROJO)
    l.disco(c, 0.0030, OSCURO, 20)
    l.disco((c[0] - 0.0008, c[1] + 0.0008), 0.0009, (0.30, 0.30, 0.31), 12)


def _taza(l, c, k=1.0):
    w, h = 0.0030 * k, 0.0024 * k
    l.poli([(c[0] - w, c[1] + h), (c[0] + w, c[1] + h), (c[0] + 0.68 * w, c[1] - h), (c[0] - 0.68 * w, c[1] - h)], OSCURO)
    l.anillo((c[0] + w, c[1] + 0.2 * h), 0.0009 * k, 0.0017 * k, OSCURO, -math.pi / 2, math.pi / 2, 24)
    l.linea((c[0] - 1.25 * w, c[1] - h - 0.0010 * k), (c[0] + 1.25 * w, c[1] - h - 0.0010 * k), 0.0008 * k, OSCURO)


def hoja_tablero(l):
    escalas = ((3, 3, 4, 0.40, (0.30, 0.50), (0.84, 1.0)), (16, 4, 4, 0.56, (0.47, 0.66), (0.84, 1.0)))
    for c, datos in zip(O.MANOMETROS, escalas):
        _manometro(l, c, *datos)

    for k, x in enumerate(E.GRUPOS):
        uno, dos, tres = ((x + d, O.V_BOTON) for d in O.BOTONES)
        _taza(l, (uno[0] - 0.0004, uno[1] + 0.0004))
        _taza(l, (dos[0] - 0.0027, dos[1] + 0.0003), 0.66)
        _taza(l, (dos[0] + 0.0023, dos[1] + 0.0003), 0.66)
        l.anillo(tres, 0.0030, 0.0043, OSCURO, n=32)
        l.disco(tres, 0.0013, OSCURO, 16)
        l.anillo((x + O.PILOTO, O.V_BOTON), 0.0066, 0.0078, OSCURO, n=32)
        l.linea((x - 0.056, 0.0050), (x + 0.056, 0.0050), 0.0010, TINTA)
        l.texto(f'GRUPO {k + 1}', (x, -0.0068), 0.0075, TINTA, espaciado=1.15)

    for x in O.PERILLAS:
        l.marca((x, 0.0), 0.0170, TINTA)
        for i in range(7):
            l.disco(polar((x, 0.0), 0.0315, math.radians(215 - 250 * i / 6)), 0.0009 + 0.00025 * i, TINTA, 16)
        l.texto('VAPOR', (x, -0.0432), 0.0068, TINTA, espaciado=1.15)

    u, v = O.LLAVE
    l.linea((u, v + 0.0040), (u, v + 0.0092), 0.0013, TINTA)
    l.anillo((u, v - 0.0066), 0.0019, 0.0030, TINTA, n=24)

    (pu, pv), (pa, pb) = O.PLACA
    l.caja((pu, pv), (pa - 0.0030, pb - 0.0030), OSCURO, 0.0022)
    l.caja((pu, pv), (pa - 0.0046, pb - 0.0046), C.COLORES['laton'][0], 0.0016)
    l.marca((pu - 0.0360, pv), 0.0172, OSCURO)
    l.texto('OT WEB', (pu + 0.0125, pv), 0.0098, OSCURO, espaciado=1.1)


def _ranuras(l, x0, x1, y0, y1, dims, paso_x, paso_y):
    filas = int((y1 - y0) / paso_y) + 1
    for j in range(filas):
        y = y0 + j * paso_y
        x = x0 + dims[0] / 2 + (paso_x / 2 if j % 2 else 0.0)
        while x + dims[0] / 2 <= x1:
            l.caja((x, y), dims, OSCURO, dims[1] * 0.48)
            x += paso_x


def hoja_arriba(l):
    """Desde arriba: las ranuras de la chapa del pozo y las de la rejilla de goteo."""
    _ranuras(l, -0.462, 0.462, -0.120, 0.262, (0.050, 0.0062), 0.066, 0.0165)
    _ranuras(l, -0.455, 0.455, -0.270, -0.080, (0.058, 0.0072), 0.072, 0.0185)
    for a, b in (((-0.4745, -0.2805), (0.4745, -0.2805)), ((-0.4745, -0.0705), (0.4745, -0.0705)),
                 ((-0.4745, -0.2805), (-0.4745, -0.0705)), ((0.4745, -0.2805), (0.4745, -0.0705))):
        l.linea(a, b, 0.0014, OSCURO)


def _tornillo(l, c, r=0.0058):
    l.disco(c, r + 0.0010, OSCURO, 20)
    l.disco(c, r, (0.33, 0.33, 0.34), 20)
    l.linea((c[0] - r * 0.62, c[1] - r * 0.30), (c[0] + r * 0.62, c[1] + r * 0.30), r * 0.30, OSCURO)


def hoja_costado(l, s):
    """Un costado, mirado de afuera: `s` es +1 a la derecha de la máquina y -1 a la izquierda."""
    y = s * 0.110
    l.marca((y, 0.345), 0.125, GRAFITO)
    l.texto('OT WEB', (y, 0.262), 0.021, GRAFITO, espaciado=1.2)
    for k in range(6):
        z = 0.085 + 0.016 * k
        l.caja((y, z), (0.120, 0.0074), OSCURO, 0.0035)
        l.linea((y - 0.054, z - 0.0050), (y + 0.054, z - 0.0050), 0.0012, (0.90, 0.84, 0.70))
    for a, b in ((-0.250, 0.055), (0.243, 0.055), (0.272, 0.420), (-0.160, 0.420)):
        _tornillo(l, (s * a, b))


def hoja_espalda(l):
    """La espalda, mirada de atrás: las ranuras, la chapa de datos, las entradas."""
    for a in (-0.20, 0.13):
        for k in range(5):
            l.caja((a, 0.315 + 0.017 * k), (0.170, 0.0074), OSCURO, 0.0035)
    l.caja((0.375, 0.345), (0.094, 0.056), OSCURO, 0.003)
    l.caja((0.375, 0.345), (0.090, 0.052), (0.56, 0.57, 0.58), 0.002)
    l.marca((0.346, 0.357), 0.016, OSCURO)
    l.texto('OT WEB', (0.390, 0.357), 0.0070, OSCURO, espaciado=1.1)
    for k, largo in enumerate((0.070, 0.052, 0.062)):
        l.linea((0.338, 0.341 - 0.0075 * k), (0.338 + largo, 0.341 - 0.0075 * k), 0.0016, (0.20, 0.20, 0.21))
    l.disco((-0.360, 0.105), 0.0170, OSCURO, 28)
    l.disco((-0.360, 0.105), 0.0105, (0.10, 0.10, 0.105), 24)
    l.disco((-0.300, 0.105), 0.0115, OSCURO, 24)
    l.disco((-0.300, 0.105), 0.0085, C.COLORES['laton'][0], 20)
    for a in (-0.462, 0.462):
        for b in (0.062, 0.188, 0.282, 0.418):
            _tornillo(l, (a, b), 0.0050)


def dibujar(ruta, carpeta):
    """Dibuja las cinco hojas y las deja en un atlas: un PNG con transparencia."""
    lugares, alto = plano()
    atlas = np.zeros((alto, ANCHO, 4), np.float32)
    dibujos = {'tablero': hoja_tablero, 'arriba': hoja_arriba, 'costado_der': lambda l: hoja_costado(l, 1.0),
               'costado_izq': lambda l: hoja_costado(l, -1.0), 'espalda': hoja_espalda}
    for nombre, dibujo in dibujos.items():
        l = Lienzo()
        dibujo(l)
        x, y, w, h = lugares[nombre]
        atlas[y:y + h, x:x + w] = l.foto(nombre, os.path.join(carpeta, f'calco-{nombre}.png'))

    # Lo transparente toma el color del vecino: sin esto, al filtrar, cada dibujo se bordea de negro.
    cubre = atlas[..., 3] > 0.004
    color = atlas[..., :3]
    for _ in range(3):
        suma, cuantos = np.zeros_like(color), np.zeros(cubre.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            vecino = np.roll(cubre, (dy, dx), (0, 1))
            suma += np.roll(color, (dy, dx), (0, 1)) * vecino[..., None]
            cuantos += vecino
        nuevos = ~cubre & (cuantos > 0)
        color[nuevos] = suma[nuevos] / cuantos[nuevos][:, None]
        cubre |= nuevos

    img = bpy.data.images.new('calcos', ANCHO, alto, alpha=True)
    img.pixels.foreach_set(atlas.ravel())
    img.filepath_raw, img.file_format = ruta, 'PNG'
    img.save()
    bpy.data.images.remove(img)
    print(f'[calcos] {os.path.basename(ruta)}: {ANCHO} × {alto}', flush=True)
    return ruta
