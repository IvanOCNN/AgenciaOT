import { PerspectiveCamera, type Camera } from 'three'
import type { Lugar } from './lugares'

/**
 * Cómo se mueve la cámara y las cuentas que comparten `CamaraLugares`, el test
 * de los encuadres y los scripts. Los lugares viven en `estudio.ts`; el criterio
 * y las medidas, en `specs/camaras.md`.
 *
 * `?camaras=antes` vuelve a las tres vistas de antes del 2026-12-17: 75°, 18 cm
 * de paralaje y 1,6 s de viaje. Es para comparar; no se mantiene calibrada.
 */

const parametros = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

/** `?camaras=antes`: las vistas de antes de integrar los encuadres cercanos. */
export const camarasAntes = parametros?.get('camaras') === 'antes'

/** Cómo se mueve la cámara: el viaje entre lugares, el paralaje y el balanceo. */
export interface Movimiento {
  /** Cuánto acompaña al mouse de costado, en metros. */
  paralaje: number
  /** Y cuánto hacia arriba y abajo, como fracción de lo anterior. */
  paralajeVertical: number
  /** Lo que dura un viaje corto y uno de diez metros o más, en segundos. */
  viajeCorto: number
  viajeLargo: number
  /** Si la cámara se balancea quieta y se inclina en las curvas. Ver `BALANCEO`. */
  balanceo: boolean
}

/**
 * El de los encuadres cercanos. A 150 px por metro, 18 cm corren a la persona
 * 27 px; a 400 serían 72, y eso ya es manejar la cámara. 7 cm deja los mismos
 * 27 px. Sólo de costado: con la cámara baja, subirla y bajarla hamaca el piso.
 *
 * El viaje dura según lo que recorre: un salto de la isla al sillón no puede
 * tardar lo mismo que cruzar el estudio, o el corto se arrastra.
 */
export const MOVIMIENTO: Movimiento = { paralaje: 0.07, paralajeVertical: 0, viajeCorto: 0.85, viajeLargo: 1.35, balanceo: true }

/** El de antes del 2026-12-17, para `?camaras=antes`. Por qué 18 cm, en `specs/escena.md`. */
export const MOVIMIENTO_ANTES: Movimiento = { paralaje: 0.18, paralajeVertical: 0.6, viajeCorto: 1.6, viajeLargo: 1.6, balanceo: false }

export const movimiento: Movimiento = camarasAntes ? MOVIMIENTO_ANTES : MOVIMIENTO

/** Cuánto dura el viaje según los metros que recorre la cámara. */
export function duracionDelViaje(largo: number, m: Movimiento = movimiento) {
  return Math.min(m.viajeLargo, m.viajeCorto + ((m.viajeLargo - m.viajeCorto) * largo) / 10)
}

/**
 * **La cámara de mano de un juego de PS1.** Quieta, la cámara deriva unos
 * milímetros de costado y de alto y se ladea apenas, en tres ciclos de períodos
 * que no se repiten juntos; en un viaje se inclina hacia donde gira, como un
 * travelling sobre rieles. Todo por debajo de lo que marea: 1,2 cm, 0,25° y
 * 1,2° de inclinación en la mitad de la curva.
 *
 * No en un lugar `fija` ni con `prefers-reduced-motion`.
 */
export const BALANCEO = { metros: 0.012, grados: 0.25, inclinacion: 1.2, periodos: [7.3, 5.1, 9.7] as const }

/** El FOV de antes, vertical. Un lugar sin `fov` usa éste. */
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

/** Al interpolar el viaje se conserva el ancho útil del destino. La
 * corrección por debajo de 1 la hace aplicarFov una sola vez. */
export function fovDeLugar(lugar: Lugar, aspecto: number) {
  return fovVertical(lugar.fov ?? FOV, Math.max(1, aspecto) / (lugar.aspectoMinimo ?? 1))
}

/**
 * Le pone a la cámara el FOV de un lugar para una pantalla de ese aspecto.
 * Suelta y no en un componente: el compilador de React no deja escribirle a un
 * valor que viene de un hook, y acá la cámara es un parámetro cualquiera.
 */
export function aplicarFov(camara: Camera, fov: number, aspecto: number) {
  if (!(camara instanceof PerspectiveCamera)) return
  const v = fovVertical(fov, aspecto)
  if (camara.fov === v) return
  camara.fov = v
  camara.updateProjectionMatrix()
}

/** Cuánto se levanta el viaje sobre la recta, por metro. Por qué, en `CamaraLugares.tsx`. */
export const ALTO_ARCO = 0.18

