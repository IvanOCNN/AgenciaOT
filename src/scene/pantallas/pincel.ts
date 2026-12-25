/**
 * Lo que comparten las pantallas del estudio: el tamaño del azulejo, la paleta
 * de OT Web, la letra y los íconos en píxeles.
 *
 * **El azulejo de referencia mide 256 × 128; el atlas usa 384 × 192.**
 * El monitor lo estira a 16:9 (o 16:10 en
 * las MacBook), así que cada píxel se ve un poco más alto que ancho; la letra
 * de 5 × 7 queda angosta, como una condensada. Desde la portada una pantalla
 * ocupa entre 30 y 160 píxeles del búfer PS1: lo que se lee es la forma —una
 * barra, un gráfico, un bloque de color—, no la letra. Por eso cada app tiene
 * una sola idea grande y un acento fuerte sobre fondo oscuro.
 */

export const AZ = 256
export const ALTO = 128
export const AZ_DETALLE = 384
export const ALTO_DETALLE = 192

/** La paleta: la del sitio (`index.css`) y sus acentos. */
export const PAL = {
  fondo: '#070d16',
  superficie: '#0b1119',
  panel: '#111a26',
  panelClaro: '#182432',
  borde: '#24344a',
  tenue: '#5c6b7a',
  suave: '#8b98a5',
  texto: '#c9d3dc',
  crema: '#f2f2f0',
  verde: '#00e5a0',
  verdeOscuro: '#0c5a45',
  amarillo: '#ffd23f',
  naranja: '#ff8a3d',
  rojo: '#ff4d5e',
  rosa: '#ff5fa2',
  azul: '#5b6cf0',
  azulOscuro: '#1d2c8f',
  celeste: '#5ec8ff',
  violeta: '#b48cff',
} as const

/**
 * Taragüí, la pixel de las pantallas, a 8 px: cada píxel de la letra cae en un
 * píxel del lienzo. Mayúsculas de 7 de alto. La arma
 * `scripts/pantallas/fuente-pixel.mjs` y se carga acá, con `FontFace`: el CSS
 * del sitio no la usa, y las pantallas no dependen de él.
 */
const FAMILIA = 'Taragui Pantallas'
const ARCHIVO = `${import.meta.env.BASE_URL}fonts/pantallas/taragui.woff?v=2`
const FUENTE = (escala: number) => `${8 * escala}px "${FAMILIA}", monospace`

/** Si la letra ya llegó: antes, el lienzo dibujaría con otra, borrosa. */
export const letra = { lista: false }

/** Una sola carga aunque se creen dos lienzos (en desarrollo, StrictMode). */
let cargando: Promise<unknown> | null = null

/**
 * Carga Taragüí y avisa cuando está. Si no llega nunca —un 404, la CSP—, se
 * escribe igual con la de reserva: borrosa es mejor que vacía.
 */
export function esperarLetra(alLlegar: () => void) {
  const listo = () => {
    letra.lista = true
    alLlegar()
  }
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') return listo()
  cargando ??= new FontFace(FAMILIA, `url(${ARCHIVO}) format('woff')`).load().then((cara) => {
    document.fonts.add(cara)
  })
  cargando.then(listo, listo)
}

type Lienzo = CanvasRenderingContext2D

/**
 * Escribe `s` con la base en `y` y devuelve el ancho. Los caracteres que la
 * fuente no tiene —✓ ● ⏸ ⏭— van como íconos.
 */
export function texto(g: Lienzo, s: string, x: number, y: number, color: string, escala = 1, alinear: 'izq' | 'der' | 'centro' = 'izq') {
  g.font = FUENTE(escala)
  g.fillStyle = color
  const ancho = medir(g, s, escala)
  let cx = Math.round(alinear === 'der' ? x - ancho : alinear === 'centro' ? x - ancho / 2 : x)
  y = Math.round(y)
  if (!letra.lista) return ancho
  let tramo = ''
  const soltar = () => {
    if (!tramo) return
    g.fillText(tramo, cx, y)
    cx += g.measureText(tramo).width
    tramo = ''
  }
  for (const c of s) {
    const icono = ICONO_DE[c]
    if (!icono) {
      tramo += c
      continue
    }
    soltar()
    dibujarIcono(g, icono, cx, y - 6 * escala, color, escala)
    cx += (ICONOS[icono][0].length + 1) * escala
  }
  soltar()
  return ancho
}

export function medir(g: Lienzo, s: string, escala = 1) {
  g.font = FUENTE(escala)
  let ancho = 0
  let tramo = ''
  for (const c of s) {
    const icono = ICONO_DE[c]
    if (icono) ancho += (ICONOS[icono][0].length + 1) * escala
    else tramo += c
  }
  return ancho + (tramo ? g.measureText(tramo).width : 0)
}

/** Escribe una etiqueta en el ancho que le queda, con puntos suspensivos. */
export function textoAjustado(g: Lienzo, s: string, x: number, y: number, ancho: number, color: string, escala = 1) {
  if (medir(g, s, escala) <= ancho) return texto(g, s, x, y, color, escala)
  if (medir(g, '…', escala) > ancho) return 0
  let desde = 0
  let hasta = s.length
  while (desde < hasta) {
    const medio = Math.ceil((desde + hasta) / 2)
    if (medir(g, s.slice(0, medio) + '…', escala) <= ancho) desde = medio
    else hasta = medio - 1
  }
  return texto(g, s.slice(0, desde) + '…', x, y, color, escala)
}

