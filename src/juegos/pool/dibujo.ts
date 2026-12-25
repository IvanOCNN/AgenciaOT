import { ALTO, ANCHO, LINEA_COCINA, RADIO, TRONERAS, esRayada } from './fisica'
import type { Bola } from './fisica'
import type { Motor } from './motor'
import { BORDE, PASO_AVISO, aBufer, aMesa, rectABufer } from './vista'
import type { Vista } from './vista'

/**
 * El dibujo del juego, píxel a píxel en el búfer chico: discos hechos de
 * renglones, líneas punteadas a mano y la letra Taragüí a 8 px. Nada de
 * antialias: el escalón es el estilo. La paleta es la de las pantallas del
 * estudio (`pantallas/pincel.ts`).
 */

export const PAL = {
  fondo: '#060a10',
  panel: '#111a26',
  borde: '#24344a',
  tenue: '#5c6b7a',
  suave: '#8b98a5',
  texto: '#c9d3dc',
  crema: '#f2f2f0',
  verde: '#00e5a0',
  amarillo: '#ffd23f',
  rojo: '#ff4d5e',
  // El paño y la madera de la mesa del estudio, un punto más oscuros: de arriba no hay lámpara que los levante.
  pano: '#1d7a3a',
  panoOscuro: '#186a32',
  banda: '#12542a',
  madera: '#7a4320',
  maderaClara: '#a0602f',
  maderaOscura: '#3e2010',
  tronera: '#030506',
}

/** Los colores de las bolas, de la 1 a la 7; la 9 a la 15 repiten con raya. */
const COLORES = ['#ffd23f', '#3d5bd9', '#e0384a', '#8a5cd6', '#ff8a3d', '#16a37a', '#8c2a3c']
const OSCUROS = ['#b8901d', '#25389a', '#9c1f2f', '#5b3a96', '#b85c22', '#0d6b50', '#5a1825']

export function colorDe(id: number) {
  if (id === 0) return PAL.crema
  if (id === 8) return '#151b24'
  return COLORES[(id - 1) % 8]
}

const FAMILIA = 'Taragui Pool'
const ARCHIVO = `${import.meta.env.BASE_URL}fonts/pantallas/taragui.woff?v=2`
export const LETRA = `8px "${FAMILIA}", monospace`
let cargando: Promise<unknown> | null = null

/** Taragüí, la letra de las pantallas, cargada aparte para no depender de ellas. */
export function cargarLetra(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') return Promise.resolve()
  cargando ??= new FontFace(FAMILIA, `url(${ARCHIVO}) format('woff')`)
    .load()
    .then((cara) => {
      document.fonts.add(cara)
      ultimo = undefined
    })
    .catch(() => undefined)
  return cargando
}

type G = CanvasRenderingContext2D

/** Un disco de radio `r` hecho de renglones, centrado en un píxel. */
function disco(g: G, cx: number, cy: number, r: number, color: string) {
  g.fillStyle = color
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy))
    g.fillRect(cx - w, cy + dy, 2 * w + 1, 1)
  }
}

/** Sólo el contorno de un disco, de a un píxel: la bola fantasma. */
function aro(g: G, cx: number, cy: number, r: number, color: string) {
  g.fillStyle = color
  for (let i = 0; i < 360; i += 360 / Math.max(12, r * 7)) {
    const a = (i * Math.PI) / 180
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1)
  }
}

/** Una línea de píxeles de (x0, y0) a (x1, y1), con un píxel prendido cada `cada`. */
function linea(g: G, x0: number, y0: number, x1: number, y1: number, color: string, cada = 1, grosor = 1) {
  g.fillStyle = color
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  const medio = Math.floor(grosor / 2)
  for (let i = 0; i <= n; i++) {
    if (cada > 1 && i % cada >= Math.ceil(cada / 2)) continue
    const x = Math.round(x0 + ((x1 - x0) * i) / n)
    const y = Math.round(y0 + ((y1 - y0) * i) / n)
    g.fillRect(x - medio, y - medio, grosor, grosor)
  }
}

