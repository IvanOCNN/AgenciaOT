/** Lo más que se espera a que un botón deje de estar `inert`: lo que dura un vuelo de vuelta. */
const ESPERA_MS = 2500

/**
 * Le da el foco a un elemento apenas se pueda. Las marcas quedan `inert`
 * mientras el objeto vuela o la cámara viaja, y un `focus()` ahí no hace nada:
 * el foco caía en el `body` y el próximo Tab arrancaba de arriba.
 */
export function enfocarCuandoSePueda(el: HTMLElement | null) {
  if (!el) return
  const hasta = performance.now() + ESPERA_MS
  const probar = () => {
    if (!el.isConnected || performance.now() > hasta) return
    if (el.closest('[inert]')) requestAnimationFrame(probar)
    else el.focus({ preventScroll: true })
  }
  probar()
}

/** Si el foco se perdió: quedó en el `body` porque se desmontó lo que lo tenía. */
export const focoPerdido = () => !document.activeElement || document.activeElement === document.body
