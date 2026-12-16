"""
Las plantas del estudio y sus macetas, modeladas en Blender hoja por hoja.

Reemplazan a las esferas verdes sobre un cono que había antes. Cada hoja es una
malla propia —nervio, pliegue, caída— y cada especie tiene su silueta: la
monstera con sus dedos, el ficus de hoja de violín, la lengua de suegra, la
strelitzia de hojas como remos, el potus que cuelga del estante.

Las hojas se ven de los dos lados: su material lleva `ot_doble`, y en el sitio
van en una malla aparte dibujada sin descartar caras.

Cada planta cuelga de un Empty con la base de la maceta en z 0.
"""

import math

import bmesh  # pyright: ignore[reportMissingImports]
import numpy as np
from mathutils import Matrix, Vector  # pyright: ignore[reportMissingImports]

import taller as T

# ---------------------------------------------------------------------------
# Hojas y tallos


def oval(u):
    return math.sin(math.pi * u) ** 0.7


def lanza(u):
    return (1 - u) ** 0.6 * min(1.0, u * 6 + 0.35)


def violin(u):
    return math.sin(math.pi * u) ** 0.55 * (0.72 + 0.28 * math.cos(2 * math.pi * (u - 0.74)))


def remo(u):
    return math.sin(math.pi * min(1.0, u * 1.04)) ** 0.42


def corazon(u):
    return (1 - u) ** 0.55 * min(1.0, u * 5 + 0.25)


def _verdes():
    return [T.mat('hoja_oscura', (0.025, 0.095, 0.03), 0.55, doble=True),
            T.mat('hoja_media', (0.045, 0.16, 0.045), 0.55, doble=True),
            T.mat('hoja_clara', (0.085, 0.23, 0.065), 0.55, doble=True)]


def _marco(direccion, arriba):
    t = Vector(direccion).normalized()
    s = t.cross(Vector(arriba))
    if s.length < 1e-5:
        s = t.cross(Vector((1, 0, 0)))
    s.normalize()
    return t, s, s.cross(t).normalized()


def _hacia_arriba(bm, caras, arriba):
    """Las caras miran hacia la luz: lo que se hornea es ese lado, y es el que se ve."""
    bm.normal_update()
    suma = Vector((0, 0, 0))
    for f in caras:
        suma += f.normal * f.calc_area()
    if suma.dot(Vector(arriba)) < 0:
        for f in caras:
            f.normal_flip()


def _hoja(bm, base, direccion, arriba, largo, ancho, forma, caida=0.5, doblez=0.15, onda=0.0, filas=6, material=0, fase=0.0):
    """
    Agrega una hoja al bmesh. Nace en `base`, crece hacia `direccion` y su cara
    mira a `arriba`. `forma(u)` da el ancho a lo largo; `caida`, cuántos
    radianes se dobla hacia abajo hasta la punta; `doblez`, el pliegue en V
    sobre el nervio; `onda`, el borde ondulado.
    """
    t0, s, n0 = _marco(direccion, arriba)
    centro = Vector(base)
    paso = largo / filas
    anillos = []
    for i in range(filas + 1):
        u = i / filas
        giro = Matrix.Rotation(-caida * u * u, 3, s)
        t, n = giro @ t0, giro @ n0
        w = ancho * max(forma(u), 0.03) / 2
        rizo = onda * w * math.sin(u * 11 + fase)
        anillos.append((bm.verts.new(centro - s * w + n * (doblez * w + rizo)), bm.verts.new(centro),
                        bm.verts.new(centro + s * w + n * (doblez * w - rizo))))
        centro = centro + t * paso
    caras = []
    for a, b in zip(anillos, anillos[1:]):
        caras.append(bm.faces.new((a[0], a[1], b[1], b[0])))
        caras.append(bm.faces.new((a[1], a[2], b[2], b[1])))
    for f in caras:
        f.material_index = material
        f.smooth = True
    _hacia_arriba(bm, caras, n0)
    return centro


