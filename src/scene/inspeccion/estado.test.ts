import { afterEach, describe, expect, it } from 'vitest'
import { abrir, girar, inspeccion, pedir, reiniciar, soltarSalvo, TOPE_INCLINACION } from './estado'

afterEach(() => {
  reiniciar()
  inspeccion.pedidos = new Set()
})

describe('girar', () => {
  it('un póster no pasa de su tope, para ningún lado', () => {
    abrir('poster-soda')
    girar(3, 3)
    expect(inspeccion.giro.y).toBeCloseTo(0.5)
    expect(inspeccion.giro.x).toBeCloseTo(0.5)
    girar(-9, -9)
    expect(inspeccion.giro.y).toBeCloseTo(-0.5)
    // Lo arrastrado de más no se acumula: vuelve apenas se arrastra para el otro lado.
    girar(0.1, 0)
    expect(inspeccion.giro.y).toBeCloseTo(-0.4)
  })

  it('la espresso gira entera, y sólo la inclinación tiene tope', () => {
    abrir('espresso')
    girar(7, 3)
    expect(inspeccion.giro.y).toBeCloseTo(7)
    expect(inspeccion.giro.x).toBeCloseTo(TOPE_INCLINACION)
  })
})

describe('pedir', () => {
  it('volver a pedir lleva al final, que es lo último que se suelta', () => {
    for (const id of ['a', 'b', 'c']) pedir(id)
    pedir('a')
    expect([...inspeccion.pedidos]).toEqual(['b', 'c', 'a'])
  })

  it('soltar respeta lo abierto aunque no quede', () => {
    for (const id of ['a', 'b']) pedir(id)
    abrir('a')
    soltarSalvo(() => false)
    expect([...inspeccion.pedidos]).toEqual(['a'])
  })
})
