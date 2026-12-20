/**
 * El piso del estudio visto por el gato: una grilla que dice dónde hay algo
 * entre el piso y la altura del gato. Sale de los triángulos del estudio
 * publicado, así que si un mueble se corre, el test del recorrido se entera.
 * Ver `specs/gato.md`.
 *
 * Sin imports de valores: lo usan el test y los scripts de Node.
 */
import type { Document } from '@gltf-transform/core'
import type { Punto } from './recorrido.ts'

/** Lo que mide el gato de alto, con las orejas y algo de aire: debajo de una mesa pasa. */
export const ALTO_GATO = 0.42
/** Más bajo que esto es el piso (la alfombra sube un centímetro). */
const PISO = 0.02

export interface Grilla {
  x0: number
  z0: number
  paso: number
  ancho: number
  alto: number
  /** 1 donde hay algo entre `PISO` y `ALTO_GATO`. */
  ocupado: Uint8Array
  /** 1 donde hay piso. */
  piso: Uint8Array
}

/**
 * Todos los triángulos del documento en el mundo, en ejes de three (y arriba):
 * nueve números por triángulo. El documento tiene que venir sin cuantizar.
 */
export function triangulosDe(doc: Document): Float32Array {
  const out: number[] = []
  const p: number[] = []
  for (const nodo of doc.getRoot().listNodes()) {
    const malla = nodo.getMesh()
    if (!malla) continue
    const m = nodo.getWorldMatrix()
    for (const prim of malla.listPrimitives()) {
      const pos = prim.getAttribute('POSITION')
      if (!pos) continue
      const idx = prim.getIndices()
      const n = idx ? idx.getCount() : pos.getCount()
      for (let i = 0; i < n; i++) {
        pos.getElement(idx ? idx.getScalar(i) : i, p)
        out.push(
          m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
          m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
          m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
        )
      }
    }
  }
  return Float32Array.from(out)
}

/** Pasa los triángulos a la grilla, muestreando cada uno cada centímetro y medio. */
export function rasterizar(tris: Float32Array, caja = { x0: -8.5, z0: -5.5, x1: 8.5, z1: 5.5 }, paso = 0.04): Grilla {
  const ancho = Math.round((caja.x1 - caja.x0) / paso)
  const alto = Math.round((caja.z1 - caja.z0) / paso)
  const ocupado = new Uint8Array(ancho * alto)
  const piso = new Uint8Array(ancho * alto)
  for (let t = 0; t < tris.length; t += 9) {
    const ax = tris[t], ay = tris[t + 1], az = tris[t + 2]
    const ux = tris[t + 3] - ax, uy = tris[t + 4] - ay, uz = tris[t + 5] - az
    const vx = tris[t + 6] - ax, vy = tris[t + 7] - ay, vz = tris[t + 8] - az
    // Lo que está entero arriba o entero abajo de la franja no hace falta muestrearlo fino.
    const ymin = Math.min(ay, ay + uy, ay + vy)
    const ymax = Math.max(ay, ay + uy, ay + vy)
    if (ymin > ALTO_GATO) continue
    const enPiso = ymax < PISO
    const lado = Math.max(Math.hypot(ux, uz, uy), Math.hypot(vx, vz, vy), Math.hypot(ux - vx, uz - vz, uy - vy))
    const k = Math.max(1, Math.ceil(lado / (paso * 0.4)))
    for (let i = 0; i <= k; i++)
      for (let j = 0; j <= k - i; j++) {
        const a = i / k, b = j / k
        const y = ay + uy * a + vy * b
        const cx = Math.floor((ax + ux * a + vx * b - caja.x0) / paso)
        const cz = Math.floor((az + uz * a + vz * b - caja.z0) / paso)
        if (cx < 0 || cz < 0 || cx >= ancho || cz >= alto) continue
        const c = cz * ancho + cx
        if (enPiso || y < PISO) piso[c] = 1
        else if (y <= ALTO_GATO) ocupado[c] = 1
      }
  }
  return { x0: caja.x0, z0: caja.z0, paso, ancho, alto, ocupado, piso }
}

/**
 * Lo que se puede pisar: piso sin nada encima y al que se llega desde `desde`
 * sin cruzar nada. Lo de adentro de un mueble cerrado (un bajo mesada) tiene
 * piso debajo, pero no se llega.
 */
export function alcanzable(g: Grilla, desde: Punto): Uint8Array {
  const ok = new Uint8Array(g.ancho * g.alto)
  const x = Math.floor((desde.x - g.x0) / g.paso)
  const z = Math.floor((desde.z - g.z0) / g.paso)
  const pila = [z * g.ancho + x]
  while (pila.length) {
    const c = pila.pop()!
    if (ok[c] || !g.piso[c] || g.ocupado[c]) continue
    ok[c] = 1
    const cx = c % g.ancho
    if (cx > 0) pila.push(c - 1)
    if (cx < g.ancho - 1) pila.push(c + 1)
    if (c >= g.ancho) pila.push(c - g.ancho)
    if (c < g.ancho * (g.alto - 1)) pila.push(c + g.ancho)
  }
  return ok
}

/** Cuántas celdas de un círculo no se pueden pisar. */
export function chocaCirculo(g: Grilla, libres: Uint8Array, c: Punto, radio: number): number {
  let malas = 0
  const r = Math.ceil(radio / g.paso)
  const cx = Math.floor((c.x - g.x0) / g.paso)
  const cz = Math.floor((c.z - g.z0) / g.paso)
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, z = cz + dz
      const px = g.x0 + (x + 0.5) * g.paso - c.x
      const pz = g.z0 + (z + 0.5) * g.paso - c.z
      if (px * px + pz * pz > radio * radio) continue
      if (x < 0 || z < 0 || x >= g.ancho || z >= g.alto || !libres[z * g.ancho + x]) malas++
    }
  return malas
}

/**
 * El cuerpo del gato sobre el piso: una cápsula sobre su rumbo, de la cola
 * (atrás) a la nariz (adelante), muestreada en círculos.
 */
export function cuerpo(c: Punto & { rumbo: number }, atras = 0.42, adelante = 0.28, radio = 0.085): { centro: Punto; radio: number }[] {
  const dx = Math.sin(c.rumbo), dz = Math.cos(c.rumbo)
  const out = []
  for (let s = -atras; s <= adelante + 1e-9; s += radio)
    out.push({ centro: { x: c.x + dx * s, z: c.z + dz * s }, radio })
  return out
}
