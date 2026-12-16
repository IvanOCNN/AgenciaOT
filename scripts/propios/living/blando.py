"""
Lo blando del living: el almohadón de caja con vivo y el almohadón suelto de
canto vivo.

Los dos nacen en un marco propio —la planta en x e y, el grosor hacia +z— y van
a parar a una `comun.Malla` con la matriz que se les pase: así un respaldo es
el mismo almohadón que un asiento, parado y recostado.
"""

import math

import numpy as np

if __package__:
    from . import comun
else:  # corrido suelto, con la carpeta en sys.path
    import comun


def marco(origen, u, v):
    """La matriz que lleva x a `u`, y a `v` y z a u × v, con el origen en `origen`."""
    u, v = np.asarray(u, float), np.asarray(v, float)
    u, v = u / np.linalg.norm(u), v / np.linalg.norm(v)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = u, v, np.cross(u, v), origen
    return m


def giro(eje, grados):
    """Matriz de giro sobre un eje del marco propio (0, 1, 2)."""
    c, s = math.cos(math.radians(grados)), math.sin(math.radians(grados))
    a, b = [i for i in range(3) if i != eje]
    m = np.eye(4)
    m[a, a], m[a, b], m[b, a], m[b, b] = c, -s, s, c
    if eje == 1:
        m[a, b], m[b, a] = s, -s
    return m


def llevar(puntos, matriz):
    p = np.asarray(puntos, float)
    return p @ matriz[:3, :3].T + matriz[:3, 3]


def planta(a, b, r, kc, ks):
    """
    Un rectángulo de esquinas redondas, centrado, de medio ancho `a` y medio
    largo `b`. Devuelve los puntos en sentido antihorario y cuánto de esquina
    tiene cada uno (1 en el arco, 0 en el lado). Con los mismos `kc` y `ks`,
    dos plantas de distinto tamaño tienen los puntos en correspondencia.
    """
    r = max(1e-4, min(r, a * 0.98, b * 0.98))
    signos = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    pts, esq = [], []
    for q in range(4):
        sx, sy = signos[q]
        cx, cy = sx * (a - r), sy * (b - r)
        for k in range(kc + 1):
            t = (q + k / kc) * math.pi / 2
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
            esq.append(1.0)
        nx, ny = signos[(q + 1) % 4]
        t = (q + 1) * math.pi / 2
        p0, p1 = pts[-1], (nx * (a - r) + r * math.cos(t), ny * (b - r) + r * math.sin(t))
        for j in range(1, ks + 1):
            f = j / (ks + 1)
            pts.append((p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f))
            esq.append(0.0)
    return np.array(pts), np.array(esq)


def almohadon(malla, matriz, ancho, largo, costura, corona, radio=0.05, panza=0.008, semilla=0,
              kc=2, ks=3, relieve=0.004, caida=0.006, tapa=None, flojo=0.0, fondo=False):
    """
    Un almohadón de caja: la cara de abajo abierta en z 0, el costado con su
    panza, el vivo a `costura` de alto —que es donde corta el sombreado— y
    arriba la tapa, que sube `corona` hasta el centro.

    `tapa` es cómo sube: (cuánto entra desde el vivo, qué parte de la corona
    lleva subida). `relieve` es lo desparejo de la tapa, `caida` lo que baja el
    vivo en las esquinas y `flojo` lo que se vence el borde de +y entre sus dos
    puntas: un respaldo de pluma parado. `fondo` cierra la cara de abajo, para
    el que queda parado y se le puede ver por detrás.
    """
    a, b = ancho / 2, largo / 2
    m = min(a, b)
    if tapa is None:
        tapa = ((min(0.024, 0.08 * m), 0.52), (min(0.07, 0.22 * m), 0.82), (min(0.17, 0.5 * m), 0.97))
    # (cuánto entra, alto, radio de la esquina, cuánto pesa el relieve)
    anillos = [(0.010, 0.0, radio, 0.0), (-panza, 0.42 * costura, radio + panza, 0.0), (0.0, costura, radio, 0.0)]
    anillos += [(d, costura + f * corona, radio + 0.8 * d, peso) for (d, f), peso in zip(tapa, (0.35, 0.8, 1.0))]
    filas = []
    for j, (d, z, r, peso) in enumerate(anillos):
        p, esq = planta(a - d, b - d, r, kc, ks)
        x, y = p[:, 0].copy(), p[:, 1].copy()
        zz = np.full(len(p), float(z))
        if j == 1:
            # La panza no es pareja: más llena a mitad de lado que en la esquina.
            f = 1 + 0.25 * comun.ondas(x, y, semilla + 7, 0.4) - 0.3 * esq
            x += np.sign(x) * panza * (f - 1) * (np.abs(x) > a - 0.02)
            y += np.sign(y) * panza * (f - 1) * (np.abs(y) > b - 0.02)
        if j == 2:
            zz -= caida * esq
            zz += 0.25 * relieve * comun.ondas(x, y, semilla + 3, 0.5)
        if peso:
            zz += relieve * peso * comun.ondas(x, y, semilla, 0.32)
        if flojo and j:
            y -= flojo * (1 - (x / a) ** 2) * comun.suave((y / b - 0.2) / 0.8)
        filas.append(np.stack([x, y, zz], axis=1))
    n = len(filas[0])
    base = malla.rejilla([llevar(f, matriz) for f in filas], cerrar_u=True, filos_v=(2,))
    cima = costura + corona + relieve * float(comun.ondas(0.0, 0.0, semilla, 0.32))
    centro = malla.agregar(llevar([(0.0, 0.0, cima)], matriz), [])
    ultimo = base + (len(filas) - 1) * n
    for i in range(n):
        malla.caras.append((ultimo + i, ultimo + (i + 1) % n, centro))
    if fondo:
        malla.tapa(range(base + n - 1, base - 1, -1))


