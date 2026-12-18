import { ALTO, ANCHO, RADIO } from './fisica'
import type { Bola } from './fisica'

/**
 * La línea de la guía: adónde va la blanca, qué toca primero y hacia dónde
 * salen las dos después del choque. Es la geometría del choque sin efecto: la
 * bola tocada sale por la línea de centros y la blanca, a 90° de ella.
 */
export interface Guia {
  /** Donde queda el centro de la blanca al tocar: la "bola fantasma", o el rebote en la banda. */
  contacto: { x: number; y: number }
  /** La bola que toca, o null si lo primero es una banda. */
  bola: number | null
  /** Hacia dónde sale la bola tocada (unitario). */
  salidaBola: { x: number; y: number } | null
  /** Hacia dónde sigue la blanca: a 90° si toca bola, reflejada si toca banda. Null si se queda (choque de frente). */
  salidaBlanca: { x: number; y: number } | null
}

export function trazarGuia(bolas: Bola[], angulo: number): Guia | null {
  const blanca = bolas.find((b) => b.id === 0)
  if (!blanca || !blanca.enMesa) return null
  const dx = Math.cos(angulo)
  const dy = Math.sin(angulo)

  // La primera bola: el rayo contra un círculo de radio 2R alrededor de cada una.
  let mejorT = Infinity
  let tocada: Bola | null = null
  for (const b of bolas) {
    if (b.id === 0 || !b.enMesa) continue
    const ox = blanca.x - b.x
    const oy = blanca.y - b.y
    const p = ox * dx + oy * dy
    const c = ox * ox + oy * oy - 4 * RADIO * RADIO
    const disc = p * p - c
    if (disc < 0) continue
    const t = -p - Math.sqrt(disc)
    if (t > -1e-6 && t < mejorT) {
      mejorT = Math.max(0, t)
      tocada = b
    }
  }

  // La banda: el rectángulo por donde puede andar el centro, sin contar las bocas.
  let bandaT = Infinity
  let nx = 0
  let ny = 0
  const paredes: [number, number, number][] = [
    [dx < 0 ? (RADIO - blanca.x) / dx : Infinity, 1, 0],
    [dx > 0 ? (ANCHO - RADIO - blanca.x) / dx : Infinity, -1, 0],
    [dy < 0 ? (RADIO - blanca.y) / dy : Infinity, 0, 1],
    [dy > 0 ? (ALTO - RADIO - blanca.y) / dy : Infinity, 0, -1],
  ]
  for (const [t, px, py] of paredes) {
    if (t >= 0 && t < bandaT) [bandaT, nx, ny] = [t, px, py]
  }

  if (tocada && mejorT <= bandaT) {
    const cx = blanca.x + dx * mejorT
    const cy = blanca.y + dy * mejorT
    const sx = (tocada.x - cx) / (2 * RADIO)
    const sy = (tocada.y - cy) / (2 * RADIO)
    // Lo que no se lleva la bola tocada: la componente de la dirección perpendicular a la línea de centros.
    const proyeccion = dx * sx + dy * sy
    const bx = dx - proyeccion * sx
    const by = dy - proyeccion * sy
    const largo = Math.hypot(bx, by)
    return {
      contacto: { x: cx, y: cy },
      bola: tocada.id,
      salidaBola: { x: sx, y: sy },
      salidaBlanca: largo > 0.02 ? { x: bx / largo, y: by / largo } : null,
    }
  }

  const t = Math.max(0, bandaT)
  const vn = dx * nx + dy * ny
  return {
    contacto: { x: blanca.x + dx * t, y: blanca.y + dy * t },
    bola: null,
    salidaBola: null,
    salidaBlanca: { x: dx - 2 * vn * nx, y: dy - 2 * vn * ny },
  }
}
