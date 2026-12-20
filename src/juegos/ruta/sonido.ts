import { isMuted } from '../../scene/audio/sfx'
import { VMAX, type Evento } from './carrera'

/**
 * Los ruidos de RUTA 12, sintetizados como los demás del sitio: el motor, que
 * sube con la velocidad, los pitidos del semáforo y el golpe de un choque.
 * Respetan el silencio que se eligió para el resto (`audio/sfx.ts`).
 */

let ctx: AudioContext | null = null
let motor: { osc: OscillatorNode; ganancia: GainNode } | null = null
let fanfarria: ReturnType<typeof setTimeout> | undefined

function contexto() {
  if (typeof window === 'undefined') return null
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
  if (!c) return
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

export function sonar(eventos: Evento[]) {
  if (isMuted()) return
  for (const e of eventos) {
    if (e === 'cuenta') tono(440, 0.18, 0.12, 'square')
    else if (e === 'largada') tono(880, 0.4, 0.14, 'square')
    else if (e === 'choque') tono(140, 0.25, 0.25, 'sawtooth', 50)
    else if (e === 'vuelta') tono(660, 0.12, 0.1, 'square')
    else if (e === 'llegada') {
      tono(660, 0.15, 0.12, 'square')
      fanfarria = setTimeout(() => tono(990, 0.35, 0.12, 'square'), 160)
    }
  }
}

/** El motor: un serrucho grave que sube con la velocidad. `v` en null lo calla. */
export function zumbar(v: number | null) {
  if (v === null || isMuted()) {
    if (motor && ctx) motor.ganancia.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    return
  }
  const c = contexto()
  if (!c) return
  if (!motor) {
    const osc = c.createOscillator()
    const filtro = c.createBiquadFilter()
    const ganancia = c.createGain()
    osc.type = 'sawtooth'
    filtro.type = 'lowpass'
    filtro.frequency.value = 700
    ganancia.gain.value = 0
    osc.connect(filtro).connect(ganancia).connect(c.destination)
    osc.start()
    motor = { osc, ganancia }
  }
  const r = Math.max(0, Math.min(1, v / VMAX))
  motor.osc.frequency.setTargetAtTime(48 + r * 120, c.currentTime, 0.05)
  motor.ganancia.gain.setTargetAtTime(0.025 + r * 0.035, c.currentTime, 0.05)
}

/** Al cerrar: el motor se apaga del todo y el audio se suspende. */
export function apagar() {
  clearTimeout(fanfarria)
  if (motor) {
    motor.osc.stop()
    motor.osc.disconnect()
    motor = null
  }
  void ctx?.suspend()
}
