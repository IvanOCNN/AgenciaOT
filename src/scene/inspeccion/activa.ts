/** Prendida desde el estante (2026-12-20); `?inspeccion=no` la apaga. */
const valor = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('inspeccion')
export const PEDIDA = valor !== 'no'

/** Escritorio: puntero fino y 1024 px o más. Fuera de ahí, sólo lo de `enCelular`. */
export const CONSULTA_ESCRITORIO = '(pointer: fine) and (min-width: 1024px)'

/** El teléfono parado: la ficha es una hoja desde abajo y no un panel al costado. */
export const CONSULTA_PARADO = '(width < 900px) and (orientation: portrait)'

/** Sin vuelo: el objeto aparece en su lugar frente a la cámara. */
export const CONSULTA_QUIETO = '(prefers-reduced-motion: reduce)'

/** El ancho de la ficha, en píxeles CSS: el objeto se centra en lo que queda. */
export const ANCHO_FICHA = 400
