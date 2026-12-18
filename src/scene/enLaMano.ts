/**
 * Lo que la gente lleva en la mano, fuera de los componentes porque también lo
 * usa el chequeo de traspasos de Blender (`EN_LA_MANO`, en
 * `scripts/chequear-traspaso.py`): `enLaMano.test.ts` avisa si dejan de decir
 * lo mismo, o si la caja ya no es la del `.glb`.
 */
export type Mano = 'izquierda' | 'derecha'

/** El hueso de Mixamo de cada mano, sin el prefijo. */
export const HUESO_DE_MANO: Record<Mano, string> = { izquierda: 'LeftHand', derecha: 'RightHand' }

/**
 * Algo que se lleva en la mano: en qué pose, de qué mano cuelga, y el centro y
 * las medidas de su caja en metros, en los ejes del hueso. El `.glb` nace en
 * esos ejes y con el origen en `centro`; con `giro` (x, y, z, w), en sus
 * propios ejes, que van así girados en la mano. Pose, mano y números los
 * imprime `scripts/poses-mpfb.py` al hacer la pose (`[en la mano]`).
 */
export interface CosaDeMano<Pose extends string = string> {
  pose: Pose
  mano: Mano
  centro: [number, number, number]
  medidas: [number, number, number]
  giro?: [number, number, number, number]
  modelo: string
}

/** La taza que espera bajo el pico de la espresso. */
export const TAZA: CosaDeMano<'cafe'> = {
  pose: 'cafe',
  mano: 'izquierda',
  centro: [-0.0161, 0.138, 0.0966],
  medidas: [0.0706, 0.064, 0.07],
  modelo: '/models/objetos/taza.glb',
}

/** El mate del sillón, con su bombilla. */
export const MATE: CosaDeMano<'viendo'> = {
  pose: 'viendo',
  mano: 'izquierda',
  centro: [0.0226, 0.0672, 0.0651],
  medidas: [0.097, 0.096, 0.1314],
  modelo: '/models/objetos/mate.glb',
}

/** El mouse de la PC gamer: la mano lo corre sobre el pad, derecho aunque ella vaya inclinada. */
export const RATON: CosaDeMano<'jugando'> = {
  pose: 'jugando',
  mano: 'derecha',
  centro: [-0.0256, 0.148, 0.0375],
  medidas: [0.0677, 0.124, 0.038],
  giro: [0.838, -0.0774, 0.5364, 0.0641],
  modelo: '/models/objetos/raton.glb',
}

/** Todo lo que se cuelga de una mano: lo que baja `precarga.ts`. */
export const COSAS_DE_MANO: CosaDeMano[] = [TAZA, MATE, RATON]
