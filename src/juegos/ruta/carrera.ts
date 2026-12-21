/**
 * La carrera de RUTA 12, sin React ni DOM: la ruta, el auto propio, los siete
 * rivales, las vueltas y el puesto. Las distancias van en tramos de ruta y lo
 * lateral en medios anchos de asfalto: x = ±1 es el borde. Ver `specs/ruta.md`.
 */

/** Paso máximo de la simulación. */
export const PASO = 1 / 120
export const VUELTAS = 3

/** Velocidad tope en el asfalto y en el pasto, en tramos por segundo. */
export const VMAX = 58
export const VMAX_PASTO = 22
/** Cuánto empuja la curva hacia afuera a fondo, en medios anchos por segundo. */
export const CENTRIFUGA = 2.4
/** Cuánto dobla el volante a fondo, en medios anchos por segundo. */
export const GIRO = 2.1
const ACELERA = 24
const FRENA = 45
const ROCE = 6
/** Pasado esto, el auto ya pisa el pasto. */
export const BORDE = 1.05
/** El alambrado: no se puede ir más lejos. */
export const ALAMBRADO = 2
/** Largo y ancho de un auto, para los choques. */
export const LARGO_AUTO = 1.5
export const ANCHO_AUTO = 0.45
const SEMAFORO = 3

/** Los tramos de la ruta: largo y curva, positiva a la derecha. Empieza y termina derecha, en la meta. */
const TRAMOS: [number, number][] = [
  [120, 0],
  [160, 0.7],
  [60, 0],
  [140, -0.9],
  [80, 0],
  [100, 0.4],
  [120, -0.5],
  [70, 0],
  [150, 1],
  [50, 0],
  [110, -0.7],
  [90, 0.3],
  [100, 0],
]
/** Lo que tarda una curva en entrar y en salir, en tramos. */
const RAMPA = 30

function armarPista() {
  const largo = TRAMOS.reduce((s, [l]) => s + l, 0)
  const curvas = new Float32Array(largo)
  let i = 0
  for (const [l, c] of TRAMOS)
    for (let k = 0; k < l; k++, i++) {
      const r = Math.min(1, k / RAMPA, (l - k) / RAMPA)
      curvas[i] = c * r * r * (3 - 2 * r)
    }
  return curvas
}

export const PISTA = armarPista()
export const LARGO = PISTA.length

/** La curva bajo una distancia cualquiera, también de otras vueltas. */
export function curvaEn(pos: number) {
  const entero = Math.floor(pos)
  const i = ((entero % LARGO) + LARGO) % LARGO
  const f = pos - entero
  return PISTA[i] + (PISTA[(i + 1) % LARGO] - PISTA[i]) * f
}

export interface Auto {
  pos: number
  x: number
  v: number
}

export interface Rival extends Auto {
  /** La velocidad que lleva en lo derecho. */
  base: number
  /** El carril al que va. */
  carril: number
  color: string
}

export interface Mandos {
  /** De -1 (izquierda) a 1 (derecha). */
  doblar: number
  acelera: boolean
  frena: boolean
}

export type Evento = 'cuenta' | 'largada' | 'choque' | 'vuelta' | 'llegada'

export interface Carrera {
  fase: 'largada' | 'corriendo' | 'llegada'
  /** Lo que falta para la largada, en segundos. */
  semaforo: number
  /** El tiempo de carrera, desde la largada. */
  t: number
  /** Reloj del dibujo, desde el semáforo hasta el final del festejo. */
  reloj: number
  yo: Auto
  rivales: Rival[]
  /** El tiempo en que se cerró cada vuelta. */
  vueltas: number[]
  /** El puesto con que se cruzó la meta. */
  final: number | null
  /** Lo que dura el sacudón de un choque. */
  sacudon: number
  /** Si el auto anda por el pasto: el dibujo lo hace temblar. */
  enPasto: boolean
}

const COLORES = ['#e0b020', '#2d6bd6', '#00e5a0', '#b48cff', '#ff8a3d', '#5ec8ff', '#f2f2f0']
const BASES = [53, 55, 52, 57, 51, 56, 54]

export function nuevaCarrera(): Carrera {
  // La grilla, de a dos; el propio sale último y en el medio.
  const rivales = COLORES.map((color, i) => {
    const carril = i % 2 ? 0.5 : -0.5
    return { pos: 2.5 * (1 + Math.floor(i / 2)), x: carril, v: 0, base: BASES[i], carril, color }
  })
  return {
    fase: 'largada',
    semaforo: SEMAFORO,
    t: 0,
    reloj: 0,
    yo: { pos: 0, x: 0, v: 0 },
    rivales,
    vueltas: [],
    final: null,
    sacudon: 0,
    enPasto: false,
  }
}

/** El puesto de ahora: uno más que los rivales que van adelante. */
export function puesto(c: Carrera) {
  if (c.final !== null) return c.final
  let p = 1
  for (const r of c.rivales) if (r.pos > c.yo.pos) p++
  return p
}

/** La vuelta en que se va, de 1 a VUELTAS. */
export const vueltaActual = (c: Carrera) => Math.min(VUELTAS, Math.floor(Math.max(0, c.yo.pos) / LARGO) + 1)

/** Velocidad en el tablero. */
export const kmh = (v: number) => Math.round(v * 4)

