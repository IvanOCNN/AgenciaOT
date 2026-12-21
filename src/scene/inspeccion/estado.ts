import type { Scene } from 'three'
import { llegada } from '../llegada'
import { cosaEnUso } from '../cosasDeClip'
import { ANCHO_FICHA } from './activa'
import { objetoPorId } from '../../data/objetos'

/**
 * Lo que comparten la escena, la pasada final y la ficha. Fuera de React: el
 * progreso se escribe sesenta veces por segundo.
 */
export const inspeccion = {
  /** El objeto abierto, o null. */
  abierto: null as string | null,
  /** El origen se conserva hasta que acaba el vuelo de regreso. */
  termoEnMano: false,
  /** El objeto bajo el cursor, o null. */
  senalado: null as string | null,
  /** De 0 (en su lugar) a 1 (frente a la cámara), por el resorte. */
  progreso: 0,
  /** Cuánto baja a negro el resto del cuadro: lo lee `Post`. */
  oscuro: 0,
  /** La escena del objeto suelto, con sus luces. `Post` la dibuja encima. */
  escena: null as Scene | null,
  /** El lienzo del estudio, para medir cuánto le tapa la ficha. */
  lienzo: null as HTMLElement | null,
  /** Se dibuja la escena suelta: hay algo volando o abierto. */
  dibujar: false,
  /** Los modelos que ya se pidieron: se bajan al primer hover, no en la carga. */
  pedidos: new Set<string>(),
  /** Cuánto lo giró la persona, en radianes: el objeto lo sigue con su resorte. */
  giro: { y: 0, x: 0 },
  /** Lo que la ficha le tapa al lienzo, en píxeles CSS: a la derecha y abajo. Lo mide `Ficha`. */
  tapado: { ancho: ANCHO_FICHA, alto: 0 },
  /** Cuándo se cerró por última vez, en ms de `performance.now()`. */
  cerradoEn: -Infinity,
}

/** Tope del giro hacia arriba y abajo: más allá se ve la base, que no tiene nada. */
export const TOPE_INCLINACION = 0.7

type Oyente = () => void
const oyentes = new Set<Oyente>()

/** Para `useSyncExternalStore`: avisa cuando cambia `abierto` o `senalado`. */
export function suscribir(oyente: Oyente) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

function avisar() {
  for (const o of oyentes) o()
}

export function abrir(id: string) {
  if (inspeccion.abierto !== null || inspeccion.progreso > 0) return
  if (id === 'termo-equipo') inspeccion.termoEnMano = llegada.lugar === 'servicios' && cosaEnUso('termo')
  inspeccion.abierto = id
  inspeccion.senalado = null
  avisar()
}

export function cerrar() {
  if (inspeccion.abierto === null) return
  inspeccion.abierto = null
  inspeccion.cerradoEn = performance.now()
  inspeccion.giro.x = inspeccion.giro.y = 0
  avisar()
}

/** Cuántos modelos quedan en la placa a la vez: los pósters se tocan desde cualquier lugar. */
export const TOPE_PEDIDOS = 4

/** Que el modelo empiece a bajar. El último pedido va al final: los de adelante son los que se sueltan primero. */
export function pedir(id: string) {
  if (inspeccion.pedidos.has(id)) {
    // Mismo conjunto, otro orden: no hace falta avisar.
    inspeccion.pedidos.delete(id)
    inspeccion.pedidos.add(id)
    return
  }
  inspeccion.pedidos = new Set(inspeccion.pedidos).add(id)
  avisar()
}

/**
 * Suelta los modelos que no se quedan: su textura sale de la placa. Al cambiar
 * de lugar, para que el estante y la cafetera no sumen memoria juntos.
 */
export function soltarSalvo(quedan: (id: string) => boolean) {
  const siguen = new Set([...inspeccion.pedidos].filter((id) => quedan(id) || id === inspeccion.abierto))
  if (siguen.size === inspeccion.pedidos.size) return
  inspeccion.pedidos = siguen
  avisar()
}

export function girar(dy: number, dx: number) {
  inspeccion.giro.y += dy
  const x = inspeccion.giro.x + dx
  const id = objetoPorId(inspeccion.abierto)?.id
  inspeccion.giro.x = id?.startsWith('poster-') || id === 'mate-equipo' || id === 'termo-equipo'
    ? x
    : Math.max(-TOPE_INCLINACION, Math.min(TOPE_INCLINACION, x))
}

/** Todo a cero: al desmontar, o cuando deja de ser escritorio. */
export function reiniciar() {
  Object.assign(inspeccion, { abierto: null, termoEnMano: false, senalado: null, progreso: 0, oscuro: 0, dibujar: false })
  inspeccion.giro.x = inspeccion.giro.y = 0
  avisar()
}

export function senalar(id: string | null) {
  if (inspeccion.senalado === id) return
  inspeccion.senalado = id
  avisar()
}

/** Algo abierto, volando o recién cerrado: lo que se toca debajo no responde. */
export const inspeccionando = () => inspeccion.abierto !== null || inspeccion.progreso > 0 || performance.now() - inspeccion.cerradoEn < 300

export const leerAbierto = () => inspeccion.abierto
export const leerSenalado = () => inspeccion.senalado
export const leerPedidos = () => inspeccion.pedidos
