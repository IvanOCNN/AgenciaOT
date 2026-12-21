"""Cabello de los cuatro. Las medidas son mm desde el centro de los ojos."""
from math import cos, pi, radians, sin, sqrt
from random import Random

from mathutils import Vector
from mathutils.kdtree import KDTree
import numpy as np

from gente_mpfb import GENTE


# De perfil: altura, semiancho, frente y nuca (Y). Arriba el último
# anillo se redondea hasta la cota original de cada .blend.
# Flequillo: ángulos de raíz y punta, altura de punta, ancho y curva.
# En las fotos de frente, los negativos quedan a la izquierda de la imagen.
CORTES = {
    'fabricio': dict(
        perfil=[(-80, 51, 7, 175), (-36, 66, 0, 183), (0, 75, -14, 188),
                (28, 78, -22, 191), (56, 80, -30, 188), (76, 77, -29, 182)],
        frente=[(-7, -38, 29, 32, -13), (14, -21, 25, 39, -9),
                (26, -10, 43, 35, 10), (21, 42, 33, 29, 8),
                (34, 55, 19, 24, -5), (-30, -62, 12, 27, -4)],
        tono=22, onda=10, volumen=10, largo=0, giro=-1),
    'ivan': dict(
        perfil=[(-130, 46, 15, 161), (-94, 58, 0, 168), (-54, 68, 0, 172),
                (-22, 72, -8, 191), (8, 75, -22, 193), (39, 79, -30, 193),
                (61, 77, -26, 186)],
        frente=[(-9, -48, 11, 28, -9), (-21, -27, 24, 36, 13),
                (-18, 3, 24, 34, -11), (-8, 29, 16, 35, 9),
                (19, 41, 23, 34, -14), (33, 56, 7, 30, 11)],
        tono=33, onda=15, volumen=12, largo=1, giro=1),
    'joaquin': dict(
        perfil=[(-125, 57, 0, 172), (-84, 63, -2, 173), (-33, 69, -8, 187),
                (8, 75, -14, 200), (46, 79, -23, 197), (74, 75, -23, 185)],
        frente=[(-32, -53, 22, 30, -7), (-10, -33, 33, 36, -14),
                (9, -7, 35, 30, -13), (-6, 12, 38, 32, 14),
                (7, 38, 28, 31, 11), (33, 54, 15, 24, -9)],
        tono=19, onda=17, volumen=13, largo=1, giro=1),
    'nilo': dict(
        perfil=[(-70, 50, 7, 155), (-43, 67, 0, 165), (-14, 75, -7, 178),
                (15, 74, -15, 180), (41, 75, -20, 183), (70, 73, -20, 176)],
        frente=[(-10, -43, 42, 18, 5), (-4, -23, 37, 14, 2),
                (-8, -9, 39, 14, -6), (7, 11, 39, 21, 7),
                (7, 19, 32, 17, 5), (19, 44, 36, 21, 3)],
        tono=19, onda=5, volumen=6, largo=0, giro=-1),
}


