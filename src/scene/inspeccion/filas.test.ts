import { describe, expect, it } from 'vitest'
import { filasDeFicha } from './filas'
import { objetos } from '../../data/objetos'
import type { ObjetoInspeccionable } from '../../data/objetos'

const base = objetos[0]
const con = (datos: ObjetoInspeccionable['datos']): ObjetoInspeccionable => ({ ...base, datos })

describe('filasDeFicha', () => {
  it('saca las filas vacías y los espacios de más', () => {
    expect(
      filasDeFicha(
        con([
          { etiqueta: ' Diseño ', valor: ' Propio ' },
          { etiqueta: 'Año', valor: '' },
          { etiqueta: '', valor: 'algo' },
        ]),
      ),
    ).toEqual([{ etiqueta: 'Diseño', valor: 'Propio' }])
  })

  it('no repite etiqueta: es la clave de la lista', () => {
    const filas = filasDeFicha(
      con([
        { etiqueta: 'Grupos', valor: '3' },
        { etiqueta: 'Grupos', valor: '2' },
      ]),
    )
    expect(filas).toEqual([{ etiqueta: 'Grupos', valor: '3' }])
  })
})

describe('los objetos', () => {
  it('cada uno tiene ficha completa y un id único', () => {
    const ids = new Set<string>()
    for (const o of objetos) {
      expect(ids.has(o.id)).toBe(false)
      ids.add(o.id)
      expect(o.nombre.trim()).not.toBe('')
      expect(o.que.trim()).not.toBe('')
      expect(o.nota.trim()).not.toBe('')
      expect(filasDeFicha(o).length).toBe(o.datos.length)
      expect(o.ancla).toMatch(/^ancla_/)
      expect(o.caja.every((m) => m > 0)).toBe(true)
    }
  })
})
