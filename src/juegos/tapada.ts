import { Raycaster } from 'three'
import type { Material, Mesh, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'

/** Lo que se cruza el rayo y no tapa: el vidrio y los conos de luz. */
const NO_TAPA = new Set(['vidrio', 'cono'])
const _rayo = new Raycaster()

/**
 * Si entre la cámara y una caja de juego hay algo del estudio, como en la
 * inspección. Lo que se juega está horneado adentro de la caja: por eso el margen.
 */
export function tapada(e: Pick<ThreeEvent<PointerEvent | MouseEvent>, 'ray' | 'distance'>, espacio: Object3D | undefined) {
  if (!espacio) return false
  _rayo.ray.copy(e.ray)
  _rayo.far = e.distance
  for (const hit of _rayo.intersectObject(espacio, true)) {
    const m = hit.object as Mesh
    if (!m.visible || NO_TAPA.has((m.material as Material).name)) continue
    return hit.distance < e.distance - 0.05
  }
  return false
}

// Suelta: el compilador de React no deja escribirle a lo que sale de un hook.
export function ponerCursor(lienzo: HTMLElement, cursor: string) {
  lienzo.style.cursor = cursor
}
