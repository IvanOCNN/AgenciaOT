import type { Ancla } from './anclas'
import type { CharacterAction } from './CharacterModel'
import { lugaresCuarto } from './estudio'
import { camarasAntes, LUGARES_ANTES } from './encuadres'

/** Una vista del estudio: el menú la muestra y la cámara va hasta ahí. */
export interface Lugar {
  id: string
  /** Lo que se lee en el menú. */
  nombre: string
  /** Una línea sobre qué se ve acá. */
  detalle: string
  /** Sección del sitio que se abre en este lugar, si abre alguna. */
  seccion?: string
  /** Qué mira la cámara. */
  ancla: Ancla
  /** Cuánto se aleja, en metros. */
  distancia: number
  /** Cuánto se levanta respecto del punto que mira. */
  altura: number
  /** Desde qué lado lo mira, en radianes. */
  giro: number
  /** FOV vertical en apaisado, en grados. Sin esto, el 75 de siempre. Ver `specs/camaras.md`. */
  fov?: number
  /** Conservar el ancho de este formato al angostar la ventana. */
  aspectoMinimo?: number
  /**
   * Lo que cambia con la pantalla parada: otro punto, otra distancia. Ahí `fov`
   * son los grados que entran **de costado**; el vertical lo abre `FovAdaptable`.
   */
  parado?: Partial<Pick<Lugar, 'ancla' | 'distancia' | 'altura' | 'giro' | 'fov' | 'miraHorneada'>>
  /**
   * Cámara fija de survival horror: se llega y se sale **cortando**, sin viaje,
   * y quieta, sin paralaje ni balanceo. Ver `specs/camaras.md`.
   */
  fija?: boolean
  /**
   * Dónde cae `ancla`, medido de antemano.
   *
   * El ancla sólo se resuelve con el estudio ya en la escena, y el contorno de
   * la entrada llega mucho antes: sin esto el plano en líneas se dibujaría con
   * la cámara en su posición de fábrica. Con el valor horneado la escena abre
   * encuadrada desde el primer cuadro.
   *
   * Lo imprime `armar-cuarto.py` en `informe.txt`; si cambia el ancla o el
   * modelo, hay que volver a medirlo.
   */
  miraHorneada?: [number, number, number]
  /** El clip de quien se ve acá, que vuelve a empezar al elegir el lugar: en la cocina, el café. */
  reinicia?: CharacterAction
  /** Fuera del menú: se llega desde otro lugar, y a ese se vuelve. Ver `specs/inspeccion.md`. */
  volverA?: string
}

/** Las del estudio, salvo con `?camaras=antes`: las de antes del 2026-12-17. */
export const lugares: Lugar[] = camarasAntes ? LUGARES_ANTES : lugaresCuarto

export const lugarInicial = lugares[0]
