import { describe, expect, it } from 'vitest'
import { PerspectiveCamera } from 'three'
import { anotarMarca, enLienzo, marcas, sePuedeMostrar } from './proyeccion'

const camara = () => {
  const c = new PerspectiveCamera(50, 16 / 9, 0.1, 100)
  c.position.set(0, 0, 5)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}

describe('dónde cae una señal', () => {
  it('lo que mira la cámara cae en el medio del lienzo', () => {
    const p = enLienzo([0, 0, 0], camara(), 1600, 900)
    expect(p?.x).toBeCloseTo(800, 3)
    expect(p?.y).toBeCloseTo(450, 3)
  })

  it('más arriba en el estudio es más arriba en pantalla', () => {
    expect(enLienzo([0, 1, 0], camara(), 1600, 900)!.y).toBeLessThan(450)
  })

  it('detrás de la cámara no se muestra', () => {
    expect(enLienzo([0, 0, 10], camara(), 1600, 900)).toBeNull()
  })

  it('fuera del cuadro tampoco, salvo el margen', () => {
    expect(enLienzo([20, 0, 0], camara(), 1600, 900)).toBeNull()
    // Justo afuera del borde derecho: con margen entra.
    const borde = [4.5, 0, 0] as [number, number, number]
    const sin = enLienzo(borde, camara(), 1600, 900)
    const con = enLienzo(borde, camara(), 1600, 900, 400)
    expect(sin).toBeNull()
    expect(con).not.toBeNull()
  })
})

describe('cuándo se muestra', () => {
  it('con la cámara quieta y nada abierto ni volando', () => {
    expect(sePuedeMostrar({ quieta: true, abierto: false, progreso: 0 })).toBe(true)
    expect(sePuedeMostrar({ quieta: false, abierto: false, progreso: 0 })).toBe(false)
    expect(sePuedeMostrar({ quieta: true, abierto: true, progreso: 0 })).toBe(false)
    expect(sePuedeMostrar({ quieta: true, abierto: false, progreso: 0.3 })).toBe(false)
  })
})

describe('el registro', () => {
  it('quitar una marca no se lleva la que la reemplazó', () => {
    const nodo = {} as HTMLElement
    const quitarVieja = anotarMarca('x', { lugar: 'a', punto: [0, 0, 0], nodo })
    anotarMarca('x', { lugar: 'b', punto: [0, 0, 0], nodo })
    quitarVieja()
    expect(marcas.get('x')?.lugar).toBe('b')
    marcas.clear()
  })
})