function moverYo(c: Carrera, m: Mandos, dt: number, eventos: Evento[]) {
  const yo = c.yo
  const fuera = Math.abs(yo.x) > BORDE
  c.enPasto = fuera && yo.v > 1
  const tope = fuera ? VMAX_PASTO : VMAX

  if (c.fase === 'llegada') yo.v = Math.max(0, yo.v - 20 * dt)
  else if (m.frena) yo.v -= FRENA * dt
  else if (m.acelera) yo.v += ACELERA * (1 - yo.v / VMAX) * dt
  else yo.v -= ROCE * dt
  // En el pasto se frena hasta su tope; no se corta de golpe.
  if (yo.v > tope) yo.v = Math.max(tope, yo.v - 45 * dt)
  yo.v = Math.max(0, yo.v)

  const doblar = c.fase === 'llegada' ? Math.max(-1, Math.min(1, -yo.x)) : Math.max(-1, Math.min(1, m.doblar))
  const rapidez = yo.v / VMAX
  yo.x += doblar * GIRO * Math.min(1, yo.v / 25) * dt
  yo.x -= curvaEn(yo.pos) * CENTRIFUGA * rapidez * rapidez * dt
  if (Math.abs(yo.x) > ALAMBRADO) {
    yo.x = Math.sign(yo.x) * ALAMBRADO
    yo.v = Math.max(0, yo.v - 60 * dt)
  }

  yo.pos += yo.v * dt
  if (c.fase !== 'corriendo') return
  // Contra las vueltas ya cerradas: un choque que lo tira atrás de la meta no la cuenta dos veces.
  if (Math.floor(yo.pos / LARGO) > c.vueltas.length) {
    c.vueltas.push(c.t)
    if (c.vueltas.length >= VUELTAS) {
      c.final = puesto(c)
      c.fase = 'llegada'
      eventos.push('llegada')
    } else eventos.push('vuelta')
  }
}

function moverRival(c: Carrera, r: Rival, dt: number) {
  const yo = c.yo
  const adelante = yo.pos - r.pos
  // Si el propio le tapa el carril, se abre para el otro lado.
  if (c.fase !== 'largada' && adelante > 0 && adelante < 6 && Math.abs(yo.x - r.x) < ANCHO_AUTO * 1.4)
    r.carril = yo.x > 0 ? -0.55 : 0.55
  const quiere = c.fase === 'largada' ? 0 : r.base * (1 - 0.1 * Math.abs(curvaEn(r.pos)))
  r.v += Math.max(-30 * dt, Math.min(14 * dt, quiere - r.v))
  r.x += Math.max(-0.6 * dt, Math.min(0.6 * dt, r.carril - r.x))
  r.pos += r.v * dt
}

function choques(c: Carrera, eventos: Evento[]) {
  const yo = c.yo
  for (const r of c.rivales) {
    const dz = r.pos - yo.pos
    if (Math.abs(dz) >= LARGO_AUTO || Math.abs(r.x - yo.x) >= ANCHO_AUTO) continue
    if (dz > 0) {
      // Se le da de atrás: queda pegado detrás y más lento.
      yo.pos = r.pos - LARGO_AUTO
      yo.v = Math.min(yo.v, r.v * 0.8)
    } else {
      r.pos = yo.pos - LARGO_AUTO
      r.v = Math.min(r.v, yo.v * 0.8)
    }
    // Y los dos se abren un poco.
    const lado = Math.sign(yo.x - r.x) || 1
    yo.x += lado * 0.08
    if (c.sacudon <= 0) eventos.push('choque')
    c.sacudon = 0.35
  }
}

/** Avanza `dt` en pasos de hasta PASO, actualizando los mandos en cada uno. */
export function avanzar(c: Carrera, mandos: Mandos | ((dt: number) => Mandos), dt: number): Evento[] {
  const eventos: Evento[] = []
  let falta = Math.min(0.1, Math.max(0, dt))
  while (falta > 1e-9) {
    const h = Math.min(PASO, falta)
    falta -= h
    c.reloj += h
    const m = typeof mandos === 'function' ? mandos(h) : mandos
    if (c.fase === 'largada') {
      const antes = Math.ceil(c.semaforo)
      c.semaforo -= h
      if (c.semaforo <= 0) {
        c.semaforo = 0
        c.fase = 'corriendo'
        eventos.push('largada')
      } else if (Math.ceil(c.semaforo) < antes) eventos.push('cuenta')
    } else if (c.fase === 'corriendo') c.t += h
    if (c.fase !== 'largada') {
      moverYo(c, m, h, eventos)
      for (const r of c.rivales) moverRival(c, r, h)
      choques(c, eventos)
    }
    c.sacudon = Math.max(0, c.sacudon - h)
  }
  return eventos
}

/** El tiempo de cada vuelta, a partir de los cruces de meta. */
export function tiemposDeVuelta(c: Carrera) {
  return c.vueltas.map((t, i) => t - (i ? c.vueltas[i - 1] : 0))
}

/** `1:23.45` */
export function cronometro(s: number) {
  const min = Math.floor(s / 60)
  return `${min}:${(s - min * 60).toFixed(2).padStart(5, '0')}`
}

/**
 * Un piloto que compensa la curva que viene y vuelve al medio: maneja la
 * carrera de muestra del menú y la de los tests. `torpeza`, de 0 a 1, le saca
 * mano en las curvas.
 */
export function piloto(c: Carrera, torpeza = 0): Mandos {
  const r = c.yo.v / VMAX
  const empuje = (curvaEn(c.yo.pos + 2) * CENTRIFUGA * r * r) / GIRO
  return { doblar: Math.max(-1, Math.min(1, empuje * (1 - torpeza) - c.yo.x * 1.5)), acelera: true, frena: false }
}