def suelto(malla, matriz, ancho, alto, grosor, semilla=0, ks=3, pico=0.016):
    """
    Un almohadón suelto, de canto vivo: dos tapas cosidas por el borde. Las
    esquinas terminan en punta y los lados entran un poco, que es lo que hace
    el relleno al tirar de la costura. La planta va en x e y; el grosor, a los
    dos lados de z 0.
    """
    a, b, g = ancho / 2, alto / 2, grosor / 2
    esquinas = [(a, b), (-a, b), (-a, -b), (a, -b)]
    borde, esq = [], []
    for q in range(4):
        p0, p1 = np.array(esquinas[q]), np.array(esquinas[(q + 1) % 4])
        lado = p1 - p0
        adentro = np.array([-lado[1], lado[0]]) / np.linalg.norm(lado)
        for j in range(ks + 1):
            f = j / (ks + 1)
            borde.append(p0 + lado * f + adentro * pico * math.sin(math.pi * f) ** 0.8)
            esq.append(1.0 if j == 0 else 0.0)
    borde, esq = np.array(borde), np.array(esq)
    n = len(borde)
    rng = np.random.default_rng(semilla)
    # El borde ondea apenas: una costura nunca queda en un plano.
    onda = 0.006 * comun.ondas(borde[:, 0], borde[:, 1], semilla + 11, 0.25) * (1 - esq)
    costura = np.stack([borde[:, 0], borde[:, 1], onda], axis=1)
    lleno = 1 + 0.08 * rng.uniform(-1, 1)
    for cara in (1, -1):
        filas = [costura]
        for entra, sube in ((0.17, 0.60), (0.46, 0.93)):
            p = borde * (1 - entra)
            # Hacia adentro la planta se redondea y las puntas quedan flacas.
            radio = np.linalg.norm(p / np.array([a, b]), axis=1)
            p = p * (1 - 0.10 * entra / 0.46 * (radio - 1))[:, None]
            z = g * lleno * sube * (1 - 0.55 * esq * (entra < 0.3))
            z = z + 0.004 * comun.ondas(p[:, 0], p[:, 1], semilla + (5 if cara > 0 else 9), 0.2)
            filas.append(np.stack([p[:, 0], p[:, 1], cara * z], axis=1))
        if cara < 0:
            filas = [f[::-1] for f in filas]
        puntos = [llevar(f, matriz) for f in filas]
        if cara > 0:
            base = malla.rejilla(puntos, cerrar_u=True, filos_v=(0,))
            primero = base
        else:
            # La otra tapa comparte la costura: se arma sobre los mismos vértices, al revés.
            orden = [primero + (n - 1 - i) for i in range(n)]
            base = malla.agregar(np.concatenate(puntos[1:]), [])
            anillos = [orden, [base + i for i in range(n)], [base + n + i for i in range(n)]]
            for r0, r1 in zip(anillos, anillos[1:]):
                for i in range(n):
                    malla.caras.append((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
            base = base - n  # para que «último anillo» caiga donde corresponde
        ultimo = base + 2 * n
        centro = malla.agregar(llevar([(0.0, 0.0, cara * g * lleno)], matriz), [])
        for i in range(n):
            malla.caras.append((ultimo + i, ultimo + (i + 1) % n, centro))
