"""La tinta de Fabricio sobre las UV de la piel en reposo, al publicar."""
from pathlib import Path

import bpy
import numpy as np


def cobertura(nombre, u, v):
    """Coordenadas en mm desde el centro superior del dibujo, v hacia abajo."""
    ruta = Path(bpy.data.filepath).with_name(f'fabricio-tatuaje-{nombre}.png')
    imagen = bpy.data.images.load(str(ruta), check_existing=True)
    ancho, alto = imagen.size
    # Cuatro muestras por mm en los originales. Promediar antes de interpolar
    # evita que los trazos finos salten un téxel al cambiar de isla.
    rgba = np.empty(ancho * alto * 4, np.float32)
    imagen.pixels.foreach_get(rgba)
    alfa = rgba.reshape(alto, ancho, 4)[::-1, :, 3]
    alfa = alfa.reshape(alto // 4, 4, ancho // 4, 4).mean(axis=(1, 3))
    h, w = alfa.shape
    x, y = u + (w - 1) / 2, v - .5
    dentro = (x >= 0) & (x < w - 1) & (y >= 0) & (y < h - 1)
    i, j = x[dentro].astype(int), y[dentro].astype(int)
    dx, dy = x[dentro] - i, y[dentro] - j
    tinta = np.zeros_like(u)
    tinta[dentro] = ((1-dy) * ((1-dx)*alfa[j, i] + dx*alfa[j, i+1])
                     + dy * ((1-dx)*alfa[j+1, i] + dx*alfa[j+1, i+1]))
    return tinta


def aplicar(cuerpo, capa, pintar):
    # Cada téxel se ubica en el espacio del cuerpo, incluso en las dos
    # orillas de una misma costura. Los demás objetos quedan fuera.
    posiciones = np.zeros(capa.shape[:2] + (3,), np.float32)
    pintar(cuerpo, posiciones, lambda *xyz: np.column_stack(xyz))
    huesos = cuerpo.parent.data.bones

    def base(nombre):
        return np.array(huesos['mixamorig:' + nombre].head_local) * 1000

    def estampar(zona, **motivos):
        for nombre, tinta in motivos.items():
            if not np.any(tinta > .5):
                raise ValueError(f'El tatuaje de {nombre} quedó fuera de la piel de Fabricio')
        alfa = np.maximum.reduce(list(motivos.values()))
        capa[zona, :3] = (23, 31, 39)
        capa[zona, 3] = 245 * alfa

    # Cuello de perfil. A la derecha, la palabra baja desde la oreja.
    # A la izquierda, la punta de la daga se inclina hacia adelante.
    cuello = (np.abs(posiciones[:, :, 0]) < .09) & (posiciones[:, :, 2] > 1.50)
    x, y, z = (posiciones[cuello] * 1000 - base('Neck')).T
    palabra = cobertura('cuello', -y - 43 + .10*z, 80 - z)
    daga = cobertura('oreja', y + 16 - .17*z, 105 - z)
    estampar(cuello, palabra=palabra * (x < -25), daga=daga * (x > 25))

    # El eje apunta del codo a la muñeca. El índice y el meñique dan el
    # giro de la mano para que el motivo del pulgar continúe sobre el dorso.
    codo, mano = base('RightForeArm'), base('RightHand')
    largo = np.linalg.norm(mano - codo)
    eje = (mano - codo) / largo
    ancho = base('RightHandPinky1') - base('RightHandIndex1')
    dorso = np.cross(ancho, eje)
    dorso /= np.linalg.norm(dorso)
    lateral = np.cross(eje, dorso)
    brazo = posiciones[:, :, 0] < -.30
    puntos = posiciones[brazo] * 1000 - codo
    s = puntos @ eje
    # Del cilindro del antebrazo a la sección más plana de la mano.
    palma = np.clip((s - largo) / 85, 0, 1)
    fondo = (puntos @ dorso + 16 * palma) * (1 + 1.1 * palma)
    costado = puntos @ lateral + 6 * palma
    angulo = np.arctan2(costado, fondo)
    radio = np.interp(s, [70, 160, largo, largo + 75], [41, 33, 24, 41])

    def envolver(nombre, giro, inicio):
        a = angulo - np.deg2rad(giro)
        u = radio * np.arctan2(np.sin(a), np.cos(a))
        return cobertura(nombre, u, inicio - s)

    giro = np.interp(s, [100, 180, largo, largo + 75], [-88, -71, -44, -16])
    abeja = envolver('antebrazo', giro, largo + 85)
    espada = envolver('espada', 88, largo - 9)
    estampar(brazo, abeja=abeja, espada=espada)
