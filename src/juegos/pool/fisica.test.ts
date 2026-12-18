import { describe, expect, it } from 'vitest'
import { ALTO, ANCHO, RADIO, TRONERAS, armarMesa, chocar, golpear, lugarLibre, paso, simular } from './fisica'
import type { Bola } from './fisica'

const bola = (id: number, x: number, y: number, vx = 0, vy = 0): Bola => ({ id, x, y, vx, vy, enMesa: true })

describe('el choque entre bolas', () => {
  it('conserva el momento y no crea energía', () => {
    for (const [vx, vy, ox, oy] of [[900, 120, -200, 0], [300, 500, 40, -260], [0, 0, -700, 30]]) {
      const a = bola(0, 300, 250, vx, vy)
      const b = bola(3, 318, 262, ox, oy)
      const antes = { x: a.vx + b.vx, y: a.vy + b.vy, e: a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2 }
      expect(chocar(a, b)).not.toBeNull()
      expect(a.vx + b.vx).toBeCloseTo(antes.x, 9)
      expect(a.vy + b.vy).toBeCloseTo(antes.y, 9)
      expect(a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2).toBeLessThanOrEqual(antes.e + 1e-6)
      // Con rebote 1, la energía se conserva entera.
      const c = bola(0, 300, 250, vx, vy)
      const d = bola(3, 318, 262, ox, oy)
      chocar(c, d, 1)
      expect(c.vx ** 2 + c.vy ** 2 + d.vx ** 2 + d.vy ** 2).toBeCloseTo(antes.e, 6)
    }
  })

  it('separa las que se pisan sin mover el centro de masa', () => {
    const a = bola(0, 300, 250)
    const b = bola(3, 310, 250)
    chocar(a, b)
    expect(b.x - a.x).toBeCloseTo(2 * RADIO, 9)
    expect((a.x + b.x) / 2).toBeCloseTo(305, 9)
  })

  it('de frente, la blanca se queda y la otra sale con su velocidad', () => {
    const bolas = [bola(0, 300, 250, 800, 0), bola(5, 340, 250)]
    for (let i = 0; i < 40; i++) paso(bolas)
    expect(Math.abs(bolas[0].vx)).toBeLessThan(40)
    expect(bolas[1].vx).toBeGreaterThan(700)
    expect(Math.abs(bolas[1].vy)).toBeLessThan(1e-6)
  })

  it('a media bola salen a 90° una de otra', () => {
    const bolas = [bola(0, 300, 250 - RADIO, 900, 0), bola(5, 360, 250)]
    for (let i = 0; i < 60; i++) paso(bolas)
    const producto = bolas[0].vx * bolas[1].vx + bolas[0].vy * bolas[1].vy
    const angulo = Math.acos(producto / (Math.hypot(bolas[0].vx, bolas[0].vy) * Math.hypot(bolas[1].vx, bolas[1].vy)))
    expect(Math.abs((angulo * 180) / Math.PI - 90)).toBeLessThan(4)
  })
})

describe('la banda', () => {
  it('refleja la componente normal y la achica', () => {
    const b = bola(0, 300, 30, 300, -600)
    const bolas = [b]
    for (let i = 0; i < 60; i++) paso(bolas)
    expect(b.vy).toBeGreaterThan(0)
    expect(b.vx).toBeGreaterThan(0)
    // Volvió más lento de lo que fue: la banda se queda con algo.
    expect(b.vy).toBeLessThan(600)
    expect(b.y).toBeGreaterThanOrEqual(RADIO - 1e-6)
  })

  it('nunca deja salir una bola por un costado sin tronera', () => {
    const b = bola(0, 250, 250, 0, -1700)
    simular([b])
    expect(b.enMesa).toBe(true)
    expect(b.y).toBeGreaterThanOrEqual(RADIO - 1e-6)
    expect(b.y).toBeLessThanOrEqual(ALTO - RADIO + 1e-6)
  })
})

describe('las troneras', () => {
  it('una bola derecho a la del medio cae', () => {
    const b = bola(4, ANCHO / 2, 200, 0, -700)
    const r = simular([b])
    expect(b.enMesa).toBe(false)
    expect(r.metidas).toEqual([4])
  })

  it('una bola en diagonal a la esquina cae', () => {
    const b = bola(12, 200, 200, -600, -600)
    simular([b])
    expect(b.enMesa).toBe(false)
    expect(b.x).toBe(TRONERAS[0].x)
  })

  it('las seis reciben', () => {
    for (const [i, t] of TRONERAS.entries()) {
      const desde = { x: ANCHO / 2 + (t.x < ANCHO / 2 ? 80 : t.x > ANCHO / 2 ? -80 : 0), y: ALTO / 2 }
      const l = Math.hypot(t.x - desde.x, t.y - desde.y)
      const b = bola(1, desde.x, desde.y, ((t.x - desde.x) / l) * 900, ((t.y - desde.y) / l) * 900)
      const r = simular([b])
      expect(r.metidas, `tronera ${i}`).toEqual([1])
    }
  })
})

describe('la mesa', () => {
  it('arma quince bolas y la blanca, sin pisarse', () => {
    const bolas = armarMesa(() => 0.3)
    expect(bolas.map((b) => b.id)).toEqual([...Array(16).keys()])
    for (const a of bolas)
      for (const b of bolas) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * RADIO)
  })

  it('el saque abre el triángulo y todo termina quieto', () => {
    const bolas = armarMesa(() => 0.5)
    golpear(bolas, 0, 1)
    simular(bolas)
    const fuera = bolas.filter((b) => b.enMesa && (b.x < 0 || b.x > ANCHO || b.y < 0 || b.y > ALTO))
    expect(fuera).toEqual([])
    expect(bolas.every((b) => b.vx === 0 && b.vy === 0)).toBe(true)
  })

  it('la blanca no se puede poner encima de otra', () => {
    const bolas = [bola(0, 100, 100), bola(3, 300, 250)]
    expect(lugarLibre(bolas, 300, 260)).toBe(false)
    expect(lugarLibre(bolas, 200, 250)).toBe(true)
    expect(lugarLibre(bolas, 400, 250, true)).toBe(false)
  })
})
