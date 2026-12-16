"""
El sillón del living: un esquinero de casco tapizado —brazo, respaldo y vuelta
en una sola pared que se abre hacia afuera— sobre una plataforma de nogal con
patas finas de hierro. Adentro, almohadones sueltos: seis asientos, seis
respaldos recostados y tres chicos de color. Sobre el brazo, una manta.

Ocupa la caja del sillón de terceros (2,50 × 3,33 × 0,77 m) y mira igual: el
respaldo largo en +x, el brazo en -y y la vuelta en +y, con el módulo sin
respaldo en la punta de -x.

`living()` sienta a la gente tirándole rayos al sillón. Los almohadones se
acomodan solos para que esos rayos den lo mismo que con el de terceros, así
nadie queda sentado en otro lado ni atravesado.
"""

import math

import numpy as np

if __package__:
    from . import blando, comun
else:  # corrido suelto, con la carpeta en sys.path
    import blando
    import comun

#: Media caja y alto: lo que ocupa la pieza de terceros.
X, Y, ALTO = 1.2477, 1.6664, 0.7694

#: Lo que miden los rayos de `living()` sobre el sillón de terceros, en el marco
#: de la pieza: en y = SENTADO se sienta la gente.
SENTADO = -0.25
ASIENTO_X, ASIENTO = 0.70, 0.4239   # el rayo que baja, y la altura que da
RESPALDO = 0.8692                   # a asiento + 0,25, hasta dónde llega la espalda
FRENTE = 0.2453                     # a asiento - 0,08, la pantorrilla
ZOCALO = 0.2603                     # a 0,17 del piso, el talón

TELA = (0.42, 0.39, 0.345)
COLORES = {'terracota': (0.50, 0.20, 0.12), 'azul': (0.09, 0.13, 0.23), 'crema': (0.70, 0.64, 0.53)}

# --- el casco ---------------------------------------------------------------

#: El corte de la pared, de adentro hacia afuera: (cuánto entra desde la caja, altura).
PERFIL = [(0.160, 0.30), (0.160, 0.52), (0.156, 0.662), (0.146, 0.694), (0.118, 0.717), (0.078, 0.725),
          (0.036, 0.716), (0.010, 0.692), (0.000, 0.658), (0.010, 0.52), (0.028, 0.34), (0.045, 0.195)]
VIVOS = (2, 8)
GROSOR = PERFIL[0][0]
RADIO = 0.20            # de la esquina, por afuera
BRAZO = 0.272           # en x, donde arranca el brazo
VUELTA = -0.39          # en x, donde termina el respaldo de la vuelta

# --- la base ----------------------------------------------------------------

TABLA = (0.142, 0.195)  # la plataforma, de abajo a arriba
VUELO = 0.030           # cuánto queda la tabla adentro de la caja, bajo el casco
FRENTE_VUELTA = 0.660   # en y, la línea de los asientos de la vuelta

# --- los almohadones --------------------------------------------------------

BASE_ASIENTO = 0.268    # se corrige con el rayo
COSTURA, CORONA = 0.102, 0.054
#: Cómo sube la tapa del asiento desde el vivo: blanda, como la del sillón de
#: terceros. Más alta en el borde y los muslos de los cuatro quedan adentro.
TAPA = ((0.045, 0.24), (0.105, 0.62), (0.18, 0.92))
PANZA = 0.008
JUNTA = 0.014
RECOSTADO = math.atan(0.495)   # el respaldo de hoy, medido


def _recorrido():
    """Las estaciones del casco: (punto en la caja, normal hacia afuera), del brazo a la vuelta."""
    est = []
    for x in np.linspace(BRAZO + 0.014, X - RADIO, 3):
        est.append(((x, -Y), (0.0, -1.0)))
    for k in range(1, 6):
        a = math.radians(-90 + 90 * k / 6)
        n = (math.cos(a), math.sin(a))
        est.append(((X - RADIO + RADIO * n[0], -Y + RADIO + RADIO * n[1]), n))
    for y in np.linspace(-Y + RADIO, Y - RADIO, 7):
        est.append(((X, y), (1.0, 0.0)))
    for k in range(1, 6):
        a = math.radians(90 * k / 6)
        n = (math.cos(a), math.sin(a))
        est.append(((X - RADIO + RADIO * n[0], Y - RADIO + RADIO * n[1]), n))
    for x in np.linspace(X - RADIO, VUELTA + 0.014, 4):
        est.append(((x, Y), (0.0, 1.0)))
    return est


def _corte(punto, normal, perfil):
    return [(punto[0] - u * normal[0], punto[1] - u * normal[1], z) for u, z in perfil]