def _hoja_monstera(bm, base, direccion, arriba, largo, ancho, caida=0.6, doblez=0.18, dedos=6, material=0):
    """
    Una hoja de monstera: acorazonada, con los dedos separados desde la mitad
    hacia afuera. Cada dedo sale del nervio hacia adelante, como las nervaduras.
    """
    t0, s, n0 = _marco(direccion, arriba)

    # El nervio, que se arquea: se integra en pasos chicos y se guarda dónde cae.
    pasos = 24
    centros, marcos = [Vector(base)], [(t0, n0)]
    for i in range(1, pasos + 1):
        u = i / pasos
        giro = Matrix.Rotation(-caida * u * u, 3, s)
        t, n = giro @ t0, giro @ n0
        centros.append(centros[-1] + t * (largo * 1.1 / pasos))
        marcos.append((t, n))

    def punto(x, y):
        """(x a lo largo del nervio, y al costado) → un vértice en el espacio."""
        f = min(max(x / (largo * 1.1), 0.0), 1.0) * pasos
        i = min(int(f), pasos - 1)
        c = centros[i].lerp(centros[i + 1], f - i)
        t, n = marcos[i]
        if x < 0:
            c = centros[0] + t0 * x
        return bm.verts.new(c + s * y + n * (doblez * abs(y) - 0.9 * y * y / ancho))

    def medio(x):
        u = min(max(x / largo, 0.0), 1.0)
        return ancho / 2 * (1.04 * math.sin(math.pi * u ** 0.72)) ** 0.8 if 0 < u < 1 else ancho * 0.16

    caras = []
    tramo = largo / dedos
    for lado in (-1, 1):
        for k in range(dedos):
            x0, x1 = k * tramo, (k + 1) * tramo
            w0, w1 = medio(max(x0, tramo * 0.35)), medio(min(x1, largo - tramo * 0.3))
            if k == dedos - 1:  # la punta: cerrada
                caras.append(bm.faces.new((punto(x0, 0), punto(largo * 1.03, 0), punto(x0 + 0.1 * w0, lado * 0.5 * w0))))
                continue
            atras = -0.22 * tramo if k == 0 else 0.0
            # La mitad de adentro, que es lámina continua.
            a, b = punto(x0, 0), punto(x1, 0)
            c, d = punto(x0 + 0.1 * w0 + atras, lado * 0.5 * w0), punto(x1 + 0.1 * w1, lado * 0.5 * w1)
            caras.append(bm.faces.new((a, b, d, c)))
            # El dedo: más angosto que su tramo, así queda la ranura entre dos.
            xc, wc = (x0 + x1) / 2, medio((x0 + x1) / 2)
            adelante = 0.24 * wc
            c2 = punto(x0 + 0.1 * w0 + atras + 0.1 * tramo, lado * 0.5 * w0)
            d2 = punto(x1 + 0.1 * w1 - 0.1 * tramo, lado * 0.5 * w1)
            e = punto(xc - 0.3 * tramo + adelante + atras, lado * 0.97 * wc)
            f = punto(xc + 0.3 * tramo + adelante, lado * 0.97 * wc)
            g = punto(xc + adelante * 1.3, lado * 1.07 * wc)
            caras.append(bm.faces.new((c2, d2, f, e)))
            caras.append(bm.faces.new((e, f, g)))
    for f in caras:
        f.material_index = material
    _hacia_arriba(bm, caras, n0)


def _tallo(bm, puntos, r0, r1=None, lados=4, material=0):
    """Un tallo que pasa por `puntos`, afinándose de `r0` a `r1`."""
    r1 = r0 if r1 is None else r1
    puntos = [Vector(p) for p in puntos]
    n = len(puntos)
    anillos = []
    for i, p in enumerate(puntos):
        d = (puntos[min(i + 1, n - 1)] - puntos[max(i - 1, 0)]).normalized()
        a = d.cross(Vector((0, 0, 1)))
        if a.length < 1e-4:
            a = d.cross(Vector((1, 0, 0)))
        a.normalize()
        b = d.cross(a)
        r = r0 + (r1 - r0) * i / max(n - 1, 1)
        anillos.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / lados) + b * math.sin(2 * math.pi * k / lados)) * r)
                        for k in range(lados)])
    for x, y in zip(anillos, anillos[1:]):
        for k in range(lados):
            j = (k + 1) % lados
            f = bm.faces.new((x[k], x[j], y[j], y[k]))
            f.material_index = material
            f.smooth = True


def _arco(p0, p1, comba, n=5, hacia=(0, 0, 1)):
    """Puntos de `p0` a `p1` con una panza de `comba` metros en el medio."""
    p0, p1, hacia = Vector(p0), Vector(p1), Vector(hacia)
    return [p0.lerp(p1, k / n) + hacia * comba * 4 * (k / n) * (1 - k / n) for k in range(n + 1)]


