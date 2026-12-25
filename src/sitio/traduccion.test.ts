import { expect, it } from 'vitest'
import idiomas from '../data/idiomas.json'
import { idiomaSugerido, urlTraducida } from './traduccion'

it('sugiere el primer destino disponible y respeta las variantes', () => {
  expect(idiomaSugerido(['es-AR', 'pt-BR'])).toBe('pt')
  expect(idiomaSugerido(['pt-PT'])).toBe('pt-PT')
  expect(idiomaSugerido(['zh-Hant-HK'])).toBe('zh-TW')
  expect(idiomaSugerido(['zh'])).toBe('zh-CN')
  expect(idiomaSugerido(['he-IL'])).toBe('iw')
  expect(idiomaSugerido(['fil-PH'])).toBe('tl')
  expect(idiomaSugerido(['nb-NO'])).toBe('no')
  expect(idiomaSugerido(['pa-Arab-PK'])).toBe('pa-Arab')
  expect(idiomaSugerido(['es'])).toBe('en')
})

it('traduce sólo la dirección pública a cada idioma del selector', () => {
  for (const tl of Object.keys(idiomas)) {
    const url = new URL(urlTraducida(tl))
    expect(url.origin).toBe('https://translate.google.com')
    expect(Object.fromEntries(url.searchParams)).toEqual({ sl: 'es', tl, u: 'https://agenciaot.com/' })
  }
})
