/**
 * Los párpados: el de arriba baja al mismo ritmo que sube el hero, que es el
 * de abajo, y los dos se encuentran en el medio de la pantalla.
 *
 * Cada uno lleva un borde curvo (`.curva`) que se abre y se vuelve a aplanar:
 * mientras cierran, lo que queda de la escena tiene forma de ojo.
 *
 * Publica en el acto `--inicio-acto`, dónde empieza el estudio (hoy, arriba de
 * todo: 0), que el CSS usa para correr el rango de las animaciones. Donde no
 * hay animaciones por scroll, escribe `--parpado` —cuánto bajó, en píxeles,
 * con tope en medio alto— y `--curva`, la escala del borde.
 */
export function parpado(cabecera: HTMLElement) {
  const acto = cabecera.parentElement ?? cabecera
  const conCss = CSS.supports('animation-timeline: scroll()')

  let inicio = acto.offsetTop
  let medio = cabecera.offsetHeight / 2
  let pedido = 0

  const pintar = () => {
    pedido = 0
    acto.style.setProperty('--inicio-acto', `${inicio}px`)
    if (conCss) return
    const bajo = Math.min(Math.max(window.scrollY - inicio, 0), medio)
    const avance = bajo / medio
    // Lo mismo que `@keyframes curva`: crece hasta un cuarto y después es 1 − avance.
    const curva = avance < 0.25 ? avance * 3 : 1 - avance
    acto.style.setProperty('--parpado', `${bajo}px`)
    acto.style.setProperty('--curva', `${curva}`)
    // Y lo de `@keyframes curva-filo`: el trazo se apaga en el último 15%.
    acto.style.setProperty('--filo', `${Math.min(1, (1 - avance) / 0.15)}`)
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