def _cerrar(nombre, hojas, tallos, e, color_tallo=(0.06, 0.11, 0.04), resolucion=1.6):
    """Pasa los dos bmesh a objetos: las hojas, de dos caras; los tallos, cerrados."""
    bmesh.ops.remove_doubles(hojas, verts=hojas.verts, dist=1e-5)
    T.objeto(f'{nombre}_hojas', hojas, _verdes(), e, ot_sin_choque=True, ot_resolucion=resolucion)
    if tallos is not None and len(tallos.faces):
        bmesh.ops.recalc_face_normals(tallos, faces=tallos.faces)
        T.objeto(f'{nombre}_tallos', tallos, T.mat(f'tallo_{color_tallo[0]:.2f}', color_tallo, 0.7), e, ot_sin_choque=True)
    elif tallos is not None:
        tallos.free()


# ---------------------------------------------------------------------------
# Macetas


def maceta(nombre, padre, radio, alto, material, estilo='conica', lugar=(0, 0, 0)):
    """Una maceta torneada, con espesor y la tierra adentro. Devuelve la altura de la tierra."""
    if estilo == 'conica':
        perfil = [(0, 0), (radio * 0.72, 0), (radio * 0.76, 0.012), (radio, alto - 0.014), (radio * 1.03, alto)]
    elif estilo == 'cilindro':
        perfil = [(0, 0), (radio * 0.94, 0), (radio, 0.018), (radio, alto)]
    else:  # cuenco
        perfil = [(0, 0), (radio * 0.5, 0), (radio * 0.82, alto * 0.22), (radio, alto * 0.62), (radio * 0.94, alto)]
    T.revolucion(f'{nombre}_maceta', perfil, material, padre, lados=24, lugar=lugar, grosor=0.012)
    T.cilindro(f'{nombre}_tierra', radio * 0.9, 0.012, (lugar[0], lugar[1], lugar[2] + alto - 0.035),
               T.mat('tierra', (0.045, 0.032, 0.022), 1.0), padre, lados=20)
    return alto - 0.03


def _materiales_maceta(mats):
    return {
        'blanca': T.mat('ceramica_blanca', (0.72, 0.7, 0.65), 0.5),
        'grafito': T.mat('ceramica_grafito', (0.07, 0.07, 0.08), 0.5),
        'barro': T.mat('ceramica_barro', (0.45, 0.2, 0.1), 0.85),
        'azul': T.mat('ceramica_azul', (0.04, 0.09, 0.2), 0.4),
        'mostaza': T.mat('ceramica_mostaza', (0.6, 0.4, 0.08), 0.5),
        'mimbre': mats['mimbre'],
    }


def pie_de_maceta(nombre, padre, radio, alto, mats):
    """El pie de madera de las macetas de los sesenta: tres patas y un aro."""
    madera = mats['roble']
    for k in range(3):
        a = k * 2 * math.pi / 3
        c, s = math.cos(a), math.sin(a)
        T.tubo(f'{nombre}_pata_{k}', [(c * radio * 0.95, s * radio * 0.95, alto + 0.1), (c * radio * 1.12, s * radio * 1.12, 0)],
               0.012, madera, padre, lados=6, curva=False)
    T.tubo(f'{nombre}_aro', [(radio * 1.0 * math.cos(j * math.pi / 2), radio * 1.0 * math.sin(j * math.pi / 2), alto * 0.9)
                             for j in range(4)], 0.009, madera, padre, lados=6, cerrado=True)


# ---------------------------------------------------------------------------
# Las plantas


def sansevieria(nombre, lugar, mats, alto=0.8, hojas=12, semilla=0, radio=0.15, maceta_alto=0.28, color='blanca'):
    """Lengua de suegra: hojas como espadas, paradas, apenas torcidas."""
    e = T.vacio(nombre, lugar)
    rng = np.random.default_rng(semilla)
    z0 = maceta(nombre, e, radio, maceta_alto, _materiales_maceta(mats)[color], 'cilindro')
    bm = bmesh.new()
    for k in range(hojas):
        a, r = rng.uniform(0, 2 * math.pi), rng.uniform(0.0, radio * 0.55)
        cae = rng.uniform(0.03, 0.26)
        direccion = (math.sin(cae) * math.cos(a), math.sin(cae) * math.sin(a), math.cos(cae))
        mira = a + rng.uniform(-1.2, 1.2)
        _hoja(bm, (r * math.cos(a), r * math.sin(a), z0), direccion, (math.cos(mira), math.sin(mira), 0.1),
              alto * rng.uniform(0.5, 1.0), rng.uniform(0.055, 0.08), lanza, caida=rng.uniform(-0.12, 0.3), doblez=0.3,
              filas=5, material=int(rng.integers(0, 2)))
    _cerrar(nombre, bm, None, e)
    return e


