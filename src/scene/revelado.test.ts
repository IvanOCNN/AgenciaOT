import { describe, expect, it } from 'vitest'
import { avanzarBarrido, tamanoPlano } from './revelado'

describe('el plano de la entrada', () => {
  it('conserva las líneas a la resolución de pantalla sin reservar otro cuadro completo', () => {
    expect(tamanoPlano(1600, 900)).toEqual({ ancho: 1600, alto: 900, altoFranja: 300 })
    expect(tamanoPlano(1920, 1080)).toEqual({ ancho: 1920, alto: 1080, altoFranja: 270 })
    expect(tamanoPlano(390, 219.375)).toEqual({ ancho: 390, alto: 219, altoFranja: 219 })
    expect(tamanoPlano(0, 0)).toEqual({ ancho: 1, alto: 1, altoFranja: 1 })
  })

  it('acota la reserva temporal en 4K y cuando el alto no divide justo', () => {
    for (const [w, h] of [[1366, 768], [1440, 901], [3840, 2160], [3440, 1440]]) {
      const { ancho, alto, altoFranja } = tamanoPlano(w, h)
      expect(ancho * altoFranja * 3).toBeLessThanOrEqual(1.5 * 1024 * 1024)
      expect(ancho / alto).toBeCloseTo(w / h, 2)
    }
  })

  it('un tirón en la carga no salta el barrido y el último cuadro descubre todo', () => {
    expect(avanzarBarrido(0, 2)).toEqual(avanzarBarrido(0, 0.05))
    let tiempo = 0
    let progreso = 0
    for (let i = 0; i < 40; i++) {
      const paso = avanzarBarrido(tiempo, 1 / 60)
      expect(paso.progreso).toBeGreaterThanOrEqual(progreso)
      tiempo = paso.tiempo
      progreso = paso.progreso
    }
    expect(progreso).toBe(1)
  })
})