/** Una trama de dos colores, de a dos píxeles: el paño. */
function trama(g: G, x: number, y: number, w: number, h: number, a: string, b: string) {
  g.fillStyle = a
  g.fillRect(x, y, w, h)
  g.fillStyle = b
  for (let j = 0; j < h; j += 2) {
    for (let i = (j / 2) % 2 === 0 ? 0 : 2; i < w; i += 4) g.fillRect(x + i, y + j, 1, 1)
  }
}

function texto(g: G, s: string, x: number, y: number, color: string, alinear: CanvasTextAlign = 'left') {
  g.font = LETRA
  g.textAlign = alinear
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#000'
  g.fillText(s, x + 1, y + 1)
  g.fillStyle = color
  g.fillText(s, x, y)
}

function radioBola(v: Vista) {
  return Math.max(2, Math.round(RADIO * v.s))
}

/** El piso del estudio, de tablas: los tonos de la madera del rincón del pool. */
const TABLAS = ['#6f3c1b', '#7a4520', '#673718', '#744020', '#6a3a1c']
const JUNTA = '#2e170a'
const VETA = 'rgba(40, 18, 6, 0.35)'
/** Las tres lámparas sobre la mesa, en unidades de mesa, y cuánto alumbran alrededor. */
const LAMPARAS = [250, 500, 750].map((x) => ({ x, y: ALTO / 2 }))
const ALCANCE = 430
/** Escalones de la luz, como la luz en bandas del estudio, y lo más oscuro del rincón. */
const ESCALONES = 5
const SOMBRA_MAXIMA = 0.78
/** El tablero de Bayer de 2 × 2: el paso entre escalones se tramea en vez de cortarse. */
const BAYER = [0, 0.5, 0.75, 0.25]
const OSCURO = Array.from({ length: ESCALONES + 1 }, (_, i) => `rgba(4, 6, 10, ${((i / ESCALONES) * SOMBRA_MAXIMA).toFixed(3)})`)

/** Un número de 0 a 1 que depende sólo de (a, b): las tablas salen siempre iguales. */
function ruido(a: number, b: number) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/**
 * El piso del estudio alrededor de la mesa, visto desde arriba: tablas a lo
 * largo de la mesa, con juntas y vetas, y la luz de las tres lámparas que se
 * apaga hacia los bordes en escalones trameados. Así se juega adentro del
 * rincón y no sobre negro.
 */
function dibujarPiso(g: G, v: Vista) {
  // Lo que cubre la pantalla, en unidades de mesa.
  const esquinas = [aMesa(v, 0, 0), aMesa(v, v.ancho, v.alto)]
  const x0 = Math.min(esquinas[0][0], esquinas[1][0])
  const x1 = Math.max(esquinas[0][0], esquinas[1][0])
  const y0 = Math.min(esquinas[0][1], esquinas[1][1])
  const y1 = Math.max(esquinas[0][1], esquinas[1][1])

  // Tablas de 14 cm de ancho (70 unidades) y 1 m de largo, corridas fila por fila.
  const ancho = 70
  const largo = 520
  for (let fila = Math.floor(y0 / ancho); fila * ancho < y1; fila++) {
    const corrida = ruido(fila, 7) * largo
    for (let k = Math.floor((x0 - corrida) / largo) - 1; k * largo + corrida < x1; k++) {
      const desde = k * largo + corrida
      const r = rectABufer(v, desde, fila * ancho, desde + largo, (fila + 1) * ancho)
      g.fillStyle = TABLAS[Math.min(TABLAS.length - 1, Math.floor(ruido(fila, k) * TABLAS.length))]
      g.fillRect(r.x, r.y, r.w, r.h)
      // Las vetas, a lo largo de la tabla.
      g.fillStyle = VETA
      for (let i = 0; i < 3; i++) {
        const t = 0.15 + ruido(fila * 3 + i, k) * 0.7
        const desdeVeta = ruido(k, fila * 5 + i) * 0.6
        if (v.girada) g.fillRect(r.x + Math.round(r.w * t), r.y + Math.round(r.h * desdeVeta), 1, Math.round(r.h * 0.35))
        else g.fillRect(r.x + Math.round(r.w * desdeVeta), r.y + Math.round(r.h * t), Math.round(r.w * 0.35), 1)
      }
      // Las juntas.
      g.fillStyle = JUNTA
      g.fillRect(r.x, r.y, r.w, 1)
      g.fillRect(r.x, r.y, 1, r.h)
    }
  }

  // La luz: cerca de las lámparas, el piso tal cual; lejos, a oscuras.
  for (let by = 0; by < v.alto; by += 2) {
    for (let bx = 0; bx < v.ancho; bx += 2) {
      const [x, y] = aMesa(v, bx + 1, by + 1)
      let luz = 0
      for (const l of LAMPARAS) luz = Math.max(luz, Math.exp(-((x - l.x) ** 2 + (y - l.y) ** 2) / (2 * ALCANCE * ALCANCE)))
      const escalon = Math.min(ESCALONES, Math.floor((1 - luz) * ESCALONES + BAYER[((by / 2) % 2) * 2 + ((bx / 2) % 2)]))
      if (escalon <= 0) continue
      g.fillStyle = OSCURO[escalon]
      g.fillRect(bx, by, 2, 2)
    }
  }
}

