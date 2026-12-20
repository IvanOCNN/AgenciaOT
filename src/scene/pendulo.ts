import { Box3, Group, Vector3 } from 'three'
import type { Object3D } from 'three'
import { relojTopado, VIDA } from './vida'

/**
 * El péndulo del regulador gótico. Lo arma `reloj.py` aparte y `hornear-cuarto.py`
 * lo deja suelto, con su luz en los vértices: acá se cuelga de su punto más alto y
 * va y viene. Ver `specs/escena.md`.
 */
export const NOMBRE_PENDULO = 'suelto_pendulo'
const NOMBRE_PIVOTE = 'pivote_pendulo'

/** Medio vaivén, en radianes: unos 4°, lo de un regulador que anda. */
export const AMPLITUD = 0.07
/** Una ida y vuelta, en segundos: la de un péndulo de 40 cm, 2π √(L / g). */
export const PERIODO = 2 * Math.PI * Math.sqrt(0.4 / 9.81)

export const anguloPendulo = (t: number) => AMPLITUD * Math.sin((2 * Math.PI * t) / PERIODO)

const reloj = relojTopado()

/** Lo lleva al ángulo de este cuadro; con `?vida=no` queda quieto. */
export function moverPendulo(pivote: Group | null, total: number) {
  reloj.llegar(total)
  if (pivote && VIDA) pivote.rotation.z = anguloPendulo(reloj.t)
}

/**
 * Mete el péndulo en un grupo con el origen en la punta de arriba de su varilla,
 * que es de donde cuelga. Devuelve el grupo, que se gira en z (el eje que sale de
 * la pared del frente), o `null` si el modelo no lo trae. Se puede llamar dos
 * veces: en desarrollo, StrictMode lo hace.
 */
export function colgarPendulo(modelo: Object3D): Group | null {
  const pendulo = modelo.getObjectByName(NOMBRE_PENDULO)
  const padre = pendulo?.parent
  if (!pendulo || !padre) return null
  if (padre.name === NOMBRE_PIVOTE) return padre as Group
  modelo.updateMatrixWorld(true)
  const caja = new Box3().setFromObject(pendulo)
  const punta = padre.worldToLocal(new Vector3((caja.min.x + caja.max.x) / 2, caja.max.y, (caja.min.z + caja.max.z) / 2))
  const pivote = new Group()
  pivote.name = NOMBRE_PIVOTE
  pivote.position.copy(punta)
  padre.add(pivote)
  pendulo.position.sub(punta)
  pivote.add(pendulo)
  return pivote
}
