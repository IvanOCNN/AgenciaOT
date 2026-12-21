import { describe, expect, it, vi } from 'vitest'
import { armarHorario, DURACION, estadoDelGato, FUNDIDO } from './recorrido'
import { paseo } from './caricia'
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

  it('reproduce una vez, libera al terminar y no vuelve a sonar al desmutear', async () => {
    const fuente = () => ({
      loop: false, onended: () => {}, start: vi.fn(), stop: vi.fn(),
      connect: vi.fn().mockReturnThis(), disconnect: vi.fn(),
    })
    const crear = vi.fn(fuente)
    class Contexto {
      currentTime = 0
      state = 'running'
      createBufferSource = crear
      decodeAudioData = vi.fn(async () => ({ duration: 1.31 }))
      createGain() {
        return { gain: { setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }
      }
    }
    const descargar = vi.fn(async () => new Response('miau'))
    descargar.mockRejectedValueOnce(new Error('Sin conexión'))
    vi.stubGlobal('fetch', descargar)
    vi.stubGlobal('window', { AudioContext: Contexto, localStorage: { setItem: vi.fn() } })
    try {
      const fin = vi.fn()
      const fallo = vi.fn()
      sonarCaricia(fallo)
      await vi.waitFor(() => expect(fallo).toHaveBeenCalledOnce())
      expect(crear).not.toHaveBeenCalled()
      const cancelado = vi.fn()
      sonarCaricia(cancelado)?.()
      expect(cancelado).toHaveBeenCalledOnce()
      const parar = sonarCaricia(fin)
      await vi.waitFor(() => expect(crear).toHaveBeenCalledTimes(1))
      expect(descargar).toHaveBeenCalledTimes(2)
      const primera = crear.mock.results[0].value
      expect(primera.loop).toBe(false)
      expect(primera.start).toHaveBeenCalledOnce()
      primera.onended()
      parar?.()
      expect(primera.stop).not.toHaveBeenCalled()
      expect(primera.disconnect).toHaveBeenCalledOnce()
      expect(fin).toHaveBeenCalledOnce()

      sonarCaricia(fin)
      await Promise.resolve()
      const segunda = crear.mock.results[1].value
      setMuted(true)
      expect(segunda.stop).toHaveBeenCalledOnce()
      expect(sonarCaricia(fin)).toBeNull()
      setMuted(false)
      expect(crear).toHaveBeenCalledTimes(2)

      const soltar = sonarCaricia(fin)
      await Promise.resolve()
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