def paleta(obj, mascara, pintar, tono):
    """Pintar una vez el ancho y el largo de varios mechones. Reservar sus
    muestras dentro de las islas de pelo originales, lejos de otras UV.
    La máscara de publicación multiplica el PNG en sRGB. Compensar la luz
    de las vetas horneadas para no arrastrar los surcos del peinado anterior.
    """
    region = np.zeros_like(mascara)
    pintar(obj, region, lambda *_: 1.)
    imagen = next(n.image for n in obj.active_material.node_tree.nodes if n.type == 'TEX_IMAGE')
    lado = len(mascara)
    pixeles = np.empty(lado * lado * 4, dtype=np.float32)
    imagen.pixels.foreach_get(pixeles)
    rgb = pixeles.reshape(lado, lado, 4)[::-1, :, :3] * 255
    gris = rgb @ np.array([.27, .63, .1], dtype=np.float32)
    # La raya clara de Iván está impresa en la textura de partida.
    disponible = (region > 0) & (gris < 63)
    ancho, alto = 20, 26
    suma = np.pad(disponible, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    areas = suma[alto:, ancho:] - suma[:-alto, ancho:] - suma[alto:, :-ancho] + suma[:-alto, :-ancho]
    filas, columnas = np.nonzero(areas == ancho * alto)
    muestras = []
    for y, x in zip(filas, columnas):
        zona = np.s_[y:y+alto, x:x+ancho]
        if not disponible[zona].all():
            continue
        disponible[zona] = False
        muestras.append((x, y))
        if len(muestras) == 9:
            break
    if len(muestras) < 4:
        raise ValueError(f'{obj.name}: faltan islas para los mechones')

    v, u = np.mgrid[:alto, :ancho]
    # Dos píxeles extra alrededor de cada paño para el filtrado.
    u = np.clip((u - 2) / (ancho - 5), 0, 1)
    v = np.clip((v - 2) / (alto - 5), 0, 1)
    for i, (x, y) in enumerate(muestras):
        zona = np.s_[y:y+alto, x:x+ancho]
        color = gris[zona]
        if i == 0:
            # Base continua, más oscura en la nuca y debajo del flequillo.
            luz = .68 + .3 * (1-v) + .09 * np.sin(17*u - 5*v)
        else:
            t = u + .09 * np.sin(v*6 + i)
            lomo = np.exp(-((t - .48) / .39)**2)
            reflejo = np.exp(-((v - .42 - .12 * np.cos(t*5 + i)) / .17)**2)
            luz = (.54 + lomo * (.54 + 1.04 * reflejo)) * (.92 + .13 * sin(i*2))
            luz += .14 * np.sin(t*31 + i) + .082 * np.cos(t*17 - 3*v)
            luz -= .09 * np.abs(2*v - 1)**3
        objetivo = tono * np.round(luz * 14) / 14
        mascara[zona] = np.clip(objetivo / np.maximum(1, color), .08, 2.5)

    def uv(i, s, t):
        x, y = muestras[i]
        return ((x + 2.5 + s * (ancho-5)) / lado, 1 - (y + 2.5 + t * (alto-5)) / lado)
    return uv, len(muestras)


class Corte:
    def __init__(self, quien, origen, cima, uv, cantidad):
        self.quien = quien
        self.estilo = CORTES[quien]
        self.origen = origen
        self.alto = (cima - origen.z) * 1000
        self.uv = uv
        self.cantidad = cantidad
        self.azar = Random(quien)
        self.verts = []
        self.caras = []
        self.coords = []
        self.borde = list(zip(*GENTE[quien]['pelo']['borde']))
        self.perfil = list(zip(*self.estilo['perfil']))

    def linea(self, a):
        ang = (a + 180) % 360 - 180
        h = 1000 * np.interp(ang, *self.borde)
        if self.quien == 'ivan':
            h += 13 * np.exp(-((abs(ang) - 91) / 12)**2)
        if self.quien == 'joaquin':
            h += 8 * np.exp(-((abs(ang) - 92) / 13)**2)
        if self.quien in ('ivan', 'joaquin') and abs(ang) > 105:
            h += 6 + 3*sin(.3*ang) - 15 * np.exp(-((abs(ang)-113)/12)**2)
        if self.quien == 'nilo':
            h -= 10 * np.exp(-((abs(ang)-119)/17)**2)
            h -= (5 + 3*sin(.32*ang)) * np.exp(-(ang/32)**2)
        return float(h)

    def superficie(self, ang, z):
        niveles, anchos, frentes, nucas = self.perfil
        t = max(0, (z - niveles[-1]) / (self.alto - niveles[-1]))
        escala = sqrt(max(0, 1 - t*t))
        ancho = np.interp(z, niveles, anchos)
        frente = np.interp(z, niveles, frentes)
        nuca = np.interp(z, niveles, nucas)
        a = radians(ang)
        # La zona más alta está corrida con la raya, sin salto en la copa.
        centro = 83 + 5*t
        fondo = centro - frente if cos(a) >= 0 else nuca - centro
        x = sin(a) * ancho
        y = -cos(a) * fondo
        onda = 1.9 * sin(4*a + z*.044) + 1.2 * cos(7*a - z*.051)
        # El cambio brusco de la patilla a la nuca deja el cuero a la
        # vista detrás de la oreja, sobre todo en el perfil izquierdo.
        azimut = abs((ang + 180) % 360 - 180)
        if self.quien in ('nilo', 'joaquin', 'ivan'):
            distancia = azimut - 117
            onda += 11 * np.exp(-(distancia/17)**2 - ((z+21)/42)**2)
        # Volumen en las zonas donde el cráneo del .blend llega más allá
        # de la elipse de perfil. Evitar el escalón de piel bajo la patilla.
        if self.quien == 'fabricio':
            onda += 14 * np.exp(-((azimut-137)/34)**2 - ((z-7)/57)**2)
        elif self.quien == 'joaquin':
            onda += 10 * np.exp(-((azimut-43)/20)**2 - ((z-32)/28)**2)
        elif self.quien == 'nilo':
            onda += 6 * np.exp(-((azimut-42)/19)**2 - ((z-51)/27)**2)
        k = escala * (1 + onda * .01)
        return Vector((x*k + self.estilo['giro']*7*t*t, centro + y*k, z))

    def punto(self, p, muestra, s, t):
        self.verts.append(self.origen + p * .001)
        self.coords.append(self.uv(muestra, s, t))
        return len(self.verts) - 1

    def unir(self, fila, otra):
        for i in range(len(fila)-1):
            self.caras.append((fila[i], fila[i+1], otra[i+1], otra[i]))

    def base(self):
        # Retorno interior hacia el cuero. Hay huecos en el cráneo original
        # porque se descartó la piel tapada durante el horneado.
        columnas = 48
        filas = []
        for j in range(columnas):
            a = j * 360 / columnas - 180
            bajo = self.linea(a)
            borde = self.superficie(a, bajo)
            interior = borde.lerp(Vector((0, 83, bajo+6)), .42)
            columna = [self.punto(interior, 0, .5, 1)]
            for i in range(11):
                t = i / 11
                z = bajo + (self.alto - bajo) * sin(t*pi/2)
                p = self.superficie(a, z)
                columna.append(self.punto(p, 0, .5 + .46*sin(radians(a)), 1-t))
            filas.append(columna)
        polo = self.punto(self.superficie(0, self.alto), 0, .5, 0)
        for j, col in enumerate(filas):
            sig = filas[(j+1) % columnas]
            self.unir(sig, col)
            self.caras.append((col[-1], sig[-1], polo))

    def mechon(self, a, b, inicio, fin, ancho, curva, volumen, vuelta=0):
        """Una cinta abombada cuya sección sigue la curva de crecimiento.
        Los cantos entran en la base. La punta tiene ancho y se dobla."""
        muestra = self.azar.randrange(1, self.cantidad)
        fases = 5 if ancho < 21 else 6
        anterior = None
        for j in range(fases+1):
            t = 1 - (1 - j/fases)**1.32
            ang = a + (b-a)*t + curva * sin(pi*t) + vuelta*sin(2*pi*t)
            z = inicio + (fin-inicio)*t
            p = self.superficie(ang, z)
            der = self.superficie(ang+1, z) - self.superficie(ang-1, z)
            arriba = self.superficie(ang, z+1) - self.superficie(ang, z-1)
            normal = der.cross(arriba).normalized()
            da = b-a + curva*pi*cos(pi*t) + vuelta*2*pi*cos(2*pi*t)
            rumbo = der*da + arriba*(fin-inicio)
            lado = normal.cross(rumbo).normalized()
            radio = ancho * (.54 + .55*sin(pi*t) - .4*t**3) * .5
            espesor = volumen * sin(pi*t)**.7 * (1 + .19*sin(2*pi*t+a))
            fila = []
            for k in range(5):
                u = (k-2)/2
                lomo = 1 - u*u
                alto = espesor * lomo - 2 * (1-lomo) - 2*(1-t)**5 - 4*t**6
                vert = p + lado*(u*radio) + normal*alto
                vert.z += (2.5*u*u + 1.8*u) * t**3
                fila.append(self.punto(vert, muestra, k/4, t))
            if anterior:
                self.unir(fila, anterior)
            anterior = fila

    def peinar(self):
        estilo = self.estilo
        onda, volumen = estilo['onda'], estilo['volumen']
        azar = self.azar.uniform
        for raiz, punta, fin, ancho, curva in estilo['frente']:
            self.mechon(raiz, punta, self.alto * azar(.65, .82), fin,
                        ancho, curva, volumen*1.24, azar(-4, 4))
        # Las sienes se peinan hacia atrás. Iván y Joaquín llevan dos capas
        # de rulos hasta la nuca, Fabricio y Nilo dejan la oreja descubierta.
        for signo in (-1, 1):
            for j in range(9):
                a = signo * (61 + j*14 + azar(-3, 3))
                fin = self.linea(a) - azar(1, 5)
                largo = estilo['largo']
                inicio = min(self.alto*.79, fin + azar(61, 83))
                self.mechon(a - signo*azar(8, 22), a, inicio, fin, azar(19, 30),
                            signo * onda * azar(-.55, .75), volumen * (.52 + largo*.4), azar(-4, 4))
                if largo and j > 2:
                    self.mechon(a-10*signo, a+6*signo, inicio+36, fin+azar(19, 41),
                                azar(28, 40), -signo*onda*.5, volumen, azar(-6, 5))
                # Una onda transversal une el corte de atrás con la coronilla.
                if j >= 2:
                    base = self.linea(a)
                    hasta = max(base+15, azar(-44, -20) if largo else azar(-16, 4))
                    self.mechon(a-signo*azar(16, 39), a, azar(55, 74), hasta,
                                azar(23, 35), -signo*azar(5, 12),
                                volumen * (.94 if largo else .56), azar(-5, 5))
        for j in range(18):
            a = j*20 + azar(-5, 5)
            fin = max(self.linea(a) + 14, self.alto*azar(.27, .5))
            inicio = self.alto * azar(.89, .986)
            self.mechon(a-estilo['giro']*azar(25, 53), a, inicio, fin, azar(31, 46),
                        onda*azar(-1, 1), volumen*azar(.7, 1.12), azar(-5, 5))

        # Mechas más finas, de largo irregular, sobre los grupos grandes.
        cantidad = {'ivan': 24, 'joaquin': 30, 'fabricio': 16, 'nilo': 22}[self.quien]
        for j in range(cantidad):
            a = j * 360 / cantidad + azar(-6, 6)
            frente = abs((a+180) % 360 - 180) < 60
            if not frente and not estilo['largo']:
                fin = max(self.linea(a) + 5, azar(15, 58))
            else:
                fin = self.linea(a) + azar(-3, 19)
            inicio = min(self.alto * .85, fin + azar(46, 69))
            signo = estilo['giro'] if frente else (1 if a < 180 else -1)
            self.mechon(a-signo*azar(8, 27), a, inicio, fin, azar(9, 17),
                        signo*azar(-9, 12), volumen*azar(.82, 1.4), azar(-4, 4))

        estado = self.azar.getstate()
        # Mechas cortas quebradas sobre la raya, más apretadas en Joaquín.
        # La dirección del último tramo sigue el peinado de cada retrato.
        rulos = Random(self.quien + '_ondas')
        for j in range({'ivan': 9, 'joaquin': 15, 'fabricio': 6, 'nilo': 7}[self.quien]):
            a = rulos.uniform(-73, 73)
            rizo = self.quien == 'joaquin'
            fin = max(self.linea(a)+6, rulos.uniform(31, 88))
            inicio = min(fin + rulos.uniform(38, 56), self.alto*.89)
            giro = estilo['giro'] * rulos.uniform(9, 31)
            alto = volumen * (1.36 if rizo else 1.13)
            self.mechon(a-giro, a, inicio, fin, rulos.uniform(13, 23),
                        onda*.55, alto, -onda*.32)
        self.azar.setstate(estado)
        # Rulos que se abren detrás de la oreja. La segunda curva de la
        # nuca de Iván se lee también de frente, por debajo del lóbulo.
        if estilo['largo']:
            for signo in (-1, 1):
                for j in range(5):
                    a = 119 + j*13
                    self.mechon(signo*(a+13), signo*a, azar(8, 30), azar(-76, -48),
                                azar(25, 33), signo*azar(-15, -9), azar(10, 14), 3)
        # La copa cruza la cabeza de lado a lado. Las guías pasan por arriba
        # de la raya para que no converjan todas las puntas en un remolino.
        for j in range(9):
            a = -70 + 18*j
            b = a + 137 + azar(-16, 16)
            self.copa(a, b, azar(24, 40), volumen*azar(.61, 1.0))

    def copa(self, a, b, ancho, volumen):
        anterior = None
        muestra = self.azar.randrange(1, self.cantidad)
        centro = self.superficie(0, self.alto)
        raiz = self.superficie(a, self.alto*.81)
        fin = self.superficie(b, self.alto*.71)
        for j in range(8):
            t = j/7
            p = raiz.lerp(fin, t)
            n = Vector(((p.x-centro.x)/79, (p.y-centro.y)/105, 0))
            k = sqrt(max(0, 1-n.length_squared))
            n.z = k
            p.z = self.perfil[0][-1] + k*(self.alto-self.perfil[0][-1])
            lado = n.cross(fin-raiz).normalized()
            p += lado * (8*sin(t*2*pi+a))
            fila = []
            for i in range(5):
                u = (i-2)*.5
                r = ancho*(.2+.32*sin(t*pi))
                alto = volumen*(1-u*u)*sin(pi*t) - 4*u*u - 5*abs(t*2-1)**4
                fila.append(self.punto(p+lado*r*u+n*alto, muestra, i/4, t))
            if anterior:
                self.unir(fila, anterior)
            anterior = fila

    def volcar(self, objeto, cima):
        # Repartir la corrección de altura sobre toda la parte alta, para
        # respetar la cota exacta sin achatar ni estirar una punta aislada.
        base = self.origen.z + .065
        tope = max(p.z for p in self.verts)
        for p in self.verts:
            if p.z > base:
                p.z = base + (p.z - base) * (cima - base) / (tope - base)
        m = objeto.data
        nombre_uv = m.uv_layers.active.name
        # De la nuca original conservar su mezcla de cuello y cabeza. Por
        # encima de las orejas el peinado se mueve con la cabeza completa.
        kd = KDTree(len(m.vertices))
        pesos = []
        for v in m.vertices:
            kd.insert(v.co, v.index)
            pesos.append([(g.group, g.weight) for g in v.groups])
        kd.balance()
        cabeza = objeto.vertex_groups['mixamorig:Head'].index
        nombres = [g.name for g in objeto.vertex_groups]
        m.clear_geometry()
        for nombre in nombres:
            objeto.vertex_groups.new(name=nombre)
        m.from_pydata(self.verts, [], self.caras, shade_flat=False)
        uv = m.uv_layers.new(name=nombre_uv)
        for l in m.loops:
            uv.data[l.index].uv = self.coords[l.vertex_index]
        for v in m.vertices:
            if v.co.z > cima:
                raise ValueError(f'{objeto.name}: mechón más alto que la coronilla')
            # Interpolar la nuca para que mechones vecinos no se separen
            # al inclinar la cabeza. La piel y la ropa no cambian de pesos.
            mezcla = min(1., max(0., (self.origen.z - v.co.z) / .055))
            mezcla *= min(1., max(0., (v.co.y - self.origen.y - .09) / .04))
            grupos = {cabeza: 1 - mezcla}
            if mezcla:
                vecinos = kd.find_n(v.co, 5)
                total = sum(1 / (.005 + d) for _, _, d in vecinos)
                for _, i, d in vecinos:
                    for grupo, peso in pesos[i]:
                        aporte = mezcla * peso / ((.005 + d) * total)
                        grupos[grupo] = grupos.get(grupo, 0) + aporte
            activos = sorted(grupos.items(), key=lambda par: -par[1])[:4]
            total = sum(peso for _, peso in activos)
            for grupo, peso in activos:
                if peso > 0:
                    objeto.vertex_groups[grupo].add([v.index], peso / total, 'REPLACE')
        m.update()


def aplicar(quien, pelo, fondo, altura, mascara, pintar):
    cima = max(v.co.z for v in pelo.data.vertices)
    uv, cantidad = paleta(pelo, mascara, pintar, CORTES[quien]['tono'])
    corte = Corte(quien, Vector((0, fondo, altura)), cima, uv, cantidad)
    corte.base()
    corte.peinar()
    corte.volcar(pelo, cima)
