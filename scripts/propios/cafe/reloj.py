"""
El reloj de pared: un regulador gótico de roble oscuro, diseño propio en el
estilo que eligió Fabri el 2026-12-20. Una caja alta y angosta colgada del
pilar: abajo, gotas torneadas y una base moldurada; al medio, la puerta con arco
ojival, travesaño y trifolio, con el péndulo de latón a la vista sobre
terciopelo; arriba, la esfera clara con números romanos entre dos columnitas, y
de remate un frontón con rosetón, crestería y tres pináculos.

Se modela acostado —el frente mirando a +Z, lo alto hacia +Y— y al final se
para: queda mirando a -Y, plano por detrás, que es como cuelga.

El péndulo va aparte (`<nombre>_pendulo_*`): `armar-cuarto.py` lo marca suelto
y el sitio lo hace oscilar (`pendulo.ts`). Cuelga de `PIVOTE`, el punto más alto
de su varilla.
"""

import math

import bpy  # pyright: ignore[reportMissingImports]

from mathutils import Matrix  # pyright: ignore[reportMissingImports]

import cafe_comun as C

#: Del pilar al frente de la cornisa, lo más saliente.
FONDO = 0.15
#: El cuerpo: ancho y fondo de la caja.
ANCHO, CAJA = 0.34, 0.12
#: El frente de la puerta y del capitel.
FRENTE = CAJA + 0.015
#: La esfera: centro (en alto) y radio del hueco.
ESFERA_Y, R_ESFERA = 0.785, 0.105
#: De dónde cuelga el péndulo (x, alto, fondo) y dónde queda la lenteja.
PIVOTE = (0.0, 0.70, 0.05)
LENTEJA_Y = 0.30
#: La hora que marca: las diez y diez.
HORA, MINUTO = 10, 9
LADOS = 40


# ---------------------------------------------------------------------------
# Contornos


