/**
 * Las medidas de lo que la gente lleva en la mano, fuera de los componentes
 * porque también las usa el chequeo de traspasos de Blender
 * (`EN_LA_MANO`, en `scripts/chequear-traspaso.py`): `enLaMano.test.ts` avisa
 * si dejan de decir lo mismo.
 */
export type Mano = 'izquierda' | 'derecha'

/** El hueso de Mixamo de cada mano, sin el prefijo. */
export const HUESO_DE_MANO: Record<Mano, string> = { izquierda: 'LeftHand', derecha: 'RightHand' }

/**
 * La tableta: en qué pose se lleva, de qué mano cuelga, y su centro y sus
 * medidas en metros, en los ejes del hueso. Es una de 11 pulgadas: 247 × 178 × 7 mm.
 */
export const TABLETA: {
  pose: 'telefono'
  mano: Mano
  centro: [number, number, number]
  medidas: [number, number, number]
} = {
  pose: 'telefono',
  mano: 'izquierda',
  centro: [0, 0.04, 0.012],
  medidas: [0.178, 0.247, 0.007],
}
