import { ALTO, AZ, borde, circulo, marca, medir, PAL, pastilla, rect, texto, type Lienzo } from './pincel'

/**
 * El lienzo de diseño: la portada de OT Web armándose. Capas a la izquierda,
 * propiedades a la derecha y, en el medio, la mesa de trabajo con un cursor
 * que va eligiendo piezas y el de alguien más, que mira. El marco es el gris
 * oscuro de cualquier programa de diseño, con la selección en azul; lo que se
 * diseña adentro lleva la paleta de OT Web.
 */

/** El marco del programa. */
const UI = {
  lienzo: '#1e1e1e',
  panel: '#2c2c2c',
  raya: '#444444',
  campo: '#383838',
  elegida: '#2a4a6b',
  azul: '#0d99ff',
  gris: '#9a9a9a',
  claro: '#e6e6e6',
}

/** La mesa de trabajo, en coordenadas del azulejo. */
const MESA = { x: 64, y: 24, w: 128, h: 94 }

interface Pieza {
  nombre: string
  x: number
  y: number
  w: number
  h: number
}
const PIEZAS: Pieza[] = [
  { nombre: 'Título', x: 6, y: 20, w: 62, h: 22 },
  { nombre: 'Botón', x: 6, y: 60, w: 54, h: 12 },
  { nombre: 'Foto', x: 74, y: 18, w: 48, h: 56 },
  { nombre: 'Menú', x: 4, y: 3, w: 120, h: 9 },
]
const CAPAS = ['Inicio', 'Menú', 'Título', 'Bajada', 'Botón', 'Foto']
/** Lo que tarda en elegir cada pieza, en segundos. */
const TURNO = 3.6

const FLECHA = ['#.....', '##....', '#c#...', '#cc#..', '#ccc#.', '#cccc#', '#cc###', '#.#...', '...#..']

function flecha(g: Lienzo, x: number, y: number, color: string) {
  FLECHA.forEach((fila, f) =>
    [...fila].forEach((c, k) => {
      if (c === '.') return
      rect(g, x + k, y + f, 1, 1, c === '#' ? '#000000' : color)
    }),
  )
}

const suave = (k: number) => k * k * (3 - 2 * k)

function mesa(g: Lienzo, acento: string) {
  const { x, y, w, h } = MESA
  rect(g, x + 2, y + 2, w, h, '#0c0d11')
  rect(g, x, y, w, h, PAL.fondo)
  // Menú.
  marca(g, x + 5, y + 4, 6, PAL.verde)
  for (let k = 0; k < 3; k++) rect(g, x + 74 + k * 16, y + 7, 12, 2, PAL.tenue)
  // Título y bajada.
  texto(g, 'HACEMOS', x + 6, y + 29, PAL.crema)
  texto(g, 'SOFTWARE', x + 6, y + 39, PAL.crema)
  rect(g, x + 6, y + 46, 58, 2, PAL.tenue)
  rect(g, x + 6, y + 51, 44, 2, PAL.tenue)
  // El botón.
  pastilla(g, x + 6, y + 60, 54, 12, acento)
  texto(g, 'HABLEMOS', x + 33, y + 69, PAL.fondo, 1, 'centro')
  // La foto: el estudio de noche, de lejos.
  rect(g, x + 74, y + 18, 48, 56, '#1a1030')
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) rect(g, x + 78 + i * 15, y + 22 + j * 13, 12, 10, (i + j) % 2 ? '#3b2a6b' : '#2a2050')
  rect(g, x + 74, y + 60, 48, 14, '#5a2e12')
  circulo(g, x + 88, y + 56, 3, PAL.amarillo)
  circulo(g, x + 106, y + 56, 3, PAL.amarillo)
  // Abajo, tres tarjetas de servicios.
  for (let k = 0; k < 3; k++) rect(g, x + 6 + k * 40, y + 80, 36, 10, PAL.panelClaro)
}

