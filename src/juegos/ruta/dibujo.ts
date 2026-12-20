import { AUTO, COLORES_AUTO } from '../../scene/pantallas/juego'
import { azar, circulo, PAL, rect, texto, type Lienzo } from '../../scene/pantallas/pincel'
import { ANCHO_AUTO, LARGO, VUELTAS, cronometro, curvaEn, kmh, puesto, vueltaActual, type Carrera, type Mandos } from './carrera'
import type { Vista } from './vista'

/**
 * RUTA 12 en el lienzo: la misma ruta, el mismo cielo y el mismo tablero que
 * la pantalla de la PC gamer (`pantallas/juego.ts`), pero con la carrera de
 * verdad. Seudo 3D: un renglón de pasto, banquina y asfalto por fila.
 */

/** A qué profundidad va el auto propio, y la del renglón de abajo de todo. */
const Z_AUTO = 4.4
const Z_ABAJO = 3.85
/** Largo de cada franja de color, en tramos. */
const TRAMO = 7
/** Cuánto dobla la ruta en pantalla por unidad de curva. */
const CURVADO = 0.0073
/** Hasta dónde se dibuja la ruta, en tramos. */
const LEJOS = 200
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
  estrellas: [number, number, number][]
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
  for (let y = horizonte; y < v.alto; y++) {
    zFila[y] = Math.min(LEJOS, k / (y - horizonte + 1))
    medioFila[y] = ancho / zFila[y]
  }
  const r = azar(77)
  const estrellas = Array.from({ length: Math.round((26 * v.ancho) / 256) }, () => [Math.floor(r() * v.ancho), Math.floor(r() * (horizonte - 14)), r()] as [number, number, number])
  const re = azar(5)
  const alto = v.alto / 128
  const edificios: Geometria['edificios'] = []
  for (let x = 0; x < v.ancho * 2; ) {
    const w = Math.round((8 + Math.floor(re() * 16)) * alto)
    edificios.push({ x, w, h: Math.round((6 + Math.floor(re() * 18)) * alto) })
    x += w + 1
  }
  const ultimo = edificios[edificios.length - 1]
  const geo = { horizonte, k, ancho, zFila, medioFila, estrellas, edificios, largoCiudad: ultimo.x + ultimo.w + 1 }
  guardada = { vista: v, geo }
  return geo
}

/** Lo que se corre la ciudad con las curvas: se acumula de un cuadro al otro. */
let ciudad = 0
/** Cuánto se corre la ruta hacia el costado a cada profundidad entera. */
const corrimiento = new Float32Array(LEJOS + 2)

function prepararCurvas(desde: number) {
  let dx = 0
  let x = 0
  for (let n = 0; n < corrimiento.length; n++) {
    corrimiento[n] = x
    dx += curvaEn(desde + n) * CURVADO
    x += dx
  }
}

function corrimientoEn(z: number) {
  const i = Math.min(LEJOS, Math.floor(z))
  const f = z - i
  return corrimiento[i] * (1 - f) + corrimiento[i + 1] * f
}

/** El auto de la pantalla, de atrás y a cualquier tamaño. Si es chico, un bloque con las luces. */
function auto(g: Lienzo, cx: number, abajo: number, ancho: number, color: string | null, frena: boolean) {
  const p = ancho / AUTO[0].length
  const alto = AUTO.length * p
  if (ancho < 9) {
    const w = Math.max(3, Math.round(ancho))
    const h = Math.max(2, Math.round(ancho * 0.45))
    rect(g, cx - w / 2, abajo - h, w, h, color ?? COLORES_AUTO.c)
    const luz = Math.max(1, Math.round(w / 6))
    rect(g, cx - w / 2, abajo - h * 0.55, luz, Math.max(1, h * 0.25), '#ff4d6d')
    rect(g, cx + w / 2 - luz, abajo - h * 0.55, luz, Math.max(1, h * 0.25), '#ff4d6d')
    return
  }
  const x0 = cx - ancho / 2
  const y0 = abajo - alto
  for (let f = 0; f < AUTO.length; f++) {
    const fila = AUTO[f]
    for (let k = 0; k < fila.length; k++) {
      const c = fila[k]
      if (c === '.') continue
      let tinta = COLORES_AUTO[c]
      if (c === 'l' && frena) tinta = '#ffffff'
      else if (color && c === 'c') tinta = color
      else if (color && c === 'o') tinta = OSCURO_RIVAL
      const xa = Math.round(x0 + k * p)
      const ya = Math.round(y0 + f * p)
      g.fillStyle = tinta
      g.fillRect(xa, ya, Math.round(x0 + (k + 1) * p) - xa, Math.round(y0 + (f + 1) * p) - ya)
    }
  }
}

