/**
 * La física del pool, en un paso fijo y sin nada de React ni del DOM.
 *
 * Unidades de mesa: el paño mide 1000 × 500 y una unidad son unos 2,5 mm de
 * una mesa de verdad. La x va a lo largo; la y, a lo ancho, hacia abajo.
 * Las bolas son todas de la misma masa: el choque reparte la velocidad sobre
 * la línea de centros y conserva el momento. Sin efecto ni giro.
 */

export const ANCHO = 1000
export const ALTO = 500
export const RADIO = 11
/** Un paso de 1/480 s: a la velocidad más alta una bola avanza 3,5 unidades, lejos de atravesar otra. */
export const PASO = 1 / 480
/** La velocidad de un tiro a fondo, en unidades por segundo (unos 4,3 m/s). */
export const VELOCIDAD_MAXIMA = 1700
/** Lo que frena el paño: una desaceleración fija, más un poco proporcional. */
export const ROCE = 230
export const ARRASTRE = 0.3
/** Por debajo de esto la bola se queda quieta. */
export const QUIETA = 3
/** Cuánto devuelve un choque entre bolas y uno contra la banda. */
export const REBOTE_BOLAS = 0.96
export const REBOTE_BANDA = 0.78

/** La blanca es la 0; de la 1 a la 7, lisas; la 8; de la 9 a la 15, rayadas. */
export interface Bola {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  enMesa: boolean
}

export interface Tronera {
  x: number
  y: number
  /** Si el centro de la bola entra en este radio, cae. */
  r: number
}

export interface Segmento {
  ax: number
  ay: number
  bx: number
  by: number
}

export type Evento =
  | { tipo: 'bolas'; a: number; b: number; fuerza: number }
  | { tipo: 'banda'; bola: number; fuerza: number }
  | { tipo: 'tronera'; bola: number; tronera: number }

/** De la esquina a donde empieza la banda, y la mitad de la boca del medio. */
const BOCA_ESQUINA = 2.6 * RADIO
const BOCA_MEDIO = 1.9 * RADIO

export const TRONERAS: Tronera[] = [
  { x: -7, y: -7, r: 1.9 * RADIO },
  { x: ANCHO / 2, y: -0.9 * RADIO, r: 1.55 * RADIO },
  { x: ANCHO + 7, y: -7, r: 1.9 * RADIO },
  { x: -7, y: ALTO + 7, r: 1.9 * RADIO },
  { x: ANCHO / 2, y: ALTO + 0.9 * RADIO, r: 1.55 * RADIO },
  { x: ANCHO + 7, y: ALTO + 7, r: 1.9 * RADIO },
]

/** Las seis bandas, cortadas en las bocas. Sus puntas redondean las bocas solas. */
export const BANDAS: Segmento[] = [
  { ax: BOCA_ESQUINA, ay: 0, bx: ANCHO / 2 - BOCA_MEDIO, by: 0 },
  { ax: ANCHO / 2 + BOCA_MEDIO, ay: 0, bx: ANCHO - BOCA_ESQUINA, by: 0 },
  { ax: BOCA_ESQUINA, ay: ALTO, bx: ANCHO / 2 - BOCA_MEDIO, by: ALTO },
  { ax: ANCHO / 2 + BOCA_MEDIO, ay: ALTO, bx: ANCHO - BOCA_ESQUINA, by: ALTO },
  { ax: 0, ay: BOCA_ESQUINA, bx: 0, by: ALTO - BOCA_ESQUINA },
  { ax: ANCHO, ay: BOCA_ESQUINA, bx: ANCHO, by: ALTO - BOCA_ESQUINA },
]

/** Donde va la blanca al saque y donde va el vértice del triángulo. */
export const PUNTO_SAQUE = { x: ANCHO * 0.25, y: ALTO / 2 }
export const PUNTO_PIE = { x: ANCHO * 0.75, y: ALTO / 2 }
/** La cocina: en el saque la blanca va detrás de esta línea. */
export const LINEA_COCINA = ANCHO * 0.25

export function esLisa(id: number) {
  return id >= 1 && id <= 7
}
export function esRayada(id: number) {
  return id >= 9 && id <= 15
}

/**
 * El triángulo: la 8 en el medio de la tercera fila, una lisa y una rayada en
 * las esquinas de atrás, el resto mezclado con `azar`.
 */
