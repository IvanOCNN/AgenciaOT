import { describe, expect, it, vi } from 'vitest'
import { armarHorario, DURACION, estadoDelGato, FUNDIDO } from './recorrido'
import { paseo } from './caricia'
import { FRECUENCIA_CARICIA, crearSintesisCaricia } from '../audio/ronroneo'
import { setMuted, sonarCaricia } from '../audio/sfx'

const h = armarHorario()

describe('el gato al recibir una caricia', () => {
  for (const clip of Object.keys(DURACION)) {
    it('interrumpe ' + clip + ' y reanuda en el mismo punto', () => {
      const tramo = h.tramos.find(t => t.clip === clip)!
      const t = (tramo.t0 + tramo.t1) / 2
      const antes = estadoDelGato(h, t)
      const gato = paseo(h, t)
      gato.tocar()
      for (let i = 0; i < 540; i++) {
        const e = gato.avanzar(1 / 30)
        expect([e.x, e.z, e.rumbo]).toEqual([antes.x, antes.z, antes.rumbo])
        expect(e.capas.reduce((n, c) => n + c.peso, 0)).toBeCloseTo(1)
        if (i >= 65) expect(e.capas[0]).toMatchObject({ clip: 'lamerse', peso: 1 })
      }
      gato.tocar()
      expect(gato.avanzar(3)).toEqual(antes)
      expect(gato.avanzar(.1)).toEqual(estadoDelGato(h, t + .1))
    })
  }

  it('admite un segundo toque durante la transición, también con la cámara de prueba', () => {
    const gato = paseo(h, 30, 0)
    gato.tocar()
    gato.avanzar(FUNDIDO / 3)
    gato.tocar()
    expect(gato.avanzar(FUNDIDO)).toEqual(estadoDelGato(h, 0))
    expect(gato.avanzar(1)).toEqual(estadoDelGato(h, 0))
  })

  it('el miau deja una cola más tenue y termina en silencio antes de los 2,6 s', () => {
    const a = crearSintesisCaricia().terminar()
    const duracion = a.length / FRECUENCIA_CARICIA
    expect(duracion).toBeGreaterThanOrEqual(2.3)
    expect(duracion).toBeLessThanOrEqual(2.6)
    expect(a[0]).toBe(0)
    expect(a.at(-1)).toBe(0)
    const pico = a.reduce((m, y) => Math.max(m, Math.abs(y)), 0)
    expect(pico).toBeGreaterThan(.2)
    expect(pico).toBeLessThan(.75)
    const energia = (inicio: number, fin: number) => {
      const tramo = a.subarray(inicio * FRECUENCIA_CARICIA, fin * FRECUENCIA_CARICIA)
      return tramo.reduce((n, y) => n + y * y, 0) / tramo.length
    }
    const cola = energia(1.3, 1.7)
    expect(cola).toBeGreaterThan(0)
    expect(cola).toBeLessThan(energia(.2, .6) / 10)
    expect(energia(2.2, duracion)).toBeLessThan(cola / 10)
  })

  it('un toque mientras se prepara el sonido completa la misma muestra', () => {
    const sintesis = crearSintesisCaricia()
    let tiempo = 12
    expect(sintesis.preparar({ didTimeout: false, timeRemaining: () => tiempo-- })).toBe(false)
    const a = sintesis.terminar()
    const b = crearSintesisCaricia().terminar()
    expect(a.every((y, i) => y === b[i])).toBe(true)
  })

  it('reproduce una vez, libera al terminar y no vuelve a sonar al desmutear', () => {
    const fuente = () => ({
      loop: false, onended: () => {}, start: vi.fn(), stop: vi.fn(),
      connect: vi.fn().mockReturnThis(), disconnect: vi.fn(),
    })
    const crear = vi.fn(fuente)
    class Contexto {
      currentTime = 0
      state = 'running'
      createBufferSource = crear
      createBuffer(_canales: number, largo: number) {
        return { getChannelData: () => new Float32Array(largo) }
      }
      createGain() {
        return { gain: { setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }
      }
    }
    vi.stubGlobal('window', { AudioContext: Contexto, localStorage: { setItem: vi.fn() } })
    try {
      const fin = vi.fn()
      const parar = sonarCaricia(fin)
      const primera = crear.mock.results[0].value
      expect(primera.loop).toBe(false)
      expect(primera.start).toHaveBeenCalledOnce()
      primera.onended()
      parar?.()
      expect(primera.stop).not.toHaveBeenCalled()
      expect(primera.disconnect).toHaveBeenCalledOnce()
      expect(fin).toHaveBeenCalledOnce()

      sonarCaricia(fin)
      const segunda = crear.mock.results[1].value
      setMuted(true)
      expect(segunda.stop).toHaveBeenCalledOnce()
      expect(sonarCaricia(fin)).toBeNull()
      setMuted(false)
      expect(crear).toHaveBeenCalledTimes(2)

      const soltar = sonarCaricia(fin)
      segunda.onended()
      expect(fin).toHaveBeenCalledTimes(2)
      soltar?.()
      expect(crear.mock.results[2].value.stop).toHaveBeenCalledOnce()
      expect(fin).toHaveBeenCalledTimes(3)
    } finally {
      setMuted(false)
      vi.unstubAllGlobals()
    }
  })
})