/** Íconos de 5 a 7 píxeles, dibujados a mano. */
export const ICONOS = {
  tilde: ['.....', '....#', '...#.', '#.#..', '.#...'],
  punto: ['.###.', '#####', '#####', '#####', '.###.'],
  flecha: ['..#..', '...#.', '#####', '...#.', '..#..'],
  play: ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  pausa: ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##'],
  siguiente: ['#...#', '##..#', '###.#', '#####', '###.#', '##..#', '#...#'],
  anterior: ['#...#', '#..##', '#.###', '#####', '#.###', '#..##', '#...#'],
  azar: ['##..#', '..#..', '.#.#.', '#...#', '.....'],
  repetir: ['.####', '#...#', '#....', '#...#', '####.'],
  rama: ['#...#', '#...#', '#..#.', '#.#..', '##...', '#....', '#....'],
  cruz: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  lupa: ['.##..', '#..#.', '#..#.', '.##..', '....#'],
  corazon: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  bloque: ['#####', '#####', '#####', '#####', '#####', '#####', '#####'],
  triangulo: ['..#..', '.###.', '#####'],
  // El codo de lo que devuelve una herramienta, y las tres caras del que piensa.
  codo: ['#....', '#....', '#....', '#....', '####.'],
  chispa1: ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'],
  chispa2: ['.....', '..#..', '.###.', '..#..', '.....'],
  chispa3: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  abierta: ['.....', '#####', '.###.', '..#..', '.....'],
  cerrada: ['.#...', '.##..', '.###.', '.##..', '.#...'],
  error: ['.###.', '#.#.#', '##.##', '#.#.#', '.###.'],
  aviso: ['..#..', '.#.#.', '.#.#.', '#...#', '#####'],
  casa: ['..#..', '.###.', '#####', '.###.', '.#.#.'],
  estante: ['#.#.#', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  // Los de la barra de actividad del editor, de 7.
  hojas: ['.####..', '.#..##.', '##...#.', '##...#.', '##...#.', '##.###.', '####...'],
  ramas: ['.#...#.', '###.###', '.#...#.', '.#..#..', '.###...', '.#.....', '###....'],
  bicho: ['.#...#.', '..###..', '#######', '..###..', '#######', '..###..', '.#...#.'],
  piezas: ['###.###', '###.###', '###....', '....###', '###.###', '###.###', '###.###'],
  engranaje: ['.#.#.#.', '#######', '.##.##.', '###.###', '.##.##.', '#######', '.#.#.#.'],
} as const
export type Icono = keyof typeof ICONOS

const ICONO_DE: Record<string, Icono> = {
  '✓': 'tilde',
  '●': 'punto',
  '⏸': 'pausa',
  '⏭': 'siguiente',
  '⏮': 'anterior',
  '⤮': 'azar',
  '⟳': 'repetir',
  '⎇': 'rama',
  '⌕': 'lupa',
  '♥': 'corazon',
  '▲': 'triangulo',
  '⎿': 'codo',
  '✻': 'chispa1',
  '✢': 'chispa2',
  '✶': 'chispa3',
  '▾': 'abierta',
  '▸': 'cerrada',
  '⊗': 'error',
  '⚠': 'aviso',
  '⌂': 'casa',
  '▤': 'estante',
  '▷': 'play',
}

export function dibujarIcono(g: Lienzo, icono: Icono, x: number, y: number, color: string, escala = 1) {
  g.fillStyle = color
  const filas = ICONOS[icono]
  // Centrado en el renglón: los de 5 de alto bajan uno.
  const dy = filas.length < 7 ? Math.floor((7 - filas.length) / 2) : 0
  for (let f = 0; f < filas.length; f++)
    for (let c = 0; c < filas[f].length; c++)
      if (filas[f][c] === '#') g.fillRect(Math.round(x) + c * escala, Math.round(y) + (f + dy) * escala, escala, escala)
}

/** El logo de OT Web —dos triángulos, `Marca.tsx`— de `alto` píxeles. */
export function marca(g: Lienzo, x: number, y: number, alto: number, color: string) {
  const k = alto / 237
  g.fillStyle = color
  g.beginPath()
  const p = (px: number, py: number, primero = false) => (primero ? g.moveTo(x + px * k, y + py * k) : g.lineTo(x + px * k, y + py * k))
  p(206, 0, true)
  p(313, 187)
  p(159, 119)
  g.closePath()
  p(0, 235, true)
  p(201, 5)
  p(104, 157)
  g.closePath()
  g.fill()
}

export function rect(g: Lienzo, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

/** Un rectángulo con las esquinas mochas: un píxel menos en cada punta. */
export function pastilla(g: Lienzo, x: number, y: number, w: number, h: number, color: string) {
  ;[x, y, w, h] = [x, y, w, h].map(Math.round)
  g.fillStyle = color
  g.fillRect(x + 1, y, w - 2, h)
  g.fillRect(x, y + 1, w, h - 2)
}

export function borde(g: Lienzo, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color
  g.fillRect(x, y, w, 1)
  g.fillRect(x, y + h - 1, w, 1)
  g.fillRect(x, y, 1, h)
  g.fillRect(x + w - 1, y, 1, h)
}

/** Un círculo lleno, redondeado a píxeles enteros. */
export function circulo(g: Lienzo, cx: number, cy: number, r: number, color: string) {
  g.fillStyle = color
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.round(Math.sqrt(r * r - dy * dy) - 0.2)
    g.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1)
  }
}

/** Generador pseudoazaroso con semilla: lo mismo en cada carga. */
export function azar(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** mm:ss */
export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** 12481 → "12.481", como se escribe acá. */
export const miles = (n: number) => Math.round(n).toLocaleString('es-AR')

export type { Lienzo }
