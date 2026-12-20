import { AUTO, COLORES_AUTO } from '../../scene/pantallas/juego'
import { azar, circulo, PAL, rect, texto, type Lienzo } from '../../scene/pantallas/pincel'
import { ANCHO_AUTO, LARGO, VUELTAS, cronometro, curvaEn, kmh, puesto, vueltaActual, type Carrera, type Mandos } from './carrera'
import { LEJOS, altura, coberturaFranja, giroRecorrido, modulo, posicionGota, profundidad } from './proyeccion'
import type { Vista } from './vista'

/**
 * RUTA 12 en el lienzo: la misma ruta, el mismo cielo y el mismo tablero que
 * la pantalla de la PC gamer (`pantallas/juego.ts`), pero con la carrera de
 * verdad. Seudo 3D: un renglón de pasto, banquina y asfalto por fila.
 */

/** A qué profundidad va el auto propio, y la del renglón de abajo de todo. */
const Z_AUTO = 4.4
const Z_ABAJO = 3.85
/** Cuánto dobla la ruta en pantalla por unidad de curva. */
const CURVADO = 0.0073
const CIELO = ['#07041a', '#0d0726', '#160a33', '#220d40', '#33124d', '#4a1a58']
const OSCURO_RIVAL = '#1a1420'

interface Geometria {
  horizonte: number
  /** y = horizonte + k / z. */
  k: number
  /** Medio ancho de ruta en píxeles: ancho / z. */
  ancho: number
  /** La profundidad y el medio ancho de cada renglón de ruta. */
  zFila: Float32Array
  medioFila: Float32Array
  bordeFila: Float32Array
  estrellas: [number, number, number][]
  gotas: { x: number; y: number; velocidad: number; largo: number }[]
  edificios: { x: number; w: number; h: number }[]
  largoCiudad: number
}

let guardada: { vista: Vista; geo: Geometria } | null = null

function geometria(v: Vista): Geometria {
  if (guardada?.vista === v) return guardada.geo
  const horizonte = Math.round(v.alto * 0.39)
  const k = Z_ABAJO * (v.alto - horizonte)
  const ancho = Math.min(0.95 * v.alto, 0.6 * v.ancho) * Z_ABAJO
  const zFila = new Float32Array(v.alto)
  const medioFila = new Float32Array(v.alto)
  const bordeFila = new Float32Array(v.alto + 1)
  for (let y = horizonte; y <= v.alto; y++) bordeFila[y] = profundidad(k, y, horizonte)
  for (let y = horizonte; y < v.alto; y++) {
    zFila[y] = profundidad(k, y + 0.5, horizonte)
    medioFila[y] = ancho / zFila[y]
  }
  const r = azar(77)
  const estrellas = Array.from({ length: Math.round((26 * v.ancho) / 256) }, () => [Math.floor(r() * v.ancho), Math.floor(r() * (horizonte - 14)), r()] as [number, number, number])
  const rg = azar(173)
  const gotas = Array.from({ length: Math.round((28 * v.ancho * v.alto) / (256 * 128)) }, () => ({
    x: rg() * (v.ancho + 20),
    y: rg() * (v.alto + 20),
    velocidad: (0.65 + rg() * 0.7) * v.alto,
    largo: 2 + Math.floor(rg() * 3),
  }))
  const re = azar(5)
  const alto = v.alto / 128
  const edificios: Geometria['edificios'] = []
  for (let x = 0; x < v.ancho * 2; ) {
    const w = Math.round((8 + Math.floor(re() * 16)) * alto)
    edificios.push({ x, w, h: Math.round((6 + Math.floor(re() * 18)) * alto) })
    x += w + 1
  }
  const ultimo = edificios[edificios.length - 1]
  const geo = { horizonte, k, ancho, zFila, medioFila, bordeFila, estrellas, gotas, edificios, largoCiudad: ultimo.x + ultimo.w + 1 }
  guardada = { vista: v, geo }
  return geo
}

/** Cuánto se corre la ruta hacia el costado a cada profundidad entera. */
const corrimiento = new Float32Array(LEJOS + 2)

function prepararCurvas(desde: number) {
  let dx = 0
  let x = 0
  for (let n = 0; n < corrimiento.length; n++) {
    corrimiento[n] = x
    const curva = curvaEn(desde + n + 0.5) * CURVADO
    x += dx + curva / 2
    dx += curva
  }
}

function corrimientoEn(z: number) {
  const i = Math.min(LEJOS, Math.floor(z))
  const f = z - i
  return corrimiento[i] * (1 - f) + corrimiento[i + 1] * f
}

/** La misma silueta a todas las distancias, con filtrado al reducirla. */
const sprites = new Map<string, HTMLCanvasElement>()

