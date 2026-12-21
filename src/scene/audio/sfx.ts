import { FRECUENCIA_CARICIA, crearSintesisCaricia } from './ronroneo'

/**
 * Efectos de sonido sintetizados con Web Audio — sin archivos de audio.
 *
 * El AudioContext no puede crearse hasta que el usuario interactúa con la
 * página (política de autoplay de los navegadores), así que se crea perezoso
 * en la primera reproducción y se reanuda si quedó suspendido.
 */

export type SfxName =
  | 'move'      // mover la selección
  | 'select'    // elegir personaje
  | 'confirm'   // confirmar y entrar
  | 'back'      // volver atrás
  | 'step'      // pisada
  | 'near'      // entrar en zona interactiva
  | 'open'      // abrir popup
  | 'close'     // cerrar popup
  | 'deny'      // acción no disponible

let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = false

const MUTE_KEY = 'ot-game-muted'

if (typeof window !== 'undefined') {
  muted = window.localStorage.getItem(MUTE_KEY) === '1'
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    master = ctx.createGain()
    master.gain.value = 0.32
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Un tono simple con envolvente ADSR reducida (attack + decay). */
function tone(
  freq: number,
  {
    type = 'square',
    start = 0,
    duration = 0.12,
    gain = 0.25,
    sweepTo,
  }: {
    type?: OscillatorType
    start?: number
    duration?: number
    gain?: number
    sweepTo?: number
  } = {},
) {
  const audio = ensureContext()
  if (!audio || !master) return

  const t0 = audio.currentTime + start
  const osc = audio.createOscillator()
  const env = audio.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (sweepTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, sweepTo), t0 + duration)
  }

  env.gain.setValueAtTime(0.0001, t0)
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)

  osc.connect(env)
  env.connect(master)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

/** Ráfaga de ruido filtrado — para pisadas. */
function noise({ duration = 0.09, gain = 0.16, freq = 900 } = {}) {
  const audio = ensureContext()
  if (!audio || !master) return

  const frames = Math.floor(audio.sampleRate * duration)
  const buffer = audio.createBuffer(1, frames, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i++) {
    // Decaimiento exponencial para que suene a impacto y no a soplido
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2.5)
  }

  const src = audio.createBufferSource()
  src.buffer = buffer

  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  filter.Q.value = 0.9

  const env = audio.createGain()
  env.gain.value = gain

  src.connect(filter)
  filter.connect(env)
  env.connect(master)
  src.start()
}

export function playSfx(name: SfxName) {
  if (muted) return

  switch (name) {
    case 'move':
      tone(520, { duration: 0.05, gain: 0.18, type: 'square' })
      break

    case 'select':
      tone(440, { duration: 0.08, gain: 0.22 })
      tone(660, { start: 0.06, duration: 0.1, gain: 0.2 })
      break

    case 'confirm':
      // Arpegio ascendente corto, tipo "listo para pelear"
      tone(523, { start: 0, duration: 0.1, gain: 0.24, type: 'sawtooth' })
      tone(659, { start: 0.08, duration: 0.1, gain: 0.24, type: 'sawtooth' })
      tone(784, { start: 0.16, duration: 0.14, gain: 0.26, type: 'sawtooth' })
      tone(1047, { start: 0.26, duration: 0.24, gain: 0.22, type: 'triangle' })
      break

    case 'back':
      tone(400, { duration: 0.14, gain: 0.2, sweepTo: 180, type: 'triangle' })
      break

    case 'step':
      noise({ duration: 0.07, gain: 0.09, freq: 620 + Math.random() * 260 })
      break

    case 'near':
      tone(880, { duration: 0.07, gain: 0.14, type: 'sine' })
      break

    case 'open':
      tone(330, { duration: 0.2, gain: 0.2, sweepTo: 760, type: 'triangle' })
      break

    case 'close':
      tone(700, { duration: 0.16, gain: 0.18, sweepTo: 280, type: 'triangle' })
      break

    case 'deny':
      tone(180, { duration: 0.16, gain: 0.2, type: 'square' })
      break
  }
}

export function isMuted() {
  return muted
}

export function setMuted(value: boolean) {
  muted = value
  if (muted) pararCaricia?.()
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  }
}

let pararCaricia: (() => void) | null = null
let muestra: AudioBuffer | null = null
let sintesis: ReturnType<typeof crearSintesisCaricia> | null = null

export function prepararCaricia() {
  if (muted || muestra || !window.requestIdleCallback) return
  const preparar = (plazo: IdleDeadline) => {
    if (muted || muestra) return
    sintesis ??= crearSintesisCaricia()
    if (!sintesis.preparar(plazo)) id = window.requestIdleCallback(preparar)
  }
  let id = window.requestIdleCallback(preparar)
  return () => window.cancelIdleCallback(id)
}

/** Se inicia en el mismo toque que sienta al gato, también en móviles. */
export function sonarCaricia(alTerminar: () => void) {
  pararCaricia?.()
  if (muted) return null
  const audio = ensureContext()
  if (!audio || !master) return null
  if (!muestra) {
    const onda = (sintesis ?? crearSintesisCaricia()).terminar()
    sintesis = null
    muestra = audio.createBuffer(1, onda.length, FRECUENCIA_CARICIA)
    muestra.getChannelData(0).set(onda)
  }
  const fuente = audio.createBufferSource()
  fuente.buffer = muestra
  const volumen = audio.createGain()
  volumen.gain.value = .4
  fuente.connect(volumen).connect(master)
  // Un «ended» tardío de la caricia anterior no debe cortar la nueva.
  const terminar = () => {
    if (pararCaricia !== parar) return
    pararCaricia = null
    alTerminar()
  }
  const parar = () => {
    if (pararCaricia !== parar) return
    terminar()
    const ahora = audio.currentTime
    volumen.gain.setTargetAtTime(0, ahora, .004)
    fuente.stop(audio.state === 'running' ? ahora + .025 : ahora)
  }
  fuente.onended = () => {
    fuente.disconnect()
    volumen.disconnect()
    terminar()
  }
  pararCaricia = parar
  fuente.start()
  return parar
}
