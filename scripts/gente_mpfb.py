"""
Las medidas de cada uno para su cuerpo de MPFB: el cuerpo de MakeHuman (CC0)
llevado a la persona con los macros y los targets de medida de MPFB.

Los macros van de 0 a 1, como en MakeHuman: `age` 0,5 son 25 años, `muscle` y
`weight` 0,5 son el promedio. Los targets son los de `data/targets/` de MPFB, por
nombre sin `.target.gz`, con su peso de 0 a 1. La altura es sin el pelo, en
metros: el cuerpo se escala a eso. Cómo se sacan de las fotos, en
specs/personajes.md («Los cuatro sobre MPFB»).
"""

GENTE = {
    'fabricio': dict(
        altura=1.75,
        macros=dict(gender=1.0, age=0.46, muscle=0.62, weight=0.42, proportions=0.7,
                    race=dict(caucasian=0.85, african=0.05, asian=0.10)),
        # La cara: lo de frente sale de `calce-cara.py` contra la selfie (2,4 mm de
        # error medio; con la cara de MakeHuman sin tocar, 7,6); lo de perfil —la
        # profundidad de la nariz, de la boca y del mentón— es del calce de antes,
        # contra las fotos de perfil.
        targets={
            # De perfil.
            'nose-trans-backward': 0.13, 'nose-scale-depth-decr': 0.28, 'mouth-trans-backward': 0.35,
            'chin-prominent-decr': 0.08, 'chin-prognathism-decr': 0.05, 'mouth-lowerlip-volume-decr': 0.04,
            'mouth-upperlip-volume-decr': 0.13, 'head-scale-depth-incr': 0.45,
            'l-ear-wing-decr': 0.45, 'r-ear-wing-decr': 0.45, 'l-ear-trans-down': 0.05, 'r-ear-trans-down': 0.05,
            'l-ear-scale-decr': 0.45, 'r-ear-scale-decr': 0.45, 'neck-scale-depth-incr': 0.39, 'neck-double-decr': 0.04,
            'measure-neck-circ-decr': 0.04, 'neck-scale-horiz-incr': 0.08,
            # De frente, calzado contra la selfie.
            'head-scale-horiz-decr': 0.01, 'head-scale-vert-decr': 0.58, 'head-fat-incr': 0.08, 'head-round': 0.14,
            'head-oval': 0.16, 'head-diamond': 0.12, 'l-cheek-volume-incr': 0.07, 'r-cheek-volume-incr': 0.07,
            'l-cheek-bones-incr': 0.05, 'r-cheek-bones-incr': 0.05, 'l-cheek-inner-incr': 0.06, 'r-cheek-inner-incr': 0.06,
            'chin-height-incr': 0.08, 'mouth-scale-vert-incr': 0.49, 'mouth-trans-up': 0.45,
            'mouth-upperlip-height-incr': 0.3, 'mouth-lowerlip-height-incr': 0.14, 'nose-trans-up': 0.76,
            'nose-scale-horiz-decr': 0.13, 'nose-scale-vert-decr': 0.21, 'l-eye-trans-out': 0.26, 'r-eye-trans-out': 0.26,
            'l-eye-trans-down': 0.34, 'r-eye-trans-down': 0.34,
            # Los párpados, más abiertos: en la selfie el ojo abre 9 mm.
            'l-eye-height1-incr': 0.25, 'r-eye-height1-incr': 0.25, 'l-eye-height2-incr': 0.5,
            'r-eye-height2-incr': 0.5, 'l-eye-height3-incr': 0.25, 'r-eye-height3-incr': 0.25,
        },
        # Lo que mira `calce-cara.py`, en píxeles de la selfie de frente: las pupilas
        # (de su derecha a su izquierda), los rasgos y el contorno de la cara, de
        # cada lado, sin las orejas. La selfie sale espejada: `fabri-10-derecha.png`
        # es la misma dada vuelta, con el flequillo hacia su derecha como en las
        # fotos de cuerpo entero.
        calce=dict(foto='fabri-10-derecha.png', pupilas=[(536, 294.3), (649.3, 286)],
                   puntos=dict(comisura_d=(545, 404.7), comisura_i=(650, 405.7), labio_arriba=(601, 394.7), labio_abajo=(598.3, 428), subnasal=(599, 362), aleta_d=(563.3, 358), aleta_i=(628.3, 358)),
                   menton=(597.3, 496.7),
                   contorno=dict(d=[(482, 388), (488, 396), (491, 404), (493, 412), (496, 420), (499, 428), (503, 436), (508, 444), (514, 452), (521, 460)],
                                 i=[(710, 364), (708, 372), (708, 380), (706, 388), (704, 396), (695, 420), (693, 428), (690, 436), (686, 444), (681, 452), (673, 460)]),
                   # Los ojos no se corren más que esto: con la distancia entre pupilas como
                   # vara, correrlos achica todo lo demás, y las cejas pintadas quedan lejos.
                   topes={'ojos afuera': 0.35, 'ojos arriba': 0.35},
                   # La pose de la selfie, ya buscada en una grilla más ancha
                   # (cabeceo -20..8°, giro ±4°, de 0,35 a 0,8 m): 15° desde abajo, a 45 cm.
                   distancias=(0.45,), cabeceos=(-15,), giros=(2,)),
        # El pelo: el borde (alto sobre los ojos, m) por ángulo desde adelante, +90 a
        # su izquierda; volumen arriba, filo en el borde y largo de las puntas, por
        # ángulo sin signo. Medido en las fotos: costados y nuca cortos (rebajados),
        # arriba con volumen, flequillo hasta las cejas peinado a su derecha.
        # El frente, medido en la selfie columna por columna: donde empieza lo oscuro.
        # La frente se ve hasta 5,5 cm sobre los ojos; un mechón baja a 3 cm sobre
        # su ceja derecha. Si el pelo nace más arriba que en la foto, el pelo de la
        # foto queda pintado en la frente.
        pelo=dict(borde=[(-180, -0.072), (-170, -0.062), (-158, -0.045), (-140, -0.02), (-122, 0.012), (-106, 0.028),
                         (-92, 0.03), (-82, 0.026), (-72, 0.002), (-62, 0.014), (-55, 0.034), (-49, 0.045),
                         (-43, 0.051), (-38, 0.054), (-33, 0.056), (-28, 0.04), (-23, 0.035), (-18, 0.038),
                         (-14, 0.04), (-10, 0.043), (-5, 0.049), (0, 0.059), (3, 0.062), (7, 0.06), (12, 0.057),
                         (16, 0.056), (20, 0.056), (25, 0.054), (30, 0.05), (35, 0.045), (40, 0.028), (46, 0.016),
                         (52, 0.009), (60, 0.004), (67, 0.003), (74, 0.002), (82, 0.012),
                         (92, 0.02), (106, 0.022), (122, 0.012), (140, -0.02), (158, -0.045), (170, -0.062),
                         (180, -0.072)],
                  puntas=[(0, 0.01), (30, 0.01), (50, 0.008), (70, 0.008), (90, 0.016), (120, 0.022), (160, 0.018), (180, 0.008)],
                  parejo=0.0,
                  # En grilla gruesa y sin reducir: cada columna es un mechón, de a uno o dos.
                  columnas=48, filas=10, mechon=(1, 2),
                  volumen=[(0, 0.03), (30, 0.03), (60, 0.022), (90, 0.014), (120, 0.02), (150, 0.03), (180, 0.032)],
                  filo=[(0, 0.007), (60, 0.006), (80, 0.003), (180, 0.003)],
                  subida=0.05, rampa=(0.03, 0.10), mechas=0.16, mechas_arriba=0.5,
                  # Las siluetas, medidas en las fotos y en metros desde la pupila: «perfil»
                  # (atrás, alto), de la nuca al flequillo por arriba, promedio de los dos
                  # perfiles; «frente» (a su izquierda, alto), en la foto de frente.
        silueta=dict(
            perfil=[
                (0.174, -0.063), (0.180, -0.051), (0.187, -0.040), (0.191, -0.028), (0.195, -0.017), (0.197, -0.005),
                (0.199, 0.007), (0.202, 0.018), (0.203, 0.030), (0.204, 0.042), (0.202, 0.054), (0.200, 0.066),
                (0.198, 0.078), (0.190, 0.088), (0.183, 0.097), (0.177, 0.108), (0.169, 0.118), (0.158, 0.123),
                (0.150, 0.134), (0.139, 0.141), (0.126, 0.141), (0.113, 0.138), (0.101, 0.139), (0.090, 0.140),
                (0.078, 0.141), (0.067, 0.139), (0.055, 0.138), (0.043, 0.136), (0.032, 0.130), (0.019, 0.128),
                (0.009, 0.120), (-0.004, 0.114), (-0.013, 0.105), (-0.020, 0.094), (-0.026, 0.082), (-0.031, 0.069),
                (-0.031, 0.056), (-0.032, 0.043),
            ],
            frente=[
                (0.079, -0.019), (0.083, -0.005), (0.087, 0.008), (0.090, 0.021), (0.087, 0.035), (0.083, 0.048),
                (0.076, 0.059), (0.069, 0.071), (0.060, 0.079), (0.050, 0.087), (0.040, 0.095), (0.030, 0.103),
                (0.018, 0.108), (0.005, 0.111), (-0.008, 0.112), (-0.022, 0.111), (-0.035, 0.106), (-0.047, 0.100),
                (-0.059, 0.092), (-0.067, 0.081), (-0.074, 0.069), (-0.076, 0.056), (-0.081, 0.043), (-0.082, 0.030),
                (-0.079, 0.018), (-0.078, 0.005), (-0.077, -0.009),
            ],
            ancho_dz=0.03, cuadrado=2.4,
        )),
        # La ropa, en metros del modelo (alturas desde el piso), medida en las fotos.
        # Short: cintura, ruedo (apenas arriba de la rodilla), cuánto despega y
        # cuánto se abre al caer.
        short=dict(cintura=0.99, ruedo=0.535, holgura=0.014, caida=0.95, adentro=1.0, holgura_adentro=0.004),
        # Musculosa: el ruedo, el pecho (de donde cuelga), el tope de los tirantes,
        # el fondo y el medio ancho del escote, y la sisa: hasta qué |x| llega la
        # tela a cada altura. Bajo la costura (debajo de la sisa) cuelga en grilla.
        musculosa=dict(ruedo=0.835, costura=1.20, pecho=1.27, tope=1.56, centro_y=-0.03, holgura=0.014, ajuste=0.5, caida=0.99,
                       # A los costados, pegada entera: a medias, sentado, el paño blanco se despegaba
                       # detrás de la cola como una aleta y lo hacía ver echado atrás.
                       pegada=0.75, pegada_costado=1.0, escote_frente=1.385, escote_espalda=1.44, escote_ancho=0.066,
                       sisa=[(1.21, 0.26), (1.235, 0.19), (1.27, 0.158), (1.33, 0.138), (1.40, 0.128), (1.50, 0.128)]),
        # Los anteojos, medidos en la foto de frente: de dónde a dónde va cada
        # vidrio desde el medio, y el alto desde los ojos.
        # En píxeles de esa foto, desde el medio de los ojos y con la línea de las
        # pupilas derecha: se pasan a metros con la misma escala que la cara, y el
        # marco cae sobre el de la foto. Grandes y de marco fino, gris oscuro.
        anteojos=dict(px=dict(x=(15, 130), z=(-62, 11), sesgo=14), color='#3c3f42', grosor=0.0042, ceja=0.006,
                      patilla_alto=0.005, puente=0.005),
        # La textura. La piel CC0 de MakeHuman, teñida al tono de la mejilla de la
        # foto; la cara, de la foto de frente: el medio de los ojos y la distancia
        # entre pupilas en píxeles, y la zona (arriba y abajo de los ojos, y medio
        # ancho, en metros).
        textura=dict(
            piel=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), brillo_piel=1.0, ojos='brown',
            # La selfie de frente, dada vuelta (ver `calce`). `inclinacion`, `distancia`
            # y `giro`: tomada 15° desde abajo, a 45 cm, con la línea de los ojos
            # bajando 4,2° hacia su derecha (lo mide `calce-cara.py`). `mejilla`: la caja
            # de piel de donde sale el tono de todo el cuerpo, así cara y cuello
            # empalman. `marco`: el dibujo del marco de los anteojos (va modelado) se borra.
            foto=dict(archivo='fabri-10-derecha.png', ojos=(592.65, 290.15), dip=113.6, inclinacion=15.0,
                      distancia=0.45, giro=-4.2, mejilla=(655, 425, 680, 445),
                      zona=(0.05, -0.112, 0.068), cuanto=1.0,
                      # `tinte`: el vidrio oscurece la piel; se aclara lo de adentro de cada
                      # lente con la razón entre dos cajas de mejilla, adentro y afuera.
                      marco=dict(caja=(440, 256, 744, 370), grosor=4.5, tinte=((650, 322, 690, 340), (650, 358, 690, 372)),
                                  lentes=[[(458, 288), (580, 279), (568, 354), (530, 359), (492, 360), (472, 351)],
                                          [(612, 279), (711, 268), (709, 338), (670, 347), (636, 347)]],
                                  # El puente, las patillas, las almohadillas de la nariz y los
                                  # reflejos de los vidrios: se rellenan con la piel de al lado.
                                  cajas=[(576, 272, 616, 290), (442, 282, 466, 314), (708, 262, 740, 332),
                                         (574, 292, 586, 334), (606, 292, 620, 338), (524, 302, 572, 326),
                                         (609, 295, 648, 322), (696, 318, 716, 335), (474, 306, 516, 338)])),
            # Lo claro de las vetas, alto: con '#1b130d' el pelo caía entero en un escalón de la luz PS1 y era un casquete.
            pelo=('#070504', '#3a2a1e'), vetas=(16.0, 9.0),
            # El frente del pelo toma los mechones de la selfie: lo oscuro y lo claro
            # (`luz`, de gris lineal a cada tono) hasta `alto` sobre los ojos.
            pelo_foto=dict(luz=(0.01, 0.09), alto=0.10, ancho=0.075),
            # El short: negro, más claro arriba del muslo y más oscuro en la corva (`mat_short`).
            short=dict(base='#121214', luz='#242428', pliegue='#0b0b0c', costura='#34353b'),
            luz_abajo=0.5, luz_arriba=1.15,
            # El rapado de los costados y la nuca, pintado en la piel bajo el borde del
            # pelo: el ancho de la franja (m) por ángulo sin signo.
            rapado=dict(color='#211d1c', cuanto=0.9, caida=1.0, degrade=0.7,
                        ancho=[(0, 0.0), (40, 0.0), (60, 0.045), (75, 0.075), (110, 0.085), (150, 0.08), (180, 0.06)]),
            # El cordón del cuello: de la nuca al pecho, en (y, z) desde la base del cuello.
            collar=dict(atras=(0.06, 0.03), frente=(-0.09, -0.10), ancho=0.005, color='#0c0c0d', x=0.085),
            # Los tatuajes (estampados-ps1.mjs), vistos de costado: el centro en (y, z)
            # desde los ojos o desde un hueso, y la medida (ancho, alto).
            tatuajes=[dict(imagen='fabricio-tatuaje-cuello.png', lado=-1, centro=(0.082, -0.10), medida=(0.013, 0.072)),
                      dict(imagen='fabricio-tatuaje-oreja.png', lado=1, centro=(0.12, -0.05), medida=(0.02, 0.065)),
                      dict(imagen='fabricio-tatuaje-hombro.png', lado=-1, hueso='RightArm', centro=(0.01, -0.07),
                           medida=(0.05, 0.075)),
                      # La abeja del antebrazo derecho, de frente y a lo largo del hueso.
                      dict(imagen='fabricio-tatuaje-antebrazo.png', hueso='RightForeArm', a_lo_largo=0.055,
                           medida=(0.07, 0.04))],
            tinta='#22262c',
            # Sin las marcas de la de verdad: el 23 adelante, OT y el 23 atrás (estampados-ps1.mjs).
            musculosa=dict(base='#17171b', panel_color='#e6e3dc', panel=(-0.035, 0.045), vivo=0.024,
                           vivo_color='#e6e3dc',
                           frente=dict(imagen='fabricio-frente.png', ancho=0.20, z=(1.07, 1.25)),
                           espalda=dict(imagen='fabricio-espalda.png', ancho=0.25, z=(0.955, 1.312))),
            zapatillas=dict(capellada='#2a2d34', puntera='#3b3f48', puntera_largo=0.05, cordon='#d6d6d2',
                            cordones=(0.07, 0.17), cordon_paso=0.02, cordon_ancho=0.028,
                            suela='#e9e7e1', suela_alto=0.03, media='#e8e6e0'),
        ),
        # La baja: triángulos por pieza, lo que la ropa tapa del todo (alturas),
        # cuánto más grande va cada cosa en el atlas y hasta dónde busca el rayo.
        baja=dict(cuerpo=dict(cabeza=1400, manos=900, resto=1500), pelo=1000, anteojos=0, ojos=0, short=720,
                  musculosa=700, zapatillas=700,
                  tapado=[(0.78, 1.16), (0.0, 0.19)],
                  texel=dict(cara=1.8, cabeza=1.6, manos=1.3, cuerpo=1.0, pelo=0.9, anteojos=0.5, ojos=1.5, short=0.6,
                             musculosa=1.0, zapatillas=0.8),
                  rayo=dict(resto=0.02, cuerpo=0.012, anteojos=0.004, ojos=0.003), muestras=96),
    ),
    # Iván: flaco y de piernas largas; rulos castaños que tapan media oreja y la
    # nuca. Remera gris, short azul y zapatillas blancas. La cara y el tono, como
    # los de Joaquín y Nilo: el calce contra el retrato del sitio (de frente) y la
    # foto de perfil; el retrato, en blanco y negro, se colorea con el tono de la
    # piel de la foto del cuerpo (specs/personajes.md, «Los cuatro sobre MPFB»).
    'ivan': dict(
        altura=1.77,
        macros=dict(gender=1.0, age=0.44, muscle=0.40, weight=0.28, proportions=0.62,
                    race=dict(caucasian=0.9, african=0.05, asian=0.05)),
        targets={
            'nose-trans-up': 0.15, 'mouth-trans-down': 0.27, 'mouth-trans-backward': 0.45,
            'mouth-scale-horiz-decr': 0.21, 'mouth-scale-vert-decr': 0.21, 'chin-height-decr': 0.11,
            'chin-prominent-incr': 0.3, 'chin-prognathism-incr': 0.44, 'l-eye-trans-out': 0.14,
            'r-eye-trans-out': 0.14, 'l-eye-trans-down': 0.57, 'r-eye-trans-down': 0.57,
            'mouth-upperlip-height-decr': 0.19, 'mouth-lowerlip-height-decr': 0.11,
            'mouth-upperlip-volume-decr': 0.18, 'l-ear-wing-decr': 0.16, 'r-ear-wing-decr': 0.16,
            'l-ear-trans-up': 0.04, 'r-ear-trans-up': 0.04, 'l-ear-scale-incr': 0.06, 'r-ear-scale-incr': 0.06,
            'neck-trans-forward': 0.1, 'chin-bones-incr': 0.16, 'head-scale-depth-decr': 0.2,
            'forehead-scale-vert-decr': 0.16, 'head-scale-horiz-decr': 0.2, 'head-oval': 0.2,
            'nose-scale-depth-incr': 0.5, 'nose-hump-incr': 0.3, 'nose-scale-vert-incr': 0.15,
            'neck-scale-depth-decr': 0.3, 'measure-neck-circ-decr': 0.3,
        },
        pelo=dict(borde=[(-180, -0.105), (-150, -0.1), (-125, -0.09), (-108, -0.06), (-95, -0.015), (-80, -0.005),
                         # La raya a su derecha (-28°): ahí el borde sube y el flequillo cae hacia la izquierda.
                         (-65, -0.02), (-52, -0.005), (-40, 0.036), (-28, 0.05), (-20, 0.046), (0, 0.036), (20, 0.03),
                         (40, 0.022), (52, -0.005), (65, -0.02), (80, -0.005), (95, -0.015), (108, -0.06),
                         (125, -0.09), (150, -0.1), (180, -0.105)],
                  # Mechones de a uno o dos que llegan a la coronilla y puntas más largas adelante:
                  # con grupos de tres que se apagaban arriba, era un casco con el flequillo a regla.
                  puntas=[(0, 0.036), (40, 0.03), (70, 0.018), (90, 0.012), (120, 0.028), (150, 0.036), (180, 0.034)],
                  parejo=0.0, columnas=48, filas=10, mechon=(1, 2), mechas=0.26, mechas_arriba=0.7,
                  # La capa de la nuca: mechones más cortos que nacen 4 cm sobre el borde.
                  capas=dict(desde=105, alto=0.04, largo=0.034, sale=0.004),
                  # Cada mechón sale la mitad que antes respecto de sus vecinos: de arriba, el flequillo eran dientes.
                  ondas=0.5,
                  # La raya, pintada: la línea del cuero a su derecha, de la frente hacia atrás.
                  raya=dict(x=-0.03, largo=0.13, ancho=0.004, color='#86604f', cuanto=1.0),
                  filo=[(0, 0.012), (60, 0.01), (90, 0.01), (180, 0.012)],
                  silueta=dict(
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      perfil=[(0.218, -0.308), (0.164, -0.128), (0.164, -0.096), (0.168, -0.078), (0.176, -0.067),
                              (0.183, -0.056), (0.191, -0.046), (0.198, -0.035), (0.205, -0.023), (0.210, -0.011),
                              (0.212, 0.002), (0.213, 0.016), (0.213, 0.029), (0.212, 0.042), (0.209, 0.055),
                              (0.204, 0.068), (0.198, 0.080), (0.190, 0.090), (0.181, 0.100), (0.170, 0.108),
                              (0.160, 0.115), (0.148, 0.120), (0.136, 0.123), (0.124, 0.126), (0.113, 0.129),
                              (0.101, 0.129), (0.090, 0.129), (0.078, 0.129), (0.067, 0.128), (0.055, 0.127),
                              (0.043, 0.125), (0.032, 0.121), (0.020, 0.117), (0.009, 0.112), (-0.001, 0.104),
                              (-0.010, 0.095), (-0.018, 0.085), (-0.023, 0.073), (-0.027, 0.061), (-0.030, 0.049),
                              (-0.031, 0.036), (-0.029, 0.024), (-0.025, 0.012)],
                      frente=[(s * x, z) for s in (1, -1) for x, z in
                              ((0.068, -0.09), (0.074, -0.06), (0.078, -0.03), (0.082, 0), (0.085, 0.03),
                               (0.084, 0.06), (0.076, 0.085), (0.06, 0.105))],
                      inclinacion=0.0, ancho_dz=0.01, cuadrado=2.1)),
        short=dict(cintura=1.00, ruedo=0.615, holgura=0.016, caida=1.0),
        # La remera: como la musculosa, y la manga: el largo desde el hombro, a lo
        # largo del brazo, cuánto despega arriba y cuánto cuelga abajo.
        remera=dict(ruedo=0.915, costura=1.215, pecho=1.285, tope=1.58, centro_y=-0.03, holgura=0.012, ajuste=0.45,
                    caida=1.0, escote_frente=1.46, escote_espalda=1.495, escote_ancho=0.066,
                    manga=0.17, manga_holgura=0.007, manga_cae=0.018),
        textura=dict(
            piel=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), brillo_piel=1.0,
            # `tono`: de qué foto a color sale el tono de la piel (cajas de piel y una
            # de algo blanco o gris, que la lleva a neutro). `gris`: el retrato es en
            # blanco y negro; las mejillas dan la luz de referencia, y la boca y los
            # ojos (centro y radios, en píxeles), dónde van el labio y el blanco.
            foto=dict(archivo='public/team/ivan.webp', ojos=(312.5, 317.2), dip=111.6, inclinacion=0.5,
                      mejilla=(240, 350, 270, 380),
                      tono=dict(archivo='ivan-perfil-2.jpg', cajas=[(490, 205, 520, 240), (460, 265, 490, 295)],
                                blanco=(400, 320, 440, 350)),
                      gris=dict(mejilla=[(240, 350, 270, 380), (350, 350, 380, 380)], sombras=0.8, boca=(311.7, 431, 52, 15),
                                ojos=[(256.7, 317, 20, 9), (368.3, 318, 20, 9)]),
                      zona=(0.025, -0.115, 0.062), cuanto=1.0),
            pelo=('#0f0a08', '#3d2c20'), vetas=(20.0, 30.0), short='#27314f',
            luz_abajo=0.5, luz_arriba=1.15,
            remera=dict(base='#a4a7ae', cuello='#969aa2', cuello_ancho=0.016),
            zapatillas=dict(capellada='#7d8088', puntera='#8e9199', puntera_largo=0.05, cordon='#e4e2dc',
                            cordones=(0.07, 0.17), cordon_paso=0.02, cordon_ancho=0.028,
                            suela='#eceae4', suela_alto=0.03, media='#e8e6e0'),
        ),
        baja=dict(cuerpo=dict(cabeza=1400, manos=900, resto=1500), pelo=1200, anteojos=0, ojos=0, short=420,
                  remera=900, zapatillas=700,
                  tapado=[(0.645, 1.39), (0.0, 0.19)],
                  texel=dict(cara=1.8, cabeza=1.6, manos=1.3, cuerpo=1.0, pelo=0.9, ojos=1.5, short=0.6, remera=0.9,
                             zapatillas=0.8),
                  rayo=dict(resto=0.02, cuerpo=0.012, ojos=0.003), muestras=96),
    ),
    # Joaquín: contextura media, pelo oscuro con la nuca larga. Remera blanca con
    # la carita propia, short negro y ojotas: sin el calzado de MakeHuman, y la
    # suela (m) levanta el cuerpo.
    'joaquin': dict(
        altura=1.80,
        macros=dict(gender=1.0, age=0.46, muscle=0.50, weight=0.38, proportions=0.62,
                    race=dict(caucasian=0.85, african=0.05, asian=0.10)),
        targets={
            'nose-trans-down': 0.05, 'nose-trans-backward': 0.1, 'nose-scale-depth-incr': 0.04,
            'mouth-trans-up': 0.18, 'mouth-trans-backward': 0.26, 'mouth-scale-horiz-decr': 0.26,
            'chin-height-incr': 0.24, 'chin-prominent-decr': 0.15, 'chin-prognathism-decr': 0.16,
            'l-eye-trans-out': 0.04, 'r-eye-trans-out': 0.04, 'l-eye-trans-up': 0.04, 'r-eye-trans-up': 0.04,
            'head-oval': 0.25, 'nose-point-down': 0.07, 'mouth-lowerlip-volume-incr': 0.21, 'l-ear-wing-decr': 0.43,
            'r-ear-wing-decr': 0.43, 'l-ear-scale-decr': 0.18, 'r-ear-scale-decr': 0.18, 'neck-trans-forward': 0.1,
            'chin-bones-incr': 0.04, 'neck-scale-horiz-incr': 0.07, 'forehead-scale-vert-incr': 0.3,
            'head-scale-horiz-decr': 0.1,
        },
        calzado=None, suela=0.015,
        # Atrás termina en la nuca y no en el cuello de la remera: a -12,5 cm el corte
        # quedaba tapado por la remera y se leía como una línea recta.
        pelo=dict(borde=[(-180, -0.1), (-150, -0.097), (-125, -0.085), (-108, -0.055), (-95, -0.025), (-80, -0.015),
                         # La raya a su derecha (-26°), como la de Iván.
                         (-68, -0.02), (-55, 0.012), (-40, 0.044), (-26, 0.056), (-18, 0.05), (0, 0.038), (20, 0.032),
                         (40, 0.028), (55, 0.012), (68, -0.02), (80, -0.015), (95, -0.025), (108, -0.055),
                         (125, -0.085), (150, -0.097), (180, -0.1)],
                  # Como Iván: mechones hasta la coronilla y el flequillo desparejo.
                  puntas=[(0, 0.034), (40, 0.028), (70, 0.017), (90, 0.012), (120, 0.03), (150, 0.04), (180, 0.038)],
                  parejo=0.0, columnas=48, filas=10, mechon=(1, 2), mechas=0.24, mechas_arriba=0.7,
                  # Más afuera y más larga que la de Iván: a 4 mm, en la nuca de Joaquín no se distinguía.
                  capas=dict(desde=100, alto=0.055, largo=0.05, sale=0.008),
                  filo=[(0, 0.01), (60, 0.008), (90, 0.008), (180, 0.012)],
                  silueta=dict(
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      perfil=[(0.219, -0.429), (0.218, -0.296), (0.201, -0.143), (0.206, -0.109), (0.209, -0.090),
                              (0.211, -0.075), (0.213, -0.063), (0.215, -0.051), (0.216, -0.039), (0.218, -0.026),
                              (0.221, -0.013), (0.222, 0.001), (0.222, 0.015), (0.221, 0.029), (0.220, 0.043),
                              (0.217, 0.056), (0.212, 0.069), (0.206, 0.081), (0.199, 0.093), (0.191, 0.105),
                              (0.181, 0.114), (0.171, 0.123), (0.160, 0.132), (0.147, 0.137), (0.135, 0.142),
                              (0.122, 0.147), (0.108, 0.149), (0.095, 0.150), (0.081, 0.151), (0.067, 0.150),
                              (0.053, 0.148), (0.040, 0.144), (0.027, 0.139), (0.014, 0.133), (0.002, 0.125),
                              (-0.007, 0.114), (-0.014, 0.102), (-0.020, 0.089), (-0.021, 0.074), (-0.021, 0.060)],
                      frente=[(s * x, z) for s in (1, -1) for x, z in
                              ((0.066, -0.12), (0.076, -0.09), (0.08, -0.06), (0.083, -0.03), (0.086, 0),
                               (0.088, 0.03), (0.087, 0.06), (0.08, 0.09), (0.062, 0.12))],
                      inclinacion=0.0, ancho_dz=0.015, cuadrado=2.4)),
        short=dict(cintura=1.02, ruedo=0.655, holgura=0.010, caida=0.95, adentro=1.0, holgura_adentro=0.004, afuera=1.0),
        remera=dict(ruedo=0.965, costura=1.235, pecho=1.305, tope=1.605, centro_y=-0.03, holgura=0.011, ajuste=0.45,
                    caida=1.0, escote_frente=1.485, escote_espalda=1.52, escote_ancho=0.068,
                    manga=0.17, manga_holgura=0.007, manga_cae=0.018),
        # Las ojotas: cuánto pasa la suela del pie, el ancho de la tira, a cuánto de
        # la punta nacen los dedos y a qué parte del largo (desde el talón) se ancla.
        ojotas=dict(margen=0.006, tira=0.013, dedos=0.05, ancla=0.45),
        textura=dict(
            piel=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), brillo_piel=1.0,
            foto=dict(archivo='public/team/joaquin.webp', ojos=(313.0, 325.0), dip=110.6, inclinacion=9.0,
                      mejilla=(235, 360, 265, 390),
                      tono=dict(archivo='joaquin-frente.jpg', cajas=[(520, 380, 532, 392)], blanco=(460, 600, 500, 650),
                                blanco_cuanto=0.4, saturacion=0.85),
                      gris=dict(mejilla=[(235, 360, 265, 390), (365, 360, 395, 390)], sombras=0.8, boca=(316.7, 441, 62, 15),
                                ojos=[(257.7, 326, 20, 9), (368.3, 324, 20, 9)]),
                      zona=(0.045, -0.125, 0.066), cuanto=1.0),
            pelo=('#0a0807', '#2e2118'), vetas=(20.0, 28.0), short='#151517',
            luz_abajo=0.5, luz_arriba=1.15,
            # Sin el dibujo ni el texto de la de verdad: la carita propia (estampados-ps1.mjs).
            remera=dict(base='#e7e4db', cuello='#dcd9cf', cuello_ancho=0.016,
                        frente=dict(imagen='joaquin-frente.png', ancho=0.21, z=(1.17, 1.38))),
            ojotas='#141416',
            tatuajes=[dict(imagen='joaquin-tatuaje-antebrazo.png', hueso='LeftForeArm', a_lo_largo=0.06,
                           medida=(0.05, 0.05))],
            tinta='#22262c',
        ),
        baja=dict(cuerpo=dict(cabeza=1400, manos=900, resto=1900), pelo=1200, anteojos=0, ojos=0, short=420,
                  remera=900, ojotas=320,
                  tapado=[(0.66, 1.415)],
                  texel=dict(cara=1.8, cabeza=1.6, manos=1.3, cuerpo=1.0, pelo=0.9, ojos=1.5, short=0.6, remera=0.9,
                             ojotas=0.6),
                  rayo=dict(resto=0.02, cuerpo=0.012, ojos=0.003, ojotas=0.008), muestras=96),
    ),
    # Nilo: más ancho y más lleno, pelo corto con flequillo recto y anteojos de
    # metal. Camisa azul arremangada y abierta, jean claro ancho y zapatos oscuros.
    'nilo': dict(
        altura=1.73,
        macros=dict(gender=1.0, age=0.46, muscle=0.50, weight=0.52, proportions=0.55,
                    race=dict(caucasian=0.75, african=0.05, asian=0.20)),
        targets={
            'nose-trans-up': 0.14, 'nose-scale-vert-incr': 0.07, 'mouth-trans-up': 0.12,
            'mouth-trans-backward': 0.22, 'mouth-scale-horiz-decr': 0.09, 'mouth-scale-vert-decr': 0.17,
            'chin-height-decr': 0.12, 'chin-prominent-decr': 0.08, 'l-eye-trans-out': 0.42, 'r-eye-trans-out': 0.42,
            'l-eye-trans-down': 0.6, 'r-eye-trans-down': 0.6, 'mouth-upperlip-height-decr': 0.07,
            'mouth-lowerlip-height-decr': 0.54, 'head-oval': 0.19, 'nose-point-down': 0.26,
            'mouth-lowerlip-volume-incr': 0.12, 'mouth-upperlip-volume-decr': 0.08, 'l-ear-trans-up': 0.03,
            'r-ear-trans-up': 0.03, 'head-scale-vert-incr': 0.25, 'l-ear-scale-incr': 0.07, 'r-ear-scale-incr': 0.07,
            'chin-bones-decr': 0.08, 'head-scale-depth-decr': 0.2, 'neck-scale-horiz-decr': 0.07,
            'forehead-scale-vert-incr': 0.12, 'nose-scale-depth-incr': 0.6, 'head-scale-horiz-decr': 0.1,
            # El pecho de hombre: con el peso, el pectoral era una masa redonda y baja, con el
            # pecho de arriba hundido, y bajo la camisa se leía como el de una mujer. Más
            # músculo en el pectoral, el volumen arriba y sin punta: una placa que nace de la clavícula.
            'torso-muscle-pectoral-incr': 0.5, 'breast-volume-vert-up': 0.5, 'breast-point-decr': 0.5,
            'breast-trans-up': 0.3, 'measure-bust-circ-decr': 0.25,
        },
        pelo=dict(borde=[(-180, -0.055), (-160, -0.05), (-135, -0.03), (-112, 0.01), (-97, 0.034), (-86, 0.03),
                         (-76, 0), (-68, 0.008), (-58, 0.03), (-45, 0.044), (-25, 0.05), (0, 0.052), (25, 0.05),
                         (45, 0.044), (58, 0.03), (68, 0.008), (76, 0), (86, 0.03), (97, 0.034), (112, 0.01),
                         (135, -0.03), (160, -0.05), (180, -0.055)],
                  puntas=[(0, 0.008), (40, 0.008), (70, 0.006), (90, 0.006), (120, 0.012), (180, 0.012)],
                  parejo=0.3, columnas=48, filas=10, mechon=(2, 3), mechas=0.14,
                  filo=[(0, 0.008), (60, 0.006), (90, 0.005), (180, 0.006)],
                  silueta=dict(
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      # El cráneo, más el espesor del pelo a cada ángulo (lo que dan las fotos).
                      perfil=[(0.165, -0.053), (0.172, -0.044), (0.178, -0.034), (0.184, -0.025), (0.190, -0.015),
                              (0.194, -0.003), (0.197, 0.008), (0.199, 0.020), (0.199, 0.032), (0.200, 0.045),
                              (0.198, 0.057), (0.194, 0.069), (0.189, 0.081), (0.183, 0.092), (0.176, 0.103),
                              (0.167, 0.112), (0.157, 0.121), (0.147, 0.129), (0.134, 0.134), (0.122, 0.139),
                              (0.110, 0.143), (0.097, 0.144), (0.084, 0.145), (0.071, 0.146), (0.057, 0.144),
                              (0.044, 0.142), (0.032, 0.137), (0.019, 0.132), (0.007, 0.125), (-0.003, 0.116),
                              (-0.010, 0.105), (-0.015, 0.092), (-0.018, 0.079), (-0.015, 0.064)],
                      frente=[(s * x, z) for s in (1, -1) for x, z in
                              ((0.072, -0.01), (0.075, 0), (0.079, 0.03), (0.081, 0.06), (0.077, 0.09),
                               (0.064, 0.12))],
                      inclinacion=0.0, ancho_dz=0.012, cuadrado=2.4)),
        # El jean ancho: la cintura, el ruedo (sobre el zapato), cuánto despega de
        # la cadera, a cuánto de la entrepierna empieza la grilla de cada pierna,
        # y los pliegues a lo largo y lo que se amontona abajo.
        jean=dict(cintura=0.965, ruedo=0.05, holgura=0.009, caida=1.0, costura_bajo=0.09, pliegues=0.03, monton=0.035),
        # La camisa: una remera con el escote en V (`escote_forma` más bajo, más
        # en punta), la manga hasta el codo con el puño doblado (alto, grosor) y el
        # cuello: el pie, la pala, cuánto más larga en las puntas y a cuánto del
        # fondo de la V empieza.
        camisa=dict(ruedo=0.80, costura=1.185, pecho=1.255, tope=1.545, centro_y=-0.03, holgura=0.018, ajuste=0.45,
                    caida=1.0, escote_frente=1.325, escote_espalda=1.46, escote_ancho=0.068, escote_forma=1.3,
                    manga=0.235, manga_holgura=0.009, manga_cae=0.02, puno=(0.04, 0.005),
                    cuello=dict(pie=0.028, pala=0.036, punta=0.5, desde=0.06)),
        # De metal y finos: en metros desde el medio y desde los ojos.
        anteojos=dict(x=(0.008, 0.062), z=(-0.02, 0.018), color='#2b2b2e', grosor=0.0024, patilla_alto=0.003,
                      puente=0.0025, curva=0.008),
        textura=dict(
            piel=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), brillo_piel=1.0,
            foto=dict(archivo='public/team/nilo.webp', ojos=(301.3, 328.7), dip=124.07, inclinacion=-2.0,
                      mejilla=(215, 370, 245, 400),
                      tono=dict(archivo='nilo-perfil-2.jpg', cajas=[(478, 478, 494, 498)], blanco=(560, 420, 600, 460),
                                blanco_cuanto=0.5, saturacion=0.8),
                      gris=dict(mejilla=[(215, 370, 245, 400), (350, 370, 380, 400)], sombras=0.8, boca=(306.7, 455, 58, 17),
                                ojos=[(239.3, 330.7, 22, 10), (363.3, 326.7, 22, 10)]),
                      zona=(0.05, -0.118, 0.07), cuanto=1.0),
            pelo=('#0c0908', '#2a1f18'), vetas=(7.0, 40.0),
            luz_abajo=0.5, luz_arriba=1.15,
            # La cadenita, a la vista con el cuello abierto.
            collar=dict(atras=(0.06, 0.03), frente=(-0.09, -0.10), ancho=0.0025, color='#9a988f', x=0.085),
            tatuajes=[dict(imagen='nilo-tatuaje-antebrazo.png', hueso='LeftForeArm', a_lo_largo=0.07,
                           medida=(0.04, 0.06))],
            tinta='#22262c',
            # La tira de botones, de estampados-ps1.mjs.
            camisa=dict(base='#2a3147', puno='#363e58', grano_cuanto=0.08,
                        frente=dict(imagen='nilo-camisa-frente.png', ancho=0.05, z=(0.80, 1.32))),
            jean=dict(claro='#a9b4be', oscuro='#7d8a99', costura='#6b7786', ruedo='#b3bcc5', ruedo_alto=0.03,
                      gastado='#c9d0d6', pliegue='#56616f'),
            zapatillas=dict(capellada='#1d1c1f', puntera='#252428', puntera_largo=0.05, cordon='#3a393d',
                            cordones=(0.07, 0.17), cordon_paso=0.02, cordon_ancho=0.028,
                            suela='#111113', suela_alto=0.03, media='#1d1c1f'),
        ),
        baja=dict(cuerpo=dict(cabeza=1400, manos=900, resto=900), pelo=1000, anteojos=0, ojos=0, jean=900,
                  camisa=1100, zapatillas=600,
                  tapado=[(0.0, 1.27)],
                  texel=dict(cara=1.8, cabeza=1.6, manos=1.3, cuerpo=1.0, pelo=0.9, anteojos=0.5, ojos=1.5, jean=0.7,
                             camisa=0.9, zapatillas=0.7),
                  rayo=dict(resto=0.02, cuerpo=0.012, anteojos=0.004, ojos=0.003), muestras=96),
    ),
}


def con_piso(p, piso):
    """Las medidas de `p` con las alturas corridas `piso` metros: se anotan
    desde el piso descalzo, y el calzado levanta el cuerpo lo que mide su suela."""
    import copy
    p = copy.deepcopy(p)
    arriba = ('ruedo', 'costura', 'pecho', 'tope', 'escote_frente', 'escote_espalda')
    for prenda, claves in (('short', ('cintura', 'ruedo')), ('jean', ('cintura', 'ruedo')),
                           ('musculosa', arriba), ('remera', arriba), ('camisa', arriba)):
        for k in claves:
            if prenda in p and k in p[prenda]:
                p[prenda][k] += piso
    if 'musculosa' in p:
        p['musculosa']['sisa'] = [(z + piso, x) for z, x in p['musculosa']['sisa']]
    if 'baja' in p:
        p['baja']['tapado'] = [(a + piso if a > 0 else a, b + piso) for a, b in p['baja']['tapado']]
    for prenda in ('musculosa', 'remera', 'camisa'):
        for lado in ('frente', 'espalda'):
            e = p.get('textura', {}).get(prenda, {}).get(lado)
            if e:
                e['z'] = tuple(z + piso for z in e['z'])
    return p
