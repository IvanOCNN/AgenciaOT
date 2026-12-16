import type { Lugar } from './lugares'

/**
 * **Encuadres a prueba, detrás de `?camaras=a|b|c`.** Sin la perilla el sitio
 * usa los de `estudio.ts` y nada de esto corre. El criterio, las medidas y lo
 * que queda por decidir están en `specs/camaras.md`.
 *
 * Cada encuadre cuelga de un `puesto_*` o de una `vista_*` del .glb: si el
 * puesto se corre unos centímetros al rehornear, la cámara se corre con él.
 */

export type Juego = 'a' | 'b' | 'c'

const parametros = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

const pedido = parametros?.get('camaras')
export const juego: Juego | null = pedido === 'a' || pedido === 'b' || pedido === 'c' ? pedido : null

/** Cómo se mueve la cámara: el viaje entre lugares y el paralaje con el mouse. */
export interface Movimiento {
  /** Cuánto acompaña al mouse de costado, en metros. */
  paralaje: number
  /** Y cuánto hacia arriba y abajo, como fracción de lo anterior. */
  paralajeVertical: number
  /** Cuánto dura el viaje, en segundos. */
  viaje: number
}

/** El de hoy. Por qué 18 cm, en `CamaraLugares.tsx`. */
export const MOVIMIENTO_HOY: Movimiento = { paralaje: 0.18, paralajeVertical: 0.6, viaje: 1.6 }

/**
 * El de los encuadres cercanos. A 150 px por metro, 18 cm corren a la persona
 * 27 px; a 400 serían 72, y eso ya es manejar la cámara. 7 cm deja los mismos
 * 27 px. Sólo de costado: con la cámara baja, subirla y bajarla hamaca el piso.
 */
export const MOVIMIENTO_CERCA: Movimiento = { paralaje: 0.07, paralajeVertical: 0, viaje: 1.25 }

export const movimiento: Movimiento = juego ? MOVIMIENTO_CERCA : MOVIMIENTO_HOY

/** El FOV de siempre, vertical. Un lugar sin `fov` usa éste. */
export const FOV = 75
/** Más que esto deforma los bordes como un ojo de pez. */
const TOPE_FOV = 100

/**
 * El FOV vertical para un aspecto dado. Apaisado, el del lugar. Parado se abre
 * hasta que entren esos mismos grados de costado, sin pasar el tope: con 75 es
 * la cuenta de siempre (75° verticales dejaban ~40 de costado).
 */
export function fovVertical(fov: number, aspecto: number) {
  const rad = (fov * Math.PI) / 180
  const necesario = (2 * Math.atan(Math.tan(rad / 2) / aspecto) * 180) / Math.PI
  return Math.min(TOPE_FOV, Math.max(fov, necesario))
}

/** Cuánto se levanta el viaje sobre la recta, por metro. Por qué, en `CamaraLugares.tsx`. */
export const ALTO_ARCO = 0.18

/** Un ease in-out de toda la vida: arranca quieto y llega quieto. */
export function suavizar(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

type Punto = [number, number, number]

/** Dónde se para la cámara de un lugar, dado el punto que mira. La cuenta de `CamaraLugares`. */
export function posicionDe(lugar: Pick<Lugar, 'distancia' | 'altura' | 'giro'>, mira: Punto): Punto {
  return [mira[0] + Math.sin(lugar.giro) * lugar.distancia, mira[1] + lugar.altura, mira[2] + Math.cos(lugar.giro) * lugar.distancia]
}

/** Por dónde pasa el viaje de `a` a `b` cuando lleva `t` (0 a 1, ya suavizado). */
export function puntoDelViaje(a: Punto, b: Punto, t: number): Punto {
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const control: Punto = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + largo * ALTO_ARCO, (a[2] + b[2]) / 2]
  const u = 1 - t
  return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * t * control[i] + t * t * b[i]) as Punto
}

/** Lo que no cambia de un juego a otro: el nombre en el menú y la sección que abre. */
const INICIO = { id: 'inicio', nombre: 'Inicio' }
const SERVICIOS = { id: 'servicios', nombre: 'Servicios', seccion: 'servicios' }
const EQUIPO = { id: 'equipo', nombre: 'Equipo', seccion: 'equipo' }

/**
 * El estudio entero, más bajo y más cerrado que el de hoy: la cámara a 1,25 m
 * y casi horizontal, desde el rincón de la biblioteca. Entran los cuatro.
 */
const GENERAL: Omit<Lugar, 'id' | 'nombre'> = {
  detalle: 'El estudio entero, con la ciudad al fondo',
  ancla: { objeto: 'vista_inicio', offset: [-0.8, 0.5, -0.5] },
  distancia: 9.823,
  altura: -0.25,
  giro: -0.9008,
  fov: 60,
  miraHorneada: [0.7, 1.5, -2.0],
  parado: { fov: 46 },
}

