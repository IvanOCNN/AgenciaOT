import idiomas from '../data/idiomas.json'

// Algunos códigos de Google difieren de los que manda el navegador.
export function idiomaSugerido(preferencias: readonly string[]) {
  for (const idioma of preferencias) {
    const base = idioma.split('-')[0]
    if (base === 'zh') return /-(Hant|TW|HK|MO)\b/i.test(idioma) ? 'zh-TW' : 'zh-CN'
    if (base === 'he') return 'iw'
    if (base === 'jv') return 'jw'
    if (base === 'fil') return 'tl'
    if (base === 'nb') return 'no'
    const partes = idioma.split('-')
    while (partes.length) {
      const variante = partes.join('-')
      if (Object.hasOwn(idiomas, variante)) return variante
      partes.pop()
    }
  }
  return 'en'
}

export function urlTraducida(idioma: string) {
  const params = new URLSearchParams({ sl: 'es', tl: idioma, u: 'https://agenciaot.com/' })
  return `https://translate.google.com/translate?${params}`
}