/**
 * La mesa no cambia en toda la partida: se dibuja una vez por tamaño de
 * pantalla en un lienzo aparte y después se copia entera. La trama del paño
 * sola son miles de píxeles sueltos.
 */
let mesaGuardada: { vista: Vista; lienzo: HTMLCanvasElement } | null = null

function mesa(g: G, v: Vista) {
  if (mesaGuardada?.vista !== v) {
    const lienzo = document.createElement('canvas')
    lienzo.width = v.ancho
    lienzo.height = v.alto
    const otro = lienzo.getContext('2d')
    if (!otro) return dibujarMesa(g, v)
    dibujarPiso(otro, v)
    dibujarMesa(otro, v)
    // Arriba y abajo, una franja oscura para que el texto se lea sobre el piso.
    otro.fillStyle = 'rgba(6, 10, 16, 0.72)'
    otro.fillRect(0, 0, v.ancho, v.hudArriba)
    otro.fillRect(0, v.alto - v.hudAbajo, v.ancho, v.hudAbajo)
    mesaGuardada = { vista: v, lienzo }
  }
  g.drawImage(mesaGuardada.lienzo, 0, 0)
}

function dibujarMesa(g: G, v: Vista) {
  const afuera = rectABufer(v, -BORDE, -BORDE, ANCHO + BORDE, ALTO + BORDE)
  const banda = rectABufer(v, -BORDE * 0.42, -BORDE * 0.42, ANCHO + BORDE * 0.42, ALTO + BORDE * 0.42)
  const pano = rectABufer(v, 0, 0, ANCHO, ALTO)

  // La sombra de la mesa sobre el piso: las lámparas están arriba, así que casi debajo.
  g.fillStyle = 'rgba(0, 0, 0, 0.22)'
  g.fillRect(afuera.x - 6, afuera.y - 3, afuera.w + 12, afuera.h + 12)
  g.fillStyle = 'rgba(0, 0, 0, 0.35)'
  g.fillRect(afuera.x - 3, afuera.y - 1, afuera.w + 6, afuera.h + 7)

  // La baranda, con un canto claro arriba y uno oscuro abajo.
  g.fillStyle = PAL.maderaOscura
  g.fillRect(afuera.x - 1, afuera.y - 1, afuera.w + 2, afuera.h + 3)
  g.fillStyle = PAL.madera
  g.fillRect(afuera.x, afuera.y, afuera.w, afuera.h)
  g.fillStyle = PAL.maderaClara
  g.fillRect(afuera.x + 1, afuera.y, afuera.w - 2, 1)
  g.fillRect(afuera.x, afuera.y + 1, 1, afuera.h - 2)
  g.fillStyle = PAL.banda
  g.fillRect(banda.x, banda.y, banda.w, banda.h)
  trama(g, pano.x, pano.y, pano.w, pano.h, PAL.pano, PAL.panoOscuro)
  // La sombra de la banda sobre el paño, del lado de arriba y la izquierda de la pantalla.
  g.fillStyle = 'rgba(0,0,0,0.28)'
  g.fillRect(pano.x, pano.y, pano.w, 1)
  g.fillRect(pano.x, pano.y, 1, pano.h)

  // Los diamantes de la baranda: tres por tramo.
  g.fillStyle = PAL.crema
  const enBaranda = -BORDE * 0.72
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue
    const x = (ANCHO / 8) * i
    for (const y of [enBaranda, ALTO - enBaranda]) {
      const [bx, by] = aBufer(v, x, y)
      g.fillRect(Math.round(bx), Math.round(by), 1, 1)
    }
  }
  for (let i = 1; i < 4; i++) {
    const y = (ALTO / 4) * i
    for (const x of [enBaranda, ANCHO - enBaranda]) {
      const [bx, by] = aBufer(v, x, y)
      g.fillRect(Math.round(bx), Math.round(by), 1, 1)
    }
  }

  // Las troneras: un agujero negro con el canto de la baranda alrededor.
  for (const t of TRONERAS) {
    const [bx, by] = aBufer(v, t.x, t.y)
    const r = Math.max(3, Math.round(t.r * v.s * 0.95))
    disco(g, Math.round(bx), Math.round(by), r + 1, PAL.maderaOscura)
    disco(g, Math.round(bx), Math.round(by), r, PAL.tronera)
  }
}