export function dibujarDiseno(g: Lienzo, t: number) {
  rect(g, 0, 0, AZ, ALTO, UI.lienzo)
  // Una grilla de puntos en el lienzo.
  for (let y = 16; y < ALTO; y += 8) for (let x = 56; x < 200; x += 8) rect(g, x, y, 1, 1, '#2b2b2b')

  const turno = Math.floor(t / TURNO)
  const pieza = PIEZAS[turno % PIEZAS.length]
  const antes = PIEZAS[(turno + PIEZAS.length - 1) % PIEZAS.length]
  const viaje = suave(Math.min(1, (t % TURNO) / 1.1))
  // Cada vuelta entera el botón cambia de color: alguien está probando.
  const acento = Math.floor(turno / PIEZAS.length) % 2 ? PAL.amarillo : PAL.verde

  texto(g, 'Inicio', MESA.x, MESA.y - 3, UI.gris)
  texto(g, '1440 × 900', MESA.x + MESA.w, MESA.y - 3, UI.gris, 1, 'der')
  mesa(g, acento)

  // La pieza elegida: su recuadro, sus cuatro tiradores y la medida.
  if (viaje >= 1) {
    const sx = MESA.x + pieza.x - 1
    const sy = MESA.y + pieza.y - 1
    borde(g, sx, sy, pieza.w + 2, pieza.h + 2, UI.azul)
    for (const [hx, hy] of [
      [sx, sy],
      [sx + pieza.w + 1, sy],
      [sx, sy + pieza.h + 1],
      [sx + pieza.w + 1, sy + pieza.h + 1],
    ]) {
      rect(g, hx - 1, hy - 1, 3, 3, UI.azul)
      rect(g, hx, hy, 1, 1, PAL.crema)
    }
    const medida = `${pieza.w * 12} × ${pieza.h * 12}`
    const ancho = medir(g, medida) + 6
    pastilla(g, sx + (pieza.w + 2) / 2 - ancho / 2, sy + pieza.h + 4, ancho, 9, UI.azul)
    texto(g, medida, sx + (pieza.w + 2) / 2, sy + pieza.h + 11, PAL.crema, 1, 'centro')
  }

  // Alguien más mirando: su cursor da vueltas despacio, con su nombre.
  const nx = MESA.x + 64 + Math.sin(t * 0.45) * 40
  const ny = MESA.y + 50 + Math.sin(t * 0.31 + 1) * 26
  flecha(g, nx, ny, PAL.rosa)
  pastilla(g, nx + 6, ny + 8, 23, 9, PAL.rosa)
  texto(g, 'Nilo', nx + 9, ny + 15, PAL.fondo)

  // El propio, que va de una pieza a la otra.
  const cx = MESA.x + antes.x + antes.w * 0.7 + (pieza.x + pieza.w * 0.7 - antes.x - antes.w * 0.7) * viaje
  const cy = MESA.y + antes.y + antes.h * 0.6 + (pieza.y + pieza.h * 0.6 - antes.y - antes.h * 0.6) * viaje
  flecha(g, cx, cy, PAL.crema)

  // Arriba: herramientas, el archivo y quiénes están.
  rect(g, 0, 0, AZ, 12, UI.panel)
  marca(g, 4, 2, 8, UI.claro)
  for (let k = 0; k < 5; k++) {
    if (k === 0) rect(g, 19, 1, 11, 10, UI.azul)
    rect(g, 22 + k * 13, 4, 5, 4, k === 0 ? PAL.crema : UI.gris)
  }
  texto(g, 'portada · v4', 124, 9, UI.claro, 1, 'centro')
  ;[PAL.rosa, PAL.verde, PAL.amarillo].forEach((c, k) => circulo(g, 166 + k * 8, 6, 4, c))
  pastilla(g, 200, 2, 53, 9, UI.azul)
  texto(g, 'Compartir', 226, 9, PAL.crema, 1, 'centro')

  // Las capas.
  rect(g, 0, 12, 52, ALTO - 12, UI.panel)
  rect(g, 52, 12, 1, ALTO - 12, UI.raya)
  rect(g, 0, 12, AZ, 1, UI.raya)
  texto(g, 'Capas', 5, 23, UI.claro)
  rect(g, 5, 25, 28, 1, UI.azul)
  CAPAS.forEach((capa, k) => {
    const y = 28 + k * 11
    const elegida = capa === pieza.nombre && viaje >= 1
    if (elegida) rect(g, 0, y, 52, 11, UI.elegida)
    rect(g, k ? 9 : 4, y + 3, 4, 4, k ? UI.gris : UI.azul)
    texto(g, capa, k ? 16 : 11, y + 8, elegida ? PAL.crema : UI.claro)
  })

  // Las propiedades de lo elegido.
  rect(g, 204, 12, AZ - 204, ALTO - 12, UI.panel)
  rect(g, 203, 12, 1, ALTO - 12, UI.raya)
  texto(g, 'Diseño', 208, 23, UI.claro)
  rect(g, 208, 25, 34, 1, UI.azul)
  const props: [string, number][] = [
    ['X', pieza.x * 12],
    ['Y', pieza.y * 12],
    ['W', pieza.w * 12],
    ['H', pieza.h * 12],
  ]
  props.forEach(([k, v], i) => {
    const y = 28 + i * 11
    rect(g, 208, y, 44, 10, UI.campo)
    texto(g, k, 211, y + 8, UI.gris)
    texto(g, String(v), 250, y + 8, UI.claro, 1, 'der')
  })
  const boton = pieza.nombre === 'Botón'
  texto(g, 'RELLENO', 208, 82, UI.gris)
  rect(g, 208, 86, 9, 9, boton ? acento : PAL.fondo)
  borde(g, 208, 86, 9, 9, '#5a5a5a')
  texto(g, boton ? (acento === PAL.verde ? '00E5A0' : 'FFD23F') : '070D16', 220, 94, UI.claro)
  texto(g, 'CAPA', 208, 108, UI.gris)
  texto(g, '100%', 250, 119, UI.claro, 1, 'der')
}
