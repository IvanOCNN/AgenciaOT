import type { Etapa, Temperatura } from '../../../data/maquetas/mobot'

/** El anillo de foco de toda la maqueta. */
export const foco = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2a33a]'

export const panel = 'rounded-2xl border border-[#26365a] bg-[#131f36]'
export const botonCrema = `${foco} inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] bg-[#f1ece4] px-4 text-[13.5px] font-semibold text-[#0c1527] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50`
export const botonOscuro = `${foco} inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#26365a] bg-[#16233d] px-4 text-[13.5px] font-semibold text-[#eef2f8] transition-colors hover:border-[#3a4b6e] hover:bg-[#1b2a48] disabled:cursor-not-allowed disabled:opacity-50`

export const COLOR_ETAPA: Record<Etapa, string> = {
  Nuevo: '#8a94a6',
  Contactado: '#3aa0f0',
  'Visita agendada': '#8b5cf6',
  Negociación: '#f2a33a',
  Reserva: '#f0603a',
}

export const TEMPERATURA: Record<Temperatura, { simbolo: string; clase: string }> = {
  Frío: { simbolo: '✻', clase: 'bg-[#1e2c48] text-[#cfd8e6]' },
  Tibio: { simbolo: '◐', clase: 'bg-[#f2a33a]/15 text-[#f2a33a]' },
  Caliente: { simbolo: '▲', clase: 'bg-[#f0603a]/15 text-[#f0603a]' },
}

export const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
