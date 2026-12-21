/**
 * Al bajar, el estudio se deshace en cuadraditos: los mismos con que se arma
 * en la carga, al revés. Se lo come desde abajo, por donde sube el hero.
 *
 * Es un lienzo de **un píxel por cuadradito** que el CSS estira sin suavizar:
 * unos 5.000 píxeles por cuadro, sin tocar la escena ni su shader.
 */

/** Avance al que ya no queda nada del estudio: ahí la escena deja de dibujar (`data-fin-acto`). */
export const CIERRE = 0.7

/** Alto de la franja deshecha a medias, en pantallas. */
const FRANJA = 0.75

/** Cuadraditos que entran en el alto de la pantalla. */
const FILAS = 56

/**
 * Qué parte de los cuadraditos ya es negra, de 0 a 1.
 *
 * `altura` va de 0 (el piso de la pantalla) a 1 (el techo); `avance`, de 0 a 1,
 * es cuánto subió el hero. Lo lleno va siempre por delante del borde del hero:
 * si no, se vería su línea recta.
 */
export function deshecho(altura: number, avance: number) {
  if (avance <= 0) return 0
  if (avance >= CIERRE) return 1
  const lleno = avance / CIERRE
  const franja = FRANJA * Math.min(1, avance / 0.2)
  const t = Math.min(1, Math.max(0, (lleno + franja - altura) / franja))
  return t * t * (3 - 2 * t)
}

/** Un número fijo por cuadradito, de 0 a 1: cada uno se va siempre en el mismo momento. */
export function azar(x: number, y: number, semilla = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(semilla + 1, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

// ABGR, como los lee un Uint32Array sobre ImageData.
const NEGRO = 0xff000000
const VERDE = 0xffa0e500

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

    for (let y = 0; y < filas; y++) {
      const parte = deshecho((filas - y - 0.5) / filas, avance)
      for (let x = 0; x < columnas; x++) {
        const i = y * columnas + x
        // Con movimiento reducido no hay cuadraditos: se funde a negro parejo.
        if (quieto.matches) {
          pixeles[i] = (Math.round((avance / CIERRE) * 255) << 24) >>> 0
          continue
        }
        const turno = azar(x, y)
        // Uno de cada tres se prende en verde justo antes de irse.
        const porIrse = parte > 0 && parte + 0.07 > turno && azar(x, y, 1) < 0.33
        pixeles[i] = parte > turno || parte === 1 ? NEGRO : porIrse ? VERDE : 0
      }
    }
    ctx.putImageData(imagen, 0, 0)
  }
  const pedir = () => {
    if (!pedido) pedido = requestAnimationFrame(pintar)
  }

  const medir = () => {
    alto = cabecera.offsetHeight || 1
    const lado = Math.max(1, Math.round(alto / FILAS))
    columnas = Math.ceil(cabecera.offsetWidth / lado)
    filas = Math.ceil(alto / lado)
    if (!columnas) return
    lienzo.width = columnas
    lienzo.height = filas
    lienzo.style.width = `${columnas * lado}px`
    lienzo.style.height = `${filas * lado}px`
    imagen = ctx.createImageData(columnas, filas)
    pixeles = new Uint32Array(imagen.data.buffer)
    // Cambiar el tamaño borra el lienzo: se repinta en el acto, sin cuadro vacío.
    dibujado = -1
    pintar()
  }

  const cinta = new ResizeObserver(medir)
  cinta.observe(cabecera)
  window.addEventListener('scroll', pedir, { passive: true })

  return () => {
    window.removeEventListener('scroll', pedir)
    cinta.disconnect()
    cancelAnimationFrame(pedido)
  }
}
