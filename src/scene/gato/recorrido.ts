/**
 * El recorrido del gato: por dónde camina, dónde se para y qué hace en cada
 * parada. **Todo es función del tiempo**: `estadoDelGato(t)` dice dónde está,
 * hacia dónde mira y qué clips suenan con qué peso. No guarda estado, así que
 * se prueba sin WebGL y el sitio no acumula errores. Ver `specs/gato.md`.
 *
 * Coordenadas de three, en metros: x y z sobre el piso. El rumbo es el de
 * `Integrante`: `atan2(dx, dz)`, con el gato mirando a +Z cuando vale 0.
 *
 * Sin imports a propósito: lo leen también los scripts de Node
 * (`scripts/gato/ver-recorrido.mjs`, `muestras-del-gato.mjs`).
 */

export type Clip = 'caminar' | 'parado' | 'sentarse' | 'sentado' | 'lamerse' | 'acostarse' | 'durmiendo' | 'estirarse'

/** Lo que dura cada clip, en segundos: lo mismo que `CLIPS` en `animar-gato.py`. */
export const DURACION: Record<Clip, number> = {
  caminar: 1.0,
  parado: 3.0,
  sentarse: 1.4,
  sentado: 4.0,
  lamerse: 4.4,
  acostarse: 1.6,
  durmiendo: 6.0,
  estirarse: 2.8,
}

/** Los que dan la vuelta; los otros son transiciones y se quedan en su último cuadro. */
export const EN_BUCLE: Record<Clip, boolean> = {
  caminar: true,
  parado: true,
  sentarse: false,
  sentado: true,
  lamerse: true,
  acostarse: false,
  durmiendo: true,
  estirarse: false,
}

/** Lo que avanza el cuerpo en un ciclo de `caminar` (`PASO` en `animar-gato.py`). */
export const PASO = 0.3
/** La velocidad de crucero, m/s: con ésta las patas que pisan no patinan. */
export const VELOCIDAD = PASO / DURACION.caminar
/** Lo que tarda en arrancar y en frenar. Mientras, el ciclo se frena con él: tampoco patina. */
export const RAMPA = 0.6
/** El fundido entre un clip y el siguiente, en segundos. */
export const FUNDIDO = 0.25

export interface Punto {
  x: number
  z: number
}

/**
 * **El camino es una sola curva cerrada.** Puntos unidos por rectas, con las
 * esquinas redondeadas por arcos de `radio`: el rumbo nunca salta y el gato
 * no gira en el lugar. Las paradas caen sobre las rectas, así que se para
 * mirando hacia donde venía caminando.
 */
export interface Esquina extends Punto {
  /** El radio del arco de esta esquina; se achica si no entra. */
  radio?: number
}

/** Un paso del programa de una parada. */
export interface Paso {
  clip: Clip
  /** Cuántas vueltas (los de bucle) o 1 (las transiciones). */
  veces?: number
  /** Para un clip de bucle, segundos en lugar de vueltas. */
  segundos?: number
  /** Al revés: `sentarse` al revés es levantarse; `acostarse`, incorporarse. */
  reves?: boolean
}

export interface Parada {
  id: string
  /** En qué recta del camino (la que sale de la esquina `tramo`) y en qué parte de ella, de 0 a 1. */
  tramo: number
  en: number
  programa: Paso[]
}

const RADIO = 0.45

/**
 * El camino, medido contra el estudio publicado: `gato.test.ts` prueba que no
 * pisa ningún mueble ni a nadie, y `ver-recorrido.mjs` lo dibuja sobre el plano.
 * Va de la PC gamer al pool, al living (entra al hueco de la tele y vuelve),
 * por detrás de la isla a la cocina y por el medio otra vez a la gamer.
 */
