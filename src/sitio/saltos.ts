/** Donde la escena monta su menú (`MenuLugares`), con un portal: el centro de `Barra`. */
export const ID_MENU = 'menu-del-sitio'

/* ── Si no hay escena ─────────────────────────────────────────────────────
   Sin WebGL o con la escena caída no hay menú de lugares: la barra pone uno
   de respaldo. Lo avisa `PortadaPlana`, que es lo que se ve en los dos casos. */
let sinEscena = false
const escuchasSinEscena = new Set<() => void>()

export function publicarSinEscena() {
  if (sinEscena) return
  sinEscena = true
  escuchasSinEscena.forEach((f) => f())
}

export const haySinEscena = () => sinEscena

export function escucharSinEscena(f: () => void) {
  escuchasSinEscena.add(f)
  return () => {
    escuchasSinEscena.delete(f)
  }
}

/** Desde la landing, el menú lleva a lo elegido: el contenido de una sección, o el estudio para un rincón. */
export function saltarA(destino: 'contenido' | 'estudio') {
  if (destino === 'estudio') window.scrollTo({ top: 0, behavior: 'smooth' })
  else document.getElementById('secciones')?.scrollIntoView({ behavior: 'smooth' })
}