def _casco(m):
    """La pared tapizada, con las dos puntas cerradas y redondeadas."""
    est = _recorrido()
    # En la punta el corte se achica un poco: el canto redondo del tapizado.
    uc, zc = 0.08, 0.46
    chico = [(uc + (u - uc) * 0.88, z if z < 0.35 else zc + (z - zc) * 0.975) for u, z in PERFIL]
    (p0, n0), (p1, n1) = est[0], est[-1]
    filas = [_corte((p0[0] - 0.011, p0[1]), n0, chico)]
    filas += [_corte(p, n, PERFIL) for p, n in est]
    filas.append(_corte((p1[0] - 0.011, p1[1]), n1, chico))
    base = m.rejilla(filas, filos_u=VIVOS, filos_v=(0, len(filas) - 1))
    k = len(PERFIL)
    for fila, punto, normal, al_reves in ((0, p0, n0, True), (len(filas) - 1, p1, n1, False)):
        x = punto[0] - 0.011
        anillo = [base + fila * k + i for i in range(k)]
        u = chico[0][0]
        anillo.append(m.agregar([(x - u * normal[0], punto[1] - u * normal[1], TABLA[1])], []))
        centro = m.agregar([(x - 0.007, punto[1] - uc * normal[1], zc)], [])
        for i in range(len(anillo)):
            a, b = anillo[i], anillo[(i + 1) % len(anillo)]
            m.caras.append((b, a, centro) if al_reves else (a, b, centro))


def _zocalo(m, arriba):
    """La banda tapizada entre la tabla y los asientos: sólo lo que se ve."""
    r = 0.035
    esquinas = [(VUELTA + 0.03, Y - 0.050), (-X + 0.030, Y - 0.050), (-X + 0.030, FRENTE_VUELTA + 0.022),
                (ZOCALO + 0.015, FRENTE_VUELTA + 0.022), (ZOCALO + 0.015, -Y + GROSOR + 0.001)]
    medio = comun.redondear(esquinas[:4], [0, r, r, 0])   # los extremos no se redondean
    contorno = np.vstack([medio, [esquinas[4]]])
    m.cinta(contorno, [(0.0, TABLA[1]), (0.0, arriba)], cerrado=False)


def _planta_base():
    e = VUELO
    esquinas = [(ZOCALO, -Y + e), (X - e, -Y + e), (X - e, Y - e), (-X + 0.015, Y - e),
                (-X + 0.015, FRENTE_VUELTA + 0.007), (ZOCALO, FRENTE_VUELTA + 0.007)]
    return comun.redondear(esquinas, [0.03, RADIO - e, RADIO - e, 0.04, 0.04, 0], [3, 5, 5, 3, 3, 0])


def _base(nombre, material, col):
    """La plataforma: el canto y el borde de arriba; lo que tapan el casco y los asientos no se hace."""
    m = comun.Malla()
    # El borde de arriba entra menos que el radio de la esquina más chica: más adentro, el arco se da vuelta.
    m.cinta(_planta_base(), [(0.0, TABLA[0]), (0.0, TABLA[1] - 0.006), (0.006, TABLA[1]), (0.026, TABLA[1])], filos_v=(1, 2))
    return m.objeto(f'{nombre}_base', material, veta=1, col=col)


#: Dónde van las patas. Ninguna en y = SENTADO: ahí pasan los rayos del talón.
PATAS = [(0.335, -1.555), (0.335, -0.56), (0.335, 0.74), (-0.42, 0.74), (-1.165, 0.74), (-1.165, 1.565),
         (-0.42, 1.565), (0.40, 1.565), (1.145, 1.565), (1.145, 0.52), (1.145, -0.55), (1.145, -1.555)]


def _patas(nombre, material, col, lados=6):
    m = comun.Malla()
    for x, y in PATAS:
        filas = []
        for z, r in ((0.0, 0.0105), (TABLA[0] + 0.004, 0.019)):
            filas.append([(x + r * math.cos(2 * math.pi * k / lados), y + r * math.sin(2 * math.pi * k / lados), z)
                          for k in range(lados)])
        m.rejilla(filas, cerrar_u=True)
    return m.objeto(f'{nombre}_patas', material, col=col)


