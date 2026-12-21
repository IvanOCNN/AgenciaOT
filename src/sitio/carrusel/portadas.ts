import type { Project } from '../../data/projects'
import { ALTO as ALTO_CADAMA, ANCHO as ANCHO_CADAMA, PANTALLAS_CADAMA, dibujarCadama } from './maquetas/cadama'
import { ALTO as ALTO_MOBOT, ANCHO as ANCHO_MOBOT, PANTALLAS_MOBOT, dibujarMobot } from './maquetas/mobot'
import { ALTO as ALTO_REQUENA, ANCHO as ANCHO_REQUENA, PANTALLAS_REQUENA, dibujarRequena } from './maquetas/requena'

/**
 * La portada de cada proyecto, dibujada en un canvas 2D.
 *
 * Dos capas: el texto —la barra, el nombre en Helvena, la categoría y lo que
 * hace— en un lienzo transparente, y aparte cada fondo, oscurecido para que el
 * texto se lea encima: las pantallas de su maqueta, si tiene `maqueta`, o si
 * no las capturas de `images`. El motor rota los fondos debajo
 * del texto. No importa three: lo usa también el respaldo sin WebGL.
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

/** El color de la tarjeta sin captura. */
const BASE = '#171717'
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
      // Decodificada de antemano: dibujarla cuando le toca no traba el cuadro.
      i.onload = () => i.decode().then(() => ok(i), () => ok(i))
      i.onerror = mal
      i.src = src
    })
    imagenes.set(src, img)
  }
  return img
}

/** Lo que se dibuja de fondo debajo de la barra, que empieza en `y0`. */
type Fondo = (g: CanvasRenderingContext2D, y0: number) => void

/**
 * Una captura como `object-fit: cover` pegada arriba: lo de arriba de una
 * página es lo que la identifica.
 */
const deCaptura = (img: HTMLImageElement): Fondo => (g, y0) => {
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
}

/** Las maquetas dibujadas en código; cada pantalla es un fondo. */
const MAQUETAS: Record<NonNullable<Project['maqueta']>, { ancho: number; alto: number; pantallas: number; dibujar: typeof dibujarRequena }> = {
  requena: { ancho: ANCHO_REQUENA, alto: ALTO_REQUENA, pantallas: PANTALLAS_REQUENA, dibujar: dibujarRequena },
  mobot: { ancho: ANCHO_MOBOT, alto: ALTO_MOBOT, pantallas: PANTALLAS_MOBOT, dibujar: dibujarMobot },
  cadama: { ancho: ANCHO_CADAMA, alto: ALTO_CADAMA, pantallas: PANTALLAS_CADAMA, dibujar: dibujarCadama },
}

/** La pantalla `k` de una maqueta, a todo el hueco de debajo de la barra. */
const deMaqueta = (m: (typeof MAQUETAS)[keyof typeof MAQUETAS], k: number): Fondo => (g, y0) => {
  g.save()
  g.translate(0, y0)
  g.scale(ANCHO_PORTADA / m.ancho, (ALTO_PORTADA - y0) / m.alto)
  m.dibujar(g, k)
  g.restore()
}

/** El oscurecido de todo fondo: parejo, y más donde va el texto. */
function oscurecer(g: CanvasRenderingContext2D, y0: number) {
  const alto = ALTO_PORTADA - y0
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

/** La barra del navegador y el texto, sobre transparente: el fondo va aparte, debajo. */
function dibujarTexto(p: Project, i: number, ancho: number, alto: number) {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const g = lienzo.getContext('2d')!
  g.scale(ancho / ANCHO_PORTADA, alto / ALTO_PORTADA)

  // La barra del navegador, opaca, con la dirección del proyecto.
  const barra = 46
  g.fillStyle = BASE
  g.fillRect(0, 0, ANCHO_PORTADA, barra + 1)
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

  texto(g, p, i, barra + 1)
  return lienzo
}

/** Un fondo a `ancho` × `alto`: la base, el fondo y el oscurecido. Opaco. */
function dibujarFondo(fondo: Fondo, ancho: number, alto: number) {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const g = lienzo.getContext('2d', { alpha: false })!
  g.scale(ancho / ANCHO_PORTADA, alto / ALTO_PORTADA)
  g.fillStyle = BASE
  g.fillRect(0, 0, ANCHO_PORTADA, ALTO_PORTADA)
  fondo(g, 47)
  oscurecer(g, 47)
  return lienzo
}

export interface Portadas {
  /** La barra y el texto de cada proyecto, en un lienzo transparente. */
  textos: HTMLCanvasElement[]
  /** Cuántos fondos tiene cada proyecto: las pantallas de su maqueta, o las capturas que cargaron. */
  fondos: number[]
  /** El fondo `k` del proyecto `i`, dibujado en el momento a ese tamaño. */
  fondo: (i: number, k: number, ancho: number, alto: number) => HTMLCanvasElement
}

/**
 * Los textos a `ancho` × `alto` píxeles de dispositivo —el tamaño con que la
 * tarjeta se ve, para no remuestrearla— y las capturas cargadas, para dibujar
 * cada fondo cuando haga falta. Espera a las fuentes para no salir en la de reserva.
 */
export async function dibujarPortadas(obras: Project[], ancho: number, alto: number): Promise<Portadas> {
  const [, ...capturas] = await Promise.all([
    Promise.all([
      document.fonts.load(`800 104px ${DISPLAY}`),
      document.fonts.load(`400 28px ${MONO}`),
      document.fonts.load(`500 20px ${MONO}`),
    ]).catch(() => undefined),
    // La captura que no carga se saltea.
    ...obras.map(async (p): Promise<Fondo[]> => {
      if (p.maqueta) {
        const m = MAQUETAS[p.maqueta]
        return Array.from({ length: m.pantallas }, (_, k) => deMaqueta(m, k))
      }
      const l = await Promise.all((p.images ?? []).map((src) => cargarImagen(src).catch(() => null)))
      return l.filter((img): img is HTMLImageElement => img !== null).map(deCaptura)
    }),
  ])
  return {
    textos: obras.map((p, i) => dibujarTexto(p, i, ancho, alto)),
    fondos: capturas.map((l) => l.length),
    fondo: (i, k, a, b) => dibujarFondo(capturas[i][k], a, b),
  }
}

/** La portada entera, con el primer fondo: la del respaldo sin WebGL. */
export function portadaCompleta(portadas: Portadas, i: number) {
  const texto = portadas.textos[i]
  const { width: ancho, height: alto } = texto
  let lienzo: HTMLCanvasElement
  if (portadas.fondos[i] > 0) lienzo = portadas.fondo(i, 0, ancho, alto)
  else {
    lienzo = document.createElement('canvas')
    lienzo.width = ancho
    lienzo.height = alto
    const g = lienzo.getContext('2d')!
    g.fillStyle = BASE
    g.fillRect(0, 0, ancho, alto)
  }
  // El fondo dejó su escala puesta: el texto va en píxeles.
  const g = lienzo.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.drawImage(texto, 0, 0)
  return lienzo
}
