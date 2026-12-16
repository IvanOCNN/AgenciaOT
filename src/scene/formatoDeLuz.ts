import { HalfFloatType, RGBAFormat, RGBFormat, UnsignedInt101111Type, type WebGLRenderer } from 'three'

/** `?bufer=medio`: los búferes de antes, en media flotante, para comparar. */
const MEDIO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bufer') === 'medio'

/**
 * El formato de un búfer de luz lineal: R11G11B10 flotante, 4 bytes por téxel
 * en vez de los 8 de media flotante. Nadie lee el alfa. Dibujar en él pide
 * `EXT_color_buffer_float`; sin la extensión, media flotante como antes.
 */
export function formatoDeLuz(gl: WebGLRenderer) {
  return !MEDIO && gl.extensions.has('EXT_color_buffer_float')
    ? { format: RGBFormat, type: UnsignedInt101111Type }
    : { format: RGBAFormat, type: HalfFloatType }
}
