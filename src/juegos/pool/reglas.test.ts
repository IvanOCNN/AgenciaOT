import { describe, expect, it } from 'vitest'
import { nuevaPartida, objetivos, resolverTiro } from './reglas'
import type { Partida } from './reglas'

const TODAS = [...Array(16).keys()]
const sin = (...ids: number[]) => TODAS.filter((id) => !ids.includes(id))
const enJuego = (p: Partial<Partida>): Partida => ({ ...nuevaPartida(0), tiros: 3, bolaEnMano: false, soloCocina: false, ...p })

describe('el turno', () => {
  it('sin meter nada pasa al otro', () => {
    const p = resolverTiro(enJuego({}), { primerToque: 3, metidas: [], bandas: 1 }, TODAS)
    expect(p.turno).toBe(1)
    expect(p.bolaEnMano).toBe(false)
  })

  it('la primera que cae reparte los grupos y sigue el mismo', () => {
    const p = resolverTiro(enJuego({}), { primerToque: 11, metidas: [11, 2], bandas: 0 }, sin(11, 2))
    expect(p.grupos).toEqual(['rayadas', 'lisas'])
    expect(p.turno).toBe(0)
  })

  it('metiendo una propia sigue; una ajena sola, no', () => {
    const grupos: Partida['grupos'] = ['lisas', 'rayadas']
    expect(resolverTiro(enJuego({ grupos }), { primerToque: 3, metidas: [3], bandas: 0 }, sin(3)).turno).toBe(0)
    expect(resolverTiro(enJuego({ grupos }), { primerToque: 3, metidas: [12], bandas: 0 }, sin(12)).turno).toBe(1)
  })
})

describe('las faltas', () => {
  it('meter la blanca da bola en mano al otro', () => {
    const p = resolverTiro(enJuego({ grupos: ['lisas', 'rayadas'] }), { primerToque: 3, metidas: [3, 0], bandas: 0 }, sin(3, 0))
    expect(p.turno).toBe(1)
    expect(p.bolaEnMano).toBe(true)
    expect(p.soloCocina).toBe(false)
  })

  it('no tocar nada o tocar primero una del otro también', () => {
    const grupos: Partida['grupos'] = ['lisas', 'rayadas']
    expect(resolverTiro(enJuego({ grupos }), { primerToque: null, metidas: [], bandas: 2 }, TODAS).bolaEnMano).toBe(true)
    const p = resolverTiro(enJuego({ grupos }), { primerToque: 10, metidas: [2], bandas: 0 }, sin(2))
    expect(p.bolaEnMano).toBe(true)
    expect(p.turno).toBe(1)
  })

  it('con la mesa abierta, tocar primero la 8 es falta', () => {
    expect(resolverTiro(enJuego({}), { primerToque: 8, metidas: [], bandas: 0 }, TODAS).bolaEnMano).toBe(true)
  })
})

describe('la 8', () => {
  const limpio = [0, 8, 9, 10, 11]
  it('metida después de limpiar las propias, gana', () => {
    const p = resolverTiro(enJuego({ grupos: ['lisas', 'rayadas'] }), { primerToque: 8, metidas: [8], bandas: 0 }, limpio.filter((id) => id !== 8))
    expect(p.ganador).toBe(0)
  })

  it('metida antes de tiempo, pierde', () => {
    const p = resolverTiro(enJuego({ grupos: ['lisas', 'rayadas'] }), { primerToque: 4, metidas: [4, 8], bandas: 0 }, sin(4, 8))
    expect(p.ganador).toBe(1)
  })

  it('metida con la blanca, pierde aunque haya limpiado', () => {
    const p = resolverTiro(enJuego({ grupos: ['lisas', 'rayadas'] }), { primerToque: 8, metidas: [8, 0], bandas: 0 }, [9, 10, 11])
    expect(p.ganador).toBe(1)
  })

  it('en el saque vuelve a su lugar', () => {
    const p = resolverTiro(nuevaPartida(0), { primerToque: 1, metidas: [8], bandas: 3 }, sin(8))
    expect(p.ganador).toBeNull()
    expect(p.reponerOcho).toBe(true)
  })

  it('con las propias limpias, tocar primero otra es falta', () => {
    const p = resolverTiro(enJuego({ grupos: ['lisas', 'rayadas'] }), { primerToque: 9, metidas: [], bandas: 1 }, [0, 8, 9, 10])
    expect(p.bolaEnMano).toBe(true)
    expect(p.turno).toBe(1)
  })

  it('en el saque con la blanca adentro, la 8 vuelve y es falta', () => {
    const p = resolverTiro(nuevaPartida(0), { primerToque: 1, metidas: [8, 0], bandas: 3 }, sin(8, 0))
    expect(p.ganador).toBeNull()
    expect(p.reponerOcho).toBe(true)
    expect(p.bolaEnMano).toBe(true)
    expect(p.turno).toBe(1)
  })

  it('es el objetivo de quien ya limpió', () => {
    expect(objetivos(enJuego({ grupos: ['lisas', 'rayadas'] }), limpio)).toEqual([8])
    expect(objetivos(enJuego({ grupos: ['lisas', 'rayadas'] }), limpio, 1)).toEqual([9, 10, 11])
    expect(objetivos(enJuego({}), [0, 3, 8, 12])).toEqual([3, 12])
  })
})
