/**
 * Lo poco de RUTA 12 que vive fuera de la carga perezosa: si se está jugando
 * y dónde se tocó el monitor para ofrecer jugar. La escena lo lee para
 * pausarse. Ver `specs/ruta.md`.
 */

export const ruta = {
  /** El juego está abierto: la escena 3D no dibuja. */
  jugando: false,
  /** Dónde se tocó el monitor, en píxeles de la ventana: ahí aparece el botón. */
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
  ruta.oferta = { x, y }
  avisar()
}

export function retirarOferta() {
  if (!ruta.oferta) return
  ruta.oferta = null
  avisar()
}

export function abrirRuta() {
  ruta.oferta = null
  ruta.jugando = true
  avisar()
}

export function cerrarRuta() {
  if (!ruta.jugando) return
  ruta.jugando = false
  avisar()
}

export const leerJugando = () => ruta.jugando
export const leerOferta = () => ruta.oferta

/** Baja el juego antes de que lo pidan, con un reintento por si un deploy dejó el chunk viejo. */
export const cargarJuego = () => import('./JuegoRuta').catch(() => import('./JuegoRuta'))

/** `?ruta=no` apaga la entrada. */
const valor = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('ruta')
export const RUTA_ACTIVA = valor !== 'no'

/**
 * El monitor de la PC gamer, en metros de three: el centro de la pantalla y
 * una caja algo más grande que ella, para el dedo. `armar-cuarto.py` pone el
 * setup en (GAMER_X - 0,268, -Y0 - PARED, GAMER_MESA) y `setup_gamer.py` la
 * pantalla en PANTALLA = (0,244, -0,2335, 0,323) de ahí: (-0,024, -4,9725,
 * 1,073) de Blender, que three ve en (x, z, -y).
 */
export const MONITOR_GAMER = {
  lugar: [-0.024, 1.073, 4.9725] as [number, number, number],
  caja: [0.62, 0.42, 0.16] as [number, number, number],
}
