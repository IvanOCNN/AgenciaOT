import type { Project } from '../../data/projects'

/**
 * La portada de cada proyecto, dibujada en un canvas 2D.
 *
 * El nombre en Helvena, la categoría y lo que hace. Si el proyecto tiene
 * `image`, la captura va de fondo, oscurecida para que el texto se lea. No
 * importa three: lo usa también el respaldo sin WebGL.
 *
 * Las medidas están en una portada lógica de 960 de ancho; el lienzo se crea
 * del tamaño que la tarjeta ocupa en pantalla y se dibuja escalado, así el
 * texto sale nítido a cualquier tamaño.
 */

export const ANCHO_PORTADA = 960
/** La proporción de las tarjetas del carrusel. */
export const PROPORCION = 1.509
export const ALTO_PORTADA = Math.round(ANCHO_PORTADA / PROPORCION)

/** El ancho de cada tarjeta, en píxeles CSS, para una vista de W × H. */
export function anchoTarjeta(W: number, H = Infinity) {
  const ancho = W < 640 ? W * 0.8 : Math.min(W / 3, 760)
  // Que entre parada con aire aunque la vista sea baja.
  return Math.min(ancho, H * 0.78 * PROPORCION)
}

const CREMA = '#f2f2f0'
const VERDE = '#00e5a0'
const DISPLAY = 'Helvena, "Helvetica Neue", Arial, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, monospace'

const imagenes = new Map<string, Promise<HTMLImageElement>>()

/** La captura, cargada una sola vez aunque la portada se redibuje. */
function cargarImagen(src: string) {
  let img = imagenes.get(src)
  if (!img) {
    img = new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image()
      i.decoding = 'async'
      i.onload = () => ok(i)
      i.onerror = mal
      i.src = src
    })
    imagenes.set(src, img)
  }
  return img
}

/**
 * La captura de fondo, como `object-fit: cover` pegada arriba —lo de arriba de
 * una página es lo que la identifica—, y oscurecida: pareja, y más donde va el
 * texto.
 */
function fondo(g: CanvasRenderingContext2D, img: HTMLImageElement, y0: number) {
  const alto = ALTO_PORTADA - y0
  const escala = Math.max(ANCHO_PORTADA / img.width, alto / img.height)
  const w = img.width * escala
  const h = img.height * escala
  g.save()
  g.beginPath()
  g.rect(0, y0, ANCHO_PORTADA, alto)
  g.clip()
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, (ANCHO_PORTADA - w) / 2, y0, w, h)
  g.restore()

  g.fillStyle = 'rgba(14,14,14,0.66)'
  g.fillRect(0, y0, ANCHO_PORTADA, alto)
  const degrade = g.createLinearGradient(0, y0, 0, ALTO_PORTADA)
  degrade.addColorStop(0, 'rgba(14,14,14,0.55)')
  degrade.addColorStop(0.45, 'rgba(14,14,14,0.3)')
  degrade.addColorStop(0.6, 'rgba(14,14,14,0.3)')
  degrade.addColorStop(1, 'rgba(14,14,14,0.85)')
  g.fillStyle = degrade
  g.fillRect(0, y0, ANCHO_PORTADA, alto)
}

function texto(g: CanvasRenderingContext2D, p: Project, i: number, y0: number) {
  const x = 56
  g.textBaseline = 'alphabetic'

  g.fillStyle = VERDE
  g.font = `500 20px ${MONO}`
  g.fillText(String(i + 1).padStart(2, '0'), x, y0 + 74)

  // El nombre se achica hasta entrar en un renglón.
  const nombre = p.name.toUpperCase()
  let cuerpo = 104
  g.font = `800 ${cuerpo}px ${DISPLAY}`
  while (g.measureText(nombre).width > ANCHO_PORTADA - 2 * x && cuerpo > 40) {
    cuerpo -= 4
    g.font = `800 ${cuerpo}px ${DISPLAY}`
  }
  g.fillStyle = CREMA
  g.fillText(nombre, x, y0 + 74 + 24 + cuerpo * 0.86)

  g.font = `500 24px ${MONO}`
  g.fillStyle = 'rgba(242,242,240,0.6)'
  g.letterSpacing = '3px'
  g.fillText(p.category.toUpperCase(), x, y0 + 74 + 24 + cuerpo * 0.86 + 58)
  g.letterSpacing = '0px'

  // Cuatro entran sin tocar el nombre; el resto se lee en la ventana.
  const visibles = p.features.slice(0, 4)
  g.font = `400 28px ${MONO}`
  const base = ALTO_PORTADA - 56 - (visibles.length - 1) * 48
  visibles.forEach((f, k) => {
    const y = base + k * 48
    g.fillStyle = VERDE
    g.fillRect(x, y - 10, 12, 3)
    g.fillStyle = 'rgba(242,242,240,0.82)'
    g.fillText(f.text, x + 30, y)
  })
}

/**
 * Dibuja la portada de un proyecto en un lienzo de `ancho` × `alto` píxeles
 * de dispositivo: el tamaño con que la tarjeta se ve, para no remuestrearla.
 */
export async function dibujarPortada(p: Project, i: number, ancho: number, alto: number): Promise<HTMLCanvasElement> {
  const img = p.image ? await cargarImagen(p.image).catch(() => null) : null

  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const g = lienzo.getContext('2d')!
  g.scale(ancho / ANCHO_PORTADA, alto / ALTO_PORTADA)

  g.fillStyle = '#171717'
  g.fillRect(0, 0, ANCHO_PORTADA, ALTO_PORTADA)

  // La barra del navegador, con la dirección del proyecto.
  const barra = 46
  g.fillStyle = 'rgba(242,242,240,0.12)'
  g.fillRect(0, barra, ANCHO_PORTADA, 1)
  g.fillStyle = 'rgba(242,242,240,0.25)'
  for (let k = 0; k < 3; k++) {
    g.beginPath()
    g.arc(26 + k * 20, barra / 2, 5, 0, Math.PI * 2)
    g.fill()
  }
  g.font = `400 17px ${MONO}`
  g.fillStyle = 'rgba(242,242,240,0.55)'
  g.textAlign = 'center'
  g.fillText(p.browserUrl, ANCHO_PORTADA / 2, barra / 2 + 6)
  g.textAlign = 'left'

  // Sin la captura, o si no carga, queda la tipográfica sola.
  if (img) fondo(g, img, barra + 1)
  texto(g, p, i, barra + 1)
  return lienzo
}

/** Todas las portadas, a `ancho` × `alto`. Espera a las fuentes para no salir en la de reserva. */
export async function dibujarPortadas(obras: Project[], ancho: number, alto: number) {
  await Promise.all([
    document.fonts.load(`800 104px ${DISPLAY}`),
    document.fonts.load(`400 28px ${MONO}`),
    document.fonts.load(`500 20px ${MONO}`),
  ]).catch(() => undefined)
  return Promise.all(obras.map((p, i) => dibujarPortada(p, i, ancho, alto)))
}
