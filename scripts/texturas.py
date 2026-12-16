"""
Las texturas del estudio que se repiten: madera, ladrillo, hormigón, tela,
azulejos, piedra, paño, acero cepillado. Y las dos alfombras, que no se repiten.

**Por qué existen.** Hasta acá el cuarto entero —color y luz— vivía en un solo
atlas, y en un atlas un píxel es un centímetro y medio: de cerca todo se veía
lavado. Ahora el color de las superficies grandes sale de una textura chica que
se repite (cuatro píxeles por centímetro, a cualquier distancia) y el atlas
guarda sólo la luz, que es suave y no necesita más. Es como lo hace basement.

**Todas cierran sin costura.** El ruido se arma en frecuencias (FFT), que es
periódico por construcción, y las tablas, ladrillos y azulejos entran un número
entero de veces.

Cada función devuelve un arreglo alto × ancho × 4 en sRGB, con la fila 0 abajo,
que es como Blender guarda las imágenes. `TODAS` dice cuántos metros cubre cada
una antes de repetirse.
"""

import numpy as np

#: nombre → (función, lado en píxeles, metros que cubre una repetición)
TODAS = {}


def _textura(lado, metros):
    def registrar(f):
        TODAS[f.__name__] = (f, lado, metros)
        return f
    return registrar


def ruido(n, m=None, beta=2.0, semilla=0, ax=1.0, ay=1.0):
    """Ruido que se repite sin costura. `beta` alto da manchas grandes; `ax`
    mayor que `ay` lo estira a lo largo de x (vetas)."""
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


