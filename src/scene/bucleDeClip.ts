import { LoopOnce } from 'three'
import type { AnimationAction } from 'three'

/**
 * Un clip propio con `bucle` en sus extras va una vez entero y después repite
 * desde ese segundo: el café de Fabricio hace el café, camina y se sienta, y lo
 * que se repite es el sorbo sentado. Va sin vuelta propia y frena al final: su
 * último cuadro es el de `bucle`, así que saltar ahí no se ve. Lo escribe
 * `scripts/secuencias-mpfb.py`; ver specs/personajes.md.
 */
export function bucleDe(accion: AnimationAction): number | null {
  const bucle: unknown = accion.getClip().userData.bucle
  // Fuera del clip no es un bucle: se ignora y da la vuelta entera.
  return typeof bucle === 'number' && bucle >= 0 && bucle < accion.getClip().duration ? bucle : null
}

/** Antes de `play()`: que frene en el último cuadro en vez de volver a cero. */
export function repetirDesdeBucle(accion: AnimationAction) {
  if (bucleDe(accion) === null) return
  accion.setLoop(LoopOnce, 1)
  accion.clampWhenFinished = true
}

/** En cada cuadro: si frenó al final, sigue desde `bucle`. */
export function volverAlBucle(accion: AnimationAction) {
  const bucle = bucleDe(accion)
  if (bucle === null || !accion.paused || accion.time < accion.getClip().duration - 1e-3) return
  accion.time = bucle
  accion.paused = false
}

/** Dónde empieza un clip propio: en `arranca`, si lo trae, o en cero. */
export function arrancaDe(accion: AnimationAction): number {
  const arranca: unknown = accion.getClip().userData.arranca
  return typeof arranca === 'number' && arranca >= 0 && arranca < accion.getClip().duration ? arranca : 0
}

/** Vuelve a empezar: del principio, aunque ya esté repitiendo el tramo de `bucle`. */
export function reiniciar(accion: AnimationAction) {
  accion.time = arrancaDe(accion)
  accion.paused = false
  accion.enabled = true
}

/**
 * Pedir que los clips propios vuelvan a empezar: todos, cuando la gente entra
 * a la vista con el barrido, o los de una acción, al elegir el lugar donde se
 * ven. Montada invisible mientras el estudio baja, la gente ya iba por la mitad
 * cuando aparecía: Fabricio salía sentado y no haciendo el café.
 */
type PedidoDeReinicio = (cual: string | 'todos') => void
const escuchas = new Set<PedidoDeReinicio>()

export function pedirReinicio(cual: string | 'todos') {
  for (const f of escuchas) f(cual)
}

export function escucharReinicio(f: PedidoDeReinicio) {
  escuchas.add(f)
  return () => {
    escuchas.delete(f)
  }
}
