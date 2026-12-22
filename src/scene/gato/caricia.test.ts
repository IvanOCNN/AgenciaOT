import { describe, expect, it, vi } from 'vitest'
import { armarHorario, DURACION, estadoDelGato, FUNDIDO, VELOCIDAD } from './recorrido'
import { paseo } from './caricia'
import { setMuted, sonarCaricia } from '../audio/sfx'

const h = armarHorario()

describe('el gato al recibir una caricia', () => {
  for (const tramo of h.tramos) {
    it(`interrumpe ${tramo.clip} en ${tramo.t0.toFixed(1)} s y retoma la marcha solo`, () => {
      const t = (tramo.t0 + tramo.t1) / 2
      const antes = estadoDelGato(h, t)
      const gato = paseo(h, t)
      gato.tocar()
      const dt = 1 / 30
      let anterior = antes
      let lamido = 0
      // Incluso si tiene que despertarse, en diez segundos ya dio un paso.
      for (let i = 0; i < 10 * 30; i++) {
        const e = gato.avanzar(dt)
        expect(Math.hypot(e.x - anterior.x, e.z - anterior.z)).toBeLessThanOrEqual(VELOCIDAD * dt + 1e-6)
        expect(e.capas.reduce((n, c) => n + c.peso, 0)).toBeCloseTo(1)
        const aseo = e.capas.find(c => c.clip === 'lamerse')
        if (aseo) {
          expect(aseo.tiempo).toBeGreaterThanOrEqual(lamido)
          lamido = aseo.tiempo
          expect([e.x, e.z, e.rumbo]).toEqual([antes.x, antes.z, antes.rumbo])
        }
        anterior = e
      }
      expect(lamido).toBe(DURACION.lamerse)
      expect(gato.activo).toBe(false)
      expect(anterior.velocidad).toBeGreaterThan(0)
      expect(Math.hypot(anterior.x - antes.x, anterior.z - antes.z)).toBeGreaterThan(.3)
    })
  }

  it('un segundo toque puede cortar el lamido antes de que termine', () => {
    const t = h.salidas.inicio + 2
    const gato = paseo(h, t)
    gato.tocar()
    for (let i = 0; i < 30; i++) gato.avanzar(.1)
    expect(gato.avanzar(0).capas[0].clip).toBe('lamerse')
    gato.tocar()
    expect(gato.avanzar(3)).toEqual(estadoDelGato(h, t))
    expect(gato.avanzar(.1)).toEqual(estadoDelGato(h, t + .1))
  })

  it('un tercer toque durante el fundido conserva la fase del lamido', () => {
    const gato = paseo(h, h.salidas.inicio + 2)
    const dt = 1 / 60
    gato.tocar()
    for (let i = 0; i < 180; i++) gato.avanzar(dt)
    gato.tocar()
    const antes = gato.avanzar(dt).capas[0]
    gato.tocar()
    const despues = gato.avanzar(dt).capas[0]
    expect(despues.clip).toBe('lamerse')
    expect(despues.tiempo).toBeCloseTo(antes.tiempo + dt, 6)
    for (let i = 0; i < 360; i++) gato.avanzar(dt)
    expect(gato.avanzar(dt).velocidad).toBeGreaterThan(0)
  })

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