function auto(g: Lienzo, cx: number, abajo: number, ancho: number, color: string | null, frena: boolean) {
  const clave = `${color ?? 'propio'}:${frena}`
  let sprite = sprites.get(clave)
  if (!sprite) {
    sprite = g.canvas.ownerDocument.createElement('canvas')
    sprite.width = AUTO[0].length
    sprite.height = AUTO.length
    const pincel = sprite.getContext('2d')!
    for (let f = 0; f < AUTO.length; f++) {
      const fila = AUTO[f]
      for (let k = 0; k < fila.length; k++) {
        const c = fila[k]
        if (c === '.') continue
        let tinta = COLORES_AUTO[c]
        if (c === 'l' && frena) tinta = '#ffffff'
        else if (color && c === 'c') tinta = color
        else if (color && c === 'o') tinta = OSCURO_RIVAL
        pincel.fillStyle = tinta
        pincel.fillRect(k, f, 1, 1)
      }
    }
    sprites.set(clave, sprite)
  }
  const alto = ancho * sprite.height / sprite.width
  g.imageSmoothingEnabled = ancho < sprite.width
  g.drawImage(sprite, cx - ancho / 2, abajo - alto, ancho, alto)
}

function cielo(g: Lienzo, v: Vista, geo: Geometria, t: number, pos: number) {
  const { horizonte } = geo
  CIELO.forEach((color, k) => rect(g, 0, Math.floor((k * horizonte) / CIELO.length), v.ancho, Math.ceil(horizonte / CIELO.length) + 1, color))
  for (const [x, y, brillo] of geo.estrellas) {
    g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 2 + brillo * 9)
    rect(g, x, y, 1, 1, brillo > 0.7 ? PAL.crema : '#7f7aa8')
  }
  g.globalAlpha = 1
  const largo = geo.largoCiudad
  const corre = modulo(giroRecorrido(pos) * 0.9 * v.alto / 210, largo)
  for (const vuelta of [0, largo])
    for (const e of geo.edificios) {
      const x = Math.round(e.x - corre + vuelta)
      if (x > v.ancho || x + e.w < 0) continue
      rect(g, x, horizonte - e.h, e.w, e.h, '#120a22')
      for (let wy = 2; wy < e.h - 2; wy += 3)
        for (let wx = 2; wx < e.w - 2; wx += 3) if ((wx * 7 + wy * 13 + e.x) % 5 === 0) rect(g, x + wx, horizonte - e.h + wy, 1, 1, '#ffd23f')
    }
}

/** Paleta intermedia para las franjas que ocupan menos de un píxel de alto. */
function tonos(a: number[], b: number[]) {
  return Array.from({ length: 17 }, (_, i) => `rgb(${a.map((n, k) => Math.round(n + (b[k] - n) * i / 16)).join(',')})`)
}

const PASTO = tonos([14, 53, 32], [11, 42, 23])
const ASFALTO = tonos([37, 37, 46], [42, 42, 52])
const BANQUINA = tonos([200, 40, 60], [216, 216, 222])

/** Redondea los dos extremos juntos: el ancho solo puede dejar huecos. */
function franja(g: Lienzo, izquierda: number, derecha: number, y: number, color: string) {
  const x = Math.round(izquierda)
  g.fillStyle = color
  g.fillRect(x, y, Math.round(derecha) - x, 1)
}

function ruta(g: Lienzo, v: Vista, geo: Geometria, c: Carrera, camara: number, base: number) {
  for (let y = geo.horizonte; y < v.alto; y++) {
    const z = geo.zFila[y]
    const medio = geo.medioFila[y]
    const centro = v.ancho / 2 + (corrimientoEn(z) - base - c.yo.x) * medio
    const cerca = geo.bordeFila[y + 1] + camara
    const lejos = geo.bordeFila[y] + camara
    const par = coberturaFranja(cerca, lejos)
    const tono = Math.round(par * 16)
    g.fillStyle = PASTO[tono]
    g.fillRect(0, y, v.ancho, 1)
    const banquina = medio * 0.14
    franja(g, centro - medio - banquina, centro + medio + banquina, y, BANQUINA[tono])
    franja(g, centro - medio, centro + medio, y, ASFALTO[tono])

    // Huellas mojadas y líneas finas de borde, ancladas al ancho de la ruta.
    for (const lado of [-1, 1]) {
      const huella = centro + lado * medio * 0.66
      franja(g, huella - medio * 0.09, huella + medio * 0.09, y, '#222631')
      const borde = centro + lado * medio * 0.96
      const linea = medio * 0.025
      franja(g, borde - linea, borde + linea, y, '#858895')
    }
    g.globalAlpha = par * Math.min(1, medio * 0.03)
    const linea = Math.max(0.5, medio * 0.015)
    franja(g, centro - medio / 3 - linea, centro - medio / 3 + linea, y, '#b8b8c4')
    franja(g, centro + medio / 3 - linea, centro + medio / 3 + linea, y, '#b8b8c4')
    g.globalAlpha = 1

    // La meta también se filtra por fila: cuatro hileras en dos tramos.
    const meta = Math.floor(lejos / LARGO) * LARGO
    if (cerca < meta + 2 && lejos > meta && lejos > cerca) {
      const paso = medio / 4
      for (let fila = 0; fila < 4; fila++) {
        const solape = Math.max(0, Math.min(lejos, meta + (fila + 1) / 2) - Math.max(cerca, meta + fila / 2))
        if (!solape) continue
        g.globalAlpha = solape / (lejos - cerca)
        for (let q = fila % 2; q < 8; q += 2) franja(g, centro - medio + q * paso, centro - medio + (q + 1) * paso, y, PAL.crema)
      }
      g.globalAlpha = 1
    }
  }
}