export const CAMINO: Esquina[] = [
  { x: -0.72, z: 3.02 },
  { x: 3.55, z: 3.9, radio: 0.4 },
  { x: 3.7, z: 0.6 },
  // Frente al sillón da una vuelta en el claro de arriba de la mesa ratona: el hueco
  // de abajo es más angosto que lo que el gato necesita para girar.
  { x: 5.55, z: -0.45, radio: 0.35 },
  { x: 5.55, z: -1.3, radio: 0.35 },
  { x: 4.75, z: -1.3, radio: 0.35 },
  { x: 4.75, z: -0.55, radio: 0.3 },
  { x: 2.6, z: -2.75 },
  { x: -2.7, z: -2.75 },
  { x: -4.0, z: -2.85, radio: 0.4 },
  { x: -3.8, z: 0.2 },
  // Entra de tres cuartos al primer plano, ya orientado hacia la cámara.
  { x: -1.31, z: 2.06, radio: .38 },
  { x: -1.84, z: 3.2, radio: .35 },
]

const LAMERSE: Paso[] = [
  { clip: 'parado', segundos: 1.2 },
  { clip: 'sentarse' },
  { clip: 'sentado', segundos: 3 },
  { clip: 'lamerse', veces: 2 },
  { clip: 'sentado', segundos: 4 },
  { clip: 'lamerse' },
  { clip: 'sentado', segundos: 2.5 },
  { clip: 'sentarse', reves: true },
  { clip: 'parado', segundos: 0.8 },
]

export const PARADAS: Parada[] = [
  {
    // Al lado de la PC gamer, donde sale el aire tibio de la torre: ahí duerme.
    id: 'gamer',
    tramo: 0,
    en: 0.46,
    programa: [
      { clip: 'parado', segundos: 1 },
      { clip: 'sentarse' },
      { clip: 'sentado', segundos: 2 },
      { clip: 'lamerse' },
      { clip: 'acostarse' },
      { clip: 'durmiendo', veces: 6 },
      { clip: 'acostarse', reves: true },
      { clip: 'sentado', segundos: 2 },
      { clip: 'sentarse', reves: true },
      { clip: 'estirarse' },
      { clip: 'parado', segundos: 0.6 },
    ],
  },
  {
    // Contra la punta de la mesa de pool, mirando a la ciudad.
    id: 'pool',
    tramo: 1,
    en: 0.6,
    programa: [
      { clip: 'parado', segundos: 2.4 },
      { clip: 'sentarse' },
      { clip: 'sentado', segundos: 6 },
      { clip: 'lamerse' },
      { clip: 'sentado', segundos: 2 },
      { clip: 'sentarse', reves: true },
      { clip: 'parado', segundos: 0.8 },
    ],
  },
  // En el living, entre la tele y la mesa ratona, de espaldas a la pared: mira al pool.
  { id: 'living', tramo: 4, en: 0.5, programa: LAMERSE },
  // En la cocina, al costado de la barra: espera que caiga algo.
  { id: 'cocina', tramo: 8, en: 0.92, programa: LAMERSE.slice(0, 5).concat([{ clip: 'sentarse', reves: true }, { clip: 'estirarse' }, { clip: 'parado', segundos: 0.5 }]) },
  // Entre los escritorios y la gamer, lo más cerca que pasa de la cámara de Inicio: ahí
  // arranca cada visita, así lo primero que se ve es el gato lamiéndose en primer plano.
  { id: 'inicio', tramo: 11, en: 0.5, programa: LAMERSE },
]

/** La parada donde arranca cada visita. */
export const ARRANQUE = 'inicio'

// --------------------------------------------------------------------------
// La curva
// --------------------------------------------------------------------------

type Pieza =
  | { tipo: 'recta'; desde: Punto; hasta: Punto; largo: number; tramo: number }
  | { tipo: 'arco'; centro: Punto; radio: number; a0: number; da: number; largo: number }

export interface Curva {
  piezas: Pieza[]
  /** Dónde empieza cada pieza, en metros desde el principio. */
  inicio: number[]
  largo: number
}

const resta = (a: Punto, b: Punto): Punto => ({ x: a.x - b.x, z: a.z - b.z })
const largoDe = (v: Punto) => Math.hypot(v.x, v.z)
const unir = (v: Punto, k = 1 / largoDe(v)): Punto => ({ x: v.x * k, z: v.z * k })

