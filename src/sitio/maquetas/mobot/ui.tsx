import type { ReactNode, SelectHTMLAttributes } from 'react'
import type { Temperatura } from '../../../data/maquetas/mobot'
import { TEMPERATURA, foco, iniciales } from './estilos'

export function Avatar({ nombre, tam = 'size-10 text-[13px]', asesor = false }: { nombre: string; tam?: string; asesor?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-bold ${asesor ? 'bg-[#4a3418] text-[#f3d9b5]' : 'bg-[#26344f] text-[#eef2f8]'} ${tam}`}
    >
      {iniciales(nombre)}
    </span>
  )
}

export function Pildora({ children, className = 'bg-[#1e2c48] text-[#dfe5ef]', punto }: { children: ReactNode; className?: string; punto?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${className}`}>
      {punto && <span aria-hidden className="size-1.5 rounded-full" style={{ background: punto }} />}
      {children}
    </span>
  )
}

export function ChipTemperatura({ t }: { t: Temperatura }) {
  return (
    <Pildora className={TEMPERATURA[t].clase}>
      <span aria-hidden>{TEMPERATURA[t].simbolo}</span>
      {t}
    </Pildora>
  )
}

/** Un select nativo con la flecha del sistema. */
export function Selector({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <span className={`relative inline-flex ${className}`}>
      <select
        {...props}
        className={`${foco} min-h-9 w-full appearance-none rounded-[8px] border border-[#3a4b6e] bg-[#111c31] py-1.5 pl-3 pr-8 text-[12.5px] text-[#dfe5ef] hover:border-[#9fb0c9]`}
      >
        {children}
      </select>
      <Icono nombre="abajo" className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#9fb0c9]" />
    </span>
  )
}

const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const CAMINOS = {
  inicio: 'M4 11l8-7 8 7v9h-5v-6h-6v6H4z',
  leads: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 2.9 3 6',
  pipeline: 'M4 4h16v16H4zM9 8v7M14 8v4',
  inventario: 'M4 21V7l7-4v18M11 21h9V10l-9-3M7 10h1M7 14h1M14 13h2M14 17h2',
  lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  enviar: 'M4 12l16-8-6 16-2-7z',
  chispa: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  volver: 'M15 5l-7 7 7 7',
  cerrar: 'M6 6l12 12M18 6L6 18',
  abajo: 'M6 9l6 6 6-6',
  check: 'M5 12l5 5 9-10',
  candado: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  etiqueta: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  campana: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  agarre: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
} as const

export type NombreIcono = keyof typeof CAMINOS

export function Icono({ nombre, className = 'size-5' }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} {...trazo} strokeWidth={nombre === 'agarre' ? 3 : 1.7}>
      <path d={CAMINOS[nombre]} />
    </svg>
  )
}
