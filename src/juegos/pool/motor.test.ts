import { describe, expect, it } from 'vitest'
import { pensarTiro } from './ia'
import { Motor } from './motor'

function semilla(n: number) {
  let s = n
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** Juega una partida entera: la compu contra la compu, una de ellas "con las manos" del humano. */
function jugar(n: number) {
  const azar = semilla(n)
  const m = new Motor(azar)
  m.empezar('compu')
  let cuadros = 0
  let tiros = 0
  while (m.fase !== 'fin' && cuadros < 60 * 60 * 30) {
    if (m.humano && (m.fase === 'colocar' || m.fase === 'apuntar')) {
      const t = pensarTiro(m.bolas, m.partida, azar)
      if (m.fase === 'colocar') {
        if (t.blanca) m.colocarBlanca(t.blanca.x, t.blanca.y)
        m.confirmarBlanca()
      }
      m.apuntar(t.angulo, t.fuerza)
      m.tirar()
      tiros++
    }
    m.avanzar(1 / 60)
    cuadros++
  }
  return { m, tiros, cuadros }
}

describe('la partida', () => {
  it('arranca con el saque desde la cocina', () => {
    const m = new Motor(semilla(1))
    m.empezar('dos')
    expect(m.fase).toBe('colocar')
    m.colocarBlanca(600, 250)
    expect(m.blanca.x).toBeLessThanOrEqual(250)
  })

  it('una partida contra la compu termina con un ganador', () => {
    for (const n of [7, 21, 99]) {
      const { m, tiros } = jugar(n)
      expect(m.fase, `semilla ${n}`).toBe('fin')
      expect(m.partida.ganador).not.toBeNull()
      expect(tiros).toBeGreaterThan(0)
    }
  }, 60_000)

  it('un tiro sin fuerza no sale', () => {
    const m = new Motor(semilla(2))
    m.empezar('dos')
    m.confirmarBlanca()
    m.apuntar(0, 0)
    m.tirar()
    expect(m.fase).toBe('apuntar')
  })
})