/** Arma la curva cerrada: rectas entre esquinas, cada esquina redondeada por su arco. */
export function armarCurva(esquinas: Esquina[]): Curva {
  const n = esquinas.length
  // Para cada esquina: dónde entra y dónde sale el arco.
  const arcos = esquinas.map((p, i) => {
    const prev = esquinas[(i + n - 1) % n]
    const next = esquinas[(i + 1) % n]
    const d0 = unir(resta(p, prev))
    const d1 = unir(resta(next, p))
    const giro = Math.atan2(d0.x * d1.z - d0.z * d1.x, d0.x * d1.x + d0.z * d1.z)
    const tan = Math.tan(Math.abs(giro) / 2)
    // El arco no puede comerse más de la mitad de cada recta.
    const lim = Math.min(largoDe(resta(p, prev)), largoDe(resta(next, p))) / 2
    const radio = Math.min(p.radio ?? RADIO, tan > 1e-6 ? lim / tan : Infinity)
    const corte = radio * tan
    const entra = { x: p.x - d0.x * corte, z: p.z - d0.z * corte }
    const sale = { x: p.x + d1.x * corte, z: p.z + d1.z * corte }
    // El centro, a la izquierda o a la derecha según para dónde dobla.
    const lado = Math.sign(giro) || 1
    const normal = { x: -d0.z * lado, z: d0.x * lado }
    const centro = { x: entra.x + normal.x * radio, z: entra.z + normal.z * radio }
    const a0 = Math.atan2(entra.z - centro.z, entra.x - centro.x)
    return { entra, sale, centro, radio, a0, da: giro, largo: Math.abs(giro) * radio }
  })
  const piezas: Pieza[] = []
  for (let i = 0; i < n; i++) {
    const a = arcos[i]
    if (a.largo > 1e-9) piezas.push({ tipo: 'arco', centro: a.centro, radio: a.radio, a0: a.a0, da: a.da, largo: a.largo })
    const b = arcos[(i + 1) % n]
    piezas.push({ tipo: 'recta', desde: a.sale, hasta: b.entra, largo: largoDe(resta(b.entra, a.sale)), tramo: i })
  }
  const inicio: number[] = []
  let s = 0
  for (const p of piezas) {
    inicio.push(s)
    s += p.largo
  }
  return { piezas, inicio, largo: s }
}

export interface Lugar extends Punto {
  rumbo: number
}

/** El punto de la curva a `s` metros del principio (da la vuelta), con su rumbo. */
export function enLaCurva(c: Curva, s: number): Lugar {
  s = ((s % c.largo) + c.largo) % c.largo
  let i = c.piezas.length - 1
  while (i > 0 && c.inicio[i] > s) i--
  const p = c.piezas[i]
  const u = p.largo > 0 ? (s - c.inicio[i]) / p.largo : 0
  if (p.tipo === 'recta') {
    const d = resta(p.hasta, p.desde)
    return { x: p.desde.x + d.x * u, z: p.desde.z + d.z * u, rumbo: Math.atan2(d.x, d.z) }
  }
  const a = p.a0 + p.da * u
  const x = p.centro.x + p.radio * Math.cos(a)
  const z = p.centro.z + p.radio * Math.sin(a)
  // La tangente: la derivada del círculo, en el sentido del giro.
  const sg = Math.sign(p.da)
  const tx = -Math.sin(a) * sg
  const tz = Math.cos(a) * sg
  return { x, z, rumbo: Math.atan2(tx, tz) }
}

/** Dónde cae una parada sobre la curva, en metros desde el principio. */
export function sDeParada(c: Curva, parada: Parada): number {
  const i = c.piezas.findIndex((p) => p.tipo === 'recta' && p.tramo === parada.tramo)
  if (i < 0) throw new Error(`la parada ${parada.id} pide el tramo ${parada.tramo}, que no existe`)
  return c.inicio[i] + c.piezas[i].largo * parada.en
}

