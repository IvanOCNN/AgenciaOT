/**
 * La cuenta del vuelo, sin three ni React: un resorte, cuánto baja el resto y
 * dónde se para el objeto frente a la cámara.
 */

export interface Resorte {
  valor: number
  velocidad: number
}

/**
 * Un paso de resorte críticamente amortiguado hacia `objetivo`.
 *
 * Cerrado y no integrado: da lo mismo con un cuadro de 4 ms que con uno de
 * 200, y no pasa de largo nunca. `omega` es la rigidez: el 99% del camino se
 * hace en unos 6,6 / omega segundos.
 */
export function pasoResorte(r: Resorte, objetivo: number, omega: number, dt: number): Resorte {
  const desvio = r.valor - objetivo
  const e = Math.exp(-omega * dt)
  const t = (r.velocidad + omega * desvio) * dt
  return { valor: objetivo + (desvio + t) * e, velocidad: (r.velocidad - omega * t) * e }
}

/** Ya llegó: lo que falta no se ve. */
export function quieto(r: Resorte, objetivo: number) {
  return Math.abs(r.valor - objetivo) < 1e-4 && Math.abs(r.velocidad) < 1e-3
}

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Cuánto se apaga el resto del cuadro según cuánto voló el objeto.
 *
 * Al ir, el fondo se apaga por delante del vuelo. Al
 * volver, la luz vuelve mientras viaja: si esperara al final, el objeto
 * cruzaría un cuadro negro y el estudio se prendería de golpe.
 */
export function oscuridad(progreso: number, volviendo = false) {
  return volviendo ? suave(0.05, 0.8, progreso) : suave(0, 0.45, progreso)
}

// El papel y el marco están fundidos en el estudio. Reservamos el primer
// tramo para apagar la pared antes de dibujar el póster de alta resolución.
export function vueloPoster(progreso: number) {
  const corte = 0.2
  return { oscuro: suave(0, corte, progreso), viaje: Math.max(0, (progreso - corte) / (1 - corte)) }
}

/** Cuánto de las luces de cámara recibe: en su lugar, lo que le da el estudio. */
export function luzDelVuelo(progreso: number) {
  return LUZ_EN_LA_MESADA + (1 - LUZ_EN_LA_MESADA) * suave(0, 0.6, progreso)
}

/** Medido contra la espresso horneada desde Equipo. */
export const LUZ_EN_LA_MESADA = 0.22

export interface Encuadre {
  /** Metros delante de la cámara. */
  distancia: number
  /** Metros hacia la derecha de la cámara (negativo: a la izquierda). */
  x: number
  /** Metros hacia arriba de la cámara. */
  y: number
}

/**
 * Dónde va el objeto para que ocupe `alto` de la altura de la pantalla (y no
 * más de esa parte de `libre`, el ancho que no tapa la ficha) y su centro
 * caiga en `ndcX` (-1 borde izquierdo, 1 el derecho). `libreAlto` es la parte
 * del alto que no tapa una ficha apoyada abajo: el centro sube a su medio.
 */
export function encuadre(
  fovVertical: number,
  aspecto: number,
  radio: number,
  alto: number,
  ndcX: number,
  libre = 1,
  libreAlto = 1,
): Encuadre {
  const tan = Math.tan((fovVertical * Math.PI) / 360)
  // Lo que pida más lejos: la altura, o el ancho que deja la ficha.
  const distancia = Math.max(radio / (alto * libreAlto * tan), radio / (alto * libre * tan * aspecto))
  return { distancia, x: ndcX * distancia * tan * aspecto, y: (1 - libreAlto) * distancia * tan }
}

/**
 * Cuánto hay que agrandar y alejar a la vez un objeto para que no lo corte el
 * plano `cerca` de la cámara: en pantalla ocupa lo mismo.
 */
export function escalaSinCorte(distancia: number, radio: number, cerca: number) {
  return Math.max(1, (cerca * 1.1) / (distancia - radio))
}

/**
 * El centro libre de la pantalla con la ficha a la derecha, en NDC: el medio
 * de lo que no tapa la ficha.
 */
export function centroLibre(anchoPantalla: number, anchoFicha: number) {
  return anchoLibre(anchoPantalla, anchoFicha) - 1
}

/** Qué parte del ancho de la pantalla no tapa la ficha, de 0,4 a 1. Vale igual para el alto. */
export function anchoLibre(anchoPantalla: number, anchoFicha: number) {
  if (anchoPantalla <= 0) return 1
  return 1 - Math.min(0.6, Math.max(0, anchoFicha / anchoPantalla))
}

/**
 * El velo sin saltos: sigue a `oscuridad` con un resorte corto. Al dar la
 * vuelta a mitad de camino cambia de curva, y sin esto el negro saltaba.
 */
export function seguirVelo(actual: number, objetivo: number, dt: number) {
  const siguiente = objetivo + (actual - objetivo) * Math.exp(-VELO_OMEGA * dt)
  return Math.abs(siguiente - objetivo) < 0.002 ? objetivo : siguiente
}

const VELO_OMEGA = 25