def _asientos(zb=BASE_ASIENTO):
    """
    Los seis asientos, con el rayo de la altura y el de la pantorrilla ya en su
    lugar. Devuelve la malla y la altura de su base.
    """
    xf, xr = FRENTE + PANZA, X - GROSOR + 0.008
    y0, y1 = -Y + GROSOR - 0.002, FRENTE_VUELTA - JUNTA / 2
    ancho = (y1 - y0 - 2 * JUNTA) / 3
    fondo = Y - GROSOR + 0.009
    # (x0, x1, y0, y1, semilla, corona, costura)
    piezas = [(xf, xr, y0 + k * (ancho + JUNTA), y0 + k * (ancho + JUNTA) + ancho, 11 + k, c, s)
              for k, (c, s) in enumerate(((0.056, 0.100), (CORONA, COSTURA), (0.052, 0.104)))]
    piezas.append((xf, xr, FRENTE_VUELTA + JUNTA / 2, fondo, 21, 0.057, 0.101))
    largas = len(piezas)
    piezas.append((VUELTA + 0.005, xf - JUNTA, FRENTE_VUELTA, fondo, 31, 0.052, 0.103))
    piezas.append((-X + PANZA, VUELTA - 0.009, FRENTE_VUELTA, Y - 0.020 - PANZA, 41, 0.058, 0.100))
    m = comun.Malla()
    tramos = []
    for x0, x1, ya, yb, semilla, corona, costura in piezas:
        desde = len(m.verts)
        centro = ((x0 + x1) / 2, (ya + yb) / 2, zb)
        blando.almohadon(m, blando.marco(centro, (1, 0, 0), (0, 1, 0)), x1 - x0, yb - ya, costura, corona,
                         radio=0.05, panza=PANZA, semilla=semilla, kc=3, ks=3, relieve=0.003, tapa=TAPA)
        tramos.append((desde, len(m.verts)))
    # La punta sin respaldo es la que marca la caja en -x.
    desde, hasta = tramos[-1]
    m.correr(desde, hasta, (-X - min(v[0] for v in m.verts[desde:hasta]), 0, 0))
    # Los rayos de living(): dos vueltas, porque correr en x cambia apenas dónde cae el otro.
    for _ in range(2):
        arbol = m.arbol()
        dz = ASIENTO - comun.rayo(arbol, (ASIENTO_X, SENTADO, 1.5), (0, 0, -1), que='el asiento').z
        m.correr(0, len(m.verts), (0, 0, dz))
        zb += dz
        dx = FRENTE - comun.rayo(m.arbol(), (-1.15, SENTADO, ASIENTO - 0.08), (1, 0, 0), que='el frente').x
        m.correr(tramos[0][0], tramos[largas - 1][1], (dx, 0, 0))
    return m, zb


def _respaldos():
    """Los seis respaldos, recostados contra el casco: el más alto toca el techo de la caja y la espalda da donde hoy."""
    y0, y1 = -Y + GROSOR - 0.002, FRENTE_VUELTA - JUNTA / 2
    ancho = (y1 - y0 - 2 * JUNTA) / 3
    # (de dónde a dónde, a lo largo del casco; cuánto más recostado; girado en su plano; semilla)
    largos = [(y0 + 0.016, y0 + ancho, 1.6, -0.7, 51), (y0 + ancho + JUNTA, y0 + 2 * ancho + JUNTA, 0.0, 0.0, 52),
              (y0 + 2 * (ancho + JUNTA), y1, -1.2, 0.6, 53), (FRENTE_VUELTA + JUNTA / 2, Y - GROSOR - 0.006, 1.0, -0.5, 54)]
    vuelta = [(VUELTA + 0.005, 0.170, -1.4, 0.8, 61), (0.170 + JUNTA, 0.770, 0.8, -0.6, 62)]
    alto, costura, corona = 0.40, 0.105, 0.050
    m = comun.Malla()
    tramos = []
    for lado, lista in (('largo', largos), ('vuelta', vuelta)):
        for a, b, mas, gira, semilla in lista:
            t = RECOSTADO + math.radians(mas)
            s, c = math.sin(t), math.cos(t)
            if lado == 'largo':
                marco = blando.marco((0.9776, (a + b) / 2, 0.5436), (0, -1, 0), (s, 0, c))
            else:
                marco = blando.marco(((a + b) / 2, Y - X + 0.9776, 0.5436), (1, 0, 0), (0, s, c))
            desde = len(m.verts)
            blando.almohadon(m, marco @ blando.giro(2, gira), b - a, alto, costura, corona, radio=0.06,
                             panza=0.009, semilla=semilla, kc=3, ks=3, relieve=0.006, caida=0.010, flojo=0.018,
                             fondo=True)
            tramos.append((lado, desde, len(m.verts)))
    m.correr(0, len(m.verts), (0, 0, ALTO - max(v[2] for v in m.verts)))
    dx = RESPALDO - comun.rayo(m.arbol(), (-0.15, SENTADO, ASIENTO + 0.25), (1, 0, 0), que='el respaldo').x
    for lado, desde, hasta in tramos:
        m.correr(desde, hasta, (dx, 0, 0) if lado == 'largo' else (0, dx, 0))
    return m


