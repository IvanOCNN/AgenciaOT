import { t as traducir } from '../../idioma'
import { azar, circulo, PAL, rect, texto, type Lienzo } from '../../scene/pantallas/pincel'
import { ANCHO_AUTO, LARGO, VUELTAS, cronometro, curvaEn, curvaPorVenir, distanciaEnPista, kmh, puesto, vueltaActual, type Carrera, type Mandos } from './carrera'
import { pintarAuto, spray } from './autos'
import { objetosEn, pintarObjeto, PASO_BANQUINA } from './banquina'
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
  const monte = modulo(giroRecorrido(pos) * 0.32 * v.alto / 210, largo)
  for (const vuelta of [0, largo])
    for (const e of geo.edificios) {
      const x = Math.round(e.x - monte + vuelta)
      if (x > v.ancho || x + e.w < 0) continue
      const h = Math.round(e.h * 0.65)
      rect(g, x, horizonte - h - 6, e.w + 2, h + 6, '#241538')
      rect(g, x + 2, horizonte - h - 8, Math.max(1, e.w - 5), 3, '#241538')
    }
  for (const vuelta of [0, largo])
    for (const e of geo.edificios) {
      const x = Math.round(e.x - corre + vuelta)
      if (x > v.ancho || x + e.w < 0) continue
      rect(g, x, horizonte - e.h, e.w, e.h, '#120a22')
      rect(g, x + 1, horizonte - e.h + 1, 2, e.h - 1, '#201431')
      if (e.h > v.alto * 0.19) rect(g, x + Math.round(e.w / 2), horizonte - e.h - 4, 1, 4, '#6e3c55')
      for (let wy = 2; wy < e.h - 2; wy += 3)
        for (let wx = 2; wx < e.w - 2; wx += 3) if ((wx * 7 + wy * 13 + e.x) % 5 === 0) rect(g, x + wx, horizonte - e.h + wy, 1, 1, wx % 2 ? '#e2a65e' : '#9a83c1')
    }
  // El monte bajo corta la base de los edificios y pasa por delante de la ciudad.
  const vegetacion = modulo(giroRecorrido(pos) * 1.4 * v.alto / 210, largo)
  for (const vuelta of [0, largo])
    for (const e of geo.edificios) {
      const x = Math.round(e.x - vegetacion + vuelta)
      if (x > v.ancho || x + e.w < 0) continue
      const h = Math.max(2, Math.round(e.h * 0.16))
      rect(g, x, horizonte - h, e.w + 1, h, '#102526')
      rect(g, x + 2, horizonte - h - 2, Math.max(2, Math.round(e.w * 0.62)), 2, '#102526')
    }
}

/** Paleta intermedia para las franjas que ocupan menos de un píxel de alto. */
function tonos(a: number[], b: number[]) {
  return Array.from({ length: 17 }, (_, i) => `rgb(${a.map((n, k) => Math.round(n + (b[k] - n) * i / 16)).join(',')})`)
}

const PASTO = tonos([14, 53, 32], [11, 42, 23])
const ASFALTO = tonos([37, 37, 46], [42, 42, 52])
const BANQUINA = tonos([132, 38, 55], [180, 175, 181])
const LUZ = tonos([45, 45, 55], [57, 56, 68])
const HUELLA = tonos([38, 40, 51], [48, 49, 62])
const TIERRA = tonos([32, 48, 36], [39, 58, 43])

/** Redondea los dos extremos juntos: el ancho solo puede dejar huecos. */
function franja(g: Lienzo, izquierda: number, derecha: number, y: number, color: string) {
  const x = Math.round(izquierda)
  g.fillStyle = color
  g.fillRect(x, y, Math.round(derecha) - x, 1)
}

