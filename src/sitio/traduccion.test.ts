import { expect, it } from 'vitest'
import idiomas from '../data/idiomas.json'
import { urlTraducida } from './traduccion'

it('traduce sólo la dirección pública a cada idioma del selector', () => {
  for (const tl of Object.keys(idiomas)) {
    const url = new URL(urlTraducida(tl))
    expect(url.origin).toBe('https://translate.google.com')
    expect(Object.fromEntries(url.searchParams)).toEqual({ sl: 'es', tl, u: 'https://agenciaot.com/' })
  }
})
