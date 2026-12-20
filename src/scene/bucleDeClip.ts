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
  return typeof bucle === 'number' ? bucle : null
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
