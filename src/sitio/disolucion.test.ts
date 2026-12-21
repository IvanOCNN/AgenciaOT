import { describe, expect, it } from 'vitest'
import { CIERRE, dibujarBarrido, frente } from './disolucion'

const pasos = Array.from({ length: 101 }, (_, i) => i / 100)
const NEGRO = 0xff000000
const columnas = 30
const filas = 450
const pixeles = new Uint32Array(columnas * filas)

describe('la disolución del estudio', () => {
  it('arriba de todo no tapa nada', () => {
    for (const reducido of [false, true]) {
      dibujarBarrido(pixeles, columnas, filas, 0, reducido)
      expect(pixeles.every((p) => p === 0)).toBe(true)
    }
  })

  it('cuando la escena deja de dibujar ya no queda nada a la vista', () => {
    for (const reducido of [false, true]) {
      dibujarBarrido(pixeles, columnas, filas, CIERRE, reducido)
      expect(pixeles.every((p) => p === NEGRO)).toBe(true)
    }
  })

  it('el borde recto del hero nunca se ve: ahí ya es todo negro', () => {
    for (const reducido of [false, true]) {
      for (const avance of pasos.slice(1)) {
        dibujarBarrido(pixeles, columnas, filas, avance, reducido)
        const borde = filas - Math.ceil(avance * filas)
        expect(pixeles.subarray(borde * columnas).every((p) => p === NEGRO)).toBe(true)
      }
    }
  })

  it('al bajar nunca vuelve a aparecer algo que ya se fue', () => {
    for (const [ancho, alto] of [[8, 422], [30, 450], [80, 1080]]) {
      for (let x = 0; x < ancho; x++) {
        for (let i = 1; i < pasos.length; i++) {
          expect(frente(x, ancho, alto, pasos[i]))
            .toBeGreaterThanOrEqual(frente(x, ancho, alto, pasos[i - 1]))
        }
      }
    }
  })

  it('sólo tiñe las cinco filas contiguas al frente y mantiene los escalones chicos', () => {
    const avance = 0.3
    dibujarBarrido(pixeles, columnas, filas, avance, false)
    const frentes = Array.from({ length: columnas }, (_, x) => frente(x, columnas, filas, avance))
    expect(Math.max(...frentes) - Math.min(...frentes)).toBeLessThanOrEqual(6)
    expect(Math.max(...frentes)).toBeGreaterThan(Math.min(...frentes))
    for (let x = 0; x < columnas; x++) {
      const borde = filas - frentes[x]
      for (let y = 0; y < borde - 5; y++) expect(pixeles[y * columnas + x]).toBe(0)
      expect(pixeles[(borde - 1) * columnas + x] >>> 24).toBeGreaterThan(0)
      expect(pixeles[(borde - 1) * columnas + x] >>> 24).toBeLessThan(128)
      for (let y = borde; y < filas; y++) expect(pixeles[y * columnas + x]).toBe(NEGRO)
    }
  })

  it('al subir vuelve al mismo cuadro sin dejar huellas', () => {
    dibujarBarrido(pixeles, columnas, filas, 0.23, false)
    const antes = pixeles.slice()
    dibujarBarrido(pixeles, columnas, filas, 0.6, false)
    dibujarBarrido(pixeles, columnas, filas, 0.23, false)
    expect(pixeles).toEqual(antes)
  })

  it('con movimiento reducido sólo funde a negro, con solape en el hero', () => {
    const avance = CIERRE / 2
    dibujarBarrido(pixeles, columnas, filas, avance, true)
    const borde = filas - Math.ceil(avance * filas) - 1
    expect(pixeles.subarray(0, borde * columnas).every((p) => p === 0x80000000)).toBe(true)
    expect(pixeles.subarray(borde * columnas).every((p) => p === NEGRO)).toBe(true)
  })
})
