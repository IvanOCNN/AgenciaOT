"""Atlas de la cafetera suelta. Lo genera filtro_inspeccion.py dentro de Blender.

El visor conserva un único mapa de color. Los reflejos, el nivel de cada
jarra y la serigrafía comparten los mismos 1024² que tenía la máquina.
"""

import math

import numpy as np

import filtro as F

LADO = 1024
MARGEN = 6
# Coordenadas desde abajo. Cada rectángulo incluye su propio sangrado.
HOJAS = {
    'frente': (0, 0, 1024, 256),
    'vidrio0': (0, 256, 512, 160),
    'vidrio1': (512, 256, 512, 160),
    'izquierda': (0, 416, 352, 304),
    'derecha': (352, 416, 352, 304),
    'trasera': (704, 416, 320, 304),
    'etiqueta': (704, 720, 320, 152),
    'cafe_acero': (0, 720, 352, 304),
    'plataforma': (352, 720, 352, 304),
}
TINTAS = {
    'carbon': (21, 22, 25), 'baquelita': (48, 45, 43), 'grafito': (72, 71, 69),
    'rubí': (157, 39, 16), 'ámbar': (255, 117, 25), 'luminoso': (255, 192, 63),
    'hueso': (249, 235, 190), 'laton': (209, 143, 72), 'inox': (195, 196, 192),
    'cafe_negro': (39, 37, 36),
}
for i, nombre in enumerate(TINTAS):
    HOJAS[nombre] = (704 + i % 4 * 80, 872 + i // 4 * 50, 80, 50)


def marca(px, x, y, ancho, tinta):
    """Las dos piezas de la marca de OT (Marca.tsx), sobre la chapa."""
    u, v = x * 313/ancho + 156.5, -y * 313/ancho + 118.5
    for tri in (((206, 0), (313, 187), (159, 119)), ((0, 235), (201, 5), (104, 157))):
        signos = [(u-a)*(d-b) - (v-b)*(c-a) for (a, b), (c, d) in zip(tri, tri[1:]+tri[:1])]
        px[(np.min(signos, axis=0) >= 0) | (np.max(signos, axis=0) <= 0)] = tinta


# Letras de la placa de serie y números de la escala impresa en cada jarra.
LETRA = {
    'O': '75557', 'T': '72222', 'F': '74744', 'D': '65556', 'L': '44447',
    'U': '55557', 'A': '25755', '0': '75557', '1': '26227', '2': '71747',
    '3': '71717', '4': '55711', '6': '74757', '8': '75757', '-': '00700',
}


def texto(px, x, y, s, ancho, tinta):
    paso = ancho / (len(s)*4-1)
    for i, letra in enumerate(s):
        for fila, bits in enumerate(LETRA[letra]):
            for j in range(3):
                if int(bits) & (4 >> j):
                    u = (i*4+j+.5)*paso-ancho/2
                    px[(abs(x-u) <= paso*.51) & (abs(y-(2-fila)*paso) <= paso*.51)] = tinta


def frente(px, u, v):
    x, y = (u-.5)*324, (v-.5)*84
    px[:] = (45, 49, 48)
    px += (10*v + 4*np.cos(14*u+2*v))[..., None]
    px[(abs(y) > 36) & (abs(y) < 37.8) & (abs(x) < 149)] = (178, 122, 70)
    px[(abs(x) > 33) & (abs(x) < 34) & (abs(y) < 26)] = (154, 124, 88)
    crema = (248, 224, 176)
    marca(px, x, y-5, 42, crema)
    texto(px, x, y+19, 'DUO', 21, crema)
    for puesto in F.PUESTOS:
        centro = puesto * 1000
        dx = x-centro-23
        radio = np.hypot(dx, y)
        px[radio < 24] *= .47
        for a in np.linspace(-2.35, 2.35, 11):
            distancia = abs(dx*math.cos(a)-y*math.sin(a))
            lado = dx*math.sin(a)+y*math.cos(a)
            px[(distancia < 1.1) & (lado > 24) & (lado < 29)] = crema
        px[(abs(x-centro+28) < 18.8) & (abs(y) < 25)] *= .55
        px[(abs(x-centro+28) < 1.2) & (abs(y-30) < 3.6)] = crema
        px[abs(np.hypot(x-centro+28, y+30)-3) < .95] = crema


def vidrio(px, u, v, nivel):
    """Vidrio ahumado con ventanas reflejadas y menisco de café a dos alturas."""
    a, z = (u-.5)*2*math.pi, v*125
    panza = np.sin(np.pi*v)
    claro = .5+.5*np.cos(2*a+.8)
    px[:] = (83, 104, 102)
    px += (claro*49 + panza*19 - 27*v)[..., None]
    fondo = z < nivel
    px[fondo] = (63, 28, 18)
    px[fondo] += ((.4+.6*claro)*np.exp((z-nivel)/28))[fondo, None] * (97, 45, 14)
    px[abs(z-nivel) < 1.6] = (198, 114, 40)
    px[(z > nivel+1.6) & (z < nivel+4)] *= .65
    # Bandas largas y cortas, con la curva de la panza. No se cruzan en la costura.
    for centro, ancho, fuerza in [(-1.28, .22, .41), (-1.03, .05, .83), (-.62, .12, .68),
                                   (.46, .22, .27), (.77, .065, .53), (1.49, .10, .56),
                                   (2.42, .23, .46), (-2.19, .18, .38)]:
        d = abs(a-centro*(.92+.08*panza) - .10*(v-.55))
        intensidad = np.clip(1.5-d/ancho, 0, 1) * fuerza * np.clip(1-((v-.61)/.51)**4, 0, 1)
        px += ((219, 233, 241)-px) * intensidad[..., None]
    # Reflejo corto en el hombro, y el espesor de la base bajo el café.
    brillo = np.exp(-((z-104)/3)**2) * np.maximum(0, np.cos(a*3+1))**6
    px += brillo[..., None] * (85, 83, 71)
    px += np.exp(-((z-6)/1.7)**2)[..., None] * (43, 27, 19)
    px *= (np.clip(.50+v*3, .5, 1)*np.clip(.52+(1-v)*2.8, .52, 1))[..., None]
    for angulo in (-.15, 2.93):
        d = (a-angulo)*68
        for k in range(1, 9):
            largo = 16 if k%2 == 0 else 8
            px[(d > 0) & (d < largo) & (abs(z-13-k*10) < 1.25)] = (248, 234, 192)
            if k%2 == 0:
                texto(px, d+7, z-13-k*10, str(k), 6, (252, 240, 202))


def lateral(px, u, v, signo):
    """Esmalte marfil, filetes y visor de agua sobre el tanque."""
    x, z = (u-.5)*493.1, v*450.2
    px[:] = (214, 196, 160)
    px += (16*v+6*np.cos(6*u+5*v))[..., None]
    px[(z > 332) & (z < 347)] = (141, 49, 25)
    px[(z > 321) & (z < 328)] = (217, 108, 36)
    med = np.hypot(x-114, z-336)
    px[med < 49] = (243, 214, 168)
    px[med < 45] = (150, 82, 37)
    px[med < 42] = (48, 53, 52)
    marca(px, signo*(x-114), z-336, 60, (243, 209, 148))
    # El visor longitudinal con sus dos labios de goma y marcas grabadas.
    a = np.hypot(x-64, np.maximum(abs(z-177)-70, 0))
    px[a < 17] = (167, 146, 111)
    px[a < 14] = (43, 43, 40)
    px[a < 10] = (128, 132, 120)
    px[(a < 10) & (z < 204)] = (54, 104, 105)
    px[(a < 10) & (abs(z-204) <= 2)] = (155, 200, 184)
    px[(a < 10) & (abs(x-59) < 1.5)] += 53
    for i in range(9):
        px[(x > 84) & (x < (101 if i%2 == 0 else 94)) & (abs(z-109-i*17) < 1.6)] = (86, 72, 54)
    for i in range(8):
        eje = abs(x-171)
        px[(eje < 40) & (abs(z-79-i*12) < 3.5)] = (249, 231, 189)
        px[(eje < 40) & (abs(z-81-i*12) < 2.6)] = (61, 52, 45)
    for a, b in ((-182, 39), (-164, 389), (215, 390), (215, 48)):
        radio = np.hypot(x-a, z-b)
        px[radio < 6] = (112, 102, 86)
        px[radio < 4.3] = (179, 173, 157)
        px[(radio < 4) & (abs(x-a+z-b) < 1.7)] = (66, 59, 57)


def serie(px, u, v):
    px[:] = (46, 49, 49)
    tinta = (231, 218, 186)
    marca(px, u-.195, (v-.67)*.55, .24, tinta)
    texto(px, u-.625, (v-.70)*.55, 'OT-F2', .425, tinta)
    texto(px, u-.65, (v-.48)*.55, '024-16', .22, tinta)
    barras = np.random.default_rng(109).integers(0, 2, 105)
    px[(u > .11) & (u < .89) & (v > .1) & (v < .33) & (barras[(u*104).astype(int)] > 0)] = tinta


def pintar_hoja(nombre, ancho, alto):
    rng = np.random.default_rng(12)
    u, v = np.meshgrid(np.linspace(0, 1, ancho), np.linspace(0, 1, alto))
    px = np.empty((alto, ancho, 3), np.float32)
    if nombre == 'frente':
        frente(px, u, v)
    elif nombre.startswith('vidrio'):
        vidrio(px, u, v, 93 if nombre == 'vidrio0' else 51)
    elif nombre in ('izquierda', 'derecha'):
        lateral(px, u, v, -1 if nombre == 'izquierda' else 1)
    elif nombre == 'etiqueta':
        serie(px, u, v)
    elif nombre in TINTAS:
        px[:] = TINTAS[nombre]
        px *= (.83 + .23*v + .12*np.sin(10*u))[..., None]
    else:
        # Acero cepillado, con el reflejo de la encimera en bandas anchas.
        px[:] = (155, 153, 144) if nombre == 'trasera' else (166, 167, 165)
        px += (24*np.sin(9*u+5*v)+10*np.sin(26*u+13*v)+rng.normal(0, 4, (alto, 1)))[..., None]
        px *= np.clip(.60+3*np.minimum(u, 1-u), .60, 1)[..., None]
        if nombre == 'plataforma':
            # En la ficha sólo hay luces direccionales sin sombras. Pintar el
            # apoyo de las planchas y el rincón donde dobla la chapa en C.
            x, y = (u-.5)*F.ANCHO, v*.271-.236
            r = np.hypot(abs(x)-F.PUESTOS[1], y-F.Y_PUESTO)
            px *= (1-.65*np.exp(-np.maximum(0, r-.080)/.013))[..., None]
            px *= (1-.5*np.exp((v-1)*7))[..., None]
        elif nombre == 'cafe_acero':
            x, y = (u-.5)*F.ANCHO, (v-.5)*F.FONDO
            borde = np.maximum(abs(x)-.153, abs(y-.085)-.133)
            px *= (1-.58*np.exp(-abs(borde)/.005))[..., None]
            px *= (1-.55*np.exp(-np.hypot(x, y-.085)/.027))[..., None]
    if nombre not in TINTAS:
        px += rng.normal(0, 1, (alto, ancho, 1))
    return np.clip(px/255, 0, 1)


def coordenadas(nombre, p, normal):
    x, y, z = p
    if nombre == 'frente':
        return .5+x/.324, .5+((y+.19)*.020+(z-.366)*.108)/(.084*math.hypot(.020, .108))
    if nombre.startswith('vidrio'):
        return .5+math.atan2(x-F.PUESTOS[int(nombre[-1])], F.Y_PUESTO-y)/math.tau, (z-F.PLANCHA)/.125
    if nombre in ('izquierda', 'derecha'):
        return .5+y/F.FONDO, z/F.ALTO
    if nombre == 'trasera':
        return .5-x/.313, .5+(z-.224)/.345
    if nombre == 'etiqueta':
        return .5+(-x+.057)/.123, .5+(z-.121)/.068
    if nombre == 'plataforma':
        return .5+x/F.ANCHO, (y+.236)/.271
    if nombre == 'cafe_acero':
        return .5+x/F.ANCHO, .5+y/F.FONDO
    return .5+.35*normal.x, .5+.35*normal.z


def pintar(obj):
    imagen = np.zeros((LADO, LADO, 3), np.float32)
    for nombre, (x, y, ancho, alto) in HOJAS.items():
        px = pintar_hoja(nombre, ancho-2*MARGEN, alto-2*MARGEN)
        imagen[y:y+alto, x:x+ancho] = np.pad(px, ((MARGEN, MARGEN), (MARGEN, MARGEN), (0, 0)), mode='edge')
    me = obj.data
    uv = me.uv_layers.new(name='textura')
    for cara in me.polygons:
        nombre = me.materials[cara.material_index].name
        if nombre == 'cafe_esmalte':
            nombre = 'izquierda' if cara.center.x < 0 else 'derecha'
            if cara.center.x * cara.normal.x < -.15:
                nombre = 'hueso'
        if nombre == 'cafe_acero':
            if cara.normal.z > .7 and cara.center.z < .10:
                nombre = 'plataforma'
            elif abs(cara.normal.z) < .7:
                nombre = 'trasera'
        x, y, ancho, alto = HOJAS[nombre]
        coords = [coordenadas(nombre, me.vertices[i].co, me.corner_normals[lazo].vector)
                  for i, lazo in zip(cara.vertices, cara.loop_indices)]
        # En el dorso de la jarra, elegir el extremo del atlas que comparte
        # la cara completa. El primer vértice puede caer sobre la costura.
        if nombre.startswith('vidrio'):
            us = [u for u, v in coords]
            if max(us) - min(us) > .5:
                lado = 1 if sum(u-.5 for u in us if .001 < u < .999) > 0 else 0
                coords = [(lado if u < .001 or u > .999 else u, v) for u, v in coords]
        for lazo, (u, v) in zip(cara.loop_indices, coords):
            uv.data[lazo].uv = ((x+MARGEN+.5+min(1, max(0, u))*(ancho-2*MARGEN-1))/LADO,
                                (y+MARGEN+.5+min(1, max(0, v))*(alto-2*MARGEN-1))/LADO)
    return np.where(imagen <= .04045, imagen/12.92, ((imagen+.055)/1.055)**2.4)
