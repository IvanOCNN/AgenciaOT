import type { Color, Silueta } from '../../../data/maquetas/cadama'

/**
 * Lo que comparten la tarjeta del carrusel y la demo de la ficha: la paleta de
 * la tienda, las siluetas que van en lugar de las fotos y las peonías del hero.
 * Las siluetas son caminos SVG en una caja de 100 × 120: el canvas los usa con
 * `Path2D` y la demo con `<path>`, siempre con la regla par-impar.
 */

export const C = {
  bordo: '#730020',
  bordoOscuro: '#4a0012',
  tinta: '#3d0a17',
  texto: '#5a4045',
  crema: '#f2e8e6',
  cremaHondo: '#efe1df',
  rosa: '#f2c4cf',
  magenta: '#a51549',
  dorado: '#c99a4b',
  doradoClaro: '#f3dfb0',
  borde: '#b99aa0',
  verde: '#2e6b3a',
  blanco: '#ffffff',
} as const

export const SERIF = 'Marcellus, "Cormorant Garamond", Georgia, "Times New Roman", serif'
export const SANS = 'Mulish, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'
export const ANGOSTA = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif'

const circulo = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const elipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
const gota = (x: number, y: number) => `M${x} ${y}C${x - 11} ${y + 24} ${x - 8} ${y + 46} ${x} ${y + 46}C${x + 8} ${y + 46} ${x + 11} ${y + 24} ${x} ${y}Z`

export const SILUETAS: Record<Silueta, string> = {
  remera: 'M31 12L43 8Q50 16 57 8L69 12L90 30L80 44L70 36L70 112L30 112L30 36L20 44L10 30Z',
  musculosa: 'M36 8L42 8Q50 26 58 8L64 8Q63 28 72 38L72 112L28 112L28 38Q37 28 36 8Z',
  pantalon: 'M28 8L72 8L78 114L57 114L50 42L43 114L22 114Z',
  vestido: 'M38 6L44 6Q50 16 56 6L62 6L63 32L59 44L86 114L14 114L41 44L37 32Z',
  // El cierre es un hueco: con par-impar queda como una raya.
  campera: 'M33 10L44 7L50 20L56 7L67 10L84 26L91 100L79 102L72 46L72 114L28 114L28 46L21 102L9 100L16 26ZM49.4 20L50.6 20L50.6 114L49.4 114Z',
  saco: 'M34 9L43 7L50 44L57 7L66 9L82 24L88 102L76 103L70 48L72 114L28 114L30 48L24 103L12 102L18 24Z',
  aros: circulo(33, 26, 6) + circulo(33, 26, 3) + gota(33, 34) + circulo(67, 26, 6) + circulo(67, 26, 3) + gota(67, 34),
  collar: 'M18 10Q50 110 82 10L77 10Q50 100 23 10ZM50 61L60 76L50 94L40 76Z',
  pulsera: elipse(50, 62, 36, 24) + elipse(50, 62, 29, 17),
  anillo: circulo(50, 72, 24) + circulo(50, 72, 18) + 'M50 26L61 37L50 47L39 37Z',
}

/** El fondo de la "foto": el color de la prenda, muy lavado hacia el crema. */
export function tinte(hex: string, cuanto = 0.84) {
  const a = parseInt(hex.slice(1), 16)
  const b = 0xf6eeec
  const canal = (s: number) => Math.round(((a >> s) & 255) * (1 - cuanto) + ((b >> s) & 255) * cuanto)
  return `rgb(${canal(16)},${canal(8)},${canal(0)})`
}

/** Si el color es tan claro que hay que marcarle el borde para que se lea. */
export const esClaro = (hex: string) => {
  const a = parseInt(hex.slice(1), 16)
  return 0.299 * ((a >> 16) & 255) + 0.587 * ((a >> 8) & 255) + 0.114 * (a & 255) > 200
}

type G = CanvasRenderingContext2D

const caminos = new Map<Silueta, Path2D>()
const camino = (s: Silueta) => {
  let p = caminos.get(s)
  if (!p) caminos.set(s, (p = new Path2D(SILUETAS[s])))
  return p
}

