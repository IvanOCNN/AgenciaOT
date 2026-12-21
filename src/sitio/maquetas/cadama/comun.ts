import type { Alcance } from './estado'
import { foco } from './ui'

/** Lo que se ve en la tienda: cada pantalla con lo que necesita. */
export type Vista =
  | { tipo: 'inicio' }
  | { tipo: 'listado'; alcance: Alcance }
  | { tipo: 'producto'; id: string }
  | { tipo: 'compra' }
  | { tipo: 'listo'; pedido: number; total: number; entrega: string; pago: string }

export const botonBordo = `${foco} inline-flex min-h-11 items-center justify-center bg-[#730020] px-5 text-[14px] font-extrabold text-white transition-colors hover:bg-[#5c0019] disabled:cursor-not-allowed disabled:bg-[#b99aa0]`
export const titular = 'text-[#3d0a17] leading-[1.1]'

export function tituloDe(a: Alcance) {
  switch (a.tipo) {
    case 'categoria':
      return a.categoria
    case 'ropa':
      return 'Ropa'
    case 'ofertas':
      return 'Ofertas'
    case 'busqueda':
      return `Resultados para "${a.texto.trim()}"`
  }
}