function lluvia(g: Lienzo, v: Vista, geo: Geometria, t: number) {
  g.fillStyle = '#9baed7'
  g.globalAlpha = 0.45
  for (const gota of geo.gotas) {
    const { x, y } = posicionGota(gota.x, gota.y, gota.velocidad, t, v.ancho, v.alto)
    for (let s = 0; s < gota.largo; s++) g.fillRect(Math.floor(x) - s, Math.floor(y) + s * 2, 1, 2)
  }
  g.globalAlpha = 1
}

function semaforo(g: Lienzo, v: Vista, c: Carrera) {
  const cx = Math.round(v.ancho / 2)
  const y = 40
  const prendidas = c.fase === 'largada' ? 3 - Math.ceil(c.semaforo) + 1 : 3
  const verde = c.fase !== 'largada'
  rect(g, cx - 26, y - 8, 52, 16, '#0a0a0e')
  for (let i = 0; i < 3; i++) circulo(g, cx - 16 + i * 16, y, 5, i < prendidas ? (verde ? PAL.verde : PAL.rojo) : '#2a2030')
  const letrero = verde ? 'YA' : String(Math.ceil(c.semaforo))
  texto(g, letrero, cx, y + 34, verde ? PAL.verde : PAL.crema, 3, 'centro')
}

/** Con los botones del dedo abajo, la velocidad sube debajo del cronómetro. */
function tablero(g: Lienzo, v: Vista, c: Carrera, velocidadArriba: boolean) {
  const w = v.ancho
  texto(g, 'POS', 6, 11, PAL.suave)
  texto(g, `${puesto(c)}/8`, 6, 27, PAL.crema, 2)
  texto(g, `VUELTA ${vueltaActual(c)}/${VUELTAS}`, w - 6, 11, PAL.suave, 1, 'der')
  const enVuelta = c.t - (c.vueltas.at(-1) ?? 0)
  texto(g, cronometro(c.fase === 'llegada' ? (c.vueltas.at(-1) ?? 0) : enVuelta), w - 6, 21, PAL.amarillo, 1, 'der')
  const y = velocidadArriba ? 44 : v.alto - 6
  texto(g, String(kmh(c.yo.v)), w - 30, y, PAL.crema, 2, 'der')
  texto(g, 'KM/H', w - 6, y, PAL.suave, 1, 'der')
  texto(g, 'RUTA 12', w / 2, 11, PAL.amarillo, 1, 'centro')
}

export function dibujar(g: Lienzo, v: Vista, c: Carrera, mandos: Mandos, conTablero: boolean, conDedo = false) {
  const geo = geometria(v)
  const t = c.reloj
  const camara = c.yo.pos - Z_AUTO
  prepararCurvas(camara)
  const base = corrimientoEn(Z_AUTO)
  cielo(g, v, geo, t, c.yo.pos)
  ruta(g, v, geo, c, camara, base)

  // Los rivales, de lejos a cerca; los que van más cerca que el propio, después de él.
  const cerca = (z: number) => altura(geo.k, z, geo.horizonte)
  const rivales = c.rivales
    .map((r) => ({ r, z: r.pos - camara }))
    .filter(({ z }) => z > 1.6 && z < LEJOS)
    .sort((a, b) => b.z - a.z)
  const pintar = (r: (typeof rivales)[number]) => {
    const medio = geo.ancho / r.z
    const cx = v.ancho / 2 + (corrimientoEn(r.z) - base + r.r.x - c.yo.x) * medio
    g.globalAlpha = Math.min(1, (LEJOS - r.z) / 30)
    auto(g, cx, cerca(r.z), ANCHO_AUTO * medio, r.r.color, false)
    g.globalAlpha = 1
  }
  for (const r of rivales) if (r.z > Z_AUTO) pintar(r)

  const medioAuto = geo.ancho / Z_AUTO
  const tiembla = Math.sin(t * 70) * 2 * Math.min(1, c.sacudon / 0.35)
  const salta = c.enPasto ? Math.sin(t * 35) * Math.min(1, c.yo.v / 22) : 0
  auto(g, v.ancho / 2 + mandos.doblar * 2 + tiembla, cerca(Z_AUTO) + salta, ANCHO_AUTO * medioAuto, null, mandos.frena && c.yo.v > 1)

  for (const r of rivales) if (r.z <= Z_AUTO) pintar(r)

  lluvia(g, v, geo, t)
  if (!conTablero) return
  tablero(g, v, c, conDedo)
  if (c.fase === 'largada' || (c.fase === 'corriendo' && c.t < 1)) semaforo(g, v, c)
  if (c.fase === 'llegada') texto(g, 'LLEGADA', v.ancho / 2, geo.horizonte - 8, PAL.verde, 3, 'centro')
}