function cielo(g: Lienzo, v: Vista, geo: Geometria, t: number) {
  const { horizonte } = geo
  CIELO.forEach((color, k) => rect(g, 0, Math.floor((k * horizonte) / CIELO.length), v.ancho, Math.ceil(horizonte / CIELO.length) + 1, color))
  for (const [x, y, brillo] of geo.estrellas) if (Math.sin(t * 2 + brillo * 9) > -0.6) rect(g, x, y, 1, 1, brillo > 0.7 ? PAL.crema : '#7f7aa8')
  const largo = geo.largoCiudad
  const corre = ((ciudad % largo) + largo) % largo
  for (const vuelta of [0, largo])
    for (const e of geo.edificios) {
      const x = Math.round(e.x - corre + vuelta)
      if (x > v.ancho || x + e.w < 0) continue
      rect(g, x, horizonte - e.h, e.w, e.h, '#120a22')
      for (let wy = 2; wy < e.h - 2; wy += 3)
        for (let wx = 2; wx < e.w - 2; wx += 3) if ((wx * 7 + wy * 13 + e.x) % 5 === 0) rect(g, x + wx, horizonte - e.h + wy, 1, 1, '#ffd23f')
    }
}

function ruta(g: Lienzo, v: Vista, geo: Geometria, c: Carrera, camara: number, base: number) {
  for (let y = geo.horizonte; y < v.alto; y++) {
    const z = geo.zFila[y]
    const medio = geo.medioFila[y]
    const centro = v.ancho / 2 + (corrimientoEn(z) - base - c.yo.x) * medio
    const donde = z + camara
    const par = ((Math.floor(donde / TRAMO) % 2) + 2) % 2 === 0
    g.fillStyle = par ? '#0b2a17' : '#0e3520'
    g.fillRect(0, y, v.ancho, 1)
    const banquina = medio * 0.14
    rect(g, centro - medio - banquina, y, (medio + banquina) * 2, 1, par ? '#d8d8de' : '#c8283c')
    rect(g, centro - medio, y, medio * 2, 1, par ? '#2a2a34' : '#25252e')
    // La meta: un damero de dos tramos de largo.
    const enVuelta = ((donde % LARGO) + LARGO) % LARGO
    if (enVuelta < 2) {
      const cuadros = 8
      const paso = (medio * 2) / cuadros
      const fila = Math.floor(enVuelta * 2) % 2
      for (let q = 0; q < cuadros; q++) if ((q + fila) % 2 === 0) rect(g, centro - medio + q * paso, y, paso, 1, PAL.crema)
    } else if (par) {
      const linea = Math.max(1, medio * 0.03)
      rect(g, centro - medio / 3 - linea / 2, y, linea, 1, '#b8b8c4')
      rect(g, centro + medio / 3 - linea / 2, y, linea, 1, '#b8b8c4')
    }
  }
}

function lluvia(g: Lienzo, v: Vista, t: number) {
  const r = azar(Math.floor(t * 12))
  const gotas = Math.round((28 * v.ancho * v.alto) / (256 * 128))
  g.fillStyle = '#6e7fae'
  for (let k = 0; k < gotas; k++) {
    const x = Math.floor(r() * (v.ancho + 20))
    const y = Math.floor(r() * v.alto)
    for (let s = 0; s < 4; s++) g.fillRect(x - s, y + s * 2, 1, 2)
  }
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

export function dibujar(g: Lienzo, v: Vista, c: Carrera, mandos: Mandos, t: number, dt: number, conTablero: boolean, conDedo = false) {
  const geo = geometria(v)
  const camara = c.yo.pos - Z_AUTO
  prepararCurvas(camara)
  const base = corrimientoEn(Z_AUTO)
  ciudad += curvaEn(c.yo.pos) * c.yo.v * dt * 0.9

  cielo(g, v, geo, t)
  ruta(g, v, geo, c, camara, base)

  // Los rivales, de lejos a cerca; los que van más cerca que el propio, después de él.
  const cerca = (z: number) => geo.horizonte + geo.k / z
  const rivales = c.rivales
    .map((r) => ({ r, z: r.pos - camara }))
    .filter(({ z }) => z > 1.6 && z < LEJOS)
    .sort((a, b) => b.z - a.z)
  const pintar = (r: (typeof rivales)[number]) => {
    const medio = geo.ancho / r.z
    const cx = v.ancho / 2 + (corrimientoEn(r.z) - base + r.r.x - c.yo.x) * medio
    auto(g, cx, cerca(r.z), ANCHO_AUTO * medio, r.r.color, false)
  }
  for (const r of rivales) if (r.z > Z_AUTO) pintar(r)

  const medioAuto = geo.ancho / Z_AUTO
  const tiembla = c.sacudon > 0 ? Math.sin(t * 70) * 2 : 0
  const salta = c.enPasto && Math.floor(t * 20) % 2 ? -1 : 0
  auto(g, v.ancho / 2 + mandos.doblar * 2 + tiembla, cerca(Z_AUTO) + salta, ANCHO_AUTO * medioAuto, null, mandos.frena && c.yo.v > 1)

  for (const r of rivales) if (r.z <= Z_AUTO) pintar(r)

  lluvia(g, v, t)
  if (!conTablero) return
  tablero(g, v, c, conDedo)
  if (c.fase === 'largada' || (c.fase === 'corriendo' && c.t < 1)) semaforo(g, v, c)
  if (c.fase === 'llegada') texto(g, 'LLEGADA', v.ancho / 2, geo.horizonte - 8, PAL.verde, 3, 'centro')
}
