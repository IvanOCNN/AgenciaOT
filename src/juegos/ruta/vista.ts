/**
 * El tamaño del búfer de RUTA 12. Se dibuja chico y se estira por un entero de
 * píxeles del dispositivo, como la pantalla de la PC gamer. El cuadro va
 * apaisado siempre: parado, queda una franja arriba y abajo para los mandos.
 */

/** El alto del búfer al que se apunta: ~210 píxeles, el doble de fino que la pantalla del estudio. */
const ALTO_BUSCADO = 210
const MAS_ANGOSTO = 4 / 3
const MAS_ANCHO = 2.2

export interface Vista {
  /** Píxeles del dispositivo por píxel del búfer. */
  escala: number
  ancho: number
  alto: number
  anchoCss: number
  altoCss: number
}

export function calcularVista(anchoCss: number, altoCss: number, dpr: number): Vista {
  const aspecto = Math.min(MAS_ANCHO, Math.max(MAS_ANGOSTO, anchoCss / Math.max(1, altoCss)))
  const caja = anchoCss / altoCss > aspecto ? { w: altoCss * aspecto, h: altoCss } : { w: anchoCss, h: anchoCss / aspecto }
  const escala = Math.max(1, Math.round((caja.h * dpr) / ALTO_BUSCADO))
  const ancho = Math.max(64, Math.floor((caja.w * dpr) / escala))
  const alto = Math.max(48, Math.floor((caja.h * dpr) / escala))
  return { escala, ancho, alto, anchoCss: (ancho * escala) / dpr, altoCss: (alto * escala) / dpr }
}