def _sueltos(nombre, col):
    """Los tres almohadones de color: dos en el rincón, uno contra el brazo. Lejos de donde se sienta la gente."""
    objs = []
    # (color, ancho, alto, grosor, centro, hacia dónde mira en planta (grados), recostado, girado en su plano, semilla)
    for color, ancho, alto, grosor, centro, mira, recostado, gira, semilla in (
        ('terracota', 0.44, 0.44, 0.150, (0.772, 1.03, 0.580), 188.0, 38.0, 3.0, 71),
        ('azul', 0.40, 0.40, 0.140, (0.40, 1.195, 0.568), 265.0, 36.0, -4.0, 72),
        ('crema', 0.48, 0.28, 0.130, (0.56, -1.432, 0.530), 90.0, 30.0, 2.0, 73),
    ):
        a, t = math.radians(mira), math.radians(recostado)
        frente = np.array([math.cos(a), math.sin(a), 0.0])          # hacia donde mira la cara
        arriba = -frente * math.sin(t) + np.array([0, 0, math.cos(t)])
        lado = np.cross(arriba, frente * math.cos(t) + np.array([0, 0, math.sin(t)]))
        m = comun.Malla()
        blando.suelto(m, blando.marco(centro, lado, arriba) @ blando.giro(2, gira), ancho, alto, grosor, semilla)
        objs.append(m.objeto(f'{nombre}_almohadon_{color}', comun.tela(f'tela_{color}', COLORES[color]), col=col))
    return objs


def _manta(nombre, col):
    """Una manta doblada sobre el brazo: por afuera cae a plomo, con sus ondas; por adentro queda detrás del almohadón."""
    x0, ancho, sesgo, grueso = 0.40, 0.40, 0.035, 0.0065
    columnas = np.array((0.0, 0.12, 0.38, 0.62, 0.88, 1.0))
    borde = (columnas == 0) | (columnas == 1)
    onda = 0.5 - 0.5 * np.cos(2 * math.pi * 1.6 * columnas + 0.9)   # los pliegues de lo que cuelga, hacia el brazo
    # Lo que cuelga por afuera, de abajo arriba: (cuánto entra desde la caja, altura, cuánto pesa la onda,
    # cuánto más baja la punta de +x). Las filas 1 y 2 son el doblez de la manta.
    cae = [(0.002, 0.305, 1.0, 0.030), (0.004, 0.383, 0.75, 0.012), (-0.001, 0.385, 0.75, 0.012),
           (-0.002, 0.50, 0.4, 0.0), (-0.003, 0.60, 0.15, 0.0)]
    cortes = [(u + 0.012 * peso * onda, z - baja * columnas) for u, z, peso, baja in cae]
    # Lo apoyado sigue el corte del casco, del canto de afuera a la cara de adentro; en los bordes baja a tocarlo.
    sobre = np.array(PERFIL[8:1:-1] + [(0.160, 0.60), (0.160, 0.545)])
    for k, (u, z) in enumerate(sobre):
        rumbo = sobre[min(k + 1, len(sobre) - 1)] - sobre[max(k - 1, 0)]
        normal = np.array((-rumbo[1], rumbo[0])) / np.linalg.norm(rumbo)
        sube = np.where(borde, 0.0015, grueso)
        cortes.append((u + normal[0] * sube, z + normal[1] * sube - (0.015 * columnas if k == len(sobre) - 1 else 0.0)))
    filas = []
    for j, (u, z) in enumerate(cortes):
        t = j / (len(cortes) - 1)
        # Quedó apoyada un poco cruzada, y sus orillas no son una regla.
        x = x0 + ancho * columnas + sesgo * (1 - t) + 0.006 * math.sin(5 * t + 1.0) * (2 * columnas - 1)
        filas.append(np.column_stack([x, -Y + u, np.broadcast_to(z, x.shape)]))
    m = comun.Malla()
    m.rejilla(filas, filos_v=(1, 2))
    # Lo que cuelga queda separado del brazo y de costado se le ve el revés: lleva las dos caras,
    # la de atrás 1,5 mm hacia el brazo. Encimadas, el horneado sombreaba una con la otra y salía negra.
    reves = [f + (0, 0.0015, 0) if j < len(cae) else f for j, f in enumerate(filas)]
    m.rejilla(reves[len(cae)::-1])
    return m.objeto(f'{nombre}_manta', comun.tela_ocre(), col=col)


def construir(nombre, col=None):
    """Arma el sillón en el origen, apoyado en z 0, y devuelve sus objetos."""
    tela = comun.tela('tela_sillon', TELA)
    asientos, zb = _asientos()
    casco = comun.Malla()
    _casco(casco)
    _zocalo(casco, zb + 0.012)
    objs = [
        casco.objeto(f'{nombre}_casco', tela, col=col),
        asientos.objeto(f'{nombre}_asientos', tela, col=col),
        _respaldos().objeto(f'{nombre}_respaldos', tela, col=col),
        _base(nombre, comun.nogal_oscuro(), col),
        _patas(nombre, comun.acero(), col),
        _manta(nombre, col),
    ]
    return objs + _sueltos(nombre, col)
