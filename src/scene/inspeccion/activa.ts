/** `?inspeccion`: apagada por omisión hasta que Fabri la vea. */
const valor = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('inspeccion')
export const PEDIDA = valor !== null && valor !== 'no'

/** Sólo escritorio: puntero fino y 1024 px o más. */
export const CONSULTA_ESCRITORIO = '(pointer: fine) and (min-width: 1024px)'

/** Sin vuelo: el objeto aparece en su lugar frente a la cámara. */
export const CONSULTA_QUIETO = '(prefers-reduced-motion: reduce)'

/** El ancho de la ficha, en píxeles CSS: el objeto se centra en lo que queda. */
export const ANCHO_FICHA = 400