/** La "foto" de una prenda: el fondo lavado y la silueta del color, centrada. */
export function foto(g: G, silueta: Silueta, color: Color, x: number, y: number, w: number, h: number) {
  g.save()
  g.fillStyle = tinte(color.hex)
  g.fillRect(x, y, w, h)
  const escala = Math.min(w / 100, h / 120) * 0.72
  g.translate(x + w / 2 - 50 * escala, y + h / 2 - 60 * escala)
  g.scale(escala, escala)
  // Una sombra corta debajo, para que no flote.
  g.fillStyle = 'rgba(61,10,23,0.08)'
  g.beginPath()
  g.ellipse(50, 118, 34, 4, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = color.hex
  g.fill(camino(silueta), 'evenodd')
  if (esClaro(color.hex)) {
    g.strokeStyle = 'rgba(61,10,23,0.25)'
    g.lineWidth = 1 / escala
    g.stroke(camino(silueta))
  }
  g.restore()
}

/** Un generador de azar con semilla: las flores salen iguales cada vez. */
function azar(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PETALOS = [
  ['#f7dde2', '#eab3bf', '#fbeef0'],
  ['#e9a2b2', '#c96a82', '#f6cfd7'],
  ['#8e1838', '#5e0a22', '#b8405e'],
  ['#a8284a', '#6d0d2a', '#d0607a'],
] as const

function peonia(g: G, x: number, y: number, r: number, tono: number, rnd: () => number) {
  const [medio, hondo, claro] = PETALOS[tono]
  // De afuera hacia adentro: cada vuelta, pétalos más chicos y más claros en el borde.
  for (let capa = 0; capa < 5; capa++) {
    const rc = r * (1 - capa * 0.17)
    const n = 9 - capa
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + capa * 0.6 + rnd() * 0.4
      const px = x + Math.cos(a) * rc * 0.45
      const py = y + Math.sin(a) * rc * 0.4
      const gr = g.createRadialGradient(px, py, 0, px, py, rc * 0.62)
      gr.addColorStop(0, capa > 2 ? claro : medio)
      gr.addColorStop(0.7, medio)
      gr.addColorStop(1, hondo)
      g.fillStyle = gr
      g.beginPath()
      g.ellipse(px, py, rc * 0.6, rc * 0.48, a, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.fillStyle = hondo
  g.globalAlpha = 0.5
  g.beginPath()
  g.arc(x, y, r * 0.12, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1
}

/** El fondo del hero: peonías en acuarela sobre malva, con hojas y pan de oro. */
export function flores(g: G, x: number, y: number, w: number, h: number, semilla = 7) {
  const rnd = azar(semilla)
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const fondo = g.createLinearGradient(x, y, x + w, y + h)
  fondo.addColorStop(0, '#e9d3d2')
  fondo.addColorStop(0.45, '#b4707f')
  fondo.addColorStop(1, '#7c3a4c')
  g.fillStyle = fondo
  g.fillRect(x, y, w, h)

  const escala = Math.max(w, h) / 10
  // Hojas primero, para que las flores las tapen.
  for (let k = 0; k < 14; k++) {
    g.fillStyle = k % 2 ? '#6f7f52' : '#8d9a6a'
    g.globalAlpha = 0.75
    g.beginPath()
    g.ellipse(x + rnd() * w, y + rnd() * h, escala * 0.55, escala * 0.17, rnd() * Math.PI, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  const cuantas = Math.round(Math.min(24, Math.max(5, (w * h) / (escala * escala * 2.2))))
  for (let k = 0; k < cuantas; k++) {
    const r = escala * (0.5 + rnd() * 0.55)
    peonia(g, x + rnd() * w, y + rnd() * h, r, Math.floor(rnd() * PETALOS.length), rnd)
  }
  // El pan de oro.
  for (let k = 0; k < 60; k++) {
    g.fillStyle = rnd() > 0.5 ? '#e2c071' : '#c99a4b'
    const px = x + rnd() * w
    const py = y + rnd() * h
    const s = escala * (0.03 + rnd() * 0.07)
    g.beginPath()
    g.moveTo(px, py - s)
    g.lineTo(px + s * 0.8, py)
    g.lineTo(px + s * 0.2, py + s)
    g.lineTo(px - s, py + s * 0.2)
    g.fill()
  }
  g.restore()
}

export const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-AR')
