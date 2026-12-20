"""
La taza de latte para mirar de cerca: una taza ancha de gres, esmaltada en
carbón con motas por fuera y en blanco por dentro, sobre su plato, con una
cucharita al frente y una rosetta servida en la espuma.

La rosetta no es geometría: es una imagen que se dibuja acá, con numpy, y la
espuma la lee por su propio UV, `arte`. `objetos-estante.py` la hornea en la
textura del objeto junto con todo lo demás. El asa mira a +X, como en `taza.py`.
"""

import math

import bpy  # pyright: ignore[reportMissingImports]
import numpy as np

import cafe_comun as C

#: El plato, donde apoya la taza, y la espuma.
RADIO_PLATO = 0.076
POZO = 0.0080
RADIO_BOCA = 0.0525
ESPUMA = POZO + 0.0565
#: Cuánto se abomba la espuma en el medio.
DOMO = 0.0028
LADO_ARTE = 1024


def _material(nombre, color, rug, motas=None):
    """Un color liso; con `motas`, el gres moteado: puntitos de otro color, sin UV."""
    m = C.T.mat(nombre, color, rug)
    if motas:
        t, n = m.node_tree, m.node_tree.nodes
        coord = n.new('ShaderNodeTexCoord')
        ruido = n.new('ShaderNodeTexNoise')
        ruido.inputs['Scale'].default_value = 900.0
        ruido.inputs['Detail'].default_value = 1.0
        rampa = n.new('ShaderNodeValToRGB')
        rampa.color_ramp.elements[0].position, rampa.color_ramp.elements[1].position = 0.66, 0.70
        mezcla = n.new('ShaderNodeMix')
        mezcla.data_type = 'RGBA'
        mezcla.inputs['A'].default_value = (*color, 1)
        mezcla.inputs['B'].default_value = (*motas, 1)
        t.links.new(coord.outputs['Object'], ruido.inputs['Vector'])
        t.links.new(ruido.outputs['Fac'], rampa.inputs['Fac'])
        t.links.new(rampa.outputs['Color'], mezcla.inputs['Factor'])
        t.links.new(mezcla.outputs['Result'], n['Principled BSDF'].inputs['Base Color'])
    return m


# ---------------------------------------------------------------------------
# La rosetta


def _suave(d, ancho):
    """De 0 a 1 a lo largo de `ancho` alrededor del borde d = 0 (adentro, d < 0)."""
    return np.clip(0.5 - d / ancho, 0.0, 1.0)


def _ruido(x, y, semilla, escalas):
    r = np.zeros_like(x)
    g = np.random.default_rng(semilla)
    for f in escalas:
        a, b, c, d = g.uniform(0, 2 * math.pi, 4)
        r += np.sin(x * f + a) * np.sin(y * f * 1.13 + b) + 0.5 * np.sin((x + y) * f * 0.71 + c) * np.cos((x - y) * f * 0.87 + d)
    return r / len(escalas)


def dibujar_rosetta(lado=LADO_ARTE):
    """
    La imagen de la espuma, (lado, lado, 3) lineal, con el disco entero en el
    cuadrado y la fila 0 abajo. La rosetta crece hacia +Y: las hojas anchas
    abajo, la cabeza arriba, y el corte del final las pellizca en el medio.
    """
    n = lado * 2   # al doble, y después se promedia: los bordes salen limpios
    s = (np.arange(n) + 0.5) / n * 2 - 1
    x, y = np.meshgrid(s, s)
    r = np.hypot(x, y)

    crema = np.array((0.30, 0.15, 0.062))
    tostado = np.array((0.15, 0.068, 0.028))
    leche = np.array((0.86, 0.80, 0.68))
    # La crema: más oscura contra la pared y moteada, como queda arriba del espresso.
    fondo = crema[None, None] * (1 + 0.10 * _ruido(x, y, 1, (9, 23, 51)))[..., None]
    anillo = np.clip((r - 0.80) / 0.2, 0, 1) ** 1.5
    fondo = fondo * (1 - anillo[..., None]) + tostado[None, None] * anillo[..., None]

    # El corte: arrastra el medio de cada hoja hacia abajo, en una V.
    cerca = np.exp(-(x / 0.075) ** 2)
    yp = y + 0.075 * cerca
    # Las hojas, de abajo hacia arriba: bandas en U, más gruesas en el medio, que se afinan hacia las puntas.
    blanco = np.zeros_like(x)
    hojas = 9
    temblor = 0.012 * _ruido(x, y, 2, (31, 67))
    for k in range(hojas):
        t = k / (hojas - 1)
        yk = -0.70 + 1.18 * t
        wk = 0.84 * (1 - t) ** 0.85 + 0.16
        u = np.clip(np.abs(x) / wk, 0, 1)
        base = yk + 0.34 * wk * u ** 2 + temblor
        grueso = 0.62 * (1.18 / (hojas - 1)) * (1 - u ** 2) ** 0.55
        d = np.maximum(base - yp, yp - (base + grueso))
        d = np.where(np.abs(x) < wk, d, 1.0)
        blanco = np.maximum(blanco, _suave(d, 0.012))
    # La cabeza: un corazoncito redondo arriba de la última hoja.
    cabeza = np.hypot(x / 1.12, (y - 0.60) / 0.92) - 0.115
    blanco = np.maximum(blanco, _suave(cabeza, 0.014))
    # El hilo del corte: una línea finita, apenas más clara que la crema, de la cabeza hasta abajo.
    hilo = (np.abs(x + 0.004 * np.sin(y * 9)) - 0.0045 * (1 - 0.6 * (y + 0.8) / 1.5))
    en_hilo = _suave(hilo, 0.006) * ((y > -0.86) & (y < 0.66))
    blanco = blanco * (1 - 0.55 * en_hilo)
    # La leche: un poco cremosa donde se afina, y adentro del disco.
    blanco *= _suave(r - 0.93, 0.03)
    tono = leche[None, None] * (1 - 0.06 * _ruido(x, y, 3, (40, 90)))[..., None]
    px = fondo * (1 - blanco[..., None]) + tono * blanco[..., None]
    return px.reshape(lado, 2, lado, 2, 3).mean(axis=(1, 3))


