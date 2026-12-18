import { describe, expect, it } from 'vitest'
import { RADIO, TRONERAS, copiar, golpear, simular } from './fisica'
import type { Bola } from './fisica'
import { pensarTiro } from './ia'
import { nuevaPartida } from './reglas'

const bola = (id: number, x: number, y: number): Bola => ({ id, x, y, vx: 0, vy: 0, enMesa: true })
const sinError = { errorAngulo: 0, errorFuerza: 0 }

function semilla(n: number) {
  let s = n
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

describe('la compu', () => {
  it('mete una bola fácil cuando no se equivoca', () => {
    const bolas = [bola(0, 300, 250), bola(3, 700, 250), bola(8, 600, 420)]
    const partida = { ...nuevaPartida(0), tiros: 4, bolaEnMano: false, soloCocina: false, grupos: ['lisas', 'rayadas'] as ['lisas', 'rayadas'] }
    const tiro = pensarTiro(bolas, partida, semilla(1), sinError)
    const prueba = copiar(bolas)
    golpear(prueba, tiro.angulo, tiro.fuerza)
    const r = simular(prueba)
    expect(r.primerToque).toBe(3)
    expect(r.metidas).toContain(3)
    expect(r.metidas).not.toContain(0)
  })

  it('con bola en mano pone la blanca en un lugar libre', () => {
    const bolas = [{ ...bola(0, TRONERAS[0].x, TRONERAS[0].y), enMesa: false }, bola(11, 500, 200), bola(8, 800, 300)]
    const partida = { ...nuevaPartida(1), tiros: 6, bolaEnMano: true, soloCocina: false, grupos: ['lisas', 'rayadas'] as ['lisas', 'rayadas'], turno: 1 as const }
    const tiro = pensarTiro(bolas, partida, semilla(2), sinError)
    expect(tiro.blanca).toBeDefined()
    for (const b of bolas.slice(1)) expect(Math.hypot(b.x - tiro.blanca!.x, b.y - tiro.blanca!.y)).toBeGreaterThan(2 * RADIO)
  })

  it('saca a fondo desde la cocina', () => {
    const tiro = pensarTiro([bola(0, 250, 250)], nuevaPartida(1), semilla(3))
    expect(tiro.fuerza).toBe(1)
    expect(tiro.blanca!.x).toBeLessThanOrEqual(250)
  })

  it('con error, no siempre tira igual', () => {
    const bolas = [bola(0, 300, 250), bola(3, 700, 250)]
    const partida = { ...nuevaPartida(0), tiros: 4, bolaEnMano: false, soloCocina: false }
    const a = pensarTiro(bolas, partida, semilla(4))
    const b = pensarTiro(bolas, partida, semilla(5))
    expect(a.angulo).not.toBe(b.angulo)
    expect(Math.abs(a.angulo - b.angulo)).toBeLessThan(0.1)
  })
})