export function armarMesa(azar: () => number = Math.random): Bola[] {
  const resto = [2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15]
  for (let i = resto.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[resto[i], resto[j]] = [resto[j], resto[i]]
  }
  // Fila por fila, de la punta hacia el fondo. La esquina de atrás izquierda es la 1; la derecha, la 9.
  const orden: number[] = []
  for (let fila = 0, k = 0; fila < 5; fila++) {
    for (let i = 0; i <= fila; i++) {
      if (fila === 2 && i === 1) orden.push(8)
      else if (fila === 4 && i === 0) orden.push(1)
      else if (fila === 4 && i === 4) orden.push(9)
      else orden.push(resto[k++])
    }
  }
  // Un pelo de aire entre bolas: apretadas, el paso discreto las hace saltar antes del saque.
  const d = 2 * RADIO + 0.05
  const bolas: Bola[] = [{ id: 0, x: PUNTO_SAQUE.x, y: PUNTO_SAQUE.y, vx: 0, vy: 0, enMesa: true }]
  let n = 0
  for (let fila = 0; fila < 5; fila++) {
    for (let i = 0; i <= fila; i++) {
      bolas.push({
        id: orden[n++],
        x: PUNTO_PIE.x + fila * d * Math.cos(Math.PI / 6),
        y: PUNTO_PIE.y + (i - fila / 2) * d,
        vx: 0,
        vy: 0,
        enMesa: true,
      })
    }
  }
  return bolas.sort((a, b) => a.id - b.id)
}

export function copiar(bolas: Bola[]): Bola[] {
  return bolas.map((b) => ({ ...b }))
}

export function enMovimiento(bolas: Bola[]) {
  return bolas.some((b) => b.enMesa && (b.vx !== 0 || b.vy !== 0))
}

/** El punto del segmento más cerca de (x, y). */
function masCerca(s: Segmento, x: number, y: number) {
  const dx = s.bx - s.ax
  const dy = s.by - s.ay
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy)))
  return { x: s.ax + t * dx, y: s.ay + t * dy }
}

/**
 * Si dos bolas se tocan, les reparte la velocidad: impulso sobre la línea de
 * centros, masas iguales. Devuelve con qué velocidad se acercaban, o null si
 * no chocaron.
 *
 * El paso es discreto y las encuentra ya metidas una en la otra: la línea de
 * centros de ese momento no es la del toque, y en un corte fino la bola salía
 * varios grados torcida. Por eso vuelve atrás hasta el toque exacto (como
 * mucho `tope` segundos), choca ahí y avanza de nuevo lo que retrocedió.
 */
export function chocar(a: Bola, b: Bola, rebote = REBOTE_BOLAS, tope = 2 * PASO): number | null {
  const minimo = 2 * RADIO
  let dx = b.x - a.x
  let dy = b.y - a.y
  const d2 = dx * dx + dy * dy
  if (d2 >= minimo * minimo) return null

  const wx = b.vx - a.vx
  const wy = b.vy - a.vy
  const w2 = wx * wx + wy * wy
  let atras = 0
  if (w2 > 1e-9) {
    const pw = dx * wx + dy * wy
    atras = Math.min(tope, Math.max(0, (pw + Math.sqrt(pw * pw - w2 * (d2 - minimo * minimo))) / w2))
  }
  a.x -= a.vx * atras
  a.y -= a.vy * atras
  b.x -= b.vx * atras
  b.y -= b.vy * atras
  dx = b.x - a.x
  dy = b.y - a.y
  const d = Math.hypot(dx, dy) || 1e-6
  const nx = dx / d
  const ny = dy / d

  const acercando = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (acercando > 0) {
    const j = ((1 + rebote) / 2) * acercando
    a.vx -= j * nx
    a.vy -= j * ny
    b.vx += j * nx
    b.vy += j * ny
  }
  a.x += a.vx * atras
  a.y += a.vy * atras
  b.x += b.vx * atras
  b.y += b.vy * atras

  // Si igual quedaron metidas (venían quietas, o el tope no alcanzó), separarlas por igual.
  const ex = b.x - a.x
  const ey = b.y - a.y
  const e = Math.hypot(ex, ey)
  if (e < minimo) {
    const ux = e > 1e-6 ? ex / e : nx
    const uy = e > 1e-6 ? ey / e : ny
    const metida = (minimo - e) / 2
    a.x -= ux * metida
    a.y -= uy * metida
    b.x += ux * metida
    b.y += uy * metida
  }
  return acercando > 0 ? acercando : null
}

const enMesa: Bola[] = []