function pintarBola(g: G, cx: number, cy: number, r: number, id: number) {
  // La sombra, corrida hacia abajo a la derecha, como si la luz viniera de la lámpara.
  disco(g, cx + 1, cy + 1, r, 'rgba(0,0,0,0.45)')
  const i = (id - 1) % 8
  const oscuro = id === 0 ? '#a9b3bd' : id === 8 ? '#05070a' : OSCUROS[i]
  const rayada = esRayada(id)
  const media = Math.max(1, Math.floor(r * 0.5))
  const k = Math.max(1, Math.round(r * 0.45))
  // La luz desplazada y la raya se recortan al mismo disco, píxel a píxel.
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy))
    const blanca = rayada && Math.abs(dy) > media
    for (let dx = -w; dx <= w; dx++) {
      const iluminado = (dx + 0.7) ** 2 + (dy + 0.7) ** 2 <= (r - 0.3) ** 2
      const brillo = (dx === -k && dy === -k) || (r > 4 && ((dx === -k + 1 && dy === -k) || (dx === -k && dy === -k + 1)))
      if (brillo) g.fillStyle = id === 8 ? PAL.tenue : '#ffffff'
      else if (blanca) g.fillStyle = iluminado ? PAL.crema : '#a9b3bd'
      else g.fillStyle = iluminado ? colorDe(id) : oscuro
      g.fillRect(cx + dx, cy + dy, 1, 1)
    }
  }
}

/** Las 16 bolas y sus sombras, en un lienzo transparente del radio actual. */
let bolasGuardadas: { radio: number; lienzo: HTMLCanvasElement } | null = null

function dibujarBola(g: G, v: Vista, b: Bola) {
  const r = radioBola(v)
  const [bx, by] = aBufer(v, b.x, b.y)
  const cx = Math.round(bx)
  const cy = Math.round(by)
  // Un píxel extra a la derecha y abajo para la sombra.
  const lado = 2 * r + 2
  if (bolasGuardadas?.radio !== r) {
    const lienzo = document.createElement('canvas')
    lienzo.width = lado * 16
    lienzo.height = lado
    const otro = lienzo.getContext('2d')
    if (!otro) return pintarBola(g, cx, cy, r, b.id)
    for (let id = 0; id < 16; id++) pintarBola(otro, id * lado + r, r, r, id)
    bolasGuardadas = { radio: r, lienzo }
  }
  g.drawImage(bolasGuardadas.lienzo, b.id * lado, 0, lado, lado, cx - r, cy - r, lado, lado)
}

