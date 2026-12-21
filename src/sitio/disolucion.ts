/**
 * Al bajar, un frente negro va tapando el estudio desde abajo, por donde sube
 * el hero. El filo forma pequeños escalones y líneas tenues, como un barrido
 * de CRT. Depende sólo de cuánto se bajó, así vuelve por el mismo camino.
 *
 * El lienzo se dibuja a una columna por tramo de 48 px y una fila por cada
 * 2 px CSS. Se estira sin suavizar sobre la escena.
 */

/** Avance al que ya no queda nada del estudio: ahí la escena deja de dibujar (`data-fin-acto`). */
export const CIERRE = 0.7

const ANCHO_COLUMNA = 48
const ALTO_FILA = 2

/** Cuántas filas negras hay desde abajo en cada columna del frente. */
export function frente(columna: number, columnas: number, filas: number, avance: number) {
  if (avance <= 0) return 0
  if (avance >= CIERRE) return filas
  const t = avance / CIERRE
  const x = (columna + 0.5) / columnas
  // Una ondulación suave, partida en tramos. Se aplana en ambos extremos.
  // Incluso en su punto más bajo el negro va por delante del hero.
  const perfil = 0.5 + 0.3 * Math.sin(x * Math.PI * 4) + 0.2 * Math.cos(x * Math.PI * 6)
  const relieve = Math.min(6, filas * 0.025) * Math.min(1, t * 8, (1 - t) * 8)
  return Math.min(filas, Math.ceil(t * filas + relieve * perfil))
}

// ABGR, como los lee un Uint32Array sobre ImageData.
const NEGRO = 0xff000000
const VERDE = 0x00a0e500

/** Las líneas del filo, desde el negro hacia la parte visible del estudio. */
const LINEAS = [
  { rgb: VERDE, alfa: 82 },
  { rgb: 0, alfa: 72 },
  { rgb: VERDE, alfa: 36 },
  { rgb: 0, alfa: 0 },
  { rgb: VERDE, alfa: 14 },
]

/** Pinta el mismo cuadro para un mismo avance, sin temporizadores ni azar. */
export function dibujarBarrido(
  pixeles: Uint32Array, columnas: number, filas: number, avance: number, reducido: boolean,
) {
  const t = Math.min(1, Math.max(0, avance / CIERRE))
  if (t === 0 || t === 1) {
    pixeles.fill(t === 1 ? NEGRO : 0)
    return
  }

  if (reducido) {
    // Fundido parejo y una fila negra de solape con el hero, sin filo animado.
    pixeles.fill((Math.round(t * 255) << 24) >>> 0)
    const borde = Math.max(0, filas - Math.ceil(avance * filas) - 1)
    pixeles.fill(NEGRO, borde * columnas)
    return
  }

  const base = filas - Math.ceil(t * filas)
  pixeles.fill(0, 0, base * columnas)
  pixeles.fill(NEGRO, base * columnas)

  // El negro sube fila a fila. Las líneas se atenúan al aparecer y desaparecer.
  const presencia = Math.min(1, t * 10, (1 - t) * 10)
  const tintas = LINEAS.map(({ rgb, alfa }) => (Math.round(alfa * presencia) << 24) | rgb)
  for (let x = 0; x < columnas; x++) {
    const y = filas - frente(x, columnas, filas, avance)
    for (let fila = y; fila < base; fila++) pixeles[fila * columnas + x] = NEGRO
    for (let i = 0; i < tintas.length && i < y; i++)
      pixeles[(y - 1 - i) * columnas + x] = tintas[i]
  }
}

export function disolver(lienzo: HTMLCanvasElement, cabecera: HTMLElement) {
  const ctx = lienzo.getContext('2d')
  if (!ctx) return
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)')

  let alto = 1
  let columnas = 0
  let filas = 0
  let imagen: ImageData | null = null
  let pixeles = new Uint32Array(0)
  let dibujado = -1
  let pedido = 0

  const pintar = () => {
    pedido = 0
    const avance = Math.min(CIERRE, Math.max(0, window.scrollY / alto))
    if (avance === dibujado || !imagen) return
    dibujado = avance

    dibujarBarrido(pixeles, columnas, filas, avance, quieto.matches)
    ctx.putImageData(imagen, 0, 0)
  }
  const pedir = () => {
    if (!pedido) pedido = requestAnimationFrame(pintar)
  }

  const medir = () => {
    alto = cabecera.offsetHeight || 1
    columnas = Math.max(1, Math.ceil(cabecera.offsetWidth / ANCHO_COLUMNA))
    filas = Math.ceil(alto / ALTO_FILA)
    if (lienzo.width !== columnas || lienzo.height !== filas || !imagen) {
      lienzo.width = columnas
      lienzo.height = filas
      imagen = ctx.createImageData(columnas, filas)
      pixeles = new Uint32Array(imagen.data.buffer)
    }
    // Cambiar el tamaño borra el lienzo: se repinta en el acto, sin cuadro vacío.
    dibujado = -1
    cancelAnimationFrame(pedido)
    pintar()
  }

  const cambiarMovimiento = () => {
    dibujado = -1
    pedir()
  }

  const cinta = new ResizeObserver(medir)
  cinta.observe(cabecera)
  window.addEventListener('scroll', pedir, { passive: true })
  quieto.addEventListener('change', cambiarMovimiento)
  medir()

  return () => {
    window.removeEventListener('scroll', pedir)
    quieto.removeEventListener('change', cambiarMovimiento)
    cinta.disconnect()
    cancelAnimationFrame(pedido)
  }
}
