import type { Project } from '../../data/projects'

/**
 * La portada de cada proyecto, dibujada en un canvas 2D.
 *
 * Mientras no haya capturas reales, la portada es tipográfica: el nombre en
 * Taragüí, la pixel del sitio, la categoría y lo que hace. Cuando un proyecto tenga `image`, se
 * dibuja la captura y nada más. No importa three: lo usa también el respaldo
 * sin WebGL.
 */

export const ANCHO_PORTADA = 960
/** La proporción de las tarjetas del carrusel. */
export const PROPORCION = 1.509
export const ALTO_PORTADA = Math.round(ANCHO_PORTADA / PROPORCION)

const CREMA = '#f2f2f0'
const VERDE = '#00e5a0'
const PIXEL = 'Taragui, "JetBrains Mono", ui-monospace, monospace'
const CONSOLA = '#060a1c'
const BARRA = '#1d2c8f'
const MONO = '"JetBrains Mono", ui-monospace, monospace'

function cargarImagen(src: string) {
  return new Promise<HTMLImageElement>((ok, mal) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => ok(img)
    img.onerror = mal
    img.src = src
  })
}

/** Como `object-fit: cover`. */
function cubrir(g: CanvasRenderingContext2D, img: HTMLImageElement, y0: number) {
  const alto = ALTO_PORTADA - y0
  const escala = Math.max(ANCHO_PORTADA / img.width, alto / img.height)
  const w = img.width * escala
  const h = img.height * escala
  g.drawImage(img, (ANCHO_PORTADA - w) / 2, y0 + (alto - h) / 2, w, h)
}

function tipografica(g: CanvasRenderingContext2D, p: Project, i: number, y0: number) {
  const x = 56
  g.textBaseline = 'alphabetic'

  g.fillStyle = VERDE
  g.font = `400 24px ${PIXEL}`
  g.fillText(`▶ ${String(i + 1).padStart(2, '0')}`, x, y0 + 74)

  // El nombre se achica hasta entrar en un renglón, de a 8 px: así cada píxel
  // de la letra sigue cayendo entero.
  const nombre = p.name.toUpperCase()
  let cuerpo = 104
  g.font = `400 ${cuerpo}px ${PIXEL}`
  while (g.measureText(nombre).width > ANCHO_PORTADA - 2 * x && cuerpo > 40) {
    cuerpo -= 8
    g.font = `400 ${cuerpo}px ${PIXEL}`
  }
  g.fillStyle = CREMA
  g.fillText(nombre, x, y0 + 74 + 24 + cuerpo * 0.875)

  g.font = `400 24px ${PIXEL}`
  g.fillStyle = 'rgba(242,242,240,0.7)'
  g.letterSpacing = '3px'
  g.fillText(p.category.toUpperCase(), x, y0 + 74 + 24 + cuerpo * 0.875 + 58)
  g.letterSpacing = '0px'

  // Cuatro entran sin tocar el nombre; el resto se lee en la ventana.
  const visibles = p.features.slice(0, 4)
  g.font = `400 28px ${MONO}`
  const base = ALTO_PORTADA - 56 - (visibles.length - 1) * 48
  visibles.forEach((f, k) => {
    const y = base + k * 48
    g.fillStyle = VERDE
    g.fillRect(x, y - 16, 10, 10)
    g.fillStyle = 'rgba(242,242,240,0.82)'
    g.fillText(f.text, x + 30, y)
  })
}

/** Dibuja la portada de un proyecto. Espera a las fuentes para no salir en la de reserva. */
export async function dibujarPortada(p: Project, i: number): Promise<HTMLCanvasElement> {
  const lienzo = document.createElement('canvas')
  lienzo.width = ANCHO_PORTADA
  lienzo.height = ALTO_PORTADA
  const g = lienzo.getContext('2d')!

  g.fillStyle = CONSOLA
  g.fillRect(0, 0, ANCHO_PORTADA, ALTO_PORTADA)

  // La barra de título, con la dirección del proyecto.
  const barra = 46
  g.fillStyle = BARRA
  g.fillRect(0, 0, ANCHO_PORTADA, barra)
  g.fillStyle = '#5b6cf0'
  g.fillRect(0, barra, ANCHO_PORTADA, 2)
  g.fillStyle = 'rgba(242,242,240,0.7)'
  for (let k = 0; k < 3; k++) g.fillRect(20 + k * 20, barra / 2 - 5, 10, 10)
  g.font = `400 16px ${PIXEL}`
  g.fillStyle = 'rgba(242,242,240,0.85)'
  g.textAlign = 'center'
  g.fillText(p.browserUrl, ANCHO_PORTADA / 2, barra / 2 + 6)
  g.textAlign = 'left'

  if (p.image) {
    try {
      cubrir(g, await cargarImagen(p.image), barra + 1)
      return lienzo
    } catch {
      // Sin la captura, queda la tipográfica.
    }
  }
  tipografica(g, p, i, barra + 1)
  return lienzo
}

export async function dibujarPortadas(obras: Project[]) {
  await Promise.all([
    document.fonts.load(`400 104px ${PIXEL}`),
    document.fonts.load(`400 28px ${MONO}`),
  ]).catch(() => undefined)
  return Promise.all(obras.map((p, i) => dibujarPortada(p, i)))
}
