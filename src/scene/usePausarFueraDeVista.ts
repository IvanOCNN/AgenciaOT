import { useEffect, useState, type RefObject } from 'react'

/**
 * Dice si el elemento está a la vista.
 *
 * La escena 3D vive solo en la portada: en cuanto la persona baja a leer, no
 * hay ninguna razón para seguir gastando GPU dibujándola. Con esto el `<Canvas>`
 * pasa a `frameloop="never"` y deja de renderizar hasta que vuelva a aparecer.
 *
 * En el teléfono es la diferencia entre un sitio usable y uno que quema batería
 * mientras alguien lee el texto.
 *
 * @param margen cuánto antes de que asome empieza a renderizar. Un poco de
 *   margen evita que la primera imagen se vea recién cuando ya está en pantalla.
 */
export function usePausarFueraDeVista(ref: RefObject<HTMLElement | null>, margen = '200px') {
  const [aLaVista, setALaVista] = useState(true)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return

    const obs = new IntersectionObserver(([entrada]) => setALaVista(entrada.isIntersecting), {
      rootMargin: margen,
    })

    obs.observe(el)
    return () => obs.disconnect()
  }, [ref, margen])

  return aLaVista
}
