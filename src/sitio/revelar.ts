/**
 * Hace aparecer los `[data-revela]` cuando entran en pantalla, una sola vez.
 *
 * Va con observador y no atado al scroll: ahora la página tiene una sola barra
 * y los bloques entran cuando les toca, sin depender de cuánto se scrolleó.
 * Las secciones que están ocultas no intersecan, así que se revelan recién
 * cuando se las elige.
 */
export function revelar(raiz: HTMLElement) {
  const piezas = raiz.querySelectorAll<HTMLElement>('[data-revela]')

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    piezas.forEach((p) => p.classList.add('visible'))
    return () => {}
  }

  const obs = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        e.target.classList.add('visible')
        obs.unobserve(e.target)
      }
    },
    { rootMargin: '0px 0px -12% 0px' },
  )
  piezas.forEach((p) => obs.observe(p))
  return () => obs.disconnect()
}