function ruta(g: Lienzo, v: Vista, geo: Geometria, c: Carrera, camara: number, base: number, xCamara: number) {
  for (let y = geo.horizonte; y < v.alto; y++) {
    const z = geo.zFila[y]
    const medio = geo.medioFila[y]
    const centro = v.ancho / 2 + (corrimientoEn(z) - base - xCamara) * medio
    const cerca = geo.bordeFila[y + 1] + camara
    const lejos = geo.bordeFila[y] + camara
    const par = coberturaFranja(cerca, lejos)
    const tono = Math.round(par * 16)
    g.fillStyle = PASTO[tono]
    g.fillRect(0, y, v.ancho, 1)
    const banquina = medio * 0.14
    franja(g, centro - medio * 1.28, centro + medio * 1.28, y, TIERRA[tono])
    franja(g, centro - medio - banquina, centro + medio + banquina, y, BANQUINA[tono])
    franja(g, centro - medio, centro + medio, y, ASFALTO[tono])

    // El haz del auto ilumina el pavimento que queda por delante.
    const haz = medio * Math.min(0.96, 0.54 + z * 0.016)
    const ejeLuz = v.ancho / 2 + (c.yo.x - xCamara + c.giro * 0.14) * medio
    const izq = Math.max(centro - medio, ejeLuz - haz)
    const der = Math.min(centro + medio, ejeLuz + haz)
    if (z < 38 && der > izq) {
      g.globalAlpha = Math.min(1, (38 - z) / 18)
      franja(g, izq, der, y, LUZ[tono])
      g.globalAlpha = 1
    }
    // Huellas mojadas y líneas finas de borde, ancladas al ancho de la ruta.
    for (const lado of [-1, 1]) {
      const huella = centro + lado * medio * 0.66
      franja(g, huella - medio * 0.09, huella + medio * 0.09, y, HUELLA[tono])
      const borde = centro + lado * medio * 0.96
      const linea = medio * 0.025
      franja(g, borde - linea, borde + linea, y, '#858895')
      // Charcos largos y angostos: la cobertura evita destellos de un solo cuadro.
      if (medio > 12) {
        const agua = coberturaFranja(cerca + lado * 4, lejos + lado * 4, 11)
        const charco = centro + lado * medio * 0.82
        g.globalAlpha = agua * 0.32
        franja(g, charco - medio * 0.035, charco + medio * 0.035, y, '#8290a6')
        g.globalAlpha = 1
      }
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
  const letrero = verde ? traducir('YA', 'GO', 'VAI') : String(Math.ceil(c.semaforo))
  texto(g, letrero, cx, y + 34, verde ? PAL.verde : PAL.crema, 3, 'centro')
}

/** Con los botones del dedo abajo, la velocidad sube debajo del cronómetro. */
function tablero(g: Lienzo, v: Vista, c: Carrera, velocidadArriba: boolean) {
  const w = v.ancho
  texto(g, 'POS', 6, 11, PAL.suave)
  texto(g, `${puesto(c)}/8`, 6, 27, PAL.crema, 2)
  texto(g, `${traducir('VUELTA', 'LAP', 'VOLTA')} ${vueltaActual(c)}/${VUELTAS}`, w - 6, 11, PAL.suave, 1, 'der')
  const enVuelta = c.t - (c.vueltas.at(-1) ?? 0)
  texto(g, cronometro(c.fase === 'llegada' ? (c.vueltas.at(-1) ?? 0) : enVuelta), w - 6, 21, PAL.amarillo, 1, 'der')
  const y = velocidadArriba ? 44 : v.alto - 6
  texto(g, String(kmh(c.yo.v)), w - 30, y, PAL.crema, 2, 'der')
  texto(g, 'KM/H', w - 6, y, PAL.suave, 1, 'der')
  const llenas = Math.round(c.yo.v / 58 * 12)
  for (let i = 0; i < 12; i++) rect(g, w - 66 + i * 5, y - 19, 4, 3, i >= llenas ? '#342e42' : i < 9 ? PAL.celeste : PAL.naranja)
  texto(g, 'RUTA 12', w / 2, 11, PAL.amarillo, 1, 'centro')
  const curva = curvaPorVenir(c.yo.pos, 24)
  if (c.enPasto) texto(g, traducir('PASTO', 'GRASS', 'GRAMA'), 6, 40, PAL.amarillo)
  else if (Math.abs(curva) > 0.85 && c.yo.v > 53) {
    const aviso = traducir('CURVA', 'TURN', 'CURVA')
    texto(g, curva > 0 ? `${aviso} >` : `< ${aviso}`, 6, 40, PAL.naranja)
  }
}

export function dibujar(g: Lienzo, v: Vista, c: Carrera, mandos: Mandos, conTablero: boolean, conDedo = false) {
  const geo = geometria(v)
  const t = c.reloj
  const camara = c.yo.pos - Z_AUTO
  prepararCurvas(camara)
  const base = corrimientoEn(Z_AUTO)
  // La cámara cede un poco al volante; el auto conserva su posición en la ruta.
  const xCamara = c.yo.x - c.giro * 0.05
  cielo(g, v, geo, t, c.yo.pos)
  ruta(g, v, geo, c, camara, base, xCamara)

  // Los rivales, de lejos a cerca; los que van más cerca que el propio, después de él.
  const cerca = (z: number) => altura(geo.k, z, geo.horizonte)
  const rivales = c.rivales
    .map((r, i) => ({ r, i, z: distanciaEnPista(c.yo.pos, r.pos) + Z_AUTO }))
    .filter(({ z }) => z > 1.6 && z < LEJOS)
  const pintar = (r: (typeof rivales)[number]) => {
    const medio = geo.ancho / r.z
    const cx = v.ancho / 2 + (corrimientoEn(r.z) - base + r.r.x - xCamara) * medio
    g.globalAlpha = Math.min(1, (LEJOS - r.z) / 30)
    pintarAuto(g, cx, cerca(r.z), ANCHO_AUTO * medio, r.r.color, r.i % 3, r.r.v < r.r.base * 0.9, (r.r.carril - r.r.x) * 2)
    g.globalAlpha = 1
  }
  // Los elementos de banquina y los autos comparten el orden de profundidad.
  const elementos: { z: number; pintar: () => void }[] = rivales.map((r) => ({ z: r.z, pintar: () => pintar(r) }))
  for (let pos = Math.ceil((camara + 3.2) / PASO_BANQUINA) * PASO_BANQUINA; pos < camara + LEJOS; pos += PASO_BANQUINA) {
    const z = pos - camara
    const medio = geo.ancho / z
    if (medio < 6.44) continue
    const centro = v.ancho / 2 + (corrimientoEn(z) - base - xCamara) * medio
    const objetos = objetosEn(pos)
    elementos.push({ z, pintar: () => {
      g.globalAlpha = Math.min(1, (medio - 6.44) / 5)
      for (const objeto of objetos) pintarObjeto(g, objeto, centro + objeto.x * medio, cerca(z), medio)
      g.globalAlpha = 1
    } })
  }

  const medioAuto = geo.ancho / Z_AUTO
  const tiembla = Math.sin(t * 70) * 2 * Math.min(1, c.sacudon / 0.35)
  const salta = c.enPasto ? Math.sin(t * 35) * Math.min(1, c.yo.v / 22) : 0
  elementos.push({ z: Z_AUTO, pintar: () => {
    const cx = v.ancho / 2 + (c.yo.x - xCamara) * medioAuto + tiembla
    const abajo = cerca(Z_AUTO) + salta
    const ancho = ANCHO_AUTO * medioAuto
    pintarAuto(g, cx, abajo, ancho, '#d62839', 0, c.frenando || (mandos.frena && c.yo.v > 1), c.giro / 1.6)
    spray(g, cx, abajo, ancho, t, c.yo.v, c.enPasto)
  } })
  elementos.sort((a, b) => b.z - a.z)
  for (const elemento of elementos) elemento.pintar()

  lluvia(g, v, geo, t)
  if (!conTablero) return
  tablero(g, v, c, conDedo)
  if (c.fase === 'largada' || (c.fase === 'corriendo' && c.t < 1)) semaforo(g, v, c)
  if (c.fase === 'llegada') texto(g, traducir('LLEGADA', 'FINISH', 'CHEGADA'), v.ancho / 2, geo.horizonte - 8, PAL.verde, 3, 'centro')
}
