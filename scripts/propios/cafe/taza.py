"""
La taza: un pocillo ancho de loza sobre su plato, esmaltado por fuera, con el
labio blanco y un café con leche servido. Reemplaza a `taza.glb`.

El plato y la taza son dos tornos, de 32 y 24 lados: el plato es el círculo más
grande y el primero que se nota si queda poligonal. El asa es un caño ovalado
que nace y muere dentro de la pared, y mira a +X como en la de antes.
"""

import math

import cafe_comun as C

#: La caja de `taza.glb`: 19,85 cm de plato y 8,5 cm de alto.
RADIO = 0.09925
ALTO = 0.085
#: El fondo del plato, donde apoya la taza, y hasta dónde llega el café.
POZO = 0.0100
CAFE = 0.0715


def _corazon(ancho, puntos=20):
    """El dibujo de leche: un corazón con la punta hacia -Y, de frente a quien toma."""
    e = ancho / 32
    contorno = []
    for k in range(puntos):
        t = -2 * math.pi * k / puntos       # al revés, para que la cara mire hacia arriba
        contorno.append((16 * math.sin(t) ** 3 * e,
                         (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 2.5) * e))
    return contorno


def construir(nombre, esmalte='verde'):
    """La taza en la colección activa, apoyada en z 0 y centrada. `esmalte` es
    el color de afuera: cualquiera de `cafe_comun.COLORES`."""
    loza = C.mat('loza')
    # El plato no tiene fondo —apoya en la mesa— y termina, abierto, debajo del pie de la taza.
    plato = C.pesar(C.torno(f'{nombre}_plato', [
        (0.0560, 0.0),
        (RADIO, 0.0180),            # el canto, de 2 mm
        (0.0980, 0.0200),
        (0.0700, 0.0128),
        (0.0270, POZO),
    ], loza, lados=32, vivos=()))

    afuera, blanco, cafe, crema = 0, 1, 2, 3
    cuerpo = C.pesar(C.torno(f'{nombre}_cuerpo', [
        (0.0285, POZO - 0.0003, afuera),    # el pie, apenas hundido en el plato
        (0.0293, 0.0150),
        (0.0420, 0.0240),
        (0.0535, 0.0440),
        (0.0598, 0.0660),
        (0.0612, 0.0808, blanco),   # hasta acá llega el esmalte: el labio queda en loza
        (0.0597, ALTO),             # el labio, redondeado por los dos tramos que lo tocan
        (0.0582, 0.0832),
        (0.0566, CAFE, cafe),       # el café, más oscuro contra la pared
        (0.0500, CAFE, crema),
        (0.0, CAFE),
    ], [C.mat(esmalte), loza, C.mat('cafe'), C.mat('crema')], lados=24, vivos=(1, 8)))
    arte = C.T.malla(f'{nombre}_arte', [(x, y, CAFE + 0.0004) for x, y in _corazon(0.042)], [tuple(range(20))], C.mat('espuma'),
                     col=C.col(), liso=False)

    # El asa, en el plano XZ: una oreja que pasa por estos puntos.
    oreja = [(0.0580, 0.0752), (0.0715, 0.0778), (0.0845, 0.0735), (0.0912, 0.0625), (0.0885, 0.0500), (0.0760, 0.0395),
             (0.0450, 0.0330)]
    camino = [(p.x, 0.0, p.y) for p in C.curva(oreja, pasos=2)]
    asa = C.barrido(f'{nombre}_asa', camino, C.circulo(0.0038, 6, ancho=1.5), C.mat(esmalte),
                    escalas=[1.3, 1.12] + [1.0] * (len(camino) - 4) + [1.12, 1.3], tapas=False, arriba=(0, 1, 0), suave=True)
    return C.asentar([plato, cuerpo, arte, asa])
