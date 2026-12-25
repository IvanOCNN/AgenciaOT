export const nativos = { es: 'Español', en: 'English', pt: 'Português' }
export type Idioma = keyof typeof nativos
export type Preferencia = Idioma | 'auto'
const CLAVE = 'ot.idioma'

export function esNativo(valor: string): valor is Idioma {
  return Object.hasOwn(nativos, valor)
}

export function resolverIdioma(preferencia: string | null, idiomas: readonly string[]): Idioma {
  if (preferencia && esNativo(preferencia)) return preferencia
  for (const codigo of idiomas) {
    const base = codigo.toLowerCase().split('-')[0]
    if (esNativo(base)) return base
  }
  return 'es'
}

function leerPreferencia(): Preferencia {
  if (typeof window === 'undefined') return 'auto'
  const parametro = new URLSearchParams(location.search).get('idioma')
  if (parametro && (esNativo(parametro) || parametro === 'auto')) return parametro
  try {
    const guardado = localStorage.getItem(CLAVE)
    if (guardado && esNativo(guardado)) return guardado
  } catch {
    // Algunas ventanas privadas bloquean el almacenamiento.
  }
  return 'auto'
}

export const preferencia = leerPreferencia()
export const automatico = typeof window === 'undefined'
  ? 'es'
  : resolverIdioma('auto', navigator.languages?.length ? navigator.languages : [navigator.language])
// El generador de HTML y el traductor externo necesitan el original en español.
export const idioma = typeof window === 'undefined' || location.hostname.endsWith('.translate.goog')
  ? 'es'
  : preferencia === 'auto' ? automatico : preferencia

export function t(es: string, en: string, pt: string): string {
  return idioma === 'en' ? en : idioma === 'pt' ? pt : es
}

export function cambiarIdioma(valor: Preferencia) {
  const url = new URL(location.href)
  try {
    if (valor === 'auto') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, valor)
    url.searchParams.delete('idioma')
  } catch {
    url.searchParams.set('idioma', valor)
  }
  if (url.href === location.href) location.reload()
  else location.replace(url.href)
}
