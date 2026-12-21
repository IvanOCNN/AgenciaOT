import { useSyncExternalStore } from 'react'

const ANCHO_MOVIL = '(width < 900px)'
const suscribirAncho = (cambio: () => void) => {
  const medida = window.matchMedia(ANCHO_MOVIL)
  medida.addEventListener('change', cambio)
  return () => medida.removeEventListener('change', cambio)
}
const leerAncho = () => window.matchMedia(ANCHO_MOVIL).matches

export function useMenuMovil() {
  return useSyncExternalStore(suscribirAncho, leerAncho)
}

/** El DOM de una sección se vuelve visible después de cambiarla. */
export function irAAnclaMovil(id: string) {
  requestAnimationFrame(() => {
    const destino = document.getElementById(id)
    if (!destino) return
    if (!destino.hasAttribute('tabindex')) destino.tabIndex = -1
    destino.focus({ preventScroll: true })
    destino.scrollIntoView({ block: 'start' })
  })
}