def _arte(nombre):
    px = dibujar_rosetta()
    lado = px.shape[0]
    img = bpy.data.images.new(f'{nombre}_rosetta', lado, lado, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Linear Rec.709'
    rgba = np.ones((lado, lado, 4), np.float32)
    rgba[..., :3] = px
    img.pixels.foreach_set(rgba.ravel())
    m = bpy.data.materials.new(f'{nombre}_espuma')
    t, n = m.node_tree, m.node_tree.nodes
    tex = n.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = img, 'Linear'
    uv = n.new('ShaderNodeUVMap')
    uv.uv_map = 'arte'
    t.links.new(uv.outputs['UV'], tex.inputs['Vector'])
    t.links.new(tex.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    n['Principled BSDF'].inputs['Roughness'].default_value = 0.8
    return m


def _espuma(nombre, radio):
    """El disco de espuma, abombado, con su UV `arte`: el disco entero en el cuadrado."""
    anillos, lados = 14, 64
    v = [(0.0, 0.0, ESPUMA + DOMO)]
    for i in range(1, anillos + 1):
        rr = radio * i / anillos
        z = ESPUMA + DOMO * (1 - (i / anillos) ** 2)
        v += [(rr * math.cos(2 * math.pi * j / lados), rr * math.sin(2 * math.pi * j / lados), z) for j in range(lados)]
    caras = [(0, 1 + j, 1 + (j + 1) % lados) for j in range(lados)]
    for i in range(anillos - 1):
        a, b = 1 + i * lados, 1 + (i + 1) * lados
        caras += [(a + j, b + j, b + (j + 1) % lados, a + (j + 1) % lados) for j in range(lados)]
    o = C.T.malla(f'{nombre}_espuma', v, caras, _arte(nombre), col=C.col(), liso=True)
    capa = o.data.uv_layers.new(name='arte')
    for lazo in o.data.loops:
        p = o.data.vertices[lazo.vertex_index].co
        capa.data[lazo.index].uv = (0.5 + p.x / (2 * radio), 0.5 + p.y / (2 * radio))
    return o


# ---------------------------------------------------------------------------
# La cucharita


def _cucharita(nombre, metal):
    """Apoyada a lo largo de +X, con el centro del cuenco en el origen y su fondo en z 0."""
    a, b, hondo = 0.0175, 0.0118, 0.0042
    anillos, lados = 7, 28
    v = [(0.0, 0.0, 0.0)]
    for i in range(1, anillos + 1):
        rr = i / anillos
        for j in range(lados):
            t = 2 * math.pi * j / lados
            # Un cuenco con forma de gota: más angosto hacia la punta (-X).
            ax = a * (1 - 0.12 * max(0.0, -math.cos(t)))
            v.append((ax * rr * math.cos(t), b * rr * math.sin(t), hondo * rr ** 1.8))
    caras = [(0, 1 + (j + 1) % lados, 1 + j) for j in range(lados)]
    for i in range(anillos - 1):
        p, q = 1 + i * lados, 1 + (i + 1) * lados
        caras += [(p + j, p + (j + 1) % lados, q + (j + 1) % lados, q + j) for j in range(lados)]
    cuenco = C.T.malla(f'{nombre}_cuenco', v, caras, metal, col=C.col(), liso=True)
    grosor = cuenco.modifiers.new('grosor', 'SOLIDIFY')
    grosor.thickness, grosor.offset = 0.0011, -1.0

    # El mango: sale del borde del cuenco, se angosta en el cuello y se abre en la paleta.
    camino = [(a * 0.92, 0.0, hondo * 0.95), (0.030, 0.0, hondo + 0.0012), (0.050, 0.0, hondo + 0.0030), (0.075, 0.0, hondo + 0.0050),
              (0.098, 0.0, hondo + 0.0064), (0.108, 0.0, hondo + 0.0068)]
    puntos = [(p.x, p.y, p.z) for p in C.curva(camino, pasos=3)]
    k = len(puntos)
    escalas = [1.0 - 0.45 * math.sin(math.pi * min(1.0, i / (k * 0.35))) if i < k * 0.35 else 0.75 + 0.85 * ((i - k * 0.35) / (k * 0.65)) ** 1.5
               for i in range(k)]
    escalas[-1] *= 0.55
    mango = C.barrido(f'{nombre}_mango', puntos, C.circulo(0.0021, 8, ancho=2.4), metal, escalas=escalas, arriba=(0, 0, 1), suave=True)
    return [cuenco, mango]


# ---------------------------------------------------------------------------


def construir(nombre):
    """La taza, el plato y la cucharita en la colección activa, apoyados en z 0 y centrados."""
    carbon = _material(f'{nombre}_gres', (0.040, 0.038, 0.040), 0.55, motas=(0.20, 0.18, 0.16))
    loza = C.T.mat(f'{nombre}_loza', (0.80, 0.78, 0.74), 0.25)
    metal = C.T.mat(f'{nombre}_cuchara', (0.62, 0.63, 0.65), 0.3)

    plato = C.pesar(C.torno(f'{nombre}_plato', [
        (0.0400, 0.0, 0),
        (0.0440, 0.0030),           # el pie
        (0.0700, 0.0105),
        (RADIO_PLATO, 0.0140),      # el canto
        (0.0748, 0.0158),
        (0.0700, 0.0130, 1),        # adentro, esmaltado en blanco
        (0.0480, 0.0092),
        (0.0300, POZO),
        (0.0, POZO),
    ], [carbon, loza], lados=48, vivos=(1, 3)))

    afuera, blanco = 0, 1
    cuerpo = C.pesar(C.torno(f'{nombre}_cuerpo', [
        (0.0255, POZO - 0.0003, afuera),   # el pie, apenas hundido en el plato
        (0.0262, POZO + 0.0060),
        (0.0330, POZO + 0.0120),
        (0.0430, POZO + 0.0240),
        (0.0492, POZO + 0.0400),
        (0.0521, POZO + 0.0540),
        (RADIO_BOCA + 0.0005, POZO + 0.0618, blanco),   # el labio, en loza
        (RADIO_BOCA - 0.0007, POZO + 0.0650),
        (RADIO_BOCA - 0.0022, POZO + 0.0625),
        (RADIO_BOCA - 0.0030, ESPUMA - 0.0020),        # la pared de adentro, hasta abajo de la espuma
    ], [carbon, loza], lados=40, vivos=(1,)))
    espuma = _espuma(nombre, RADIO_BOCA - 0.0029)

    # El asa, en el plano XZ: una oreja que nace y muere adentro de la pared.
    oreja = [(0.0500, POZO + 0.0530), (0.0640, POZO + 0.0570), (0.0752, POZO + 0.0512), (0.0790, POZO + 0.0405),
             (0.0752, POZO + 0.0295), (0.0640, POZO + 0.0215), (0.0420, POZO + 0.0225)]
    camino = [(p.x, 0.0, p.y) for p in C.curva(oreja, pasos=3)]
    asa = C.barrido(f'{nombre}_asa', camino, C.circulo(0.0043, 8, ancho=1.55), carbon,
                    escalas=[1.35, 1.12] + [1.0] * (len(camino) - 4) + [1.12, 1.35], tapas=False, arriba=(0, 1, 0), suave=True)

    # La cucharita, al frente: el cuenco sobre el plato y el mango apoyado en el canto.
    cuchara = _cucharita(nombre, metal)
    giro = math.radians(-14)
    for o in cuchara:
        o.rotation_euler = (0.0, math.radians(-4.0), giro)
        o.location = (-0.012, 0.058, 0.0106)
    return C.asentar([plato, cuerpo, espuma, asa, *cuchara])
