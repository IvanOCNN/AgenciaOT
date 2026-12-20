import { describe, expect, it } from 'vitest'
import { apuntarDesdeArrastre } from './apuntado'
import { aBufer, aMesa, calcularVista } from './vista'

describe('el arrastre del taco', () => {
  it('apunta en sentido contrario al desplazamiento aunque se agarre por un borde', () => {
    const tiro = apuntarDesdeArrastre(-60, 80, 200, 0)
    expect(Math.cos(tiro.angulo)).toBeCloseTo(0.6)
    expect(Math.sin(tiro.angulo)).toBeCloseTo(-0.8)
    expect(tiro.fuerza).toBe(0.5)
  })

  it('al volver al agarre conserva el ángulo y descarga el taco; lejos limita la fuerza', () => {
    expect(apuntarDesdeArrastre(0, 0, 100, 1.5)).toEqual({ angulo: 1.5, fuerza: 0 })
    expect(apuntarDesdeArrastre(200, 0, 100, 0).fuerza).toBe(1)
  })

  it.each([[1600, 900], [390, 844]])('apunta igual en la mesa de %i × %i', (ancho, alto) => {
    const v = calcularVista(ancho, alto)
    const inicio = aBufer(v, 220, 260)
    const fin = aBufer(v, 170, 260)
    const [x0, y0] = aMesa(v, ...inicio)
    const [x, y] = aMesa(v, ...fin)
    const tiro = apuntarDesdeArrastre(x - x0, y - y0, 100, Math.PI)
    expect(tiro.angulo).toBeCloseTo(0)
    expect(tiro.fuerza).toBeCloseTo(0.5)
  })
})