/*
  Los tres juegos. Los números salen de calibrar con `scripts/ver-camaras.mjs`
  y `?medir#plano=`; al lado de cada uno, los píxeles por metro que deja sobre
  la persona a 1600 × 900. `parado` con sólo `fov`: la misma cámara, más cerrada.
*/
export const encuadres: Record<Juego, Lugar[]> = {
  // (a) Inicio sigue siendo la vista general; Servicios y Equipo, plano cercano.
  a: [
    { ...INICIO, ...GENERAL },
    {
      // El sillón entero de tres cuartos, desde al lado de la tele. 347 px/m.
      ...SERVICIOS,
      detalle: 'El estar, con la tele',
      ancla: { objeto: 'puesto_sillon', offset: [-0.54, 0.83, -0.1] },
      distancia: 3.538,
      altura: 0.35,
      giro: -0.7454,
      fov: 38,
      parado: { fov: 26 },
    },
    {
      // De frente, por sobre los monitores, con la cocina y quien se hace el café atrás. 395 px/m.
      ...EQUIPO,
      detalle: 'La oficina, con la cocina atrás',
      ancla: { objeto: 'puesto_isla', offset: [-0.15, 0.95, -0.12] },
      distancia: 3.397,
      altura: 0.35,
      giro: 0.7438,
      fov: 40,
      parado: { fov: 26 },
    },
  ],

  // (b) Las tres son planos cercanos; el estudio entero pasa a una cuarta vista.
  b: [
    {
      // La PC gamer de perfil, con el pool, el estar y la ciudad detrás. 445 px/m.
      // Desde el otro lado se veían la isla y la cocina, pero el viaje a
      // Estudio pasaba por encima de quien juega.
      ...INICIO,
      detalle: 'La PC gamer, con la ciudad al fondo',
      ancla: { objeto: 'puesto_gamer', offset: [0.8, 0.79, -0.97] },
      distancia: 3.669,
      altura: 0.25,
      giro: -1.2663,
      fov: 42,
      miraHorneada: [0.8, 1.0, 3.0],
      // Parada mira a la persona: apaisada está en el tercio derecho y no entraba.
      parado: { ancla: { objeto: 'puesto_gamer', offset: [0.5, 0.69, -0.02] }, distancia: 3.167, altura: 0.3, giro: -1.7775, fov: 36, miraHorneada: [0.5, 0.9, 3.95] },
    },
    {
      // Más cerca y más de frente que (a): la persona y el sillón, nada más. 419 px/m.
      ...SERVICIOS,
      detalle: 'En el sillón',
      ancla: { objeto: 'puesto_sillon', offset: [-0.04, 0.83, 0] },
      distancia: 3.023,
      altura: 0.3,
      giro: -0.9736,
      fov: 40,
      parado: { fov: 26 },
    },
    {
      // De costado iba acá, pero el viaje desde Servicios pasaba por las lámparas de la isla.
      // Por sobre el hombro: lo que hay en pantalla, y la PC gamer al fondo. 453 px/m.
      ...EQUIPO,
      detalle: 'La isla, por sobre el hombro',
      ancla: { objeto: 'puesto_isla', offset: [0.05, 0.95, 0.08] },
      distancia: 2.64,
      altura: 0.2,
      giro: -2.2219,
      fov: 40,
      parado: { fov: 26 },
    },
    // Abre la sección de Inicio: no tiene contenido propio.
    { id: 'estudio', nombre: 'Estudio', seccion: 'inicio', ...GENERAL },
  ],

  // (c) Intermedia: Inicio es un plano medio de la oficina; las otras dos, cercanos de perfil.
  c: [
    {
      // Desde la biblioteca: la isla y la PC gamer enteras, el pool y el estar al fondo. 215 y 182 px/m.
      ...INICIO,
      detalle: 'La oficina, de la isla a la PC gamer',
      ancla: { objeto: 'puesto_isla', offset: [1.25, 1, 2.38] },
      distancia: 5.523,
      altura: 0.3,
      giro: -1.4801,
      fov: 50,
      miraHorneada: [0, 1.0, 1.0],
      parado: { ancla: { objeto: 'puesto_isla', offset: [0, 0.95, 0.03] }, distancia: 3.705, altura: 0.3, giro: -1.0165, fov: 30, miraHorneada: [-1.25, 0.95, -1.35] },
    },
    {
      // De perfil, a lo largo del sillón, con los ventanales del fondo. 375 px/m.
      ...SERVICIOS,
      detalle: 'El estar, de perfil',
      ancla: { objeto: 'puesto_sillon', offset: [-0.24, 0.83, 0] },
      distancia: 3.256,
      altura: 0.25,
      giro: -0.1853,
      fov: 40,
      parado: { fov: 26 },
    },
    {
      // De costado, con las pantallas a la vista y los ventanales atrás. 435 px/m.
      ...EQUIPO,
      detalle: 'En la isla, de costado',
      ancla: { objeto: 'puesto_isla', offset: [0, 0.95, 0.08] },
      distancia: 2.843,
      altura: 0.25,
      giro: -0.973,
      fov: 40,
      parado: { fov: 26 },
    },
  ],
}

export const lugaresDelJuego: Lugar[] | null = juego ? encuadres[juego] : null

/** `?medir`: vuelca en el DOM cuánto ocupa cada persona. Ver `MedirCamara.tsx`. */
export const midiendo = Boolean(parametros?.has('medir'))

/**
 * Un encuadre escrito en la URL, para calibrar sin recompilar. Sólo con `?medir`:
 *
 *   ?medir#plano=puesto_sillon,0,0.9,0,3.2,0.3,-1.2,40[,28]
 *
 * objeto, corrimiento x y z, distancia, altura, giro, fov y fov parado.
 */
export function lugarDePlano(hash: string): Lugar | null {
  if (!midiendo || !hash.startsWith('#plano=')) return null
  const [objeto, ...resto] = decodeURIComponent(hash.slice('#plano='.length)).split(',')
  const n = resto.map(Number)
  if (!objeto || n.length < 7 || n.some((v) => !Number.isFinite(v))) return null
  return {
    id: `plano:${hash}`,
    nombre: 'Plano',
    detalle: 'Encuadre de calibración',
    seccion: 'inicio',
    ancla: { objeto, offset: [n[0], n[1], n[2]] },
    distancia: n[3],
    altura: n[4],
    giro: n[5],
    fov: n[6],
    parado: n[7] ? { fov: n[7] } : undefined,
  }
}