def ficus(nombre, lugar, mats, alto=1.9, semilla=0, radio=0.2, maceta_alto=0.36, color='blanca'):
    """Ficus lyrata, el de hoja de violín: un tronco fino y hojas grandes y onduladas."""
    e = T.vacio(nombre, lugar)
    rng = np.random.default_rng(semilla)
    z0 = maceta(nombre, e, radio, maceta_alto, _materiales_maceta(mats)[color], 'conica')
    tronco = [Vector((0.02 * math.sin(k * 1.7 + semilla), 0.02 * math.cos(k * 1.3 + semilla), z0 + (alto - z0) * k / 6)) for k in range(7)]
    hojas, tallos = bmesh.new(), bmesh.new()
    _tallo(tallos, tronco, 0.022, 0.008, lados=6)
    cuantas = 30
    for k in range(cuantas):
        u = 0.36 + 0.64 * k / (cuantas - 1)
        f = u * 6
        i = min(int(f), 5)
        nace = tronco[i].lerp(tronco[i + 1], f - i)
        a = k * 2.39996 + rng.uniform(-0.3, 0.3)
        sube = math.radians(-12 + 62 * u + rng.uniform(-10, 10))
        direccion = Vector((math.cos(a) * math.cos(sube), math.sin(a) * math.cos(sube), math.sin(sube)))
        largo = (0.34 - 0.12 * u) * rng.uniform(0.85, 1.1)
        base = nace + direccion * 0.045
        _tallo(tallos, [nace, base], 0.005, 0.004, lados=3)
        _hoja(hojas, base, direccion, (0, 0, 1), largo, largo * 0.62, violin, caida=rng.uniform(0.45, 0.95), doblez=0.1,
              onda=0.1, filas=6, material=int(rng.integers(0, 3)), fase=float(rng.uniform(0, 6)))
    _cerrar(nombre, hojas, tallos, e, color_tallo=(0.11, 0.075, 0.045))
    return e


def strelitzia(nombre, lugar, mats, alto=2.1, hojas=9, semilla=0, radio=0.24, maceta_alto=0.42, color='mimbre'):
    """Ave del paraíso: hojas como remos sobre tallos largos. Llena una esquina."""
    e = T.vacio(nombre, lugar)
    rng = np.random.default_rng(semilla)
    z0 = maceta(nombre, e, radio, maceta_alto, _materiales_maceta(mats)[color], 'cuenco')
    hojas_bm, tallos = bmesh.new(), bmesh.new()
    for k in range(hojas):
        a = k * 2.39996 + rng.uniform(-0.4, 0.4)
        abre = rng.uniform(0.12, 0.5)
        cima = z0 + (alto - z0) * rng.uniform(0.42, 0.72)
        pie = Vector((0.05 * math.cos(a), 0.05 * math.sin(a), z0))
        punta = Vector((math.cos(a) * abre * (cima - z0) * 0.9, math.sin(a) * abre * (cima - z0) * 0.9, cima))
        tallo = _arco(pie, punta, 0.05, 5, hacia=(-math.cos(a), -math.sin(a), 0))
        _tallo(tallos, tallo, 0.014, 0.007, lados=5)
        direccion = (tallo[-1] - tallo[-2]).normalized()
        largo = rng.uniform(0.5, 0.72)
        _hoja(hojas_bm, punta, direccion, (math.cos(a), math.sin(a), 0.35), largo, largo * 0.38, remo,
              caida=rng.uniform(0.5, 1.1), doblez=0.16, onda=0.04, filas=7, material=int(rng.integers(0, 3)),
              fase=float(rng.uniform(0, 6)))
    _cerrar(nombre, hojas_bm, tallos, e)
    return e


