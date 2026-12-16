/**
 * Publica el alto del panel en `--alto`, y nada más.
 *
 * Con eso el CSS puede clavarlo con `top: calc(100dvh - var(--alto))`: un
 * bloque más alto que la ventana scrollea normal hasta que su pie toca el pie
 * de la pantalla y ahí se queda. Es el mismo `position: sticky` que usa la
 * cabaña, así que lo mueve el compositor y va fluido.
 *
 * La medición corre cuando cambia el tamaño, no en cada cuadro de scroll: la
 * versión anterior escribía un `transform` por cuadro y encima forzaba un
 * recálculo de layout para medir, que es de donde salía el tirón.
 */
export function altoDelPanel(panel: HTMLElement) {
  const medir = () => panel.style.setProperty('--alto', `${panel.offsetHeight}px`)
  medir()
  const cinta = new ResizeObserver(medir)
  cinta.observe(panel)
  return () => cinta.disconnect()
}
