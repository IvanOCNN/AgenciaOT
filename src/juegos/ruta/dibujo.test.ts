import { describe, expect, it } from 'vitest'
import { LARGO, nuevaCarrera } from './carrera'
import { pintarAuto } from './autos'
import { dibujar } from './dibujo'
import { calcularVista } from './vista'

/** Registra las llamadas al lienzo sin necesitar navegador ni WebGL. */
function lienzo() {
  const trazos: unknown[][] = []
  const pincel = {
    canvas: {
      width: 640,
      ownerDocument: {
        createElement: () => {
          const pixeles: unknown[][] = []
          return {
            width: 0,
            height: 0,
            pixeles,
            getContext: () => ({
              fillStyle: '',
              fillRect(x: number, y: number, w: number, h: number) {
                pixeles.push([this.fillStyle, x, y, w, h])
              },
            }),
          }
        },
      },
    },
    fillStyle: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillRect(x: number, y: number, w: number, h: number) {
      trazos.push(['rect', this.fillStyle, this.globalAlpha, x, y, w, h])
    },
    drawImage(_sprite: unknown, x: number, y: number, w: number, h: number) {
      trazos.push(['auto', this.globalAlpha, this.imageSmoothingEnabled, x, y, w, h, _sprite])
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

  it('la posición visible de un rival coincide aunque lleve una vuelta menos', () => {
    const c = nuevaCarrera()
    c.yo.pos = LARGO + 100
    c.rivales = c.rivales.slice(0, 1)
    c.rivales[0].pos = 110
    const primero = lienzo()
    dibujar(primero.g, vista, c, mandos, false)
    c.rivales[0].pos += LARGO
    const segundo = lienzo()
    dibujar(segundo.g, vista, c, mandos, false)
    expect(primero.trazos).toEqual(segundo.trazos)
  })

  it('el freno, la dirección y las carrocerías tienen sus propios píxeles', () => {
    const { g, trazos } = lienzo()
    pintarAuto(g, 80, 160, 64, '#c72036', 0, false)
    pintarAuto(g, 80, 160, 64, '#c72036', 0, true)
    pintarAuto(g, 80, 160, 64, '#c72036', 0, false, 1)
    pintarAuto(g, 80, 160, 64, '#c72036', 1, false)
    pintarAuto(g, 80, 160, 64, '#c72036', 0, false)
    const autos = trazos.filter(([tipo]) => tipo === 'auto')
    const sprites = autos.map((trazo) => trazo[7])
    expect(new Set(sprites).size).toBe(4)
    expect(sprites[0]).toBe(sprites[4])
    expect(sprites[0]).not.toEqual(sprites[1])
    expect(sprites[0]).not.toEqual(sprites[2])
    expect(sprites[0]).not.toEqual(sprites[3])
    expect(g.globalAlpha).toBe(1)
  })
})
