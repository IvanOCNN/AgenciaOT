import { describe, expect, it } from 'vitest'
import { armarHorario, DURACION, estadoDelGato, FUNDIDO } from './recorrido'
import { paseo } from './caricia'
import { sintetizarRonroneo } from '../audio/ronroneo'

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

  it('cierra el ronroneo sin saltos ni saturación', () => {
    const a = sintetizarRonroneo(44100)
    expect(a.length).toBe(4 * 44100)
    expect(Math.abs(a[0] - a[a.length - 1])).toBeLessThan(.01)
    const pico = a.reduce((m, y) => Math.max(m, Math.abs(y)), 0)
    expect(pico).toBeGreaterThan(.2)
    expect(pico).toBeLessThan(1)
  })
})
