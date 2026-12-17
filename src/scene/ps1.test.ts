import { describe, expect, it } from 'vitest'
import { altoPs1 } from './ps1'

describe('el búfer PS1', () => {
  it('divide al canvas en un entero, lo más cerca del objetivo', () => {
    expect(altoPs1(1080, 360)).toBe(360)
    expect(altoPs1(900, 360)).toBe(300)
    expect(altoPs1(1080, 288)).toBe(270)
    expect(altoPs1(1080, 240)).toBe(216)
    expect(altoPs1(720, 360)).toBe(360)
    expect(altoPs1(1080, 540)).toBe(540)
    expect(altoPs1(900, 540)).toBe(450)
  })

  it('no estira a ×1 sin pedirlo', () => {
    expect(altoPs1(720, 540)).toBe(360)
    expect(altoPs1(720, 720)).toBe(720)
  })

  it('no baja de 120 ni pasa del canvas', () => {
    expect(altoPs1(1080, 10)).toBe(120)
    expect(altoPs1(200, 360)).toBe(200)
  })
})