// --------------------------------------------------------------------------
// El horario: cuándo camina, cuándo se para y qué clip suena
// --------------------------------------------------------------------------

/** Un tramo del horario en que suena un solo clip. */
export interface Tramo {
  t0: number
  t1: number
  clip: Clip
  reves: boolean
  /** Si camina: dónde empieza y dónde termina sobre la curva. */
  s0?: number
  s1?: number
}

export interface Horario {
  tramos: Tramo[]
  periodo: number
  /** El segundo de la vuelta en que llega a cada parada. */
  llegadas: Record<string, number>
  curva: Curva
  /** Las paradas con que se armó: `estadoDelGato` dice en cuál está. */
  paradas: Parada[]
}

const duracionDe = (p: Paso) =>
  p.segundos ?? (EN_BUCLE[p.clip] ? (p.veces ?? 1) * DURACION[p.clip] : DURACION[p.clip])

/**
 * Los metros recorridos a `t` segundos de arrancar un tramo de `largo` metros
 * que dura `dur`: arranca y frena con `RAMPA` de aceleración pareja.
 */
export function recorrido(t: number, largo: number): number {
  const dur = largo / VELOCIDAD + RAMPA
  t = Math.min(Math.max(t, 0), dur)
  const a = VELOCIDAD / RAMPA
  if (t < RAMPA) return 0.5 * a * t * t
  if (t > dur - RAMPA) return largo - 0.5 * a * (dur - t) ** 2
  return 0.5 * a * RAMPA * RAMPA + VELOCIDAD * (t - RAMPA)
}

export const tiempoDeCaminar = (largo: number) => largo / VELOCIDAD + RAMPA

export function armarHorario(camino: Esquina[] = CAMINO, paradas: Parada[] = PARADAS): Horario {
  const curva = armarCurva(camino)
  const orden = [...paradas].sort((a, b) => sDeParada(curva, a) - sDeParada(curva, b))
  const tramos: Tramo[] = []
  const llegadas: Record<string, number> = {}
  let t = 0
  orden.forEach((parada, i) => {
    llegadas[parada.id] = t
    for (const paso of parada.programa) {
      const dur = duracionDe(paso)
      tramos.push({ t0: t, t1: t + dur, clip: paso.clip, reves: !!paso.reves })
      t += dur
    }
    const s0 = sDeParada(curva, parada)
    let s1 = sDeParada(curva, orden[(i + 1) % orden.length])
    if (s1 <= s0) s1 += curva.largo
    const dur = tiempoDeCaminar(s1 - s0)
    tramos.push({ t0: t, t1: t + dur, clip: 'caminar', reves: false, s0, s1 })
    t += dur
  })
  return { tramos, periodo: t, curva, paradas, llegadas }
}

export interface Capa {
  clip: Clip
  /** El segundo del clip que se ve. */
  tiempo: number
  peso: number
}

export interface EstadoGato extends Lugar {
  capas: Capa[]
  /** El id de la parada en la que está, o `null` caminando. */
  parada: string | null
  /** Metros por segundo en este instante. */
  velocidad: number
}

/** El segundo del clip a `dt` segundos de empezado un tramo. */
function tiempoDeClip(tramo: Tramo, dt: number): number {
  const d = DURACION[tramo.clip]
  if (tramo.s0 !== undefined && tramo.s1 !== undefined) {
    // Caminando, el ciclo va con la distancia: en las rampas se frena con el cuerpo.
    return (recorrido(dt, tramo.s1 - tramo.s0) / PASO) * d % d
  }
  if (EN_BUCLE[tramo.clip]) return ((dt % d) + d) % d
  const u = Math.min(Math.max(dt, 0), d)
  return tramo.reves ? d - u : u
}

/** El tramo que suena a `t` (ya dentro del período). */
function buscar(h: Horario, t: number): number {
  let lo = 0
  let hi = h.tramos.length - 1
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1
    if (h.tramos[m].t0 <= t) lo = m
    else hi = m - 1
  }
  return lo
}

