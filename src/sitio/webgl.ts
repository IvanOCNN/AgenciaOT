/**
 * Si el navegador puede dibujar WebGL.
 *
 * Da `false` en tres casos reales: navegadores viejos, WebGL apagado por
 * política de la empresa, y placas en la lista negra del navegador. Hasta acá
 * eso no se preguntaba: se montaba el `<Canvas>` y se esperaba lo mejor.
 *
 * Va en su propio archivo y no junto al boundary porque un módulo que exporta
 * componentes y además funciones sueltas rompe el refresco en caliente.
 */
let soporte: boolean | null = null

export function haywebgl(): boolean {
  if (soporte !== null) return soporte
  if (typeof document === 'undefined') return (soporte = false)
  try {
    const lienzo = document.createElement('canvas')
    const ctx = lienzo.getContext('webgl2') ?? lienzo.getContext('webgl')
    soporte = Boolean(ctx)
    // El contexto de prueba se devuelve enseguida: no lo vamos a usar y ocupa
    // uno de los pocos que el navegador presta por página.
    if (ctx) {
      const perder = ctx.getExtension('WEBGL_lose_context')
      perder?.loseContext()
    }
  } catch {
    soporte = false
  }
  return soporte
}
