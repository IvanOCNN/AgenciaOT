import type { Ancla } from './anclas'
import type { CharacterAction } from './CharacterModel'

/**
 * Dónde está cada integrante y qué hace. La lista es `puestosCuarto`, en
 * `estudio.ts`.
 */
export interface Puesto {
  /** Identifica al lugar, no a la persona: quién lo ocupa se sortea. */
  id: string
  /** A qué mueble se pega. */
  ancla: Ancla
  /**
   * Hacia qué mueble se da vuelta. Se calcula el ángulo solo, que es más
   * confiable que escribir radianes a ojo.
   */
  mirarA?: string
  /** Si no hay `mirarA`, el ángulo directo en radianes. */
  rotacionY?: number
  /** Que mire hacia donde mira el ancla: para los Empties del estudio, que traen su giro. */
  girarConElAncla?: boolean
  /** Qué animación usa. */
  accion: CharacterAction
  /** Para la ficha del equipo, abajo. */
  haciendo: string
}
