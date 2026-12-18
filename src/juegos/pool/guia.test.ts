import { describe, expect, it } from 'vitest'
import { ANCHO, PASO, RADIO, armarMesa, golpear, paso } from './fisica'
import type { Bola, Evento } from './fisica'
import { trazarGuia } from './guia'

const bola = (id: number, x: number, y: number): Bola => ({ id, x, y, vx: 0, vy: 0, enMesa: true })
const grados = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  (Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y))))) * 180) / Math.PI

describe('la guía', () => {
  it('de frente: la bola sale derecho y la blanca se queda', () => {
    const g = trazarGuia([bola(0, 200, 250), bola(5, 500, 250)], 0)!
    expect(g.bola).toBe(5)
    expect(g.contacto.x).toBeCloseTo(500 - 2 * RADIO, 6)
    expect(g.salidaBola!.x).toBeCloseTo(1, 6)
    expect(g.salidaBlanca).toBeNull()
  })

  it('cortada: las dos salen a 90°', () => {
    const g = trazarGuia([bola(0, 200, 250), bola(5, 500, 262)], 0)!
    expect(g.bola).toBe(5)
    expect(grados(g.salidaBola!, g.salidaBlanca!)).toBeCloseTo(90, 4)
    // La tocada sale hacia el lado donde la tocaron: hacia abajo.
    expect(g.salidaBola!.y).toBeGreaterThan(0)
    expect(g.salidaBlanca!.y).toBeLessThan(0)
  })

  it('sin bola en el camino, rebota en la banda', () => {
    const g = trazarGuia([bola(0, 200, 250), bola(5, 500, 100)], 0)!
    expect(g.bola).toBeNull()
    expect(g.contacto.x).toBeCloseTo(ANCHO - RADIO, 6)
    expect(g.salidaBlanca!.x).toBeCloseTo(-1, 6)
  })

  it('elige la más cercana de las que están en la línea', () => {
    const g = trazarGuia([bola(0, 100, 250), bola(7, 600, 250), bola(3, 400, 255)], 0)!
    expect(g.bola).toBe(3)
  })

  it('dice lo mismo que después hace la física', () => {
    for (const desvio of [0, -0.025, 0.03, 0.035]) {
      const bolas = armarMesa(() => 0.42)
      for (const b of bolas) if (b.id !== 0 && b.id !== 1) b.enMesa = false
      const [blanca0, una] = bolas
      const angulo = Math.atan2(una.y - blanca0.y, una.x - blanca0.x) + desvio
      const g = trazarGuia(bolas, angulo)!
      golpear(bolas, angulo, 0.6)
      const eventos: Evento[] = []
      for (let i = 0; i < 2000 && !eventos.some((e) => e.tipo === 'bolas'); i++) paso(bolas, PASO, eventos)
      expect(g.bola).toBe(1)
      // Unos pasos más, que se despeguen.
      for (let i = 0; i < 5; i++) paso(bolas)
      const tocada = bolas.find((b) => b.id === 1)!
      expect(grados(g.salidaBola!, { x: tocada.vx, y: tocada.vy })).toBeLessThan(3)
      const blanca = bolas[0]
      if (g.salidaBlanca && Math.hypot(blanca.vx, blanca.vy) > 50) {
        expect(grados(g.salidaBlanca, { x: blanca.vx, y: blanca.vy })).toBeLessThan(6)
      }
    }
  })
})
