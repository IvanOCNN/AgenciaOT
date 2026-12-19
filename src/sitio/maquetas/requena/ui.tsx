import type { ReactNode } from 'react'
import type { Provincia } from '../../../data/maquetas/requena'
import { COLOR_PROVINCIA, iniciales } from './estilos'

export function Chip({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${className}`}>
      {children}
    </span>
  )
}

export function ChipProvincia({ provincia }: { provincia: Provincia }) {
  return (
    <Chip className={COLOR_PROVINCIA[provincia].chip}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {provincia}
    </Chip>
  )
}

export function Avatar({ nombre, provincia, tam = 'size-10 text-[13px]' }: { nombre: string; provincia?: Provincia; tam?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-[#1f6feb] font-bold text-white ${tam} ${
        provincia ? `ring-2 ring-offset-2 ring-offset-white ${COLOR_PROVINCIA[provincia].anillo}` : ''
      }`}
    >
      {iniciales(nombre)}
    </span>
  )
}

/** Un título de vista, como en el sistema. */
export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h3 className="text-[19px] font-bold tracking-[-0.01em] text-[#0f1b2d]">{titulo}</h3>
      {children}
    </div>
  )
}

const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const CAMINOS = {
  chat: 'M4 5h16v11H9l-5 4z',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  barras: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  enviar: 'M4 12l16-8-6 16-2-7z',
  rayo: 'M13 3L5 14h6l-1 7 8-11h-6z',
  chispa: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  volver: 'M15 5l-7 7 7 7',
  lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  check: 'M5 12l5 5 9-10',
  alerta: 'M12 8v5M12 16.5v.5M12 3l9.5 17h-19z',
  flecha: 'M9 5l7 7-7 7',
} as const

export type NombreIcono = keyof typeof CAMINOS

export function Icono({ nombre, className = 'size-5' }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} {...trazo}>
      <path d={CAMINOS[nombre]} />
    </svg>
  )
}
