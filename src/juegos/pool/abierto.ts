/**
 * Lo poco del pool que vive fuera de la carga perezosa: si se está jugando,
 * y dónde se tocó la mesa para ofrecer "Jugar al pool". La escena lo lee para
 * pausarse. Ver `specs/pool.md`.
 */

export const pool = {
  /** El juego está abierto: la escena 3D no dibuja. */
  jugando: false,
  /** Dónde se tocó la mesa, en píxeles de la ventana: ahí aparece el botón. */
  oferta: null as { x: number; y: number } | null,
}

type Oyente = () => void
const oyentes = new Set<Oyente>()

export function suscribir(oyente: Oyente) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

function avisar() {
  for (const o of oyentes) o()
}

export function ofrecer(x: number, y: number) {
  pool.oferta = { x, y }
  avisar()
}

export function retirarOferta() {
  if (!pool.oferta) return
  pool.oferta = null
  avisar()
}

export function abrirPool() {
  pool.oferta = null
  pool.jugando = true
  avisar()
}

export function cerrarPool() {
  if (!pool.jugando) return
  pool.jugando = false
  avisar()
}

export const leerJugando = () => pool.jugando
export const leerOferta = () => pool.oferta

/** Baja el juego antes de que lo pidan: con el primer hover o el primer toque. */
/** Un reintento: un corte de red o un chunk viejo tras un deploy no deja el juego roto hasta recargar. */
export const cargarJuego = () => import('./JuegoPool').catch(() => import('./JuegoPool'))

/** `?pool=no` apaga la entrada. */
const valor = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('pool')
export const POOL_ACTIVO = valor !== 'no'

/**
 * La mesa en el estudio, en metros de three: el medio de la base, y su caja.
 * `armar-cuarto.py` la pone en `POOL` = (5,37, -2,86) de Blender, sin giro, y
 * three la ve en (x, z, -y). `mesa_pool.py` la hace de 2,36 × 1,38 y 0,86 de alto.
 */
export const MESA_EN_EL_ESTUDIO = {
  lugar: [5.37, 0, 2.86] as [number, number, number],
  caja: [2.36, 0.86, 1.38] as [number, number, number],
}