/** Avanza la mesa un paso de `dt`. Lo que pasó va a `eventos`, si se lo pasan. */
export function paso(bolas: Bola[], dt: number = PASO, eventos?: Evento[]) {
  // Sin arrays nuevos: corre 480 veces por segundo, y muchas más cuando piensa la compu.
  enMesa.length = 0
  for (const b of bolas) if (b.enMesa) enMesa.push(b)

  // Mover y frenar.
  for (const b of enMesa) {
    if (b.vx === 0 && b.vy === 0) continue
    b.x += b.vx * dt
    b.y += b.vy * dt
    const v = Math.hypot(b.vx, b.vy)
    const nueva = v - (ROCE + ARRASTRE * v) * dt
    if (nueva <= QUIETA) {
      b.vx = b.vy = 0
    } else {
      b.vx *= nueva / v
      b.vy *= nueva / v
    }
  }

  // Bola contra bola.
  for (let i = 0; i < enMesa.length; i++) {
    for (let j = i + 1; j < enMesa.length; j++) {
      const fuerza = chocar(enMesa[i], enMesa[j])
      if (fuerza !== null) eventos?.push({ tipo: 'bolas', a: enMesa[i].id, b: enMesa[j].id, fuerza })
    }
  }

  // Contra las bandas y sus puntas.
  for (const b of enMesa) {
    for (const s of BANDAS) {
      const q = masCerca(s, b.x, b.y)
      const dx = b.x - q.x
      const dy = b.y - q.y
      const d2 = dx * dx + dy * dy
      if (d2 >= RADIO * RADIO) continue
      const d = Math.sqrt(d2) || 1e-6
      const nx = dx / d
      const ny = dy / d
      b.x = q.x + nx * RADIO
      b.y = q.y + ny * RADIO
      const vn = b.vx * nx + b.vy * ny
      if (vn >= 0) continue
      b.vx -= (1 + REBOTE_BANDA) * vn * nx
      b.vy -= (1 + REBOTE_BANDA) * vn * ny
      eventos?.push({ tipo: 'banda', bola: b.id, fuerza: -vn })
    }
  }

  // Las troneras. Lo que se escapó de la mesa por una boca también cae: a la más cercana.
  for (const b of enMesa) {
    let cae = -1
    for (let i = 0; i < TRONERAS.length && cae < 0; i++) {
      const t = TRONERAS[i]
      if ((b.x - t.x) ** 2 + (b.y - t.y) ** 2 < t.r * t.r) cae = i
    }
    const afuera = b.x < -RADIO || b.x > ANCHO + RADIO || b.y < -RADIO || b.y > ALTO + RADIO
    if (cae < 0 && afuera) {
      let mejor = Infinity
      for (let i = 0; i < TRONERAS.length; i++) {
        const d = (b.x - TRONERAS[i].x) ** 2 + (b.y - TRONERAS[i].y) ** 2
        if (d < mejor) [mejor, cae] = [d, i]
      }
    }
    if (cae < 0) continue
    b.enMesa = false
    b.vx = b.vy = 0
    b.x = TRONERAS[cae].x
    b.y = TRONERAS[cae].y
    eventos?.push({ tipo: 'tronera', bola: b.id, tronera: cae })
  }
}

/** Le pega a la blanca: `angulo` en radianes, `fuerza` de 0 a 1. */
export function golpear(bolas: Bola[], angulo: number, fuerza: number) {
  const blanca = bolas.find((b) => b.id === 0)
  if (!blanca || !blanca.enMesa) return
  const v = Math.max(0, Math.min(1, fuerza)) * VELOCIDAD_MAXIMA
  blanca.vx = Math.cos(angulo) * v
  blanca.vy = Math.sin(angulo) * v
}

/** Lo que importa para las reglas: qué tocó primero la blanca y qué cayó, en orden. */
export interface Resumen {
  primerToque: number | null
  metidas: number[]
  bandas: number
}

export function resumenVacio(): Resumen {
  return { primerToque: null, metidas: [], bandas: 0 }
}

export function anotar(resumen: Resumen, eventos: Evento[]) {
  for (const e of eventos) {
    if (e.tipo === 'bolas' && resumen.primerToque === null && (e.a === 0 || e.b === 0)) {
      resumen.primerToque = e.a === 0 ? e.b : e.a
    } else if (e.tipo === 'tronera') resumen.metidas.push(e.bola)
    else if (e.tipo === 'banda') resumen.bandas++
  }
}

/** Corre la mesa hasta que se queda quieta, o hasta `tope` pasos. Para la compu y los tests. */
export function simular(bolas: Bola[], tope = 480 * 30): Resumen {
  const resumen = resumenVacio()
  const eventos: Evento[] = []
  for (let i = 0; i < tope && enMovimiento(bolas); i++) {
    eventos.length = 0
    paso(bolas, PASO, eventos)
    anotar(resumen, eventos)
  }
  return resumen
}

/** Si (x, y) es un buen lugar para la blanca: adentro del paño y sin pisar otra bola. */
export function lugarLibre(bolas: Bola[], x: number, y: number, soloCocina = false) {
  if (x < RADIO || x > ANCHO - RADIO || y < RADIO || y > ALTO - RADIO) return false
  if (soloCocina && x > LINEA_COCINA) return false
  return bolas.every((b) => b.id === 0 || !b.enMesa || (b.x - x) ** 2 + (b.y - y) ** 2 >= (2 * RADIO + 1) ** 2)
}

/** El lugar libre más cercano a (x, y), buscando en espiral. */
export function acomodar(bolas: Bola[], x: number, y: number, soloCocina = false) {
  const cx = Math.max(RADIO, Math.min((soloCocina ? LINEA_COCINA : ANCHO) - RADIO, x))
  const cy = Math.max(RADIO, Math.min(ALTO - RADIO, y))
  if (lugarLibre(bolas, cx, cy, soloCocina)) return { x: cx, y: cy }
  for (let r = 4; r < ANCHO; r += 4) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      const px = cx + Math.cos(a) * r
      const py = cy + Math.sin(a) * r
      if (lugarLibre(bolas, px, py, soloCocina)) return { x: px, y: py }
    }
  }
  return { x: cx, y: cy }
}
