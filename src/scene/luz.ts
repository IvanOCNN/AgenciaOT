/**
 * Las perillas de la luz del estudio. El look elegido (2026-12-14) viene por
 * omisión: conos, halo, la luz de cada puesto sobre la gente y la ciudad al 60%.
 * Ver `specs/escena.md`, "La luz se junta en charcos".
 *
 *   ?horneado=b   otro horneado, `cuarto-b.glb`, para comparar (no se versiona)
 *   ?ciudad=1     cuánto brilla la ciudad en el vidrio, de 0 a 1
 *   ?conos=no     sin los conos de luz bajo las lámparas
 *   ?bloom=no     sin el halo; `?bloom=solo` muestra sólo el halo
 *   ?gente=antes  la gente con la luz pareja de antes
 *
 * Para calibrar el halo sin recompilar: `&umbral=1.6&halo=0.8`.
 */
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

const numero = (nombre: string, porOmision: number, minimo: number, maximo: number) => {
  // Sin valor (`?umbral`) es como no ponerla: Number('') daría 0.
  const crudo = q?.get(nombre)
  const n = crudo ? Number(crudo) : NaN
  return Number.isFinite(n) ? Math.min(maximo, Math.max(minimo, n)) : porOmision
}

/** ?sinpost: sin la pasada final, y con ella sin halo. */
export const SIN_POST = q?.has('sinpost') ?? false

const pedido = q?.get('horneado') ?? ''

/** El sufijo del `.glb` del estudio: '' es `cuarto.glb`. Una sola letra, o nada. */
export const HORNEADO = /^[a-z]$/.test(pedido) ? pedido : ''

/** Multiplica la ciudad del vidrio. */
export const CIUDAD = numero('ciudad', 0.6, 0, 1)

/** Los conos de luz, punteados, bajo las lámparas. */
export const CONOS = q?.get('conos') !== 'no'

/** El halo: 'no', 'si' o 'solo' (sólo el halo, para ver qué lo dispara). */
export const BLOOM: 'no' | 'si' | 'solo' =
  q?.get('bloom') === 'solo' ? 'solo' : q?.get('bloom') === 'no' ? 'no' : 'si'

/** Desde qué valor del canal más alto algo brilla, en luz lineal antes del tono. */
export const UMBRAL = numero('umbral', 1.6, 0, 16)

/** Cuánto del halo se suma. */
export const HALO = numero('halo', 0.8, 0, 8)

/** La gente con una luz dominante por puesto, la de su lámpara. */
export const GENTE_NUEVA = q?.get('gente') !== 'antes'

/**
 * La luz PS1, sobre el horneado y en la pasada final (`luzPorZonas.ts`,
 * `Post.tsx`). Viene con el look PS1. Ver `specs/imagen.md`, "La luz PS1".
 *
 *   ?bandas=5      escalones de la luz horneada; 0 la deja continua
 *   ?satluz=1.6    cuánto tiñen las lámparas: la saturación de la luz, no del color
 *   ?sombra=no     sin el azul en lo oscuro
 *   &exposicion= &contraste= &saturacion=   el grado de `Post`
 *   ?tramaps1=0.5  cuánto de la trama de 15 bits
 */
export const LUZ_PS1 = {
  bandas: Math.round(numero('bandas', 5, 0, 32)),
  saturacion: numero('satluz', 1.6, 0, 4),
  sombra: q?.get('sombra') !== 'no',
}

export const GRADO_PS1 = {
  exposicion: numero('exposicion', 1.3, 0, 8),
  contraste: numero('contraste', 1.15, 0.2, 3),
  saturacion: numero('saturacion', 1.3, 0, 3),
  /** Cuánto de la trama Bayer de los 15 bits; `?tramaps1=1` es la entera. */
  trama: numero('tramaps1', 0.5, 0, 1),
}