function dibujarGuia(g: G, v: Vista, m: Motor) {
  const guia = m.guia()
  if (!guia) return
  const r = radioBola(v)
  const [ax, ay] = aBufer(v, m.blanca.x, m.blanca.y)
  const [cx, cy] = aBufer(v, guia.contacto.x, guia.contacto.y)
  const mal = m.tocaMal(guia)
  const color = mal ? PAL.rojo : PAL.crema
  linea(g, ax, ay, cx, cy, color, 4)
  aro(g, Math.round(cx), Math.round(cy), r, color)
  // Por dónde sale cada una: más largo para la tocada, que es lo que importa.
  const largo = 160 * v.s
  if (guia.salidaBola && guia.bola !== null) {
    const o = m.bolas[guia.bola]
    const [ox, oy] = aBufer(v, o.x, o.y)
    const [dx, dy] = direccionEnBufer(v, guia.salidaBola)
    linea(g, ox + dx * (r + 1), oy + dy * (r + 1), ox + dx * (r + largo), oy + dy * (r + largo), color, 1, 1)
  }
  if (guia.salidaBlanca) {
    const [dx, dy] = direccionEnBufer(v, guia.salidaBlanca)
    linea(g, cx + dx * (r + 1), cy + dy * (r + 1), cx + dx * (r + largo * 0.55), cy + dy * (r + largo * 0.55), PAL.suave, 2)
  }
}

function direccionEnBufer(v: Vista, d: { x: number; y: number }): [number, number] {
  return v.girada ? [-d.y, d.x] : [d.x, d.y]
}

/** El taco: punta celeste de tiza, virola, madera clara y la culata oscura. */
function dibujarTaco(g: G, v: Vista, m: Motor) {
  const r = radioBola(v)
  const [bx, by] = aBufer(v, m.blanca.x, m.blanca.y)
  const [dx, dy] = direccionEnBufer(v, { x: Math.cos(m.angulo), y: Math.sin(m.angulo) })
  const separado = r + 2 + m.retroceso * 50 * v.s
  const largo = 430 * v.s
  const tramos: [number, number, string, number][] = [
    [0, 0.02, '#7fd4ff', 1],
    [0.02, 0.05, PAL.crema, 1],
    [0.05, 0.62, '#d8b07a', 2],
    [0.62, 0.66, PAL.crema, 2],
    [0.66, 0.97, '#3a2418', 2],
    [0.97, 1, '#111111', 2],
  ]
  // La sombra primero, corrida como la de las bolas.
  linea(g, bx - dx * separado + 1, by - dy * separado + 2, bx - dx * (separado + largo) + 1, by - dy * (separado + largo) + 2, 'rgba(0,0,0,0.35)', 1, 2)
  for (const [a, b, color, grosor] of tramos) {
    const d0 = separado + largo * a
    const d1 = separado + largo * b
    linea(g, bx - dx * d0, by - dy * d0, bx - dx * d1, by - dy * d1, color, 1, grosor)
  }
}

function dibujarBarra(g: G, v: Vista, fuerza: number) {
  const b = v.barra
  g.fillStyle = PAL.panel
  g.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2)
  g.fillStyle = PAL.borde
  g.fillRect(b.x, b.y, b.w, b.h)
  const largo = b.vertical ? b.h : b.w
  const lleno = Math.round(largo * fuerza)
  // En escalones de tres colores, como un vúmetro.
  for (let i = 0; i < lleno; i += 3) {
    const k = i / largo
    g.fillStyle = k < 0.55 ? PAL.verde : k < 0.82 ? PAL.amarillo : PAL.rojo
    if (b.vertical) g.fillRect(b.x + 1, b.y + b.h - i - 2, b.w - 2, 2)
    else g.fillRect(b.x + i, b.y + 1, 2, b.h - 2)
  }
}

