import { LARGO, PISTA } from './carrera'

export const LEJOS = 200
export const TRAMO = 7

export function profundidad(k: number, y: number, horizonte: number) {
  return Math.min(LEJOS, k / Math.max(0, y - horizonte))
}

export const altura = (k: number, z: number, horizonte: number) => horizonte + k / z

/** Distancia pintada dentro de las franjas pares, incluyendo vueltas negativas. */
function longitudPintada(z: number, tramo: number) {
  const ciclo = Math.floor(z / (2 * tramo))
  return ciclo * tramo + Math.min(tramo, z - ciclo * 2 * tramo)
}

/** Cobertura de las franjas pares sobre la profundidad visible en una fila. */
export function coberturaFranja(cerca: number, lejos: number, tramo = TRAMO) {
  if (lejos <= cerca) return 0.5
  return (longitudPintada(lejos, tramo) - longitudPintada(cerca, tramo)) / (lejos - cerca)
}

/** Integral de la curva de la pista, con interpolación lineal entre muestras. */
const giro = new Float64Array(LARGO + 1)
for (let i = 0; i < LARGO; i++) giro[i + 1] = giro[i] + (PISTA[i] + PISTA[(i + 1) % LARGO]) / 2

export function giroRecorrido(pos: number) {
  const vuelta = Math.floor(pos / LARGO)
  const z = pos - vuelta * LARGO
  const i = Math.floor(z)
  const f = z - i
  return vuelta * giro[LARGO] + giro[i] + PISTA[i] * f + (PISTA[(i + 1) % LARGO] - PISTA[i]) * f * f / 2
}

export function modulo(n: number, largo: number) {
  return ((n % largo) + largo) % largo
}

/** Una gota baja a velocidad constante y se recicla fuera del cuadro. */
export function posicionGota(x: number, y: number, velocidad: number, t: number, ancho: number, alto: number) {
  const avance = velocidad * t
  return {
    x: modulo(x - avance * 0.5, ancho + 20) - 4,
    y: modulo(y + avance, alto + 20) - 10,
  }
}