/** Dónde está el gato y qué hace a los `t` segundos. Da la vuelta al período. */
export function estadoDelGato(h: Horario, t: number): EstadoGato {
  t = ((t % h.periodo) + h.periodo) % h.periodo
  const i = buscar(h, t)
  const tramo = h.tramos[i]
  const dt = t - tramo.t0
  let s: number
  let velocidad = 0
  let parada: string | null = null
  if (tramo.s0 !== undefined && tramo.s1 !== undefined) {
    const largo = tramo.s1 - tramo.s0
    s = tramo.s0 + recorrido(dt, largo)
    velocidad = (recorrido(dt + 0.01, largo) - recorrido(dt - 0.01, largo)) / 0.02
  } else {
    // Parado: donde terminó el último tramo caminando.
    let j = i
    while (h.tramos[j].s1 === undefined) j = (j - 1 + h.tramos.length) % h.tramos.length
    s = h.tramos[j].s1!
    parada = paradaEn(h, s)
  }
  const lugar = enLaCurva(h.curva, s)
  const capas: Capa[] = [{ clip: tramo.clip, tiempo: tiempoDeClip(tramo, dt), peso: 1 }]
  if (dt < FUNDIDO) {
    // El anterior se apaga mientras entra éste. Sigue corriendo: un bucle da la vuelta, una transición se queda al final.
    const previo = h.tramos[(i - 1 + h.tramos.length) % h.tramos.length]
    const w = dt / FUNDIDO
    capas[0].peso = w
    capas.push({ clip: previo.clip, tiempo: tiempoDeClip(previo, previo.t1 - previo.t0 + dt), peso: 1 - w })
  }
  return { ...lugar, capas, parada, velocidad }
}

function paradaEn(h: Horario, s: number): string | null {
  const c = h.curva
  for (const p of h.paradas) {
    const sp = sDeParada(c, p)
    if (Math.abs(((s - sp) % c.largo + c.largo) % c.largo) < 1e-6 || Math.abs(s - sp - c.largo) < 1e-6) return p.id
  }
  return null
}

// --------------------------------------------------------------------------
// La gente: el gato no pasa por encima de nadie
// --------------------------------------------------------------------------

/**
 * Alrededor de cada puesto, un círculo que el gato no pisa: la silla, las
 * piernas y los pies de quien está ahí. El centro sale del `.glb` (el Empty).
 */
export const GENTE: { puesto: string; radio: number }[] = [
  { puesto: 'puesto_isla', radio: 0.8 },
  { puesto: 'puesto_gamer', radio: 0.75 },
  { puesto: 'puesto_sillon', radio: 0.9 },
]

/**
 * La cocina de atrás de la barra es de Fabricio: hace el café, rodea la isla
 * entre ella y la heladera y se sienta en `banqueta_1`, de cara al estudio.
 * Ver `specs/personajes.md`, "Fabricio en la cocina".
 */
export const COCINA = { x0: -8.2, x1: -4.3, z0: -5.2, z1: -1.05 }

// --------------------------------------------------------------------------
// Las alfombras: el gato camina por arriba, no adentro
// --------------------------------------------------------------------------

/** Las dos alfombras del estudio (`sup_alfombra`), en metros de three. */
export const ALFOMBRAS = [
  { x0: -2.6, x1: 1.4, z0: -2.6, z1: 1.8 },
  { x0: 3.9, x1: 7.3, z0: -4.1, z1: -0.9 },
]
export const ALTO_ALFOMBRA = 0.012

/** A qué alto está el piso en un punto; sube de a poco en el borde, como sube la pata. */
export function altoDelPiso(p: Punto): number {
  let alto = 0
  for (const a of ALFOMBRAS) {
    // Cuánto adentro está, en metros: negativo afuera.
    const adentro = Math.min(p.x - a.x0, a.x1 - p.x, p.z - a.z0, a.z1 - p.z)
    const k = Math.min(1, Math.max(0, (adentro + 0.08) / 0.16))
    alto = Math.max(alto, ALTO_ALFOMBRA * k * k * (3 - 2 * k))
  }
  return alto
}
