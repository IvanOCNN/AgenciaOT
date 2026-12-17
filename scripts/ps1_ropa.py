"""Lo que lleva puesto cada integrante PS1, y su peinado: lo leen modelar-ps1.py y textura-ps1.py.

O los de fotos, para quien tiene `metodo='fotos'`.

- manga: 'corta' (el brazo es piel desde la manga) o 'larga' (tela hasta la muñeca).
- pierna: 'short' (piel desde arriba de la rodilla) o 'largo' (tela hasta el tobillo).
- pies: 'zapatillas' pintadas (el v3 está descalzo) o 'foto', lo que trae el v3.
- tonos: cuántos tonos se queda la prenda de arriba y la de abajo. Una remera
  lisa, uno; con un estampado, los que el estampado necesite; 0, la foto tal cual.
- contraste: cuánto se marcan los rasgos (el detalle fino y el contraste con
  la piel); una foto con barba o con sombra en la nariz pide menos.
- textura: ancho y alto en téxeles. Iván y Fabricio van en 1024²; Joaquín y Nilo, en 1024 × 512,
  porque con tres en 1024² la placa llega a 32,0 MB de 32 (ver specs/personajes.md).
- manga 'ninguna': una musculosa.
- metodo 'fotos': no sale de anillos sino de retocar su malla de Rodin, y el
  color, de sus fotos. Lo leen modelar-de-fotos.py y textura-de-fotos.py, con
  sus propias claves (las explica la entrada de Fabricio, que es la única).
- ejes 'ivan': los ejes de reposo de cada hueso, los de Iván (un rig que no es de Mixamo en T).
- piel: el tono de brazos y piernas, si no sirve el de la mejilla.
- detalles: costuras pintadas en la ropa ('cuello', 'ruedo', 'tapeta').
- pelo: los mechones, cada uno (ángulo, altura sobre el hueso Head, hacia dónde
  cae, largo, ancho, rulo, grosor). El ángulo es 0 adelante y crece hacia la
  izquierda del personaje; el rulo lo despega de la cabeza.
"""

import math


def _ivan():
    m = []
    # Flequillo: pocos mechones anchos que caen hacia un costado.
    for th, dz, largo, lado, ancho in ((-40, 0.0, 0.062, -0.5, 0.046), (-14, 0.012, 0.078, -0.15, 0.056),
                                       (14, 0.01, 0.07, 0.3, 0.05), (42, -0.002, 0.058, 0.55, 0.044)):
        m.append((th, 0.17 + dz, (lado, -0.2, -1), largo, ancho, 0.008, 0.3))
    # Los costados: tapan la oreja y se abren un poco en la punta.
    for sig in (1, -1):
        for th, dz, largo in ((82, 0.0, 0.064), (112, -0.01, 0.06)):
            m.append((th * sig, 0.125 + dz, (sig * 0.1, 0.15, -1), largo, 0.044, 0.008, 0.3))
    # La nuca.
    for th, largo in ((155, 0.055), (180, 0.06), (205, 0.055)):
        m.append((th, 0.105, (math.sin(math.radians(th)) * 0.2, 0.3, -1), largo, 0.045, 0.01, 0.3))
    # El remolino de arriba, el que se ve en el v3.
    m.append((-4, 0.222, (0.15, 0.4, 1.0), 0.035, 0.016, 0.004, 0.5))
    return m


def _joaquin():
    # Lacio y corto: el flequillo cae derecho a las cejas; los costados ya están en la cabeza.
    m = [(th, 0.175, (lado, -0.25, -1), 0.055, 0.045, 0.002, 0.25)
         for th, lado in ((-36, -0.15), (-12, -0.05), (12, 0.05), (36, 0.15))]
    m += [(th, 0.11, (0, 0.2, -1), 0.04, 0.05, 0.002, 0.25) for th in (160, 200)]
    return m


def _nilo():
    # Un casco: el flequillo recto termina arriba de los anteojos y los costados tapan la oreja.
    m = [(th, 0.205, (0, -0.25, -1), 0.05, 0.05, 0.002, 0.25) for th in (-36, -12, 12, 36)]
    for sig in (1, -1):
        for th in (78, 108):
            m.append((th * sig, 0.165, (0, 0.05, -1), 0.045, 0.045, 0.0, 0.2))
    m += [(th, 0.13, (0, 0.2, -1), 0.05, 0.055, 0.002, 0.25) for th in (150, 180, 210)]
    return m