/** Hasta dónde sube el arco: bajo las vigas del techo, a 3,48 m, con el aire del viaje. */
export const TECHO_DEL_ARCO = 3.25

/** La altura del punto de control del arco entre dos alturas, a `largo` metros. Nunca baja de la recta. */
export function altoDelControl(ya: number, yb: number, largo: number) {
  const medio = (ya + yb) / 2
  return Math.max(medio, Math.min(medio + largo * ALTO_ARCO, TECHO_DEL_ARCO))
}

type XYZ = { x: number; y: number; z: number }

/** El punto de control del viaje de `a` a `b`. Lo usan `CamaraLugares` y `puntoDelViaje`. */
export function controlDelViaje(a: XYZ, b: XYZ, out: XYZ) {
  const largo = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
  out.x = (a.x + b.x) / 2
  out.y = altoDelControl(a.y, b.y, largo)
  out.z = (a.z + b.z) / 2
  return out
}

/** Un ease in-out de toda la vida: arranca quieto y llega quieto. */
export function suavizar(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** Si de `desde` a `hasta` se corta en vez de viajar: entrando o saliendo de una cámara fija. */
export function hayCorte(desde: Pick<Lugar, 'fija'> | undefined, hasta: Pick<Lugar, 'fija'>) {
  return Boolean(desde?.fija || hasta.fija)
}

type Punto = [number, number, number]

/** Dónde se para la cámara de un lugar, dado el punto que mira. La cuenta de `CamaraLugares`. */
export function posicionDe(lugar: Pick<Lugar, 'distancia' | 'altura' | 'giro'>, mira: Punto): Punto {
  return [mira[0] + Math.sin(lugar.giro) * lugar.distancia, mira[1] + lugar.altura, mira[2] + Math.cos(lugar.giro) * lugar.distancia]
}

/** Por dónde pasa el viaje de `a` a `b` cuando lleva `t` (0 a 1, ya suavizado). */
export function puntoDelViaje(a: Punto, b: Punto, t: number): Punto {
  const c = controlDelViaje({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] }, { x: 0, y: 0, z: 0 })
  const control: Punto = [c.x, c.y, c.z]
  const u = 1 - t
  return [0, 1, 2].map((i) => u * u * a[i] + 2 * u * t * control[i] + t * t * b[i]) as Punto
}

/**
 * Las tres vistas de antes del 2026-12-17, con 75° fijos: `?camaras=antes`.
 * Las imprimía `armar-cuarto.py` desde sus `VISTAS`.
 */
export const LUGARES_ANTES: Lugar[] = [
  {
    id: 'inicio',
    nombre: 'Inicio',
    detalle: 'El estudio entero, con la ciudad al fondo',
    ancla: { objeto: 'vista_inicio' },
    distancia: 8.556,
    altura: 1.3,
    giro: -0.7937,
    miraHorneada: [1.5, 1.0, -1.5],
  },
  {
    id: 'servicios',
    nombre: 'Servicios',
    detalle: 'El estar, con la tele',
    seccion: 'servicios',
    ancla: { objeto: 'vista_servicios' },
    distancia: 3.833,
    altura: 0.85,
    giro: -0.264,
  },
  {
    id: 'equipo',
    nombre: 'Equipo',
    detalle: 'La oficina, con la cocina atrás',
    seccion: 'equipo',
    ancla: { objeto: 'vista_equipo' },
    distancia: 3.667,
    altura: 0.8,
    giro: 0.4515,
  },
]

/** `?medir`: vuelca en el DOM cuánto ocupa cada persona. Ver `MedirCamara.tsx`. */
export const midiendo = Boolean(parametros?.has('medir'))

/**
 * Un encuadre escrito en la URL, para calibrar sin recompilar. Sólo con `?medir`:
 *
 *   ?medir#plano=puesto_sillon,0,0.9,0,3.2,0.3,-1.2,40[,28[,fija]]
 *
 * objeto, corrimiento x y z, distancia, altura, giro, fov, fov parado y, si
 * termina en `fija`, sin paralaje ni balanceo.
 */
export function lugarDePlano(hash: string): Lugar | null {
  if (!midiendo || !hash.startsWith('#plano=')) return null
  const [objeto, ...resto] = decodeURIComponent(hash.slice('#plano='.length)).split(',')
  const fija = resto.at(-1) === 'fija'
  const n = (fija ? resto.slice(0, -1) : resto).map(Number)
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
    fija,
  }
}
