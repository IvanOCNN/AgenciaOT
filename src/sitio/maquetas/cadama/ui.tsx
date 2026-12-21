import { useEffect, useRef } from 'react'
import type { Color, Silueta } from '../../../data/maquetas/cadama'
import { ANGOSTA, C, SILUETAS, esClaro, flores, tinte } from './dibujo'

/** El anillo de foco de toda la maqueta. */
export const foco = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a51549]'

/** La "foto" de una prenda: el color lavado de fondo y la silueta encima. */
export function Foto({ silueta, color, className = '' }: { silueta: Silueta; color: Color; className?: string }) {
  return (
    <svg aria-hidden viewBox="-8 -6 116 132" preserveAspectRatio="xMidYMid meet" className={className} style={{ background: tinte(color.hex) }}>
      <ellipse cx="50" cy="118" rx="34" ry="4" fill="rgba(61,10,23,0.08)" />
      <path
        d={SILUETAS[silueta]}
        fill={color.hex}
        fillRule="evenodd"
        stroke={esClaro(color.hex) ? 'rgba(61,10,23,0.25)' : 'none'}
        strokeWidth={0.6}
      />
    </svg>
  )
}

/** Las peonías del hero, dibujadas a la medida de su caja. */
export function Flores({ className = '', semilla = 11 }: { className?: string; semilla?: number }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = lienzo.current
    if (!c) return
    const dibujar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = c.clientWidth
      const h = c.clientHeight
      if (!w || !h) return
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      const g = c.getContext('2d')!
      g.scale(dpr, dpr)
      flores(g, 0, 0, w, h, semilla)
    }
    dibujar()
    const ro = new ResizeObserver(dibujar)
    ro.observe(c)
    return () => ro.disconnect()
  }, [semilla])
  return <canvas ref={lienzo} aria-hidden className={className} />
}

export function Logo({ chico = false }: { chico?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Flores semilla={3} className={`${chico ? 'size-9' : 'size-11'} shrink-0 rounded-full`} />
      <span className="leading-none">
        <span
          className={`block bg-clip-text font-bold text-transparent ${chico ? 'text-[22px]' : 'text-[27px]'}`}
          style={{ fontFamily: ANGOSTA, fontStretch: 'condensed', backgroundImage: `linear-gradient(#e9c983, ${C.dorado} 55%, #a8772f)` }}
        >
          CADAMA
        </span>
        {!chico && <span className="mt-1 block text-[8.5px] font-semibold tracking-[0.25em] text-[#a51549]">ROPA Y BIJOUTERIE</span>}
      </span>
    </span>
  )
}

const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const CAMINOS = {
  lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  bolsa: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  cerrar: 'M6 6l12 12M18 6L6 18',
  ordenar: 'M8 4v16M8 20l-3-3M8 20l3-3M16 20V4M16 4l-3 3M16 4l3 3',
  filtrar: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4',
  basura: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13',
  candado: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  camion: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  check: 'M5 12l5 5 9-10',
  volver: 'M15 5l-7 7 7 7',
} as const

export type NombreIcono = keyof typeof CAMINOS

export function Icono({ nombre, className = 'size-5' }: { nombre: NombreIcono; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} {...trazo}>
      <path d={CAMINOS[nombre]} />
    </svg>
  )
}
