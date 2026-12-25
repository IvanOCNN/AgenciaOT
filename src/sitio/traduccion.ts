export function urlTraducida(idioma: string) {
  const params = new URLSearchParams({ sl: 'es', tl: idioma, u: 'https://agenciaot.com/' })
  return `https://translate.google.com/translate?${params}`
}