def _rgba(rgb):
    px = np.ones((*rgb.shape[:2], 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    return px


def _tomar(campo, y, x, dy, dx):
    """El ruido corrido (dy, dx) para cada píxel: así dos tablas vecinas no comparten veta."""
    n, m = campo.shape
    return campo[(y + dy) % n, (x + dx) % m]


@_textura(1024, 3.2)
def piso(n=1024, filas=16, semilla=1):
    """Tablas de roble de 20 cm, con las juntas corridas. La veta corre a lo largo de x."""
    rng = np.random.default_rng(semilla)
    alto = n // filas
    y, x = np.mgrid[0:n, 0:n]
    fila = y // alto
    tabla = np.zeros((n, n), np.int64)
    junta = np.zeros((n, n), bool)
    for f in range(filas):
        cortes = np.sort((rng.integers(0, 4) * n // 4 + np.cumsum(rng.uniform(0.25, 0.42, 3)) * n).astype(int) % n)
        ident = np.searchsorted(cortes, np.arange(n), side='right') % len(cortes)
        tabla[fila == f] = (f * 8 + ident)[x[fila == f]]
        for c in cortes:
            junta[f * alto:(f + 1) * alto, c] = True
    cuantas = filas * 8
    tono = rng.normal(0, 0.075, cuantas)[tabla]
    calidez = rng.normal(0, 0.035, cuantas)[tabla]
    dy, dx = rng.integers(0, n, cuantas)[tabla], rng.integers(0, n, cuantas)[tabla]
    hebra = _tomar(ruido(n, beta=1.1, semilla=semilla, ax=16), y, x, dy, dx)
    mancha = _tomar(ruido(n, beta=2.4, semilla=semilla + 1, ax=9, ay=1.3), y, x, dy, dx)
    # Las catedrales: anillos que la mancha deforma.
    v = (y % alto) / alto
    anillos = np.sin(2 * np.pi * (v * rng.uniform(1.2, 3.2, cuantas)[tabla] + 0.45 * mancha))
    valor = 1 + tono + 0.045 * hebra + 0.07 * mancha + 0.03 * anillos
    base = np.array([0.50, 0.36, 0.24], np.float32)
    rgb = base * valor[..., None] * (1 + calidez[..., None] * np.array([1.0, 0.1, -1.2], np.float32))
    # Las juntas: una línea oscura y, al lado, el canto que agarra la luz.
    borde = (y % alto == 0) | junta
    luz = (y % alto == 1) | np.roll(junta, 1, axis=1)
    rgb[luz] *= 1.07
    rgb[borde] *= 0.42
    return _rgba(rgb)


@_textura(512, 1.2)
def madera(n=512, semilla=3):
    """Chapa de madera clara y pareja: el color final se lo da el tinte de cada mueble."""
    hebra = ruido(n, beta=0.9, semilla=semilla, ax=20)
    mancha = ruido(n, beta=2.2, semilla=semilla + 1, ax=7)
    poro = ruido(n, beta=0.2, semilla=semilla + 2, ax=30)
    v = np.linspace(0, 1, n, endpoint=False, dtype=np.float32)[:, None]
    anillos = np.sin(2 * np.pi * (v * 5 + 0.55 * mancha))
    valor = 0.84 + 0.05 * hebra + 0.055 * mancha + 0.04 * anillos - 0.035 * np.clip(poro - 1.2, 0, 2)
    return _rgba(valor[..., None] * np.array([1.0, 0.965, 0.92], np.float32))


@_textura(1024, 2.4)
def ladrillo(n=1024, hiladas=32, por_fila=10, semilla=7):
    """Ladrillo visto, de 24 × 6,5 cm con junta de un centímetro, trabado a media pieza."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    fv = y / n * hiladas
    fila = np.floor(fv).astype(np.int64)
    v = fv - fila
    fu = x / n * por_fila + 0.5 * (fila % 2)
    u = fu - np.floor(fu)
    pieza = fila * por_fila + np.floor(fu).astype(np.int64) % por_fila
    ju, jv = 0.042, 0.14
    # Cuánto falta para el borde de la pieza, en píxeles: redondea la arista.
    du = (np.minimum(u, 1 - u) - ju / 2) * (n / por_fila)
    dv = (np.minimum(v, 1 - v) - jv / 2) * (n / hiladas)
    adentro = np.clip(np.minimum(du, dv) / 1.6, 0, 1)

    cuantas = hiladas * por_fila
    paleta = np.array([(0.46, 0.25, 0.19), (0.41, 0.21, 0.17), (0.52, 0.30, 0.22), (0.34, 0.18, 0.16),
                       (0.49, 0.32, 0.26), (0.43, 0.24, 0.20), (0.38, 0.22, 0.20)], np.float32)
    color = paleta[rng.integers(0, len(paleta), cuantas)][pieza]
    tono = rng.normal(0, 0.06, cuantas)[pieza]
    yi, xi = y.astype(np.int64), x.astype(np.int64)
    dy, dx = rng.integers(0, n, cuantas)[pieza], rng.integers(0, n, cuantas)[pieza]
    mota = _tomar(ruido(n, beta=1.7, semilla=semilla), yi, xi, dy, dx)
    grano = ruido(n, beta=0.3, semilla=semilla + 1)
    cara = color * (1 + tono + 0.09 * mota + 0.05 * grano)[..., None]
    # La luz viene de arriba: el canto de arriba claro, el de abajo en sombra.
    arriba = np.clip(1 - (1 - v - jv / 2) * (n / hiladas) / 2.2, 0, 1) * (v > 0.5)
    abajo = np.clip(1 - (v - jv / 2) * (n / hiladas) / 2.2, 0, 1) * (v < 0.5)
    cara *= (1 + 0.16 * arriba - 0.22 * abajo)[..., None]

    mezcla = ruido(n, beta=1.2, semilla=semilla + 2)
    junta = np.array([0.47, 0.45, 0.42], np.float32) * (1 + 0.07 * mezcla + 0.06 * grano)[..., None]
    # La junta está hundida: bajo cada ladrillo queda su sombra.
    sombra = np.clip((v - (1 - jv / 2)) / (jv / 2), 0, 1)
    junta *= (0.72 + 0.28 * (1 - sombra))[..., None]
    return _rgba(junta * (1 - adentro[..., None]) + cara * adentro[..., None])


@_textura(512, 3.0)
def hormigon(n=512, semilla=5):
    """Hormigón a la vista, claro: las juntas del encofrado, los pasadores y algún poro."""
    rng = np.random.default_rng(semilla)
    valor = 0.80 + 0.055 * ruido(n, beta=2.7, semilla=semilla) + 0.02 * ruido(n, beta=0.5, semilla=semilla + 1)
    valor += 0.03 * ruido(n, beta=1.6, semilla=semilla + 2, ax=1, ay=9)  # chorreaduras
    y, x = np.mgrid[0:n, 0:n]
    medio = n // 2
    for eje in (y, x):
        valor[eje % medio == 0] -= 0.07
        valor[eje % medio == 1] += 0.02
    # Los pasadores del encofrado: cuatro por panel.
    for cy in (medio // 4, 3 * medio // 4):
        for cx in (medio // 4, 3 * medio // 4):
            d = np.hypot((y % medio) - cy, (x % medio) - cx)
            valor -= 0.10 * np.clip(1 - d / 3.2, 0, 1)
            valor += 0.03 * np.clip(1 - np.abs(d - 4.5) / 1.2, 0, 1)
    for _ in range(260):
        cy, cx, r = rng.integers(0, n), rng.integers(0, n), rng.uniform(0.6, 1.8)
        ys, xs = np.arange(cy - 3, cy + 4) % n, np.arange(cx - 3, cx + 4) % n
        d = np.hypot(*np.mgrid[-3:4, -3:4])
        valor[np.ix_(ys, xs)] -= 0.12 * np.clip(1 - d / r, 0, 1)
    return _rgba(valor[..., None] * np.array([1.0, 0.995, 0.98], np.float32))


@_textura(512, 0.45)
def tela(n=512, hilos=128, semilla=9):
    """Un tejido liso: trama y urdimbre, clarito para que lo tiña cada mueble."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    k = 2 * np.pi * hilos / n
    trama = np.sin(k * x) * np.sin(k * y)
    sarga = np.sin(k * (x + y) / 2)
    valor = 0.84 + 0.055 * trama + 0.03 * sarga + 0.04 * ruido(n, beta=1.4, semilla=semilla) + 0.025 * ruido(n, beta=0.2, semilla=semilla + 1)
    return _rgba(np.repeat(valor[..., None], 3, axis=2))


@_textura(512, 0.9)
def azulejo(n=512, filas=12, por_fila=6, semilla=13):
    """Azulejo de subte, 15 × 7,5 cm, blanco roto con la junta oscura."""
    rng = np.random.default_rng(semilla)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    fv = y / n * filas
    fila = np.floor(fv).astype(np.int64)
    v = fv - fila
    fu = x / n * por_fila + 0.5 * (fila % 2)
    u = fu - np.floor(fu)
    pieza = fila * por_fila + np.floor(fu).astype(np.int64) % por_fila
    du = (np.minimum(u, 1 - u) - 0.014) * (n / por_fila)
    dv = (np.minimum(v, 1 - v) - 0.028) * (n / filas)
    adentro = np.clip(np.minimum(du, dv) / 1.2, 0, 1)
    tono = rng.normal(0, 0.018, filas * por_fila)[pieza]
    # El esmalte: un brillo que cae de arriba y el canto biselado.
    esmalte = 0.035 * (v - 0.5) + 0.05 * np.clip(1 - (1 - v - 0.028) * (n / filas) / 3, 0, 1) * (v > 0.5)
    esmalte -= 0.06 * np.clip(1 - (v - 0.028) * (n / filas) / 3, 0, 1) * (v < 0.5)
    cara = (0.88 + tono + esmalte + 0.012 * ruido(n, beta=1.5, semilla=semilla))[..., None] * np.array([1.0, 0.99, 0.965], np.float32)
    junta = np.array([0.20, 0.20, 0.21], np.float32) * (1 + 0.08 * ruido(n, beta=0.8, semilla=semilla + 1))[..., None]
    return _rgba(junta * (1 - adentro[..., None]) + cara * adentro[..., None])


@_textura(512, 1.2)
def piedra(n=512, semilla=11):
    """Terrazo claro para las mesadas: fondo cremoso y esquirlas de varios tonos."""
    rng = np.random.default_rng(semilla)
    rgb = np.array([0.80, 0.78, 0.74], np.float32) * (1 + 0.03 * ruido(n, beta=2.0, semilla=semilla))[..., None]
    paleta = np.array([(0.95, 0.94, 0.90), (0.33, 0.33, 0.35), (0.62, 0.50, 0.38), (0.20, 0.20, 0.22),
                       (0.74, 0.60, 0.48), (0.55, 0.60, 0.58), (0.90, 0.86, 0.78)], np.float32)
    rgb = np.repeat(rgb, 1, axis=2) if rgb.ndim == 3 else rgb
    borde_roto = ruido(n, beta=1.0, semilla=semilla + 1)
    for _ in range(900):
        cy, cx = rng.integers(0, n), rng.integers(0, n)
        a, b, giro = rng.uniform(1.5, 8.0), rng.uniform(1.2, 4.5), rng.uniform(0, np.pi)
        r = int(np.ceil(max(a, b))) + 1
        gy, gx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        ex = (gx * np.cos(giro) + gy * np.sin(giro)) / a
        ey = (-gx * np.sin(giro) + gy * np.cos(giro)) / b
        ys, xs = np.arange(cy - r, cy + r + 1) % n, np.arange(cx - r, cx + r + 1) % n
        dentro = (ex * ex + ey * ey + 0.18 * borde_roto[np.ix_(ys, xs)]) < 1.0
        zona = rgb[np.ix_(ys, xs)]
        zona[dentro] = paleta[rng.integers(0, len(paleta))] * rng.uniform(0.9, 1.05)
        rgb[np.ix_(ys, xs)] = zona
    return _rgba(rgb)


@_textura(256, 0.6)
def pano(n=256, semilla=21):
    """Paño de billar: lana peinada, sin dibujo. El pelo corre a lo largo de x."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    pelo = ruido(n, beta=0.6, semilla=semilla, ax=6)
    pelusa = ruido(n, beta=0.1, semilla=semilla + 1)
    uso = ruido(n, beta=2.5, semilla=semilla + 2)
    # 64 vueltas y no 128: a 256 px, 128 caen justo en el píxel y la sarga se borra.
    sarga = np.sin(2 * np.pi * (x + y) * 64 / n)
    valor = 0.86 + 0.03 * pelo + 0.018 * pelusa + 0.022 * uso + 0.008 * sarga
    return _rgba(np.repeat(valor[..., None], 3, axis=2))


@_textura(256, 0.6)
def acero_cepillado(n=256, semilla=21):
    """Acero cepillado a lo largo de x: rayas finas y alguna banda, clarito para que lo tiña cada pieza."""
    raya = ruido(n, beta=0.35, semilla=semilla, ax=90)
    banda = ruido(n, beta=1.6, semilla=semilla + 1, ax=14)
    nube = ruido(n, beta=2.4, semilla=semilla + 2)
    valor = 0.84 + 0.045 * raya + 0.03 * banda + 0.02 * nube
    return _rgba(valor[..., None] * np.array([0.985, 0.995, 1.0], np.float32))


@_textura(256, 0.64)
def cuero(n=256, celdas=96, semilla=23):
    """Cuero de grano grueso: celdas de 7 mm entre surcos y alguna arruga larga. Contrastado,
    porque tiñe casi negro y sin brillo horneado el grano es lo único que lo dice."""
    rng = np.random.default_rng(semilla)
    lado = n / celdas
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    iy, ix = np.floor(y / lado).astype(np.int64), np.floor(x / lado).astype(np.int64)
    semillas = rng.uniform(0.15, 0.85, (celdas, celdas, 2)).astype(np.float32)
    # La distancia a la celda más cercana y a la segunda: donde se igualan hay un surco.
    f1 = np.full((n, n), 1e9, np.float32)
    f2 = f1.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cy, cx = iy + dy, ix + dx
            s = semillas[cy % celdas, cx % celdas]
            d = np.hypot((cy + s[..., 0]) * lado - y, (cx + s[..., 1]) * lado - x)
            f2 = np.minimum(f2, np.maximum(f1, d))
            f1 = np.minimum(f1, d)
    grano = np.clip((f2 - f1) / (0.5 * lado), 0, 1)
    grano = grano * grano * (3 - 2 * grano)
    arruga = ruido(n, beta=1.9, semilla=semilla + 1, ay=3)
    mancha = ruido(n, beta=2.5, semilla=semilla + 2)
    valor = 0.62 + 0.24 * grano + 0.06 * arruga + 0.05 * mancha
    return _rgba(valor[..., None] * np.array([1.0, 0.985, 0.965], np.float32))


@_textura(64, 0.16)
def chapa_perforada(n=64, filas=12, semilla=23):
    """Chapa con agujeros al tresbolillo, uno cada 13 mm: el calientatazas de la espresso."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) + 0.5
    paso = n / filas
    corrida = (np.floor(y / paso) % 2) * paso / 2
    d = np.hypot((x + corrida) % paso - paso / 2, y % paso - paso / 2)
    # Agujeros de 8 mm: a 4 px por cm son tres píxeles, con el borde suavizado.
    agujero = np.clip((paso * 0.3 - d) / 1.2 + 0.5, 0, 1)
    chapa = 0.84 + 0.03 * ruido(n, beta=0.4, semilla=semilla, ax=8)
    valor = chapa * (1 - 0.85 * agujero)
    return _rgba(np.repeat(valor[..., None], 3, axis=2))


def _tejido(alto, ancho, semilla):
    y, x = np.mgrid[0:alto, 0:ancho].astype(np.float32)
    nudo = np.sin(x * np.pi / 2) * np.sin(y * np.pi / 2)
    return 1 + 0.05 * nudo + 0.04 * ruido(alto, ancho, beta=0.6, semilla=semilla)


@_textura(1024, 0.0)
def alfombra(n=1024, semilla=17):
    """Las dos alfombras en una imagen: arriba la del living, abajo la de la oficina.
    No se repite: cada alfombra usa su mitad."""
    alto = n // 2
    y, x = np.mgrid[0:alto, 0:n].astype(np.float32)
    u, v = x / n, y / alto
    # Las alfombras son casi cuadradas aunque su mitad de imagen no: todo se
    # mide en fracción del lado, así las guardas salen parejas.
    borde = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))

    # Living: terracota con un enrejado de rombos crema y azul, y dos guardas.
    terracota, crema, azul = (np.array(c, np.float32) for c in ((0.50, 0.21, 0.13), (0.80, 0.71, 0.56), (0.10, 0.14, 0.24)))
    a, b = (u + v) * 7, (u - v) * 7
    rombo = np.minimum(np.abs(a - np.round(a)), np.abs(b - np.round(b)))
    centro = np.hypot(a - np.floor(a) - 0.5, b - np.floor(b) - 0.5)
    living = np.broadcast_to(terracota, (alto, n, 3)).copy()
    living[rombo < 0.05] = crema
    living[centro < 0.14] = azul
    living[centro < 0.06] = crema
    living[borde < 0.078] = azul
    living[(borde > 0.022) & (borde < 0.032)] = crema
    living[(borde > 0.052) & (borde < 0.060)] = crema
    living[(borde > 0.078) & (borde < 0.086)] = crema
    living *= _tejido(alto, n, semilla)[..., None]

    # Oficina: gris grafito jaspeado, con una guarda fina clara.
    grafito, perla = np.array([0.20, 0.21, 0.23], np.float32), np.array([0.62, 0.61, 0.58], np.float32)
    jaspe = 1 + 0.10 * ruido(alto, n, beta=0.9, semilla=semilla + 3) + 0.06 * ruido(alto, n, beta=2.2, semilla=semilla + 4)
    oficina = grafito * jaspe[..., None]
    oficina[(borde > 0.04) & (borde < 0.048)] = perla
    oficina[(borde > 0.058) & (borde < 0.062)] = perla
    oficina *= _tejido(alto, n, semilla + 5)[..., None]

    return _rgba(np.concatenate([oficina, living], axis=0))


def generar():
    """Todas, como {nombre: (píxeles, metros)}."""
    return {nombre: (f(lado), metros) for nombre, (f, lado, metros) in TODAS.items()}
