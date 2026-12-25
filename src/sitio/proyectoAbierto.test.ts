import { describe, expect, it } from 'vitest'
import { projects } from '../data/projects'
import { enlaceDeProyecto, proyectoDelHash, vaEntera } from './proyectoAbierto'

describe('el proyecto en la dirección', () => {
  it('cada proyecto se abre con su enlace', () => {
    for (const p of projects) expect(proyectoDelHash(enlaceDeProyecto(p.id))).toBe(p)
  })

  it('las anclas del sitio y los ids que no existen no abren nada', () => {
    for (const hash of ['', '#proyectos', '#contacto', '#proyecto-', '#proyecto-otro']) {
      expect(proyectoDelHash(hash), hash).toBeUndefined()
    }
  })
})

it('la galería va de a dos y una entera, sin dejar medio renglón vacío', () => {
  const plan = (n: number) => Array.from({ length: n }, (_, i) => (vaEntera(i, n) ? '1' : '½')).join('')
  expect(plan(3)).toBe('½½1')
  expect(plan(4)).toBe('½½11')
  expect(plan(5)).toBe('½½1½½')
  expect(plan(6)).toBe('½½1½½1')
})
