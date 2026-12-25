import { projects, type Project } from '../data/projects'

/**
 * Qué proyecto está abierto, leído de la dirección (`#proyecto-mobot`): así el
 * botón Atrás del navegador vuelve a la lista y cada uno se puede compartir.
 */
const PREFIJO = '#proyecto-'

export const enlaceDeProyecto = (id: string) => PREFIJO + id

export const proyectoDelHash = (hash: string): Project | undefined =>
  hash.startsWith(PREFIJO) ? projects.find((p) => p.id === hash.slice(PREFIJO.length)) : undefined

export function escucharHash(aviso: () => void) {
  window.addEventListener('hashchange', aviso)
  return () => window.removeEventListener('hashchange', aviso)
}

/** Vuelve a la lista: por el historial si se entró desde ella; si se llegó con el enlace, sacando el hash. */
export function cerrarProyecto(desdeLaLista: boolean) {
  if (!proyectoDelHash(window.location.hash)) return
  if (desdeLaLista) return window.history.back()
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  window.dispatchEvent(new Event('hashchange'))
}

/**
 * Qué imágenes van a todo el ancho: dos a la mitad y una entera, y de nuevo. Si
 * la última queda sola en su renglón, también va entera.
 */
export const vaEntera = (indice: number, total: number) =>
  indice % 3 === 2 || (indice % 3 === 0 && indice === total - 1)
