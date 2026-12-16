/**
 * El párpado de arriba: baja al mismo ritmo que sube el panel.
 *
 * El panel que sube desde abajo es el párpado de abajo. Con éste, la cabaña se
 * cierra desde los dos lados y los bordes se encuentran en el medio de la
 * pantalla, como un ojo. Antes se cerraba sólo desde abajo.
 *
 * Escribe `--parpado`: cuánto bajó, en píxeles, con tope en medio alto. Lee
 * `scrollY` y no la posición del panel, así no fuerza un layout por cuadro.
 *
 * Donde hay animaciones por scroll, el CSS ya lo hace solo y en el compositor
 * —ver `.parpado` en `index.css`—, y esto no hace nada.
 */
export function parpado(cabecera: HTMLElement) {
  if (CSS.supports('animation-timeline: scroll()')) return

  let medio = cabecera.offsetHeight / 2
  let pedido = 0

  const pintar = () => {
    pedido = 0
    cabecera.style.setProperty('--parpado', `${Math.min(Math.max(window.scrollY, 0), medio)}px`)
  }
  const pedir = () => {
    if (!pedido) pedido = requestAnimationFrame(pintar)
  }

  const cinta = new ResizeObserver(() => {
    medio = cabecera.offsetHeight / 2
    pedir()
  })
  cinta.observe(cabecera)
  window.addEventListener('scroll', pedir, { passive: true })
  pintar()

  return () => {
    window.removeEventListener('scroll', pedir)
    cinta.disconnect()
    cancelAnimationFrame(pedido)
  }
}