def _rect(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def _trazo(a, b, ancho):
    dx, dy = b[0] - a[0], b[1] - a[1]
    largo = math.hypot(dx, dy)
    nx, ny = -dy / largo * ancho / 2, dx / largo * ancho / 2
    return [(a[0] - nx, a[1] - ny), (b[0] - nx, b[1] - ny), (b[0] + nx, b[1] + ny), (a[0] + nx, a[1] + ny)]


def _letra(letra, x, alto, k):
    """Una letra romana con serifas, el pie en y 0, a escala `k`: sus polígonos y su ancho."""
    grueso, fino, serifa, pie = 0.0056 * k, 0.0026 * k, 0.0022 * k, 0.0047 * k
    if letra == 'I':
        c = x + pie
        return [_rect(c - grueso / 2, c + grueso / 2, 0, alto), _rect(c - pie, c + pie, 0, serifa),
                _rect(c - pie, c + pie, alto - serifa, alto)], 2 * pie
    a, s = 0.0078 * k, 0.0038 * k
    c = x + a + 0.002 * k
    if letra == 'V':
        partes = [_trazo((c - a, alto), (c, 0.0006 * k), grueso), _trazo((c + a, alto), (c, 0.0006 * k), fino),
                  _rect(c - a - s, c - a + s, alto - serifa, alto), _rect(c + a - s, c + a + s, alto - serifa, alto)]
    else:
        partes = [_trazo((c - a, alto), (c + a, 0), grueso), _trazo((c + a, alto), (c - a, 0), fino)]
        partes += [_rect(px - s, px + s, py, py + serifa) for px, py in ((c - a, 0), (c + a, 0))]
        partes += [_rect(px - s, px + s, py - serifa, py) for px, py in ((c - a, alto), (c + a, alto))]
    return partes, 2 * (a + 0.002 * k)


def _numero(texto, alto, k):
    partes, x = [], 0.0
    for i, letra in enumerate(texto):
        p, ancho = _letra(letra, x, alto, k)
        partes += p
        x += ancho + (0.0014 * k if i < len(texto) - 1 else 0)
    return [[(px - x / 2, py) for px, py in p] for p in partes]


def _anillo(cx, cy, r_fuera, r_dentro, lados, fase=0.0):
    partes = []
    for i in range(lados):
        a, b = fase + 2 * math.pi * i / lados, fase + 2 * math.pi * (i + 1.06) / lados
        partes.append([(cx + r_dentro * math.cos(a), cy + r_dentro * math.sin(a)), (cx + r_fuera * math.cos(a), cy + r_fuera * math.sin(a)),
                       (cx + r_fuera * math.cos(b), cy + r_fuera * math.sin(b)), (cx + r_dentro * math.cos(b), cy + r_dentro * math.sin(b))])
    return partes


def _redondel(cx, cy, r, lados=10):
    return [(cx + r * math.cos(2 * math.pi * i / lados), cy + r * math.sin(2 * math.pi * i / lados)) for i in range(lados)]


def _aguja(largo, cola, ancho, anillo, punta):
    """Una aguja calada: el palo, el anillo hueco y la punta de lanza; la cola con su contrapeso."""
    ya, r_fuera, r_dentro = anillo
    base, media = punta
    partes = [_rect(-ancho / 2, ancho / 2, -cola, ya - r_fuera * 0.8),
              _rect(-ancho * 0.45, ancho * 0.45, ya + r_fuera * 0.8, base + 0.002),
              _redondel(0, -cola - ancho * 1.2, ancho * 1.5, 8)]
    partes += _anillo(0, ya, r_fuera, r_dentro, 12)
    partes.append([(0, base), (media, base + (largo - base) * 0.38), (0, largo), (-media, base + (largo - base) * 0.38)])
    return partes


def _arco(ancho, arranque, radio, pasos=8):
    """Un arco ojival de izquierda a derecha: dos arcos de `radio` que se cortan arriba, en x 0."""
    m = ancho / 2
    centro = radio - m  # cada arco tiene el centro del otro lado del eje
    tope = math.acos(-centro / radio)
    izq = [(centro + radio * math.cos(math.pi - (math.pi - tope) * i / pasos), arranque + radio * math.sin(math.pi - (math.pi - tope) * i / pasos))
           for i in range(pasos + 1)]
    return izq + [(-x, y) for x, y in reversed(izq[:-1])]


def _enjutas(arco, tope):
    """Lo que queda entre el arco y una línea de arriba, en trapecios: la madera sobre el hueco."""
    return [[a, b, (b[0], tope), (a[0], tope)] for a, b in zip(arco, arco[1:])]


def _marco_redondo(cx, cy, r, x0, x1, y0, y1, lados=LADOS):
    """Un rectángulo con un hueco redondo, en trapecios que van del círculo al borde."""
    esquinas = [math.atan2(y - cy, x - cx) % (2 * math.pi) for x, y in ((x1, y1), (x0, y1), (x0, y0), (x1, y0))]
    angulos = sorted({round(2 * math.pi * i / lados, 9) for i in range(lados)} | {round(a, 9) for a in esquinas})

    def borde(a):
        dx, dy = math.cos(a), math.sin(a)
        t = min((x1 - cx) / dx if dx > 1e-9 else 9, (x0 - cx) / dx if dx < -1e-9 else 9,
                (y1 - cy) / dy if dy > 1e-9 else 9, (y0 - cy) / dy if dy < -1e-9 else 9)
        return (cx + dx * t, cy + dy * t)

    partes = []
    for a, b in zip(angulos, angulos[1:] + [angulos[0] + 2 * math.pi]):
        ca, cb = (cx + r * math.cos(a), cy + r * math.sin(a)), (cx + r * math.cos(b), cy + r * math.sin(b))
        ba, bb = borde(a), borde(b)
        mitad = borde((a + b) / 2)
        if abs(ba[0] - bb[0]) > 1e-6 and abs(ba[1] - bb[1]) > 1e-6:  # dobla una esquina: va en dos
            partes += [[ca, ba, mitad], [ca, mitad, bb, cb]]
        else:
            partes.append([ca, ba, bb, cb])
    return partes


# ---------------------------------------------------------------------------
# Piezas


def _vertical(nombre, perfil, material, x, y, z, lados=12):
    """Algo torneado parado: el perfil (radio, alto) desde `y` para arriba."""
    return C.torno(nombre, perfil, material, lados=lados, lugar=(x, y, z), rot=(-math.pi / 2, 0, 0))


def construir(nombre):
    """El reloj en la colección activa, centrado, con su punto más bajo en z 0."""
    madera, terciopelo, laton, esfera, negro = (C.mat(k) for k in ('roble_oscuro', 'terciopelo', 'laton', 'esfera', 'negro'))
    objs = []
    m = ANCHO / 2

    # Abajo: una gota torneada al medio y dos más chicas, y la base en dos escalones.
    gota = [(0.0, 0.0), (0.006, 0.008), (0.012, 0.02), (0.021, 0.034), (0.026, 0.048), (0.019, 0.06), (0.028, 0.068), (0.028, 0.075),
            (0.0, 0.075)]
    objs.append(_vertical(f'{nombre}_gota', gota, madera, 0, 0, CAJA / 2))
    for lado in (-1, 1):
        objs.append(_vertical(f'{nombre}_gota_{"di"[lado < 0]}', [(r * 0.6, h * 0.6) for r, h in gota], madera, lado * 0.135, 0.03, CAJA / 2))
    objs.append(C.cajas(f'{nombre}_base', [((0.30, 0.025, 0.11), (0, 0.0875, 0.055))], madera, b=0.004))
    objs.append(C.caja(f'{nombre}_zocalo', (0.38, 0.045, 0.14), (0, 0.1225, 0.07), madera, b=0.008))

    # El cuerpo: fondo de terciopelo, costados y la puerta de arco ojival con travesaño y trifolio.
    y0, y1 = 0.145, 0.64
    objs.append(C.caja(f'{nombre}_fondo', (ANCHO - 0.02, y1 - y0, 0.012), (0, (y0 + y1) / 2, 0.006), terciopelo))
    objs.append(C.cajas(f'{nombre}_costados', [((0.02, y1 - y0, CAJA), (lado * (m - 0.01), (y0 + y1) / 2, CAJA / 2)) for lado in (-1, 1)], madera))
    hueco, arranque = 0.24, 0.47
    arco = _arco(hueco, arranque, 0.16)
    puerta = [_rect(-m, -hueco / 2, y0, y1), _rect(hueco / 2, m, y0, y1), _rect(-hueco / 2, hueco / 2, y0, 0.19)] + _enjutas(arco, y1)
    objs.append(C.piezas(f'{nombre}_puerta', [C.cuna(p, CAJA, FRENTE) for p in puerta], madera))
    traceria = [_rect(-hueco / 2, hueco / 2, arranque - 0.006, arranque + 0.006), _rect(-0.004, 0.004, arranque + 0.006, 0.522)]
    for k in range(3):
        a = math.pi / 2 + k * 2 * math.pi / 3
        traceria += _anillo(0.019 * math.cos(a), 0.548 + 0.019 * math.sin(a), 0.017, 0.012, 14)
    objs.append(C.piezas(f'{nombre}_traceria', [C.cuna(p, CAJA + 0.002, FRENTE - 0.003) for p in traceria], madera))
    objs.append(C.caja(f'{nombre}_escala', (0.08, 0.012, 0.003), (0, 0.215, 0.0135), laton))

    # El péndulo, suelto: varilla y lenteja de latón.
    px, py, pz = PIVOTE
    objs.append(C.caja(f'{nombre}_pendulo_varilla', (0.008, py - LENTEJA_Y, 0.004), (px, (py + LENTEJA_Y) / 2, pz), laton))
    lenteja = [(0.0, 0.0), (0.045, 0.004), (0.055, 0.009), (0.055, 0.011), (0.045, 0.016), (0.0, 0.02)]
    objs.append(C.torno(f'{nombre}_pendulo_lenteja', lenteja, laton, lados=24, lugar=(px, LENTEJA_Y, pz - 0.01)))

    # El capitel: moldura, la caja, el frente con el hueco redondo, la esfera, el bisel y dos columnitas.
    objs.append(C.caja(f'{nombre}_moldura', (0.37, 0.03, 0.135), (0, 0.655, 0.0675), madera, b=0.005))
    objs.append(C.caja(f'{nombre}_capitel', (ANCHO, 0.23, CAJA), (0, 0.785, CAJA / 2), madera))
    frente = _marco_redondo(0, ESFERA_Y, R_ESFERA, -m, m, 0.67, 0.90)
    objs.append(C.piezas(f'{nombre}_frente', [C.cuna(p, CAJA, FRENTE) for p in frente], madera))
    cara = CAJA + 0.004
    objs.append(C.torno(f'{nombre}_esfera', [(R_ESFERA, CAJA), (R_ESFERA, cara), (0.0, cara)], esfera, lados=LADOS, lugar=(0, ESFERA_Y, 0)))
    objs.append(C.piezas(f'{nombre}_bisel', [C.cuna(p, FRENTE, FRENTE + 0.004) for p in _anillo(0, ESFERA_Y, R_ESFERA + 0.01, R_ESFERA - 0.001, LADOS)],
                         laton))
    columna = [(0.014, 0.0), (0.014, 0.012), (0.009, 0.02), (0.009, 0.21), (0.014, 0.218), (0.014, 0.23), (0.0, 0.23)]
    for lado in (-1, 1):
        objs.append(_vertical(f'{nombre}_columna_{"di"[lado < 0]}', columna, madera, lado * (m + 0.008), 0.67, CAJA + 0.008))

    # La esfera: números romanos, dos aros, una rosetita y las agujas caladas.
    k, r0, alto = 0.66, 0.066, 0.027
    marcas = []
    for h in range(12):
        texto = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][h]
        marcas += [C.cuna([(x, y + r0) for x, y in p], cara - 0.0004, cara + 0.0012, giro=-h * math.pi / 6, lugar=(0, ESFERA_Y))
                   for p in _numero(texto, alto, k)]
    for r in (0.062, 0.098):
        marcas += [C.cuna(p, cara - 0.0004, cara + 0.001, lugar=(0, ESFERA_Y)) for p in _anillo(0, 0, r, r - 0.0022, LADOS)]
    for i in range(4):
        a = i * math.pi / 2
        marcas.append(C.cuna(_redondel(0.008 * math.cos(a), 0.008 * math.sin(a), 0.006, 8), cara - 0.0004, cara + 0.0012, lugar=(0, ESFERA_Y)))
    objs.append(C.piezas(f'{nombre}_marcas', marcas, negro))
    minutos = MINUTO / 60
    for sufijo, partes, vueltas, z in (
            ('horaria', _aguja(0.058, 0.012, 0.0036, (0.036, 0.008, 0.005), (0.045, 0.0058)), (HORA % 12 + minutos) / 12, cara + 0.0018),
            ('minutero', _aguja(0.090, 0.018, 0.0028, (0.065, 0.0058, 0.0035), (0.075, 0.0042)), minutos, cara + 0.0036)):
        objs.append(C.piezas(f'{nombre}_{sufijo}', [C.cuna(p, z, z + 0.0014, giro=-vueltas * 2 * math.pi, lugar=(0, ESFERA_Y)) for p in partes],
                             negro))
    objs.append(C.torno(f'{nombre}_eje', [(0.006, cara), (0.006, cara + 0.006), (0.0, cara + 0.0075)], laton, lados=10, lugar=(0, ESFERA_Y, 0)))

    # El remate: cornisa, frontón con rosetón de latón y crestería, y tres pináculos.
    objs.append(C.cajas(f'{nombre}_cornisa', [((0.40, 0.035, FONDO), (0, 0.9175, FONDO / 2)), ((0.36, 0.015, 0.13), (0, 0.9425, 0.065))],
                        madera, b=0.004))
    fronton = [(-0.13, 0.95), (0.13, 0.95), (0.112, 0.975), (0.085, 1.0), (0.048, 1.024), (0.0, 1.042), (-0.048, 1.024), (-0.085, 1.0),
               (-0.112, 0.975)]
    objs.append(C.piezas(f'{nombre}_fronton', [C.cuna(fronton, 0.04, 0.11)], madera, liso=30))
    roseton = [C.cuna(_redondel(0, 0.988, 0.007, 10), 0.11, 0.116)]
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        roseton += [C.cuna(p, 0.11, 0.115) for p in _anillo(0.013 * math.cos(a), 0.988 + 0.013 * math.sin(a), 0.0125, 0.0075, 12)]
    objs.append(C.piezas(f'{nombre}_roseton', roseton, laton))
    cresteria = []
    for lado in (-1, 1):
        for t in (0.3, 0.55, 0.8):
            x, y = lado * 0.13 * (1 - t), 0.95 + 0.092 * t
            cresteria.append(C.esfera(f'{nombre}_cresta_{"di"[lado < 0]}{t}', 0.009, (x + lado * 0.007, y + 0.006, 0.075), madera, u=6, v=4))
    objs.append(C.unir(f'{nombre}_cresteria', cresteria))
    remate = [(0.012, 0.0), (0.012, 0.01), (0.017, 0.015), (0.006, 0.026), (0.0035, 0.05), (0.0, 0.056)]
    objs.append(_vertical(f'{nombre}_pinaculo', remate, madera, 0, 1.035, 0.075))
    for lado in (-1, 1):
        s = "di"[lado < 0]
        objs.append(C.caja(f'{nombre}_pinaculo_base_{s}', (0.03, 0.03, 0.03), (lado * 0.17, 0.965, 0.075), madera, b=0.003))
        objs.append(_vertical(f'{nombre}_pinaculo_{s}', [(0.016, 0.0), (0.0, 0.085)], madera, lado * 0.17, 0.98, 0.075, lados=4))
        objs.append(C.esfera(f'{nombre}_pinaculo_bola_{s}', 0.0075, (lado * 0.17, 1.067, 0.075), madera, u=6, v=4))

    # Sin esto, lo creado después del último `unir` todavía tiene la matriz de antes de ponerlo en su lugar.
    bpy.context.view_layer.update()
    C.girar(objs, Matrix.Rotation(math.pi / 2, 4, 'X'))
    return C.asentar(objs)
