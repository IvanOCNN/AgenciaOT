import { describe, expect, it } from 'vitest'
import { curvaEn, LARGO } from './carrera'
import { altura, coberturaFranja, giroRecorrido, LEJOS, posicionGota, profundidad } from './proyeccion'

describe('proyección de la ruta', () => {
  it('la profundidad en el centro de una fila vuelve al mismo píxel', () => {
    const horizonte = 82
    const k = 3.85 * (210 - horizonte)
    for (let y = horizonte + 3; y < 210; y++) {
      const z = profundidad(k, y + 0.5, horizonte)
      expect(altura(k, z, horizonte)).toBeCloseTo(y + 0.5, 8)
    }
    expect(profundidad(k, horizonte, horizonte)).toBe(LEJOS)
  })

  it('las franjas de lejos promedian su cobertura, también antes de la meta', () => {
    expect(coberturaFranja(0, 7)).toBe(1)
    expect(coberturaFranja(7, 14)).toBe(0)
    expect(coberturaFranja(6, 8)).toBe(0.5)
    expect(coberturaFranja(-1, 1)).toBe(0.5)
    expect(coberturaFranja(-27, 29)).toBe(0.5)
    expect(coberturaFranja(200, 200)).toBe(0.5)
    expect(coberturaFranja(6.01, 8.01)).toBeCloseTo(0.495)
  })

  it('el giro de la ciudad responde a la curva y es continuo al cruzar la meta', () => {
    const pos = 160.3
    const delta = 0.001
    expect((giroRecorrido(pos + delta) - giroRecorrido(pos)) / delta).toBeCloseTo(curvaEn(pos), 5)
    expect(giroRecorrido(LARGO - delta)).toBeCloseTo(giroRecorrido(LARGO + delta), 8)
    expect(giroRecorrido(2 * LARGO + pos)).toBeCloseTo(2 * giroRecorrido(LARGO) + giroRecorrido(pos), 8)
    expect(giroRecorrido(-delta)).toBeCloseTo(0, 8)
  })
})

describe('la lluvia', () => {
  it('mantiene la trayectoria entre cuadros aunque se crucen los antiguos saltos de 1/12 s', () => {
    const antes = posicionGota(50, 20, 120, 0.08, 320, 210)
    const despues = posicionGota(50, 20, 120, 0.09, 320, 210)
    expect(despues.x - antes.x).toBeCloseTo(-0.6)
    expect(despues.y - antes.y).toBeCloseTo(1.2)
  })

  it('se recicla fuera de los bordes visibles', () => {
    const antes = posicionGota(100, 229, 120, 0, 320, 210)
    const despues = posicionGota(100, 229, 120, 0.01, 320, 210)
    expect(antes.y).toBeGreaterThan(210)
    expect(despues.y + 8).toBeLessThan(0)
  })
})
