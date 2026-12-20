"""
Caminar, para las secuencias de `secuencias-mpfb.py`. Sólo cuentas: no toca Blender.

La cadera sigue un camino a paso parejo y cada pie cae donde ella va a estar
medio paso después, a su lado. Con eso alcanza para arrancar, doblar, frenar y
dar un paso atrás: una pisada no es más que la cadera de un rato más tarde.

Los giros, en radianes, son los del cuerpo sobre z contando desde su reposo:
en 0 mira a -y y su izquierda es +x, como en el marco de un puesto.
"""
import bisect
import math

from mathutils import Vector


def suave(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * x * (x * (6 * x - 15) + 10)


def adelante(giro):
    return Vector((math.sin(giro), -math.cos(giro)))


def izquierda(giro):
    return Vector((math.cos(giro), math.sin(giro)))


def vuelta_corta(a):
    """El ángulo entre -π y π."""
    return (a + math.pi) % (2 * math.pi) - math.pi


class Camino:
    """Una quebrada con las esquinas redondeadas (`radios`, uno por punto), recorrida por su largo."""

    def __init__(self, puntos, radios=None, paso=0.01, frena=0.0, antes=0.45):
        pts = [Vector(p) for p in puntos]
        radios = radios or [0.0] * len(pts)
        tramos, previo = [], pts[0]
        for i in range(1, len(pts) - 1):
            u, v = (pts[i - 1] - pts[i]).normalized(), (pts[i + 1] - pts[i]).normalized()
            ang = u.angle(v)
            r = radios[i]
            if r <= 0 or ang > math.pi - 1e-3:
                tramos.append(('recta', previo, pts[i]))
                previo = pts[i]
                continue
            d = r / math.tan(ang / 2)
            a, b = pts[i] + u * d, pts[i] + v * d
            centro = pts[i] + (u + v).normalized() * (r / math.sin(ang / 2))
            tramos += [('recta', previo, a), ('arco', centro, a, b)]
            previo = b
        tramos.append(('recta', previo, pts[-1]))
        self.pts = [pts[0]]
        for t in tramos:
            if t[0] == 'recta':
                n = max(1, round((t[2] - t[1]).length / paso))
                self.pts += [t[1].lerp(t[2], k / n) for k in range(1, n + 1)]
            else:
                c, a, b = t[1:]
                a0 = math.atan2(a.y - c.y, a.x - c.x)
                da = vuelta_corta(math.atan2(b.y - c.y, b.x - c.x) - a0)
                r = (a - c).length
                n = max(2, round(abs(da) * r / paso))
                self.pts += [c + Vector((math.cos(a0 + da * k / n), math.sin(a0 + da * k / n))) * r for k in range(1, n + 1)]
        self.s = [0.0]
        for a, b in zip(self.pts[:-1], self.pts[1:]):
            self.s.append(self.s[-1] + (b - a).length)
        self.largo = self.s[-1]
        # El rumbo en cada punto, sin saltos de vuelta entera.
        self.rumbos = []
        for i in range(len(self.pts)):
            d = self.pts[min(i + 1, len(self.pts) - 1)] - self.pts[max(i - 1, 0)]
            g = math.atan2(d.y, d.x) + math.pi / 2
            if self.rumbos:
                g = self.rumbos[-1] + vuelta_corta(g - self.rumbos[-1])
            self.rumbos.append(g)
        # En las curvas va más despacio: hasta `frena` menos en un radio de 50 cm, y frena y retoma `antes`
        # metros antes y después. Parejo, doblaba 90° en un paso y medio y los pies apoyados quedaban
        # 25 a 44° cruzados contra el rumbo.
        n = len(self.pts)
        curva = [min(1.0, 0.5 * abs(self.rumbos[min(i + 1, n - 1)] - self.rumbos[max(i - 1, 0)])
                     / max(self.s[min(i + 1, n - 1)] - self.s[max(i - 1, 0)], 1e-6)) for i in range(n)]
        lejos = max(1, round(antes / paso))
        cerca = [max(curva[j] * (1.0 - suave(abs(j - i) / lejos)) for j in range(max(0, i - lejos), min(n, i + lejos + 1))) for i in range(n)]
        lento = [1.0 / (1.0 - frena * c) for c in cerca]
        self.tiempo = [0.0]
        for i in range(1, n):
            self.tiempo.append(self.tiempo[-1] + (self.s[i] - self.s[i - 1]) * (lento[i] + lento[i - 1]) / 2)
        self.tiempo = [x / self.tiempo[-1] for x in self.tiempo] if self.tiempo[-1] > 0 else self.tiempo

    def a_los(self, u):
        """Los metros recorridos cuando va por la fracción `u` del tiempo de andar."""
        u = min(max(u, 0.0), 1.0)
        i = min(max(bisect.bisect_right(self.tiempo, u), 1), len(self.tiempo) - 1)
        a, b = self.tiempo[i - 1], self.tiempo[i]
        k = 0.0 if b - a < 1e-12 else (u - a) / (b - a)
        return self.s[i - 1] + (self.s[i] - self.s[i - 1]) * k

    def en(self, s):
        """Dónde está y hacia dónde va (el giro del cuerpo que lo camina de frente), a `s` metros del arranque."""
        s = min(max(s, 0.0), self.largo)
        i = min(bisect.bisect_right(self.s, s), len(self.s) - 1)
        a, b = self.s[i - 1], self.s[i]
        k = 0.0 if b - a < 1e-9 else (s - a) / (b - a)
        return self.pts[i - 1].lerp(self.pts[i], k), self.rumbos[i - 1] + (self.rumbos[i] - self.rumbos[i - 1]) * k


def avance(t, dura, arranca=0.7):
    """Qué fracción del camino lleva a los `t` segundos: acelera `arranca`, sigue parejo y frena igual."""
    t = min(max(t, 0.0), dura)
    v = 1.0 / (dura - arranca)

    def rampa(x):
        return x ** 3 - x ** 4 / 2

    if t < arranca:
        return v * arranca * rampa(t / arranca)
    if t > dura - arranca:
        return 1.0 - v * arranca * rampa((dura - t) / arranca)
    return v * (arranca * 0.5 + (t - arranca))


class Paseo:
    """
    Una caminata por `camino` desde `t0`, en `dura` segundos. El cuerpo va de
    frente, salvo al arrancar (viene mirando a `giro0`) y al llegar (termina
    en `giro1`, que se toma por la vuelta más corta). Esos giros se hacen
    andando, en `gira` segundos; con `pivote0` o `pivote1`, casi en el lugar y
    en ese tiempo: un giro grande hecho andando es caminar de costado, y las
    piernas se cruzan.
    """

    def __init__(self, camino, t0, dura, giro0, giro1, gira=0.9, arranca=0.7, pivote0=0.0, pivote1=0.0):
        self.camino, self.t0, self.dura, self.t1 = camino, t0, dura, t0 + dura
        self.gira, self.arranca, self.pivote0, self.pivote1 = gira, arranca, pivote0, pivote1
        # Camina entre los dos pivotes; el giro le pisa apenas el principio y el final.
        self.sale, self.anda_s = 0.7 * pivote0, dura - 0.7 * (pivote0 + pivote1)
        # Los rumbos del camino, llevados a la vuelta en que viene el cuerpo.
        self.corrido = giro0 + vuelta_corta(camino.rumbos[0] - giro0) - camino.rumbos[0]
        self.d0 = giro0 - (camino.rumbos[0] + self.corrido)
        fin = camino.rumbos[-1] + self.corrido
        self.giro1 = fin + vuelta_corta(giro1 - fin)
        self.d1 = self.giro1 - fin

    def en(self, T):
        """La cadera en planta y el giro del cuerpo."""
        t = min(max(T - self.t0, 0.0), self.dura)
        p, g = self.camino.en(self.camino.a_los(avance(t - self.sale, self.anda_s, self.arranca)))
        g0, g1 = self.pivote0 or self.gira, self.pivote1 or self.gira
        g += self.corrido + self.d0 * (1 - suave(t / g0)) + self.d1 * suave((t - (self.dura - g1)) / g1)
        return p, g

    def anda(self, T):
        """Cuánto camina, de 0 (parado) a 1 (a paso parejo)."""
        t = T - self.t0 - self.sale
        return suave(t / self.arranca) * suave((self.anda_s - t) / self.arranca) if 0 < t < self.anda_s else 0.0


class Pisadas:
    """
    Dónde pisa cada pie. `cadera(T)` da la cadera en planta y el giro;
    `caidas`, a qué hora cae cada pie: [(t, lado)]. Cada pisada es la de la
    cadera de medio paso después: `huella(lado, planta, giro, T)` dice dónde
    apoya ese pie con la cadera ahí. Cada huella guarda además el largo del
    paso que la trajo.
    """

    def __init__(self, cadera, parado, caidas, paso, huella, vuelo=0.8):
        self.paso, self.vuelo = paso, vuelo * paso
        self.horas = {lado: [-math.inf] for lado in parado}
        self.huellas = {lado: [(Vector(p), g, 0.0)] for lado, (p, g) in parado.items()}
        self.caidas = sorted(caidas)
        for t, lado in self.caidas:
            p, g = cadera(t + paso / 2)
            donde, giro = huella(lado, p, g, t + paso / 2)
            self.horas[lado].append(t)
            self.huellas[lado].append((Vector(donde), giro, (Vector(donde) - self.huellas[lado][-1][0]).length))

    def pie(self, lado, T):
        """
        El pie a la hora `T`: de dónde viene y a dónde va (planta, giro y largo
        del paso), cuánto lleva del vuelo (None si está apoyado), cuánto hace que
        cayó y cuánto falta para que despegue (None si no vuelve a despegar).
        """
        horas, h = self.horas[lado], self.huellas[lado]
        i = bisect.bisect_right(horas, T) - 1
        cayo = T - horas[i]
        if i + 1 >= len(h):
            return dict(desde=h[i], hacia=None, vuelo=None, cayo=cayo, despega=None)
        despega = horas[i + 1] - self.vuelo - T
        vuelo = None if despega > 0 else min(-despega / self.vuelo, 1.0)
        return dict(desde=h[i], hacia=h[i + 1], vuelo=vuelo, cayo=cayo, despega=max(despega, 0.0))

    def fase(self, T):
        """El último pie que cayó y cuánto lleva de su paso (0 a 1). Antes del primero, el otro: el que quedó atrás."""
        i = bisect.bisect_right([c[0] for c in self.caidas], T) - 1
        if i < 0:
            t, lado = self.caidas[0]
            return ('Right' if lado == 'Left' else 'Left'), min(max((T - (t - self.paso)) / self.paso, 0.0), 1.0)
        t, lado = self.caidas[i]
        return lado, min((T - t) / self.paso, 1.0)
