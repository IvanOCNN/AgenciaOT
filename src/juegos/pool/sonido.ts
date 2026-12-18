import { isMuted } from '../../scene/audio/sfx'
import { VELOCIDAD_MAXIMA } from './fisica'
import type { Sonido } from './motor'

/**
 * Los ruidos del pool, sintetizados como los demás del sitio: el clac entre
 * bolas, el golpe sordo de la banda, la bola que cae y el taco. Respetan el
 * silencio que se eligió para el resto (`audio/sfx.ts`).
 */

let ctx: AudioContext | null = null

function contexto() {
  if (typeof window === 'undefined' || isMuted()) return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tono(frecuencia: number, duracion: number, volumen: number, tipo: OscillatorType, hasta?: number) {
  const c = contexto()
  if (!c || volumen < 0.01) return
  const t = c.currentTime
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = tipo
  osc.frequency.setValueAtTime(frecuencia, t)
  if (hasta) osc.frequency.exponentialRampToValueAtTime(hasta, t + duracion)
  g.gain.setValueAtTime(volumen, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duracion)
  osc.connect(g).connect(c.destination)
  osc.start(t)
  osc.stop(t + duracion + 0.02)
}

/** Como mucho tres por cuadro: en el saque chocan todas a la vez. */
const TOPE = 3

export function sonar(eventos: Sonido[]) {
  let n = 0
  for (const e of eventos) {
    if (n >= TOPE) break
    if (e.tipo === 'bolas') {
      const k = Math.min(1, e.fuerza / VELOCIDAD_MAXIMA)
      if (k < 0.02) continue
      tono(2400 + Math.random() * 400, 0.035, 0.08 + 0.25 * k, 'triangle')
    } else if (e.tipo === 'banda') {
      const k = Math.min(1, e.fuerza / VELOCIDAD_MAXIMA)
      if (k < 0.04) continue
      tono(150, 0.08, 0.1 + 0.25 * k, 'sine', 90)
    } else if (e.tipo === 'tronera') {
      tono(320, 0.16, 0.22, 'square', 70)
    } else {
      tono(900, 0.04, 0.1 + 0.2 * e.fuerza, 'square', 400)
    }
    n++
  }
}