/** Arriba: los dos, con sus bolas; la que ya metieron, apagada. */
function dibujarMarcador(g: G, v: Vista, m: Motor) {
  const y = 12
  const nombres = m.nombres
  for (const j of [0, 1] as const) {
    const turno = m.partida.turno === j && m.fase !== 'fin' && m.fase !== 'menu'
    const izq = j === 0
    const x = izq ? 8 : v.ancho - 8
    const nombre = `${turno && izq ? '> ' : ''}${nombres[j].toUpperCase()}${turno && !izq ? ' <' : ''}`
    texto(g, nombre, x, y, turno ? PAL.verde : PAL.suave, izq ? 'left' : 'right')
    const grupo = m.partida.grupos[j]
    const ids = grupo === 'lisas' ? [1, 2, 3, 4, 5, 6, 7] : grupo === 'rayadas' ? [9, 10, 11, 12, 13, 14, 15] : []
    ids.forEach((id, k) => {
      const enMesa = m.bolas[id].enMesa
      const px = izq ? 12 + k * 8 : v.ancho - 12 - (ids.length - 1 - k) * 8
      if (enMesa && esRayada(id)) {
        disco(g, px, y + 7, 3, PAL.crema)
        g.fillStyle = colorDe(id)
        g.fillRect(px - 3, y + 6, 7, 3)
      } else disco(g, px, y + 7, 3, enMesa ? colorDe(id) : PAL.borde)
    })
    if (grupo && ids.every((id) => !m.bolas[id].enMesa) && m.bolas[8].enMesa) {
      const px = izq ? 12 + ids.length * 8 : v.ancho - 12 - ids.length * 8
      disco(g, px, y + 7, 3, colorDe(8))
    }
  }
}

export function dibujar(g: G, v: Vista, m: Motor) {
  g.clearRect(0, 0, v.ancho, v.alto)
  g.fillStyle = PAL.fondo
  g.fillRect(0, 0, v.ancho, v.alto)
  mesa(g, v)

  if (m.fase === 'colocar' && m.partida.soloCocina) {
    const [x0, y0] = aBufer(v, LINEA_COCINA, 0)
    const [x1, y1] = aBufer(v, LINEA_COCINA, ALTO)
    linea(g, x0, y0, x1, y1, 'rgba(242,242,240,0.35)', 3)
  }

  // La guía va debajo de las bolas: se ve dónde entra sin taparlas.
  const verGuia = m.tacoVisible && (m.fase === 'apuntar' || m.fase === 'golpe' || m.apuntando)
  if (verGuia) dibujarGuia(g, v, m)

  for (const b of m.bolas) if (b.enMesa && b.id !== 0) dibujarBola(g, v, b)
  if (m.blanca.enMesa) dibujarBola(g, v, m.blanca)
  // Con bola en mano, la blanca titila con un aro: se puede mover.
  if (m.fase === 'colocar' && m.humano && Math.floor(performance.now() / 400) % 2 === 0) {
    const [bx, by] = aBufer(v, m.blanca.x, m.blanca.y)
    aro(g, Math.round(bx), Math.round(by), radioBola(v) + 3, PAL.verde)
  }

  if (m.tacoVisible) dibujarTaco(g, v, m)
  dibujarBarra(g, v, m.fase === 'rodando' ? 0 : m.retroceso)
  dibujarMarcador(g, v, m)

  if (m.fase !== 'menu') {
    const filas = renglones(g, m.aviso, v.ancho - 16)
    const y = v.alto - 5 - (filas.length - 1) * PASO_AVISO
    filas.forEach((fila, i) => texto(g, fila, Math.round(v.ancho / 2), y + i * PASO_AVISO, PAL.texto, 'center'))
  }
}

/** Sólo se mide de nuevo al cambiar el aviso, la fuente o el ancho. */
let ultimo: { aviso: string; ancho: number; filas: string[] } | undefined
function renglones(g: G, aviso: string, ancho: number) {
  if (ultimo?.aviso === aviso && ultimo.ancho === ancho) return ultimo.filas
  g.font = LETRA
  const filas: string[] = []
  let fila = ''
  for (const palabra of aviso.split(' ')) {
    const candidata = fila ? fila + ' ' + palabra : palabra
    if (fila && g.measureText(candidata).width > ancho) {
      filas.push(fila)
      fila = palabra
    } else fila = candidata
  }
  filas.push(fila)
  ultimo = { aviso, ancho, filas }
  return filas
}
