/**
 * A dónde vuelve el foco del teclado al cerrar un juego. Se guarda al tocar
 * "Jugar…", porque al montar el juego ese botón ya se fue y el foco está en
 * `<body>`. Si al cerrar el botón no está (el flotante, o el fijo que se
 * rehízo), va al ancla de la oferta, que siempre está montada.
 */

let guardado: HTMLElement | null = null

export function recordarFoco() {
  const a = document.activeElement
  guardado = a instanceof HTMLElement && a !== document.body ? a : null
}

/** `clase`, la de la oferta: su ancla lleva `data-oferta` con ese nombre. */
export function devolverFoco(clase: string) {
  // No se borra: StrictMode cierra y abre una vez en desarrollo, y el próximo "Jugar…" lo pisa.
  const destino = guardado?.isConnected ? guardado : document.querySelector<HTMLElement>(`[data-oferta="${clase}"]`)
  destino?.focus({ preventScroll: true })
}
