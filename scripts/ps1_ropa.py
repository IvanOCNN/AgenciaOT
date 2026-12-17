"""Lo que lleva puesto cada integrante PS1, y su peinado: lo leen modelar-ps1.py y textura-ps1.py.

- manga: 'corta' (el brazo es piel desde la manga) o 'larga' (tela hasta la muñeca).
- pierna: 'short' (piel desde arriba de la rodilla) o 'largo' (tela hasta el tobillo).
- pies: 'zapatillas' pintadas (el v3 está descalzo) o 'foto', lo que trae el v3.
- tonos: cuántos tonos se queda la prenda de arriba y la de abajo. Una remera
  lisa, uno; con un estampado, los que el estampado necesite; 0, la foto tal cual.
- contraste: cuánto se marcan los rasgos (el detalle fino y el contraste con
  la piel); una foto con barba o con sombra en la nariz pide menos.
- textura: ancho y alto en téxeles. Iván va en 1024²; Joaquín y Nilo, en 1024 × 512,
  porque con tres en 1024² la placa llega a 32,0 MB de 32 (ver specs/personajes.md).
- manga 'ninguna': una musculosa.
- fuente 'fotos': sin v3; la cabeza sale de sus fotos (`fotos`: archivo, eje
  horizontal, centro y escala en u, arriba y escala en v, alto del modelo) y la
  ropa se pinta (`camiseta`). `estampados`: parches sin espejo para lo que
  no es simétrico, con su dibujo en `origen/personajes/<quien>-<dibujo>.png`.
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


def _fabricio():
    # Corto y oscuro, con el flequillo hacia su derecha; los costados, rapados.
    m = [(th, 0.165, (-0.45, -0.3, -1), largo, 0.04, 0.004, 0.25)
         for th, largo in ((-30, 0.045), (-8, 0.055), (16, 0.05), (38, 0.04))]
    m += [(th, 0.12, (0, 0.2, -1), 0.035, 0.045, 0.002, 0.25) for th in (165, 195)]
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
    'fabricio': dict(
        manga='ninguna', pierna='short', pies='zapatillas', tonos={'arriba': 0, 'abajo': 0},
        contraste=(1.6, 1.15), textura=(1024, 512), pelo=_fabricio(), fuente='fotos', ejes='ivan',
        # Medidas sobre fabri-2 (frente), fabri-6 (su izquierda) y fabri-7 (espalda), de 1200 × 1600.
        # La de frente va espejada: el medio cuerpo es su izquierda, y en ese vidrio
        # de los anteojos la foto trae un reflejo verde que tapa el ojo.
        fotos=[('fabri-2.jpeg', (-1, 0, 0), 590, 591, 345, 659, 1.896),
               ('fabri-6.jpeg', (0, 1, 0), 568, 662, 317, 663, 1.896),
               ('fabri-7.jpeg', (-1, 0, 0), 624, 600, 375, 600, 1.896)],
        piel='#d09c80',
        camiseta=dict(base='#17171b', panel='#e6e3dc', vivo='#e6e3dc', short='#141417'),
        # Sin las marcas de la camiseta de verdad: el 23 adelante, OT y el 23 atrás.
        estampados=[dict(lado='frente', ancho=0.24, z=(1.10, 1.316), dibujo='frente'),
                    dict(lado='espalda', ancho=0.28, z=(1.06, 1.46), dibujo='espalda')]),
}
