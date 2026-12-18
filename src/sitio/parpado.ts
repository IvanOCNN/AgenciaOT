/**
 * El párpado de arriba: baja al mismo ritmo que sube el panel.
 *
 * El panel que sube desde abajo es el párpado de abajo. Con éste, la escena se
 * cierra desde los dos lados y los bordes se encuentran en el medio de la
 * pantalla, como un ojo. Antes se cerraba sólo desde abajo.
 *
 * El estudio no arranca arriba de la página: antes está el hero. Por eso
 * publica `--inicio-acto`, dónde empieza el estudio, que el CSS usa para correr
 * el rango de la animación. Donde no hay animaciones por scroll, escribe
 * `--parpado`: cuánto bajó, en píxeles, con tope en medio alto.
 */
export function parpado(cabecera: HTMLElement) {
  const acto = cabecera.parentElement ?? cabecera
  const conCss = CSS.supports('animation-timeline: scroll()')

  let inicio = acto.offsetTop
  let medio = cabecera.offsetHeight / 2
  let pedido = 0

  const pintar = () => {
    pedido = 0
    cabecera.style.setProperty('--inicio-acto', `${inicio}px`)
    if (!conCss) cabecera.style.setProperty('--parpado', `${Math.min(Math.max(window.scrollY - inicio, 0), medio)}px`)
  }
  const pedir = () => {
    if (!pedido) pedido = requestAnimationFrame(pintar)
  }

  // El hero cambia de alto con la ventana: se vuelve a medir cuando algo cambia de tamaño.
  const cinta = new ResizeObserver(() => {
    inicio = acto.offsetTop
    medio = cabecera.offsetHeight / 2
    pedir()
  })
  cinta.observe(cabecera)
  cinta.observe(document.body)
  if (!conCss) window.addEventListener('scroll', pedir, { passive: true })
  pintar()

  return () => {
    window.removeEventListener('scroll', pedir)
    cinta.disconnect()
    cancelAnimationFrame(pedido)
  }
}
