import { describe, expect, it } from 'vitest'
import { enganchar } from './trazado'

describe('los tiradores del titular', () => {
  it('son tres, distintos, y ninguno es la celda del cursor', () => {
    for (const [x, y] of [[0, 0], [108, 65], [700, 420], [1439, 899], [431, 129]]) {
      const centros = enganchar(x, y)
      expect(new Set(centros.map((c) => `${c.x},${c.y}`)).size).toBe(3)
      for (const c of centros) {
        const enLaMisma = Math.floor(c.x / 216) === Math.floor(x / 216) && Math.floor(c.y / 130) === Math.floor(y / 130)
        expect(enLaMisma).toBe(false)
      }
    }
  })

  it('no saltan mientras el cursor se mueve apenas adentro de una celda', () => {
    expect(enganchar(700, 420)).toEqual(enganchar(702, 421))
  })
})
