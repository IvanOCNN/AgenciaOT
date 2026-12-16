import { useCallback, useSyncExternalStore } from 'react'

/** Si se cumple una media query, y se entera cuando cambia. */
export function useMedia(consulta: string) {
  const suscribir = useCallback(
    (aviso: () => void) => {
      const m = window.matchMedia(consulta)
      m.addEventListener('change', aviso)
      return () => m.removeEventListener('change', aviso)
    },
    [consulta],
  )
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(consulta).matches,
    () => false,
  )
}
