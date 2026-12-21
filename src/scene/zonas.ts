/**
 * Las zonas señalables del estudio: tocar el sillón lleva a Servicios, los
 * escritorios a Equipo, la PC gamer a Gamer, la mesa a Pool y la barra a
 * Cocina. Ver `specs/camaras.md`.
 */
import type { Intersection } from 'three'

export interface ZonaDeLugar {
  /** El `id` del lugar del menú al que lleva. */
  lugar: string
  /** El texto de la etiqueta, entre corchetes como `[Ir al estante]`. */
  texto: string
  /** El medio de la caja, en metros de three. */
  centro: [number, number, number]
  /** Ancho (x), alto (y) y fondo (z), en metros. */
  tam: [number, number, number]
}

/*
  Las cajas salen de `armar-cuarto.py` pasado a three, (x, z, −y), y se
  ajustaron mirándolas con `?zonas=ver`. Envuelven el mueble con lo que tiene
  encima: la lámpara del pool, la silla y la torre de la gamer.
*/
export const zonasDeLugar: ZonaDeLugar[] = [
  { lugar: 'servicios', texto: '[Ir a Servicios]', centro: [6.95, 0.45, -2.5], tam: [1.9, 0.9, 2.8] },
  { lugar: 'equipo', texto: '[Ir a Equipo]', centro: [-1.25, 0.6, -1.3], tam: [2.8, 1.2, 2.4] },
  { lugar: 'gamer', texto: '[Ir a Gamer]', centro: [0, 0.75, 4.45], tam: [1.6, 1.5, 1.2] },
  { lugar: 'pool', texto: '[Ir a Pool]', centro: [5.37, 1.2, 2.86], tam: [2.6, 2.4, 1.6] },
  { lugar: 'cocina', texto: '[Ir a Cocina]', centro: [-5.8, 0.55, -3.1], tam: [4.2, 1.1, 3.6] },
]

/**
 * Lo que ya tiene su propia acción —la mesa que ofrece jugar, el monitor de
 * RUTA 12, lo que se mira de cerca, la señal del estante— lleva esta marca en
 * `userData`, y la zona le cede el cursor y el toque.
 */
export const CON_ACCION = 'conAccion'

function tieneAccionPropia(objeto: Intersection['object']) {
  for (let actual: typeof objeto | null = objeto; actual; actual = actual.parent) {
    if (actual.userData[CON_ACCION] === true) return true
  }
  return false
}

/**
 * Si el rayo cruza algo con acción propia delante de la caja o adentro: entonces
 * la zona no hace nada. Lo de atrás (un póster en la pared del fondo) no cuenta:
 * dejaría el toque sin dueño.
 */
export function cede(cruces: Intersection[], zona: ZonaDeLugar, distancia: number) {
  return cruces.some(
    (c) =>
      tieneAccionPropia(c.object) &&
      (c.distance <= distancia || zona.centro.every((m, i) => Math.abs(c.point.getComponent(i) - m) <= zona.tam[i] / 2)),
  )
}

/** Las zonas que se tocan desde un lugar: todas menos la suya, y ninguna fuera del menú (el estante). */
export function zonasDesde(lugar: { id: string; volverA?: string }) {
  return lugar.volverA ? [] : zonasDeLugar.filter((z) => z.lugar !== lugar.id)
}

/** Más que esto de arrastre entre apretar y soltar es mover la página, no tocar. */
export const ARRASTRE_PX = 8

/** La zona bajo el cursor, para la etiqueta; fuera de React, como `inspeccion`. */
export const zonaSenalada = { actual: null as ZonaDeLugar | null }
type Oyente = () => void
const oyentes = new Set<Oyente>()
export function suscribirZona(o: Oyente) {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
export function senalarZona(z: ZonaDeLugar | null) {
  if (zonaSenalada.actual === z) return
  zonaSenalada.actual = z
  for (const o of oyentes) o()
}
export const leerZona = () => zonaSenalada.actual
