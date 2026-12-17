"""Lo que lleva puesto cada integrante PS1: lo leen modelar-de-fotos.py y textura-de-fotos.py.

Desde el 2026-12-17 los cuatro salen del mismo método (ver specs/personajes.md):
su malla retocada y su color con la ropa. Fabricio parte de su v2 de Rodin y lo
pintan sus fotos; Iván, Joaquín y Nilo, de su v3 de Meshy (`base='v3'`), con el
color que ya trae. Todos llevan `metodo='fotos'` y `ejes='ivan'` (los ejes de reposo
de Iván). Las claves de Fabricio las explica su entrada; las del v3:

- pies: 'zapatillas' modeladas y pintadas (el v3 de Iván está descalzo) o 'foto',
  los del v3. corte_pies: hasta qué alto se cortan para poner las zapatillas.
- conservar: cuántos vértices tiene que tener una pieza suelta para quedarse (las ojotas).
- textura, triangulos, cuidar: el tamaño en téxeles, el tope del decimado y cuánto
  se cuidan cara y cuello al decimar.
- short, piernas, brazo: dónde termina el short y las tablas de grosor (ver _BRAZO).
- piel: el tono si el brazo no da uno; piel_desde: |x| desde el que el brazo es
  piel entero (dónde termina la manga).
- boca_z, ojos: dónde están, para marcar los rasgos; detalle_cara y contraste_rasgos,
  cuánto; oscurecer_cara, cuánto más oscura que el brazo queda la cara.
- marcas: cajas (lado, x, z) que se tapan con la tela de alrededor: logos de
  terceros y lo que Meshy copió donde no va.
- tatuajes: cajas donde lo más oscuro que `tinta` veces la piel (0,75) no se alisa.
- fotos, cuanto_foto: un primer plano de la cara, proyectado sobre la del v3
  (como los de Fabricio), y cuánto pesa. Hoy no lo usa ninguno.
- ojotas: la suela y la tira pintadas sobre el pie liso.
"""


#: Brazos y piernas de alguien armado, como Fabricio: (x, alto, fondo) de la axila
#: a la muñeca; (z, ancho, fondo) del ruedo del short al tobillo. Ver modelar-de-fotos.py.
_BRAZO = [(0.24, 0.150, 0.140), (0.31, 0.140, 0.132), (0.39, 0.130, 0.122), (0.47, 0.104, 0.098),
          (0.53, 0.104, 0.092), (0.62, 0.086, 0.072), (0.70, 0.068, 0.056), (0.75, 0.058, 0.048)]
_PIERNAS = [(0.47, 0.128, 0.118), (0.38, 0.136, 0.134), (0.30, 0.118, 0.116), (0.22, 0.090, 0.088),
            (0.13, 0.068, 0.066)]


ROPA = {
    # Iván, Joaquín y Nilo, desde el 2026-12-17, como Fabricio: su v3 de Meshy
    # retocado (modelar-de-fotos.py) y su color con la ropa (textura-de-fotos.py).
    # Las alturas de la cara salen de las de Fabricio, corridas con la coronilla.
    'ivan': dict(
        metodo='fotos', base='v3', ejes='ivan', pies='zapatillas', corte_pies=0.07,
        textura=(1024, 1024), triangulos=5200, cuidar=0.3, piel='#d9a78c',
        short=0.60, piernas=_PIERNAS, brazo=_BRAZO, piel_desde=0.40,
        boca_z=1.614, ojos=dict(x=(0.012, 0.072), z=(1.668, 1.712)),
        detalle_cara=1.3, contraste_rasgos=1.3, oscurecer_cara=0.9,
        zapatillas=dict(suela='#e9e7e1', capellada='#e4e2dc', puntera='#cfccc4', cordones='#f2f1ec'),
        # La marca del short y una mancha azul que Meshy dejó en la espalda.
        marcas=[dict(lado='frente', x=(-0.2, -0.04), z=(0.6, 0.72)),
                dict(lado='espalda', x=(-0.08, 0.06), z=(1.0, 1.45))],
    ),
    'joaquin': dict(
        metodo='fotos', base='v3', ejes='ivan', pies='foto', conservar=200,
        textura=(1024, 1024), triangulos=5200, cuidar=0.3, piel='#b98366',
        short=0.56, piernas=_PIERNAS, brazo=_BRAZO, piel_desde=0.40,
        # Las del v3 salen sucias: pie liso y la ojota pintada encima (en metros,
        # desde el tobillo hacia adelante: dónde está el palito y dónde baja la tira).
        ojotas=dict(suela=0.022, color='#232428', poste=0.12, fin=0.06),
        # Los tatuajes chicos del antebrazo izquierdo, cerca del codo.
        tatuajes=[dict(x=(0.44, 0.62), z=(1.40, 1.50))],
        boca_z=1.599, ojos=dict(x=(0.012, 0.072), z=(1.653, 1.697)),
        detalle_cara=1.3, contraste_rasgos=1.3, oscurecer_cara=0.9,
        # El texto bajo la carita y el logo del short (Meshy lo copió del otro lado).
        marcas=[dict(lado='frente', x=(-0.07, 0.05), z=(1.08, 1.125)),
                dict(lado='frente', x=(0.10, 0.2), z=(0.545, 0.72)),
                dict(lado='frente', x=(-0.2, -0.10), z=(0.545, 0.72)),
                # La etiqueta de la nuca y la carita que Meshy copió en la espalda.
                dict(lado='espalda', x=(-0.05, 0.05), z=(1.40, 1.48)),
                dict(lado='espalda', x=(-0.16, 0.16), z=(1.0, 1.47))],
    ),
    'nilo': dict(
        metodo='fotos', base='v3', ejes='ivan', pies='foto',
        textura=(1024, 1024), triangulos=5200, cuidar=0.3, piel='#d7a58a',
        # Camisa arremangada al codo: la tabla engorda la manga hasta ahí y el antebrazo.
        brazo=[(0.24, 0.160, 0.150), (0.31, 0.150, 0.140), (0.39, 0.140, 0.130), (0.47, 0.125, 0.115),
               (0.53, 0.104, 0.092), (0.62, 0.086, 0.072), (0.70, 0.068, 0.056), (0.75, 0.058, 0.048)],
        boca_z=1.674, ojos=dict(x=(0.012, 0.072), z=(1.732, 1.772)),
        detalle_cara=1.3, contraste_rasgos=1.3, oscurecer_cara=0.9,
        # Los anteojos son los del v3: unos modelados encima flotaban delante de la cara.
        piel_desde=0.52,
    ),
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