def monstera(nombre, lugar, mats, alto=1.15, hojas=10, semilla=0, radio=0.19, maceta_alto=0.3, color='grafito', con_pie=True):
    """Monstera: hojas acorazonadas y partidas, cada una en la punta de su pecíolo."""
    e = T.vacio(nombre, lugar)
    rng = np.random.default_rng(semilla)
    sube = 0.0
    if con_pie:
        sube = 0.22
        pie_de_maceta(nombre, e, radio, sube, mats)
    z0 = sube + maceta(nombre, e, radio, maceta_alto, _materiales_maceta(mats)[color], 'cilindro', lugar=(0, 0, sube))
    hojas_bm, tallos = bmesh.new(), bmesh.new()
    for k in range(hojas):
        a = k * 2.39996 + rng.uniform(-0.3, 0.3)
        u = (k + 0.5) / hojas
        lejos = 0.16 + 0.42 * u * rng.uniform(0.8, 1.15)
        cima = z0 + (alto - z0) * (0.95 - 0.55 * u) * rng.uniform(0.9, 1.08)
        pie = Vector((0.04 * math.cos(a), 0.04 * math.sin(a), z0))
        punta = Vector((math.cos(a) * lejos, math.sin(a) * lejos, cima))
        peciolo = _arco(pie, punta, 0.08 + 0.12 * u, 5, hacia=(-math.cos(a) * 0.4, -math.sin(a) * 0.4, 1))
        _tallo(tallos, peciolo, 0.009, 0.005, lados=4)
        # La lámina mira para arriba y un poco hacia afuera, y sigue al pecíolo.
        inclina = 0.35 + 0.5 * u
        direccion = (math.cos(a) * math.cos(inclina * 0.4), math.sin(a) * math.cos(inclina * 0.4), -math.sin(inclina * 0.4))
        largo = rng.uniform(0.3, 0.44) * (0.75 + 0.35 * u)
        _hoja_monstera(hojas_bm, punta, direccion, (math.cos(a) * 0.5, math.sin(a) * 0.5, 1.0), largo, largo * 0.95,
                       caida=rng.uniform(0.35, 0.8), material=int(rng.integers(0, 3)))
    _cerrar(nombre, hojas_bm, tallos, e)
    return e


def potus(nombre, lugar, giro, padre, mats, guias=5, largo=0.9, semilla=0, color='blanca'):
    """Un potus en un estante: las guías caen por el frente (+Y) con sus hojas de corazón."""
    e = T.vacio(nombre, lugar, giro, padre)
    rng = np.random.default_rng(semilla)
    z0 = maceta(nombre, e, 0.085, 0.13, _materiales_maceta(mats)[color], 'cuenco')
    hojas, tallos = bmesh.new(), bmesh.new()
    for k in range(guias):
        x = (k - (guias - 1) / 2) * 0.05 + rng.uniform(-0.015, 0.015)
        cae = largo * rng.uniform(0.35, 1.0)
        afuera = 0.12 + rng.uniform(0, 0.05)
        guia = [Vector((x * 0.5, 0.02, z0 + 0.03)), Vector((x, afuera * 0.7, z0 + 0.07)), Vector((x * 1.2, afuera, z0 - 0.02))]
        tramos = max(2, int(cae / 0.09))
        for j in range(1, tramos + 1):
            guia.append(Vector((x * 1.2 + 0.03 * math.sin(j * 1.3 + k), afuera + 0.012 * math.cos(j * 0.9 + k), z0 - 0.02 - cae * j / tramos)))
        _tallo(tallos, guia, 0.0035, 0.002, lados=3)
        for j in range(1, len(guia)):
            lado = 1 if j % 2 else -1
            nace = guia[j]
            direccion = (lado * 0.75, 0.45, -0.45)
            tam = rng.uniform(0.06, 0.09)
            _hoja(hojas, nace, direccion, (0, 1, 0.4), tam, tam * 0.78, corazon, caida=0.4, doblez=0.2, filas=3,
                  material=int(rng.integers(1, 3)))
    # Un copete de hojas sobre la maceta.
    for k in range(7):
        a = k * 2.39996
        _hoja(hojas, (0.03 * math.cos(a), 0.03 * math.sin(a), z0 + 0.02), (math.cos(a) * 0.8, math.sin(a) * 0.8, 0.6), (0, 0, 1),
              0.085, 0.066, corazon, caida=0.7, doblez=0.2, filas=3, material=int(rng.integers(1, 3)))
    _cerrar(nombre, hojas, tallos, e, resolucion=2.0)
    return e