ROPA = {
    'ivan': dict(manga='corta', pierna='short', pies='zapatillas', tonos={'arriba': 1, 'abajo': 2},
                 contraste=(2.2, 1.25), textura=(1024, 1024), pelo=_ivan(),
                 detalles=('cuello', 'ruedo')),
    'joaquin': dict(manga='corta', pierna='short', pies='foto', tonos={'arriba': 0, 'abajo': 1},
                    contraste=(1.5, 1.1), textura=(1024, 512), pelo=_joaquin(),
                    detalles=('cuello', 'ruedo')),
    'nilo': dict(manga='larga', pierna='largo', pies='foto', tonos={'arriba': 2, 'abajo': 3},
                 contraste=(2.0, 1.2), textura=(1024, 512), pelo=_nilo(),
                 detalles=('cuello', 'ruedo', 'tapeta')),
    # Fabricio no sale de anillos: es su v2 de Rodin retocado (modelar-de-fotos.py),
    # pintado con sus fotos (textura-de-fotos.py). Ver specs/personajes.md.
    'fabricio': dict(
        metodo='fotos', ejes='ivan',
        manga='ninguna', pierna='short', pies='zapatillas', tonos={'arriba': 0, 'abajo': 0},
        contraste=(1.0, 1.0), textura=(1024, 1024), triangulos=5220, cuidar=0.3,
        # Las piernas del v2 son de jean: debajo del short se llevan al ancho (x) y
        # al fondo (y), en metros, por altura. Corpulento, no flaco: rodilla firme,
        # pantorrilla con músculo y tobillo fino.
        short=0.57,
        piernas=[(0.47, 0.128, 0.118), (0.38, 0.136, 0.134), (0.30, 0.118, 0.116), (0.22, 0.090, 0.088),
                 (0.13, 0.068, 0.066)],
        # La frente del v2 salía tanto como la nariz (Rodin pegó los anteojos a la cara):
        # de las cejas para arriba, a lo sumo hasta `frente` (y en metros), y los ojos más hondos.
        frente=-0.104,
        # Desde dónde va la zapatilla: la pierna se corta ahí, adentro de ella.
        corte_pies=0.07,
        # Lo mismo en los brazos, sin la manga del v2: (x, alto, fondo), de la axila a la
        # muñeca. Brazos de alguien armado: hombro y bíceps llenos, el antebrazo grueso
        # bajo el codo y la muñeca fina.
        brazo=[(0.24, 0.150, 0.140), (0.31, 0.140, 0.132), (0.39, 0.130, 0.122), (0.47, 0.104, 0.098),
               (0.53, 0.104, 0.092), (0.62, 0.086, 0.072), (0.70, 0.068, 0.056), (0.75, 0.058, 0.048)],
        # Cada foto, de 1200 × 1600: hacia dónde va su u (eje) y a qué lado mira (mira).
        # Cuerpo: u = cu + su·(p·eje), v = cv + sv·(1,896 - z). Cabeza: u con sus números
        # y v por puntos medidos con una grilla (z del modelo → fila): coronilla, cejas,
        # ojos, punta de la nariz, boca, mentón y base del cuello. En la de frente, también
        # el borde de arriba y de abajo de los anteojos: así los pintados caen en los de verdad.
        fotos=[dict(archivo='fabri-2.jpeg', eje=(1, 0, 0), mira=(0, -1, 0),
                    cuerpo=(589, 601, 345, 601), cabeza_u=(587, 600),
                    cabeza_v=[(1.896, 352), (1.80, 401), (1.778, 413), (1.753, 429), (1.722, 449), (1.70, 456),
                              (1.67, 478), (1.615, 513), (1.55, 553)]),
               dict(archivo='fabri-6.jpeg', eje=(0, 1, 0), mira=(1, 0, 0),
                    cuerpo=(568, 662, 317, 663), cabeza_u=(561, 655),
                    cabeza_v=[(1.896, 318), (1.757, 412), (1.705, 440), (1.67, 462), (1.615, 497), (1.55, 540)]),
               dict(archivo='fabri-3.jpeg', eje=(0, -1, 0), mira=(-1, 0, 0),
                    cuerpo=(648, 701, 238, 701), cabeza_u=(662, 705),
                    cabeza_v=[(1.896, 245), (1.757, 355), (1.705, 385), (1.67, 410), (1.615, 443), (1.55, 488)]),
               dict(archivo='fabri-7.jpeg', eje=(-1, 0, 0), mira=(0, 1, 0),
                    cuerpo=(624, 600, 375, 600), cabeza_u=(655, 600),
                    cabeza_v=[(1.896, 383), (1.55, 591)])],
        boca_z=1.67,
        # Cuánto se marca el detalle fino de la cara (1, como sale de la foto).
        detalle_cara=1.45,
        # Y los ojos y la boca, contra un desenfoque más ancho.
        contraste_rasgos=1.4,
        # La musculosa, en metros del modelo: el tirante (|x| de adentro y de afuera, y su
        # altura), el sobaco, la hondura del escote, el ruedo y el ancho de los vivos.
        musculosa=dict(tirante_x=(0.095, 0.15), tirante_z=1.55, sobaco_x=0.185, sobaco_z=1.29,
                       escote_frente=1.50, escote_espalda=1.54, ruedo=0.92, vivo=0.012),
        piel='#d09c80',
        camiseta=dict(base='#17171b', panel='#e6e3dc', vivo='#e6e3dc', short='#141417'),
        # Sin las marcas de la camiseta de verdad: el 23 adelante, OT y el 23 atrás.
        estampados=[dict(lado='frente', ancho=0.24, z=(1.10, 1.316), dibujo='frente'),
                    dict(lado='espalda', ancho=0.28, z=(1.06, 1.46), dibujo='espalda')],
        # Los anteojos, medidos en las fotos (el alto, en la de costado): alto de los vidrios y de dónde a dónde
        # va cada uno, desde el medio.
        anteojos=dict(z=(1.722, 1.778), x=(0.012, 0.088), color='#3b4442'),
        # El pelo modelado (modelar-de-fotos.py, pelo). Las tablas van por ángulo
        # desde adelante, en grados: el borde, en z del cuero; borde_vol, vol y
        # puntas, en metros. centro: cuánto arriba del hueso Head está el centro.
        pelo=dict(centro=0.08, columnas=28, filas=7, mechones=0.014, peinado=0.35,
                  borde=[(0, 1.795), (35, 1.80), (70, 1.795), (95, 1.785), (125, 1.75), (155, 1.69), (180, 1.645)],
                  borde_vol=[(0, 0.008), (60, 0.006), (100, 0.003), (150, 0.004), (180, 0.003)],
                  vol=[(0, 0.022), (60, 0.020), (100, 0.016), (150, 0.012), (180, 0.008)],
                  puntas=[(0, 0.034), (40, 0.028), (70, 0.012), (95, 0.005), (130, 0.006), (160, 0.010), (180, 0.014)]),
        zapatillas=dict(suela='#e9e7e1', capellada='#2a2d34', puntera='#3b3f48', cordones='#d6d6d2'),
    ),
}
