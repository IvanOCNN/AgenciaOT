import { describe, expect, it } from 'vitest'
import { nuevaCarrera } from './carrera'
import { dibujar } from './dibujo'
import { calcularVista } from './vista'

/** Registra las llamadas al lienzo sin necesitar navegador ni WebGL. */
function lienzo() {
  const trazos: unknown[][] = []
  const pincel = {
    canvas: {
      ownerDocument: {
        createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {} }) }),
      },
    },
    fillStyle: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillRect(x: number, y: number, w: number, h: number) {
      trazos.push(['rect', this.fillStyle, this.globalAlpha, x, y, w, h])
    },
    drawImage(_sprite: unknown, x: number, y: number, w: number, h: number) {
      trazos.push(['auto', this.globalAlpha, this.imageSmoothingEnabled, x, y, w, h])
    },
  }
  return { g: pincel as unknown as CanvasRenderingContext2D, trazos }
}

const vista = calcularVista(640, 360, 1)
const mandos = { doblar: 0, acelera: true, frena: false }

describe('el dibujo de la carrera', () => {
  it('la misma posición y reloj producen el mismo cuadro tras dibujar otra carrera', () => {
    const c = nuevaCarrera()
    c.yo.pos = 170
    c.yo.v = 40
    c.reloj = 8
    const otra = nuevaCarrera()
    otra.yo.pos = 500
    otra.reloj = 20

    const primero = lienzo()
    dibujar(primero.g, vista, c, mandos, false)
    dibujar(lienzo().g, vista, otra, mandos, false)
    const segundo = lienzo()
    dibujar(segundo.g, vista, c, mandos, false)
    expect(segundo.trazos).toEqual(primero.trazos)
    expect(segundo.g.globalAlpha).toBe(1)
  })

  it('los rivales distantes conservan el sprite y se funden al aparecer', () => {
    const c = nuevaCarrera()
    c.rivales = c.rivales.slice(0, 1)
    c.rivales[0].pos = 190
    const { g, trazos } = lienzo()
    dibujar(g, vista, c, mandos, false)
    const autos = trazos.filter(([tipo]) => tipo === 'auto')
    expect(autos).toHaveLength(2)
    const [, opacidad, filtrado, , , ancho] = autos[0]
    expect(opacidad).toBeGreaterThan(0)
    expect(opacidad).toBeLessThan(1)
    expect(filtrado).toBe(true)
    expect(ancho).toBeLessThan(9)
    expect(autos[1][1]).toBe(1)
    expect(autos[1][2]).toBe(false)
  })
})
