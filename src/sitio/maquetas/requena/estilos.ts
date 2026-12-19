import type { Etapa, Provincia } from '../../../data/maquetas/requena'

/** El anillo de foco de toda la maqueta. */
export const foco =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f6feb]'

export const tarjeta = 'rounded-xl border border-[#e3e8ef] bg-white'

export const COLOR_ETAPA: Record<Etapa, { chip: string; barra: string; texto: string }> = {
  Nuevo: { chip: 'bg-[#e8f0fe] text-[#1a5fd0]', barra: 'bg-[#1f6feb]', texto: 'text-[#1a5fd0]' },
  Cotizando: { chip: 'bg-[#fdf3dc] text-[#a15c07]', barra: 'bg-[#d98b0b]', texto: 'text-[#a15c07]' },
  Presupuestado: { chip: 'bg-[#efe9fd] text-[#6a3fd1]', barra: 'bg-[#7c4ee4]', texto: 'text-[#6a3fd1]' },
  Ganado: { chip: 'bg-[#e1f6ea] text-[#16794a]', barra: 'bg-[#1e9e5e]', texto: 'text-[#16794a]' },
  Perdido: { chip: 'bg-[#fde8e8] text-[#b42323]', barra: 'bg-[#d33c3c]', texto: 'text-[#b42323]' },
}

export const COLOR_PROVINCIA: Record<Provincia, { chip: string; anillo: string }> = {
  Chaco: { chip: 'bg-[#e4f5ea] text-[#1c7a45]', anillo: 'ring-[#2ea862]' },
  Corrientes: { chip: 'bg-[#e6effd] text-[#1a5fd0]', anillo: 'ring-[#3b82f6]' },
  Formosa: { chip: 'bg-[#fdebe6] text-[#c2410c]', anillo: 'ring-[#f06a3c]' },
}

export const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')

export const pesos = (n: number) => `$ ${n.toLocaleString('es-AR')}`
