import { expect, it } from 'vitest'
import { idioma, resolverIdioma, t } from './idioma'

it('respeta el orden del navegador y las variantes regionales', () => {
  expect(resolverIdioma('auto', ['es-AR', 'en-US'])).toBe('es')
  expect(resolverIdioma(null, ['pt-BR', 'es'])).toBe('pt')
  expect(resolverIdioma(null, ['en-GB'])).toBe('en')
  expect(resolverIdioma(null, ['fr', 'PT-pt', 'en'])).toBe('pt')
})

it('la elección manual gana y Automático vuelve a seguir al navegador', () => {
  expect(resolverIdioma('es', ['en'])).toBe('es')
  expect(resolverIdioma('en', ['pt'])).toBe('en')
  expect(resolverIdioma('auto', ['en'])).toBe('en')
  expect(resolverIdioma('desconocido', ['pt'])).toBe('pt')
})

it('mantiene el original en el build y cuando no hay coincidencias', () => {
  expect(resolverIdioma(null, [])).toBe('es')
  expect(resolverIdioma(null, ['de-DE'])).toBe('es')
  expect(idioma).toBe('es')
  expect(t('Equipo', 'Team', 'Equipe')).toBe('Equipo')
})
