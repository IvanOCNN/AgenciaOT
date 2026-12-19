"""
Las texturas del estudio que se repiten, pintadas al estilo PS1: chicas, con
paleta corta y el desgaste en el dibujo. Ver specs/escena.md, "Las texturas
son PS1".

Cada una se pinta píxel a píxel —tabla por tabla, ladrillo por ladrillo— y al
final se lleva a su paleta, de 5 a 14 colores elegidos a mano, con una trama
Bayer suave, como un CLUT de la consola.

**La fuente es el PNG**, no esta función: `origen/texturas/<nombre>.png`, que
se versiona y se puede retocar a mano (Blender en Texture Paint, o cualquier
editor de píxeles). `armar-cuarto.py` usa ese PNG si existe. Para volver a
pintar desde acá, lo que pisa los retoques:

    "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" scripts/texturas.py [nombre…]

Cada función devuelve alto × ancho × 4 en sRGB con la fila 0 abajo, como
Blender guarda las imágenes. `TODAS` dice el lado y cuántos metros cubre cada
una antes de repetirse. Todas cierran sin costura: lo que se dibuja da la
vuelta por los bordes.
"""

import os
import struct
import sys
import zlib

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = os.path.join(RAIZ, 'origen', 'texturas')

#: nombre → (función, (alto, ancho), metros que cubre una repetición)
TODAS = {}


def _textura(alto, ancho, metros):
    def registrar(f):
        TODAS[f.__name__] = (f, (alto, ancho), metros)
        return f
    return registrar


# ---------------------------------------------------------------------------
# El pincel


def hexa(*cs):
    return np.array([[int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] for c in cs], np.float32)


def ruido(n, m=None, beta=2.0, semilla=0, ax=1.0, ay=1.0):
    """Manchas que cierran sin costura; sólo para la nube de fondo, nunca para el dibujo."""
    m = m or n
    rng = np.random.default_rng(semilla)
    fy = np.fft.fftfreq(n)[:, None] * n * ay
    fx = np.fft.fftfreq(m)[None, :] * m * ax
    f = np.hypot(fx, fy)
    f[0, 0] = 1.0
    amp = f ** (-beta / 2.0)
    amp[0, 0] = 0.0
    campo = np.fft.ifft2(amp * np.exp(2j * np.pi * rng.random((n, m)))).real
    campo -= campo.mean()
    campo /= campo.std() + 1e-9
    return campo.astype(np.float32)


class Lienzo:
    """Un lienzo que da la vuelta: lo que sale por un borde entra por el otro."""

    def __init__(self, alto, ancho, fondo):
        self.h, self.w = alto, ancho
        self.c = np.broadcast_to(np.asarray(fondo, np.float32), (alto, ancho, 3)).copy()

    def punto(self, y, x, color, alfa=1.0):
        y, x = int(y) % self.h, int(x) % self.w
        self.c[y, x] = self.c[y, x] * (1 - alfa) + np.asarray(color, np.float32) * alfa

    def tono(self, y, x, k):
        """Aclara (k > 1) u oscurece (k < 1) un píxel."""
        y, x = int(y) % self.h, int(x) % self.w
        self.c[y, x] *= k

    def rect(self, y, x, alto, ancho, color, alfa=1.0):
        ys = np.arange(y, y + alto) % self.h
        xs = np.arange(x, x + ancho) % self.w
        zona = self.c[np.ix_(ys, xs)]
        self.c[np.ix_(ys, xs)] = zona * (1 - alfa) + np.asarray(color, np.float32) * alfa

    def rect_tono(self, y, x, alto, ancho, k):
        ys = np.arange(y, y + alto) % self.h
        xs = np.arange(x, x + ancho) % self.w
        self.c[np.ix_(ys, xs)] *= k

    def linea(self, y0, x0, y1, x1, color=None, alfa=1.0, k=None):
        """Bresenham. Con `k` multiplica en vez de pintar."""
        y0, x0, y1, x1 = int(round(y0)), int(round(x0)), int(round(y1)), int(round(x1))
        dy, dx = abs(y1 - y0), abs(x1 - x0)
        sy, sx = (1 if y1 > y0 else -1), (1 if x1 > x0 else -1)
        err = dx - dy
        while True:
            if k is not None:
                self.tono(y0, x0, k)
            else:
                self.punto(y0, x0, color, alfa)
            if (y0, x0) == (y1, x1):
                break
            e2 = 2 * err
            if e2 > -dy:
                err -= dy
                x0 += sx
            if e2 < dx:
                err += dx
                y0 += sy

    def distancia(self, cy, cx):
        """La distancia de cada píxel a (cy, cx), dando la vuelta, por eje."""
        y = np.arange(self.h)[:, None] - cy
        x = np.arange(self.w)[None, :] - cx
        y = (y + self.h / 2) % self.h - self.h / 2
        x = (x + self.w / 2) % self.w - self.w / 2
        return y.astype(np.float32), x.astype(np.float32)

    def mancha(self, cy, cx, ry, rx, k, borde=None):
        """Una mancha de bordes rotos que multiplica por `k` adentro."""
        y, x = self.distancia(cy, cx)
        d = np.hypot(y / ry, x / rx)
        if borde is not None:
            d = d + 0.25 * borde
        dentro = d < 1.0
        self.c[dentro] *= k

    def mezclar(self, mascara, color, alfa):
        a = (np.asarray(mascara, np.float32) * alfa)[..., None]
        self.c = self.c * (1 - a) + np.asarray(color, np.float32) * a


BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) + 0.5) / 16 - 0.5


def paletizar(rgb, paleta, trama=0.03):
    """Lleva cada píxel al color más cercano de la paleta, con trama Bayer 4×4."""
    h, w, _ = rgb.shape
    b = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w]
    x = rgb + trama * b[..., None]
    peso = np.array([0.35, 0.5, 0.15], np.float32)
    d = (((x[:, :, None, :] - paleta[None, None]) ** 2) * peso).sum(-1)
    return paleta[np.argmin(d, axis=-1)]


def _final(rgb, paleta, trama=0.03):
    """Paletiza, da vuelta (la fila 0 abajo, como Blender) y agrega el alfa."""
    q = paletizar(np.clip(rgb, 0, 1), paleta, trama)[::-1]
    px = np.ones((*q.shape[:2], 4), np.float32)
    px[..., :3] = q
    return px


def cortes(rng, total, minimo, maximo):
    """Largos al azar entre `minimo` y `maximo` que suman `total` justo."""
    largos = []
    while sum(largos) < total:
        largos.append(int(rng.integers(minimo, maximo + 1)))
    sobra = sum(largos) - total
    largos[-1] -= sobra
    if largos[-1] < minimo:
        ultimo = largos.pop()
        largos[-1] += ultimo
    return largos


# ---------------------------------------------------------------------------
# Las texturas


