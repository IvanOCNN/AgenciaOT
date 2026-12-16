import { describe, expect, it } from 'vitest'
import { relojTopado, TOPE, topear, VIDA } from './vida'

describe('el tope del paso de tiempo', () => {
  it('sin ?vida=no, hay vida', () => {
    expect(VIDA).toBe(true)
  })

  it('un paso largo se corta en el tope, y uno negativo no vuelve atrás', () => {
    expect(topear(0.016)).toBe(0.016)
    expect(topear(5)).toBe(TOPE)
    expect(topear(-1)).toBe(0)
  })

  it('al volver a la pestaña el reloj sigue de donde estaba', () => {
    const reloj = relojTopado()
    reloj.llegar(10)
    expect(reloj.t).toBe(0)
    for (let k = 1; k <= 60; k++) reloj.llegar(10 + k / 60)
    expect(reloj.t).toBeCloseTo(1, 6)
    // La pestaña estuvo diez minutos atrás: three entrega todo de una.
    reloj.llegar(611)
    expect(reloj.t).toBeCloseTo(1 + TOPE, 6)
    reloj.llegar(611 + 1 / 60)
    expect(reloj.t).toBeCloseTo(1 + TOPE + 1 / 60, 6)
  })
})
