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
        # La cara: calce de puntos contra las fotos de frente y de perfil (calce-cara),
        # con la de frente tomada 18° desde abajo y tope de ±0,45 por target (la
        # boca, hasta 0,9).
        targets={
            'head-scale-horiz-incr': 0.13, 'nose-trans-backward': 0.13, 'nose-scale-depth-decr': 0.28,
            'mouth-trans-down': 0.09, 'mouth-trans-backward': 0.35, 'mouth-scale-horiz-decr': 0.9,
            'mouth-scale-vert-incr': 0.14, 'chin-height-incr': 0.19, 'chin-prominent-decr': 0.08,
            'chin-prognathism-decr': 0.05, 'l-cheek-bones-incr': 0.04, 'r-cheek-bones-incr': 0.04,
            'l-eye-trans-out': 0.19, 'r-eye-trans-out': 0.19, 'l-eye-trans-down': 0.34, 'r-eye-trans-down': 0.34,
            'mouth-upperlip-height-decr': 0.08, 'mouth-lowerlip-height-incr': 0.4, 'head-round': 0.16,
            'l-cheek-volume-incr': 0.45, 'r-cheek-volume-incr': 0.45, 'mouth-lowerlip-volume-decr': 0.04,
            'mouth-upperlip-volume-decr': 0.13, 'l-ear-wing-decr': 0.45, 'r-ear-wing-decr': 0.45,
            'l-ear-trans-down': 0.05, 'r-ear-trans-down': 0.05, 'head-scale-vert-decr': 0.21,
            'l-ear-scale-decr': 0.45, 'r-ear-scale-decr': 0.45, 'neck-scale-depth-incr': 0.39,
            'neck-double-decr': 0.04, 'measure-neck-circ-decr': 0.04, 'head-scale-depth-incr': 0.45,
            'neck-scale-horiz-incr': 0.08,
        },
        # El pelo: el borde (alto sobre los ojos, m) por ángulo desde adelante, +90 a
        # su izquierda; volumen arriba, filo en el borde y largo de las puntas, por
        # ángulo sin signo. Medido en las fotos: costados y nuca cortos (rebajados),
        # arriba con volumen, flequillo hasta las cejas peinado a su derecha.
        pelo=dict(borde=[(-180, -0.072), (-170, -0.062), (-158, -0.045), (-140, -0.02), (-122, 0.012), (-106, 0.028),
                         (-92, 0.03), (-82, 0.026), (-72, 0.012), (-62, 0.0), (-50, 0.002), (-30, 0.012), (-15, 0.026),
                         (0, 0.042), (10, 0.048), (18, 0.045), (27, 0.035), (36, 0.02), (48, 0.008), (60, 0.002), (72, 0.0), (82, 0.012),
                         (92, 0.02), (106, 0.022), (122, 0.012), (140, -0.02), (158, -0.045), (170, -0.062),
                         (180, -0.072)],
                  puntas=[(0, 0.018), (30, 0.016), (50, 0.008), (70, 0.008), (90, 0.016), (120, 0.022), (160, 0.018), (180, 0.008)],
                  parejo=0.0,
                  # En grilla gruesa y sin reducir: cada columna es un mechón, de a uno o dos.
                  columnas=48, filas=10, mechon=(1, 2),
                  volumen=[(0, 0.03), (30, 0.03), (60, 0.022), (90, 0.014), (120, 0.02), (150, 0.03), (180, 0.032)],
                  filo=[(0, 0.007), (60, 0.006), (80, 0.003), (180, 0.003)],
                  subida=0.05, rampa=(0.03, 0.10), mechas=0.08,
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
        short=dict(cintura=0.99, ruedo=0.535, holgura=0.014, caida=1.0),
        # Musculosa: el ruedo, el pecho (de donde cuelga), el tope de los tirantes,
        # el fondo y el medio ancho del escote, y la sisa: hasta qué |x| llega la
        # tela a cada altura. Bajo la costura (debajo de la sisa) cuelga en grilla.
        musculosa=dict(ruedo=0.835, costura=1.20, pecho=1.27, tope=1.56, centro_y=-0.03, holgura=0.014, ajuste=0.5, caida=0.99,
                       escote_frente=1.385, escote_espalda=1.44, escote_ancho=0.066,
                       sisa=[(1.21, 0.26), (1.235, 0.19), (1.27, 0.158), (1.33, 0.138), (1.40, 0.128), (1.50, 0.128)]),
        # Los anteojos, medidos en la foto de frente: de dónde a dónde va cada
        # vidrio desde el medio, y el alto desde los ojos.
        # En píxeles de esa foto, desde el medio de los ojos: se pasan a metros con
        # la misma escala que la cara, y el marco cae sobre el de la foto.
        # El marco es grueso, de acetato: `grosor`, y la patilla y el puente, su alto.
        anteojos=dict(px=dict(x=(10.2, 49.2), z=(-18.2, 12.8), sesgo=5.5), color='#363b3a', grosor=0.0048, ceja=0.0075, patilla_alto=0.0065,
                      puente=0.005),
        # La textura. La piel CC0 de MakeHuman, teñida al tono de la mejilla de la
        # foto; la cara, de la foto de frente: el medio de los ojos y la distancia
        # entre pupilas en píxeles, y la zona (arriba y abajo de los ojos, y medio
        # ancho, en metros).
        textura=dict(
            piel=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), brillo_piel=1.0, ojos='brown',
            # `inclinacion`: la foto está tomada desde abajo, tantos grados. `brazos`:
            # las cajas de piel de donde sale el tono. `marco`: lo oscuro de esa caja (el
            # marco de los anteojos, que va modelado) se borra, salvo ojos y nariz.
            foto=dict(archivo='fabri-2.jpeg', ojos=(587.25, 429.2), dip=47.1, inclinacion=18.0,
                      mejilla=(548, 455, 568, 472), brazos=[(400, 590, 440, 610), (730, 590, 780, 610)],
                      zona=(0.05, -0.105, 0.068), cuanto=1.0,
                      marco=dict(caja=(520, 405, 660, 462), grosor=4.2, reflejo=435.5,
                                  lentes=[[(540, 420), (576, 420), (582, 448), (548, 448)],
                                          [(599, 420), (636, 420), (630, 447), (593, 447)]],
                                  cajas=[(575, 416, 600, 428), (527, 415, 542, 431), (634, 415, 652, 431)]),
                      # Los reflejos de los vidrios se borran: cajas (x0, y0, x1, y1) de cada uno.
                      vidrios=[(542, 418, 576, 449), (597, 418, 638, 449)]),
            pelo=('#080605', '#241a13'), vetas=(7.0, 9.0), short='#141417',
            luz_abajo=0.5, luz_arriba=1.15,
            # El rapado de los costados y la nuca, pintado en la piel bajo el borde del
            # pelo: el ancho de la franja (m) por ángulo sin signo.
            rapado=dict(color='#211d1c', cuanto=0.9, caida=1.0, degrade=0.7,
                        ancho=[(0, 0.004), (45, 0.004), (60, 0.045), (75, 0.075), (110, 0.085), (150, 0.08), (180, 0.06)]),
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
        baja=dict(cuerpo=dict(cabeza=1400, manos=900, resto=1500), pelo=1000, anteojos=0, ojos=0, short=420,
                  musculosa=700, zapatillas=700,
                  tapado=[(0.78, 1.16), (0.0, 0.19)],
                  texel=dict(cara=1.8, cabeza=1.6, manos=1.3, cuerpo=1.0, pelo=0.9, anteojos=0.5, ojos=1.5, short=0.6,
                             musculosa=1.0, zapatillas=0.8),
                  rayo=dict(resto=0.02, cuerpo=0.012, anteojos=0.004, ojos=0.003), muestras=96),
    ),
}


def con_piso(p, piso):
    """Las medidas de `p` con las alturas corridas `piso` metros: se anotan
    desde el piso descalzo, y el calzado levanta el cuerpo lo que mide su suela."""
    import copy
    p = copy.deepcopy(p)
    for prenda, claves in (('short', ('cintura', 'ruedo')),
                           ('musculosa', ('ruedo', 'costura', 'pecho', 'tope', 'escote_frente', 'escote_espalda'))):
        for k in claves:
            if prenda in p and k in p[prenda]:
                p[prenda][k] += piso
    if 'musculosa' in p:
        p['musculosa']['sisa'] = [(z + piso, x) for z, x in p['musculosa']['sisa']]
    if 'baja' in p:
        p['baja']['tapado'] = [(a + piso if a > 0 else a, b + piso) for a, b in p['baja']['tapado']]
    for lado in ('frente', 'espalda'):
        e = p.get('textura', {}).get('musculosa', {}).get(lado)
        if e:
            e['z'] = tuple(z + piso for z in e['z'])
    return p
