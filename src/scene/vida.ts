/**
 * La vida del estudio: lo poco que se mueve solo. Autos en el puente, ventanas
 * de la ciudad que se apagan, la tele del living y pantallas a ritmo de
 * persona. Ver `specs/vida.md`.
 *
 *   ?vida=no   todo como antes del 2026-12-14, sin tope de tiempo incluido
 */
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

export const VIDA = q?.get('vida') !== 'no'

/**
 * El paso de tiempo más largo que se acepta, en segundos. Al volver a la
 * pestaña o tras un tirón, three entrega de una todo lo que pasó: sin tope la
 * lluvia, los autos y las pantallas saltan.
 */
export const TOPE = 0.1

/** Un paso de tiempo, topeado si hay vida. */
export const topear = (dt: number) => (VIDA ? Math.min(Math.max(dt, 0), TOPE) : dt)

/**
 * Un reloj que recibe el tiempo total de three y avanza a lo sumo `TOPE` por
 * vez: lo que quede afuera, se pierde.
 */
export function relojTopado() {
  let ultimo: number | null = null
  let t = 0
  return {
    get t() {
      return t
    },
    llegar(total: number) {
      if (!VIDA) t = total
      else t += ultimo === null ? 0 : topear(total - ultimo)
      ultimo = total
    },
  }
}