@_textura(256, 256, 2.56)
def piso(semilla=1):
    """Tablas de roble de 16 cm a 1 px por cm: veta, catedrales, nudos, clavos y rayones."""
    rng = np.random.default_rng(semilla)
    tonos = hexa('#7a5236', '#835a3a', '#8c6342', '#74492f', '#916a46', '#6c4630')
    L = Lienzo(256, 256, tonos[0])
    alto = 16
    for f in range(256 // alto):
        y0 = f * alto
        x = int(rng.integers(0, 256))
        for largo in cortes(rng, 256, 64, 128):
            base = tonos[rng.integers(0, len(tonos))] * rng.uniform(0.94, 1.06)
            L.rect(y0, x, alto, largo, base)
            # La veta: tres a cinco hebras onduladas, más oscuras.
            for _ in range(int(rng.integers(3, 6))):
                yv = rng.uniform(2, alto - 2)
                amp, frec, fase = rng.uniform(0.3, 1.6), rng.uniform(0.6, 2.2), rng.uniform(0, 6.3)
                k = rng.uniform(0.82, 0.92)
                for i in range(largo):
                    if rng.random() < 0.82:
                        L.tono(y0 + yv + amp * np.sin(frec * 2 * np.pi * i / largo + fase), x + i, k)
            # Una catedral: arcos anidados que se abren hacia una punta.
            if rng.random() < 0.6:
                cx = x + rng.uniform(0.25, 0.75) * largo
                cy = y0 + rng.uniform(5, 11)
                abre = rng.uniform(0.012, 0.03) * (1 if rng.random() < 0.5 else -1)
                for anillo in range(int(rng.integers(2, 4))):
                    for i in range(-largo // 3, largo // 3):
                        yy = cy + abre * i * i + anillo * 2.2 * np.sign(abre) * -1
                        if y0 + 2 <= yy <= y0 + alto - 2:
                            L.tono(yy, cx + i, 0.8)
            # Un nudo, a veces.
            if rng.random() < 0.3:
                ny, nx = y0 + rng.integers(4, 12), x + rng.integers(6, largo - 6)
                L.rect(ny - 1, nx - 2, 3, 5, base * 0.7)
                L.rect(ny, nx - 1, 1, 3, base * 0.5)
                L.tono(ny - 2, nx - 1, 0.85)
                L.tono(ny + 2, nx + 1, 0.85)
            # La junta de punta: línea oscura y, al lado, el canto con luz.
            L.rect_tono(y0, x, alto, 1, 0.45)
            L.rect_tono(y0, x + 1, alto, 1, 1.12)
            # Dos clavos.
            for cy in (4, alto - 5):
                L.punto(y0 + cy, x + 3, base * 0.38)
            x += largo
        # La junta larga.
        L.rect_tono(y0, 0, 1, 256, 0.42)
        L.rect_tono(y0 + 1, 0, 1, 256, 1.1)
        L.rect_tono(y0 + alto - 1, 0, 1, 256, 0.9)
    # Rayones de uso: cortos, casi horizontales, más claros (la madera de abajo).
    for _ in range(70):
        y, x, largo = rng.integers(0, 256), rng.integers(0, 256), rng.integers(4, 14)
        L.linea(y, x, y + rng.integers(-2, 3), x + largo, k=1.13)
    # Algún golpe oscuro.
    for _ in range(14):
        L.mancha(rng.integers(0, 256), rng.integers(0, 256), 1.2, rng.uniform(1.2, 2.6), 0.8)
    L.c *= (1 + 0.05 * ruido(256, beta=2.6, semilla=semilla))[..., None] * 1.08
    paleta = hexa('#2e1d14', '#46301f', '#5a3c27', '#66452d', '#714d33', '#7b553a', '#855d3e', '#8f6644',
                  '#98704b', '#a37a52', '#ad865d', '#b9946a')
    return _final(L.c, paleta)


@_textura(256, 256, 2.4)
def ladrillo(semilla=7):
    """Ladrillo visto de 24 × 6,5 cm, trabado: 32 hiladas de 8 px, cantos con luz, despuntes y salitre."""
    rng = np.random.default_rng(semilla)
    junta = hexa('#77726a')[0]
    L = Lienzo(256, 256, junta)
    tonos = hexa('#7a3b2c', '#6b3126', '#86452f', '#5c2a24', '#8a4c39', '#73372b', '#64302a', '#91553b')
    for f in range(32):
        y0 = f * 8
        x = int(rng.integers(0, 256)) if f % 2 == 0 else x_par + 13  # noqa: F821
        if f % 2 == 0:
            x_par = x
        for largo in cortes(rng, 256, 24, 27):
            base = tonos[rng.integers(0, len(tonos))] * rng.uniform(0.92, 1.08)
            if rng.random() < 0.06:
                base = base * 0.62  # quemado
            # El ladrillo: 7 de alto, menos la junta de la derecha.
            L.rect(y0 + 1, x + 1, 7, largo - 1, base)
            # Arriba agarra luz; abajo, sombra.
            L.rect(y0 + 1, x + 1, 1, largo - 1, base * 1.16)
            L.rect(y0 + 7, x + 1, 1, largo - 1, base * 0.78)
            L.rect(y0 + 1, x + largo - 1, 7, 1, base * 0.88)
            # Motas: unos píxeles más claros u oscuros.
            for _ in range(int(rng.integers(3, 8))):
                L.tono(y0 + rng.integers(2, 7), x + rng.integers(2, largo - 1), rng.choice([0.82, 0.88, 1.12]))
            # Despuntes: falta una esquina y se ve la junta.
            if rng.random() < 0.25:
                ex = x + 1 if rng.random() < 0.5 else x + largo - 2
                ey = y0 + 1 if rng.random() < 0.5 else y0 + 7
                L.punto(ey, ex, junta * 0.8)
                if rng.random() < 0.5:
                    L.punto(ey, ex + (1 if ex == x + 1 else -1), junta * 0.85)
            # Salitre: blanco en trama sobre la mitad de abajo.
            if rng.random() < 0.07:
                for _ in range(int(rng.integers(5, 12))):
                    L.punto(y0 + rng.integers(4, 8), x + rng.integers(1, largo - 1), (0.78, 0.74, 0.68), 0.55)
            # Una fisura, rara.
            if rng.random() < 0.04:
                cx = x + rng.integers(5, largo - 5)
                L.linea(y0 + 1, cx, y0 + 7, cx + rng.integers(-2, 3), k=0.6)
            x += largo
        # La junta de abajo, a la sombra del ladrillo.
        L.rect_tono(y0, 0, 1, 256, 1.0)
    for f in range(32):
        L.rect_tono(f * 8, 0, 1, 256, 0.92)
    # Hollín que baja, en manchas grandes.
    L.c *= (1 + 0.07 * ruido(256, beta=2.4, semilla=semilla + 1, ay=0.6))[..., None]
    paleta = hexa('#2c1714', '#3f1f19', '#52261e', '#622e23', '#703628', '#7d3e2d', '#8a4834',
                  '#97543c', '#a56346', '#5b5650', '#6f6a62', '#827d74', '#9a948a', '#b8b0a2')
    return _final(L.c, paleta, trama=0.035)


@_textura(128, 128, 1.5)
def hormigon(semilla=5):
    """Un paño de hormigón de encofrado: las tablas marcadas, cuatro pasadores con su chorreadura y poros."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(128, 128, (0.79, 0.785, 0.77))
    # Las tablas del encofrado, de 9,4 cm: cada una de otro tono, con alguna hebra.
    for t in range(16):
        L.rect_tono(t * 8, 0, 8, 128, rng.uniform(0.97, 1.03))
        L.rect_tono(t * 8, 0, 1, 128, 0.95)
        for _ in range(int(rng.integers(1, 3))):
            y = t * 8 + rng.integers(2, 7)
            x0 = rng.integers(0, 128)
            L.linea(y, x0, y + rng.integers(-1, 2), x0 + rng.integers(16, 60), k=0.96)
    # Las juntas del paño.
    L.rect_tono(0, 0, 128, 1, 0.82)
    L.rect_tono(0, 1, 128, 1, 1.04)
    L.rect_tono(0, 0, 1, 128, 0.84)
    # Pasadores: un agujero con su aro y, debajo, lo que chorreó.
    for cy in (32, 96):
        for cx in (32, 96):
            for k in range(int(rng.integers(8, 26))):
                ancho = 2 if k < 6 else 1
                L.rect_tono(cy + 2 + k, cx - (ancho // 2), 1, ancho, 0.94 + 0.05 * k / 26)
            L.rect(cy - 1, cx - 1, 3, 3, (0.42, 0.41, 0.4))
            L.punto(cy, cx, (0.28, 0.27, 0.27))
            for dy, dx in ((-2, 0), (2, 0), (0, -2), (0, 2)):
                L.tono(cy + dy, cx + dx, 1.06)
    # Poros y alguna burbuja.
    for _ in range(150):
        y, x = rng.integers(0, 128), rng.integers(0, 128)
        L.tono(y, x, rng.uniform(0.72, 0.86))
        if rng.random() < 0.2:
            L.tono(y + 1, x, 1.05)
    # Un remiendo y nubes de humedad.
    L.mancha(rng.integers(0, 128), rng.integers(0, 128), 6, 10, 1.04, ruido(128, beta=1.2, semilla=semilla + 3))
    L.c *= (1 + 0.045 * ruido(128, beta=2.6, semilla=semilla) + 0.03 * ruido(128, beta=1.6, semilla=semilla + 2, ay=6))[..., None]
    paleta = hexa('#3f3d3b', '#5f5c58', '#76736e', '#88847e', '#948f88', '#9e9992', '#a8a39b', '#b2ada4',
                  '#bcb7ae', '#c8c3b9', '#d4cfc5')
    return _final(L.c, paleta)


@_textura(128, 128, 1.2)
def madera(semilla=3):
    """Chapa de madera clara, para teñir: anillos en bandas que se abren en dos catedrales, y poros en raya."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(128, 128, (0.87, 0.84, 0.80))
    # Hebras que cruzan la pieza: derivan un píxel cada tanto y vuelven a su altura al dar la vuelta.
    for _ in range(16):
        y0, k = rng.uniform(0, 128), rng.uniform(0.84, 0.92)
        pasos = rng.choice([-1, 0, 0, 0, 0, 0, 1], 128).astype(np.float32)
        pasos -= pasos.mean()
        deriva = np.cumsum(pasos)
        for x in range(128):
            if rng.random() < 0.88:
                L.tono(y0 + deriva[x], x, k)
    # Dos catedrales: U anidadas con la punta hacia la veta, y los brazos que siguen como hebras.
    for _ in range(2):
        cx, cy = rng.uniform(0, 128), rng.uniform(0, 128)
        largo = rng.uniform(30, 44)
        for k in range(int(rng.integers(3, 6))):
            w, punta = 2 + 2.7 * k, cx + 3 * k
            pts = [(cy + t, punta - largo * (t / w) ** 2) for t in np.linspace(-w, w, int(4 * w) + 2)]
            pts = [(cy - w, punta - largo - 24)] + pts + [(cy + w, punta - largo - 24)]
            for (y0, x0), (y1, x1) in zip(pts, pts[1:]):
                L.linea(y0, x0, y1, x1, k=0.85)
    for _ in range(160):
        yy, xx = rng.integers(0, 128), rng.integers(0, 128)
        L.linea(yy, xx, yy, xx + rng.integers(1, 4), k=0.9)
    L.c *= (1 + 0.02 * ruido(128, beta=2.2, semilla=semilla + 1, ax=6))[..., None]
    paleta = hexa('#8f877c', '#9d9488', '#a9a094', '#b5ac9f', '#c0b7aa', '#c9c1b4', '#d2cabd', '#dad3c7', '#e3ddd2')
    return _final(L.c, paleta, trama=0.0)


@_textura(64, 64, 0.32)
def tela(semilla=9):
    """Tejido de 2 px por cm: trama y urdimbre con hilos desparejos, motas de bolitas. Clarita, para teñir."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:64, 0:64]
    trama = np.where((x // 2 + y // 2) % 2 == 0, 1.03, 0.97)
    hilo = 1 + rng.normal(0, 0.025, 64)[y] + rng.normal(0, 0.025, 64)[x]
    L = Lienzo(64, 64, (0.84, 0.84, 0.84))
    L.c *= (trama * hilo)[..., None]
    for _ in range(10):  # hilos gruesos
        yy, xx = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(yy, xx, yy, xx + rng.integers(4, 10), k=1.06)
    for _ in range(18):  # bolitas
        L.tono(rng.integers(0, 64), rng.integers(0, 64), rng.choice([0.86, 1.08]))
    L.c *= (1 + 0.03 * ruido(64, beta=2.2, semilla=semilla))[..., None]
    paleta = hexa('#a8a8a8', '#b4b4b4', '#bdbdbd', '#c6c6c6', '#cecece', '#d6d6d6', '#dfdfdf')
    return _final(L.c, paleta, trama=0.02)


@_textura(128, 128, 1.28)
def azulejo(semilla=13):
    """Azulejo de subte de 16 × 8 cm, blanco roto: canto con brillo, alguno cuarteado, la pastina sucia."""
    rng = np.random.default_rng(semilla)
    pastina = np.array([0.38, 0.37, 0.35], np.float32)
    L = Lienzo(128, 128, pastina)
    tonos = hexa('#e4ded2', '#dfd8cb', '#e8e3d8', '#d9d2c4')
    for f in range(16):
        y0 = f * 8
        corre = 8 if f % 2 else 0
        for c in range(8):
            x0 = c * 16 + corre
            base = tonos[rng.integers(0, len(tonos))]
            L.rect(y0 + 1, x0 + 1, 7, 15, base)
            L.rect(y0 + 1, x0 + 1, 1, 15, base * 1.05)
            L.rect(y0 + 1, x0 + 1, 7, 1, base * 1.03)
            L.rect(y0 + 7, x0 + 1, 1, 15, base * 0.88)
            L.rect(y0 + 1, x0 + 15, 7, 1, base * 0.92)
            L.punto(y0 + 2, x0 + 3, (1, 1, 1), 0.7)  # el brillo del esmalte
            if rng.random() < 0.15:  # cuarteado
                yy, xx = y0 + rng.integers(2, 6), x0 + rng.integers(3, 12)
                L.linea(yy, xx, yy + rng.integers(1, 3), xx + rng.integers(2, 5), k=0.86)
            if rng.random() < 0.08:  # despunte
                L.punto(y0 + 7, x0 + 15, pastina * 0.9)
    L.c *= (1 + 0.02 * ruido(128, beta=2.0, semilla=semilla))[..., None]
    paleta = hexa('#2a2826', '#3f3d39', '#5a5751', '#8f8a80', '#b9b2a5', '#cbc4b7', '#d7d0c3', '#e0d9cd',
                  '#e8e2d7', '#f2eee6')
    return _final(L.c, paleta, trama=0.015)


@_textura(128, 128, 0.8)
def piedra(semilla=11):
    """Terrazo crema: esquirlas de 1 a 4 px de siete piedras, alguna mancha de agua."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(128, 128, (0.80, 0.78, 0.74))
    L.c *= (1 + 0.025 * ruido(128, beta=2.0, semilla=semilla))[..., None]
    piedras = hexa('#f3f0e8', '#4f4f53', '#9c7c5e', '#2e2e33', '#b99878', '#87918d', '#e2d7c3')
    borde = ruido(128, beta=1.0, semilla=semilla + 1)
    for _ in range(420):
        cy, cx = rng.uniform(0, 128), rng.uniform(0, 128)
        r = rng.choice([0.7, 1.0, 1.4, 2.0, 2.8], p=[0.35, 0.3, 0.18, 0.12, 0.05])
        color = piedras[rng.integers(0, len(piedras))] * rng.uniform(0.92, 1.04)
        yy, xx = L.distancia(cy, cx)
        a, b, g = r * rng.uniform(0.8, 1.5), r, rng.uniform(0, np.pi)
        ex = (xx * np.cos(g) + yy * np.sin(g)) / a
        ey = (-xx * np.sin(g) + yy * np.cos(g)) / b
        dentro = ex * ex + ey * ey + 0.3 * borde < 1.0
        L.c[dentro] = color
    paleta = hexa('#2e2e33', '#4f4f53', '#7d7c78', '#87918d', '#9c7c5e', '#b99878', '#bdb7ac', '#c6c0b4',
                  '#ccc6ba', '#d4cec2', '#e2d7c3', '#f3f0e8')
    return _final(L.c, paleta, trama=0.01)


@_textura(64, 64, 0.5)
def pano(semilla=21):
    """Paño de billar, para teñir: el pelo peinado, tiza y el gastado donde pasan las bolas."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(64, 64, (0.86, 0.86, 0.86))
    for _ in range(90):
        y, x = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(y, x, y, x + rng.integers(2, 6), k=rng.choice([0.96, 1.04]))
    for _ in range(3):  # tiza
        L.mancha(rng.integers(0, 64), rng.integers(0, 64), 1.3, 2.2, 1.1)
    L.mancha(rng.integers(0, 64), rng.integers(0, 64), 6, 14, 1.04, ruido(64, beta=1.0, semilla=semilla + 1))
    L.c *= (1 + 0.02 * ruido(64, beta=2.4, semilla=semilla + 2))[..., None]
    paleta = hexa('#bdbdbd', '#c8c8c8', '#d1d1d1', '#dadada', '#e2e2e2', '#ececec')
    return _final(L.c, paleta, trama=0.015)


@_textura(64, 64, 0.4)
def acero_cepillado(semilla=21):
    """Acero cepillado a lo largo: rayas de varios grises, alguna marca de dedo. Clarito, para teñir."""
    rng = np.random.default_rng(semilla)
    fila = 1 + rng.normal(0, 0.015, 64)
    L = Lienzo(64, 64, (0.84, 0.845, 0.85))
    L.c *= fila[:, None, None]
    for _ in range(28):
        y, x = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(y, x, y, x + rng.integers(8, 30), k=rng.choice([0.96, 1.035]))
    for _ in range(3):  # rayones finos en diagonal
        y, x = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(y, x, y + rng.integers(2, 5), x + rng.integers(4, 9), k=1.06)
    L.mancha(rng.integers(0, 64), rng.integers(0, 64), 3, 2.4, 0.96)
    paleta = hexa('#b3b6ba', '#bec1c5', '#c8cbcf', '#d2d5d9', '#dcdfe3')
    return _final(L.c, paleta, trama=0.0)


@_textura(64, 64, 0.32)
def cuero(semilla=23):
    """Cuero de grano grueso, para teñir casi negro: el poro en motas, pliegues y el gastado claro."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(64, 64, (0.75, 0.74, 0.72))
    for _ in range(700):  # el grano: motas de un píxel, claras con su sombra abajo
        yy, xx = rng.integers(0, 64), rng.integers(0, 64)
        L.tono(yy, xx, 1.07)
        L.tono(yy + 1, xx, 0.9)
    for _ in range(5):  # pliegues: una línea oscura con el lomo claro arriba
        yy, xx = rng.integers(0, 64), rng.integers(0, 64)
        y1, x1 = yy + rng.integers(-3, 4), xx + rng.integers(10, 22)
        L.linea(yy, xx, y1, x1, k=0.78)
        L.linea(yy - 1, xx + 1, y1 - 1, x1 - 1, k=1.1)
    L.mancha(rng.integers(0, 64), rng.integers(0, 64), 7, 11, 1.12, ruido(64, beta=1.0, semilla=semilla + 1))
    L.c *= (1 + 0.04 * ruido(64, beta=2.4, semilla=semilla + 2))[..., None]
    paleta = hexa('#4e4c49', '#5d5b57', '#6c6964', '#7a7771', '#88847e', '#96928b', '#a6a199', '#b6b0a7', '#c4beb4')
    return _final(L.c, paleta, trama=0.02)


@_textura(64, 64, 0.16)
def chapa_perforada(semilla=23):
    """Chapa con agujeros al tresbolillo cada 2 cm: el calientatazas de la espresso."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(64, 64, (0.84, 0.84, 0.85))
    for f in range(8):
        for c in range(8):
            cy, cx = f * 8 + 4, c * 8 + 4 + (4 if f % 2 else 0)
            L.rect(cy - 1, cx - 1, 3, 3, (0.12, 0.12, 0.13))
            for dy, dx in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
                L.punto(cy + dy, cx + dx, (0.55, 0.55, 0.56))
            L.rect(cy + 2, cx - 1, 1, 3, (0.95, 0.95, 0.96), 0.6)
    for _ in range(12):
        y, x = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(y, x, y, x + rng.integers(3, 9), k=0.95)
    paleta = hexa('#1e1e20', '#5a5a5c', '#8c8c8f', '#c4c4c7', '#d2d2d5', '#dcdce0', '#ededf0')
    return _final(L.c, paleta, trama=0.0)


@_textura(64, 64, 0.5)
def metal(semilla=29):
    """Chapa y perfil de hierro pintado, para teñir: piel de naranja, golpes, rayones y algún óxido."""
    rng = np.random.default_rng(semilla)
    L = Lienzo(64, 64, (0.82, 0.82, 0.83))
    for _ in range(140):  # la piel de naranja de la pintura
        L.tono(rng.integers(0, 64), rng.integers(0, 64), rng.choice([0.95, 1.04]))
    for _ in range(8):  # rayones que dejan ver el metal
        y, x = rng.integers(0, 64), rng.integers(0, 64)
        L.linea(y, x, y + rng.integers(-3, 4), x + rng.integers(3, 10), k=1.18)
    # Un poco de óxido, de bordes rotos.
    yy, xx = L.distancia(rng.integers(0, 64), rng.integers(0, 64))
    L.mezclar(np.hypot(yy * 1.6, xx) + 1.5 * ruido(64, beta=0.8, semilla=semilla + 1) < 3.0, (0.5, 0.38, 0.32), 0.6)
    L.c *= (1 + 0.035 * ruido(64, beta=2.4, semilla=semilla))[..., None]
    paleta = hexa('#5e4a40', '#7a6458', '#8a6f62', '#a3a3a6', '#b3b3b6', '#c1c1c4', '#cdcdd0', '#d9d9dc', '#e9e9eb')
    return _final(L.c, paleta, trama=0.02)


@_textura(512, 256, 0.0)
def alfombra(semilla=17):
    """Las dos alfombras, 256 px cada una: arriba el kilim del living, abajo la de la oficina.
    No se repite: cada alfombra usa su mitad."""
    rng = np.random.default_rng(semilla)
    n = 256
    y, x = np.mgrid[0:n, 0:n]
    borde = np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y))

    # Living: un kilim. Rombos escalonados (la escalera es el telar, no el píxel), guardas en zigzag.
    terracota, crema, azul, ocre, vino = hexa('#82372a', '#d6c19a', '#1f2a44', '#b27a32', '#5a2424')
    K = Lienzo(n, n, terracota)
    cy, cx = y - n / 2 + 0.5, x - n / 2 + 0.5
    paso = 4
    a = (np.abs(cy) // paso + np.abs(cx) // paso)  # distancia "de telar" al centro
    K.c[(a % 8 == 0)] = crema
    K.c[(a % 8 == 4)] = ocre
    K.c[(a < 6)] = azul
    K.c[(a < 3)] = crema
    # Medallones chicos en la grilla.
    for my in (64, 192):
        for mx in (64, 192):
            b = np.abs(y - my) // 3 + np.abs(x - mx) // 3
            K.c[b < 5] = vino
            K.c[b < 3] = crema
            K.c[b < 1] = azul
    # Guardas: azul con zigzag crema.
    zona = borde < 24
    K.c[zona] = azul
    zig = (np.abs(((np.where(np.minimum(y, n - 1 - y) < np.minimum(x, n - 1 - x), x, y)) % 12) - 6) + 6)
    K.c[zona & (np.abs(borde - zig) < 1.5)] = crema
    K.c[(borde >= 24) & (borde < 27)] = crema
    K.c[(borde >= 3) & (borde < 5)] = ocre
    # El tejido: cada pasada un poco distinta, y el centro gastado por el uso.
    K.c *= (1 + rng.normal(0, 0.03, n)[y] + 0.04 * ((x + y) % 2))[..., None] * 0.97
    K.mancha(n / 2 + 10, n / 2 - 20, 60, 80, 1.07, ruido(n, beta=1.2, semilla=semilla))
    living = paletizar(np.clip(K.c, 0, 1), hexa('#1a2238', '#253150', '#4a1e1e', '#622a28', '#76312a', '#863a2c',
                                                  '#97462f', '#a26c2f', '#c08a40', '#c9b28c', '#dcc8a3', '#e8d9b8'), 0.02)

    # Oficina: grafito jaspeado, una guarda clara doble y el pelo marcado donde se arrastran las sillas.
    grafito, perla = hexa('#34363b', '#9e9b93')
    O = Lienzo(n, n, grafito)
    O.c *= (1 + 0.08 * rng.normal(0, 1, (n, n)).clip(-1.5, 1.5) * (rng.random((n, n)) < 0.35))[..., None]
    O.c *= (1 + 0.06 * ruido(n, beta=2.2, semilla=semilla + 4))[..., None]
    O.c[(borde >= 10) & (borde < 12)] = perla
    O.c[(borde >= 15) & (borde < 16)] = perla
    for _ in range(4):  # las ruedas de las sillas
        O.mancha(rng.integers(60, 196), rng.integers(60, 196), 18, 26, 0.9, ruido(n, beta=1.0, semilla=semilla + 5))
    oficina = paletizar(np.clip(O.c, 0, 1), hexa('#1f2024', '#2a2c30', '#33353a', '#3c3e44', '#46484e',
                                                    '#53555b', '#8a877f', '#a6a39b'), 0.015)

    q = np.concatenate([living, oficina], axis=0)[::-1]  # la fila 0 abajo: la oficina
    px = np.ones((512, 256, 4), np.float32)
    px[..., :3] = q
    return px


#: Dónde cae cada teclado en `teclados`: (x, y, ancho, alto) en píxeles, la fila 0 arriba.
TECLADOS = {'teclado': (0, 0, 128, 53), 'notebook': (128, 0, 128, 91)}

#: Las filas, en anchos de tecla: (alto en píxeles, anchos). 'm' es la columna de
#: las flechas de arriba y abajo, dos teclas de media altura una sobre otra.
_FILAS = [
    (4, [14.5 / 14] * 14),
    (None, [1] * 13 + [1.5]),
    (None, [1.5] + [1] * 13),
    (None, [1.75] + [1] * 11 + [1.75]),
    (None, [2.25] + [1] * 10 + [2.25]),
    (None, [1, 1, 1, 1.25, 5, 1.25, 1, 1, 'm', 1]),
]


def _teclas(L, rng, x0, y0, ancho, alto, cara, luz, sombra, letra, gastada=None, hueco=2):
    """Las teclas de un teclado de 14,5 de ancho, con su leyenda de uno o dos
    píxeles: se lee el teclado, no las letras. `gastada` brilla en las que más se usan.
    El `hueco` entre teclas es de dos téxeles: con uno, el búfer PS1 lo saltea."""
    u = ancho / 14.5
    fila_alto = (alto - 5) / 5
    y = y0

    def tecla(ya, xa, h, w, fila, col):
        ya, xa, ye, xe = round(ya), round(xa), round(ya + h), round(xa + w)
        h, w = ye - ya - hueco, xe - xa - hueco
        if h < 2 or w < 2:
            return
        L.rect(ya, xa, h, w, cara)
        L.rect(ya, xa, 1, w, luz)
        L.rect(ya + h - 1, xa, 1, w, sombra)
        L.rect(ya, xa + w - 1, h, 1, sombra)
        if gastada is not None and (fila, col) in ((3, 1), (3, 2), (2, 3), (5, 4)):
            L.rect(ya + 1, xa + 1, max(1, h - 3), max(1, w - 3), gastada)
        if h >= 5 and w >= 5 and fila > 0:
            forma = rng.integers(0, 4)
            ly, lx = ya + 2, xa + 2
            for dy, dx in ((0, 0), (0, 1), (1, 0), (1, 1))[: (1, 2, 2, 3)[forma]] if forma != 2 else ((0, 0), (1, 0)):
                L.punto(ly + dy, lx + dx, letra)

    for i, (h, anchos) in enumerate(_FILAS):
        h = h or fila_alto
        x = x0
        for j, a in enumerate(anchos):
            if a == 'm':
                tecla(y, x, h / 2 + 0.5, u, i, j)
                tecla(y + h / 2, x, h / 2 + 0.5, u, i, j)
                x += u
                continue
            if i == 5 and j in (7, 9):  # izquierda y derecha: media altura, abajo
                tecla(y + h / 2, x, h / 2 + 0.5, a * u, i, j)
            else:
                tecla(y, x, h, a * u, i, j)
            x += a * u
        y += h + (1 if i == 0 else 0)


@_textura(128, 256, 0.0)
def teclados(semilla=31):
    """El teclado suelto de cada mesa y la tapa de abajo de la notebook, sin
    marca. No se repite: cada uno usa su rectángulo (`TECLADOS`)."""
    rng = np.random.default_rng(semilla)
    alu, alu_luz, alu_sombra = hexa('#c3c6ca', '#d6d8db', '#9ea2a7')
    L = Lienzo(128, 256, alu)

    # El teclado de mesa: teclas negras sobre aluminio grafito, con un filete claro en el
    # canto. Blancas no: bajo la campana de la isla, tecla y aluminio se queman al blanco.
    x, y, w, h = TECLADOS['teclado']
    grafito, grafito_luz = hexa('#7f8388', '#9a9ea3')
    L.rect(0, 0, 128, 128, grafito)
    L.rect(y, x, 1, w, grafito_luz)
    tecla, tecla_luz, tecla_sombra, gris = hexa('#232529', '#3d4045', '#16171a', '#8a8d93')
    _teclas(L, rng, x + 3, y + 3, w - 6, h - 4, tecla, tecla_luz, tecla_sombra, gris)

    # La notebook: plata, teclas negras en su cajón, el trackpad abajo y la bisagra arriba.
    x, y, w, h = TECLADOS['notebook']
    plata, plata_osc = hexa('#b1b5ba', '#8d9196')
    L.rect(y, x, h, w, plata)
    L.rect(y, x, 2, w, plata_osc)
    negro, negro_luz, negro_sombra, leyenda, brillo = hexa('#1b1c1f', '#3a3c41', '#101113', '#7d8087', '#2c2e33')
    L.rect(y + 4, x + 6, 50, w - 12, hexa('#55595e')[0])  # el cajón de las teclas
    _teclas(L, rng, x + 7, y + 5, w - 14, 49, negro, negro_luz, negro_sombra, leyenda, gastada=brillo)
    pad_x, pad_y, pad_w, pad_h = x + 39, y + 56, 50, 32
    L.rect(pad_y, pad_x, pad_h, pad_w, hexa('#a5a9ae')[0])
    L.rect(pad_y, pad_x, 1, pad_w, alu_sombra)
    L.rect(pad_y, pad_x, pad_h, 1, alu_sombra)
    L.rect(pad_y + pad_h - 1, pad_x, 1, pad_w, alu_luz)
    L.rect(pad_y, pad_x + pad_w - 1, pad_h, 1, alu_luz)

    paleta = hexa('#c3c6ca', '#d6d8db', '#9ea2a7', '#7f8388', '#9a9ea3', '#232529', '#3d4045', '#16171a', '#8a8d93', '#b1b5ba',
                  '#8d9196', '#1b1c1f', '#3a3c41', '#101113', '#7d8087', '#2c2e33', '#a5a9ae', '#55595e')
    return _final(L.c, paleta, trama=0.0)


#: Dónde cae cada póster en `posters`: (x, y, ancho, alto) en píxeles, la fila 0
#: arriba. Los cuatro de arriba son de artistas, imágenes de terceros que eligió
#: Fabri; el resto, de programación, propios.
POSTERS = {
    'beatles': (0, 0, 128, 192), 'king-of-pop': (128, 0, 128, 192), 'nirvana': (256, 0, 128, 192), 'bieber': (384, 0, 128, 192),
    'hola': (0, 192, 128, 192), 'e404': (128, 192, 128, 192), 'funciona': (256, 192, 128, 192), 'bucle': (384, 192, 128, 192),
    'atajos': (0, 384, 192, 128), 'git': (192, 384, 192, 128), 'binario': (384, 384, 128, 128),
}
#: Las que no se pintan acá, y con qué se arman.
DE_AFUERA = {'posters': 'node scripts/posters.mjs'}


@_textura(512, 512, 0.0)
def posters():
    """La lámina de los pósters. No se pinta acá: son fotos y letra, y la arma
    `scripts/posters.mjs`. No se repite: cada uno usa su rectángulo (`POSTERS`)."""
    raise SystemExit(f"posters.png se arma con: {DE_AFUERA['posters']}")


# ---------------------------------------------------------------------------
# Leer y escribir


def escribir_png(ruta, px):
    """Un PNG RGB de 8 bits, sin depender de nada. `px` con la fila 0 abajo."""
    img = (np.clip(px[::-1, :, :3], 0, 1) * 255 + 0.5).astype(np.uint8)
    h, w, _ = img.shape
    crudo = b''.join(b'\x00' + img[i].tobytes() for i in range(h))

    def trozo(tipo, datos):
        return struct.pack('>I', len(datos)) + tipo + datos + struct.pack('>I', zlib.crc32(tipo + datos) & 0xffffffff)

    with open(ruta, 'wb') as fh:
        fh.write(b'\x89PNG\r\n\x1a\n')
        fh.write(trozo(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)))
        fh.write(trozo(b'IDAT', zlib.compress(crudo, 9)))
        fh.write(trozo(b'IEND', b''))


def pintar(nombres=None):
    os.makedirs(FUENTE, exist_ok=True)
    for nombre, (f, _, _) in TODAS.items():
        if nombres and nombre not in nombres:
            continue
        if nombre in DE_AFUERA and not nombres:
            print(f'{nombre:16s} no se pinta acá: {DE_AFUERA[nombre]}')
            continue
        px = f()
        escribir_png(os.path.join(FUENTE, f'{nombre}.png'), px)
        print(f'{nombre:16s} {px.shape[1]}×{px.shape[0]}  media {px[..., :3].mean(axis=(0, 1)).round(3)}')


if __name__ == '__main__':
    pintar(sys.argv[1:])