def mata(nombre, lugar, giro, padre, mats, radio=0.06, alto=0.11, semilla=0, color='barro', tam=0.055, cuantas=16):
    """Una plantita de hojas redondas en su maceta: la albahaca de la cocina."""
    e = T.vacio(nombre, lugar, giro, padre)
    rng = np.random.default_rng(semilla)
    z0 = maceta(nombre, e, radio, alto, _materiales_maceta(mats)[color], 'conica')
    hojas, tallos = bmesh.new(), bmesh.new()
    for k in range(cuantas):
        a = k * 2.39996
        u = (k + 0.5) / cuantas
        cima = Vector((math.cos(a) * radio * 0.9 * u, math.sin(a) * radio * 0.9 * u, z0 + rng.uniform(0.05, 0.13) * (1.2 - u)))
        _tallo(tallos, [Vector((0.2 * cima.x, 0.2 * cima.y, z0)), cima], 0.0025, 0.002, lados=3)
        _hoja(hojas, cima, (math.cos(a) * 0.8, math.sin(a) * 0.8, 0.5), (0, 0, 1), tam * rng.uniform(0.8, 1.2), tam * 0.7, oval,
              caida=0.6, doblez=0.2, filas=3, material=int(rng.integers(1, 3)))
    _cerrar(nombre, hojas, tallos, e, resolucion=2.0)
    return e


def cactus(nombre, lugar, giro, padre, mats, alto=0.2, semilla=0, color='barro'):
    """Un cactus de columna, con un brazo: silueta para el alféizar."""
    e = T.vacio(nombre, lugar, giro, padre)
    z0 = maceta(nombre, e, 0.055, 0.09, _materiales_maceta(mats)[color], 'conica')
    verde = T.mat('cactus', (0.06, 0.2, 0.08), 0.7)
    r = 0.028
    T.revolucion(f'{nombre}_cuerpo', [(r * 0.8, z0), (r, z0 + 0.03), (r, z0 + alto - 0.03), (r * 0.75, z0 + alto - 0.008), (0, z0 + alto)],
                 verde, e, lados=10, ot_sin_choque=True)
    lado = 1 if semilla % 2 else -1
    T.tubo(f'{nombre}_brazo', [(lado * r * 0.6, 0, z0 + alto * 0.42), (lado * 0.06, 0, z0 + alto * 0.45), (lado * 0.064, 0, z0 + alto * 0.72)],
           0.016, verde, e, lados=8, ot_sin_choque=True)
    return e


def florero(nombre, lugar, giro, padre, mats, alto=0.26, ramas=6, semilla=0):
    """Un florero de cerámica con ramas de eucalipto."""
    e = T.vacio(nombre, lugar, giro, padre)
    rng = np.random.default_rng(semilla)
    T.revolucion(f'{nombre}_jarron', [(0, 0), (0.045, 0), (0.07, 0.05), (0.075, 0.12), (0.04, 0.21), (0.032, alto - 0.01), (0.04, alto)],
                 T.mat('ceramica_blanca', (0.72, 0.7, 0.65), 0.5), e, lados=20, grosor=0.006)
    hojas, tallos = bmesh.new(), bmesh.new()
    for k in range(ramas):
        a = k * 2.39996
        abre = rng.uniform(0.15, 0.45)
        largo = rng.uniform(0.35, 0.6)
        punta = Vector((math.cos(a) * abre * largo, math.sin(a) * abre * largo, alto + largo))
        rama = _arco((0, 0, alto - 0.05), punta, 0.05, 6, hacia=(math.cos(a), math.sin(a), 0))
        _tallo(tallos, rama, 0.004, 0.002, lados=3)
        for j in range(2, len(rama)):
            for lado in (-1, 1):
                d = Vector((math.cos(a + lado * 1.4), math.sin(a + lado * 1.4), 0.3))
                _hoja(hojas, rama[j], d, (0, 0, 1), 0.05, 0.04, oval, caida=0.3, doblez=0.1, filas=3, material=1 + (j % 2))
    _cerrar(nombre, hojas, tallos, e, color_tallo=(0.1, 0.09, 0.06), resolucion=2.0)
    return e
