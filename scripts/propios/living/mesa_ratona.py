"""
La mesa ratona del living: una bandeja de nogal con planta de barco —el borde
apenas levantado, el canto afinado por abajo— sobre cuatro patas torneadas,
abiertas, con regatón de latón.

Mide lo que la de terceros: 1,518 × 0,419 m, y la tapa queda a 30 cm, que es
donde se apoya el mate; el borde sube 1,1 cm más. El largo va en X: en el
living se gira un cuarto de vuelta.
"""

import math

import numpy as np

if __package__:
    from . import comun
else:  # corrido suelto, con la carpeta en sys.path
    import comun

T = comun.T

LARGO, ANCHO, ALTO = 1.5176, 0.4191, 0.30
#: Qué tan cuadrada es la planta: 2 es una elipse; más, un rectángulo de puntas redondas.
PANZA = 2.9
#: El perfil del canto, de adentro hacia afuera y hacia abajo: (cuánto se achica
#: la planta, altura). El primero es el borde de la cara plana; después el
#: borde levantado, el canto y el bisel de abajo.
PERFIL = [(0.036, 0.3000), (0.029, 0.3010), (0.021, 0.3070), (0.012, 0.3110), (0.004, 0.3096),
          (0.000, 0.3040), (0.000, 0.2925), (0.052, 0.2700)]
#: Los anillos donde el canto corta el sombreado: donde arranca y donde termina el bisel.
FILOS = (6, 7)
#: Dónde nace cada pata bajo la tapa y dónde pisa, en (x, y) del cuadrante positivo.
PATA_ARRIBA, PATA_PISO = (0.405, 0.098), (0.515, 0.150)
REGATON = 0.045


def _angulos(n):
    """
    Los parámetros de un contorno de `n` puntos: repartidos mitad por recorrido
    y mitad por cuánto dobla, así las puntas no quedan facetadas. Simétrico.
    """
    a, b, p = LARGO / 2, ANCHO / 2, 2 / PANZA
    t = np.linspace(0, math.pi / 2, 3000)
    x, y = a * np.cos(t) ** p, b * np.sin(t) ** p
    recorrido = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    # Hacia dónde mira la normal: de 0 (la punta) a 90° (el costado).
    giro = np.arctan2(np.sin(t) ** (2 - p) / b, np.cos(t) ** (2 - p) / a)
    avance = 0.5 * recorrido / recorrido[-1] + 0.5 * giro / giro[-1]
    q = np.interp(np.linspace(0, 1, n // 4 + 1), avance, t)
    q[0], q[-1] = 0.0, math.pi / 2  # las puntas y los costados, exactos: son la caja
    return np.concatenate([q, math.pi - q[-2::-1], math.pi + q[1:], 2 * math.pi - q[-2:0:-1]])


def _anillo(t, achica, z):
    """La planta con los dos semiejes achicados `achica`, a la altura `z`."""
    a, b, p = LARGO / 2 - achica, ANCHO / 2 - achica, 2 / PANZA
    c, s = np.cos(t), np.sin(t)
    return np.stack([a * np.sign(c) * np.abs(c) ** p, b * np.sign(s) * np.abs(s) ** p, np.full_like(t, z)], axis=1)


def _tapa(nombre, material, col, puntos=56):
    t = _angulos(puntos)
    n = len(t)
    m = comun.Malla()
    m.rejilla([_anillo(t, d, z) for d, z in PERFIL], cerrar_u=True, filos_v=FILOS)
    m.tapa(range(n))  # la cara plana: ahí se apoya el mate
    m.tapa(range((len(PERFIL) - 1) * n, len(PERFIL) * n))
    return m.objeto(f'{nombre}_tapa', material, veta=0, col=col, ot_quitar='-z', orientar=True)


def _patas(nombre, material, laton, col, lados=10):
    """Las cuatro patas: cónicas, abiertas hacia las puntas y hacia los costados."""
    base = PERFIL[-1][1] - 0.008
    perfil = [(0.0, 0.0105), (REGATON, 0.0128), (0.14, 0.0168), (base, 0.0195)]  # (altura, radio)
    madera, metal = comun.Malla(), comun.Malla()
    for sx in (-1, 1):
        for sy in (-1, 1):
            anillos = []
            for z, r in perfil:
                k = 1 - z / base
                cx = sx * (PATA_ARRIBA[0] + (PATA_PISO[0] - PATA_ARRIBA[0]) * k)
                cy = sy * (PATA_ARRIBA[1] + (PATA_PISO[1] - PATA_ARRIBA[1]) * k)
                anillos.append([(cx + r * math.cos(2 * math.pi * j / lados), cy + r * math.sin(2 * math.pi * j / lados), z)
                                for j in range(lados)])
            metal.rejilla(anillos[:2], cerrar_u=True, filos_v=(1,))
            madera.rejilla(anillos[1:], cerrar_u=True)
    return [madera.objeto(f'{nombre}_patas', material, veta=2, col=col), metal.objeto(f'{nombre}_regatones', laton, col=col)]


def _travesanos(nombre, material, col):
    """El listón que une cada par de patas, atornillado bajo la tapa."""
    alto = 0.024
    z = PERFIL[-1][1] - alto / 2
    lista = [((0.054, 2 * PATA_ARRIBA[1] + 0.07, alto), (sx * (PATA_ARRIBA[0] + 0.004), 0.0, z)) for sx in (-1, 1)]
    o = T.cajas(f'{nombre}_travesanos', lista, material, col=col, veta=1, quitar='+z')
    m = o.modifiers.new('bisel', 'BEVEL')
    m.width, m.segments, m.limit_method = 0.004, 1, 'ANGLE'
    return o


def construir(nombre, col=None):
    """Arma la mesa en el origen y devuelve sus objetos."""
    nogal = comun.nogal_oscuro()
    objs = [_tapa(nombre, nogal, col), _travesanos(nombre, nogal, col)]
    objs += _patas(nombre, nogal, comun.laton(), col)
    return objs
