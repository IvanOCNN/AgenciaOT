import { describe, expect, it } from 'vitest'
import { azar, CIERRE, deshecho } from './disolucion'

const pasos = Array.from({ length: 101 }, (_, i) => i / 100)

describe('la disolución del estudio', () => {
  it('arriba de todo no tapa nada', () => {
    for (const altura of pasos) expect(deshecho(altura, 0)).toBe(0)
  })

  it('cuando la escena deja de dibujar ya no queda nada a la vista', () => {
    for (const altura of pasos) expect(deshecho(altura, CIERRE)).toBe(1)
  })

  it('el borde recto del hero nunca se ve: ahí ya es todo negro', () => {
    for (const avance of pasos.slice(1)) expect(deshecho(avance, avance)).toBe(1)
  })

  it('al bajar nunca vuelve a aparecer algo que ya se fue', () => {
    for (const altura of pasos)
      for (let i = 1; i < pasos.length; i++)
        expect(deshecho(altura, pasos[i])).toBeGreaterThanOrEqual(deshecho(altura, pasos[i - 1]))
  })

  it('el azar reparte parejo y es siempre el mismo', () => {
    const n = 100
    let suma = 0
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) suma += azar(x, y)
    expect(suma / (n * n)).toBeCloseTo(0.5, 1)
    expect(azar(3, 7)).toBe(azar(3, 7))
    expect(azar(3, 7)).not.toBe(azar(7, 3))
  })
})
