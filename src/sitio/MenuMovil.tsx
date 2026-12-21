import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { publicarSeccion } from './seccionActiva'
import { irAAnclaMovil } from './navegacionMovil'
import { contact } from '../data/services'

export function MarcaMovil() {
  return (
    <div className="flex items-center gap-2.5 text-brand-cream">
      <img src="/img/marca.webp" alt="" className="block w-7" />
      <span className="font-mono text-xs uppercase tracking-[0.14em]">OT Web</span>
    </div>
  )
}

interface Destino {
  id: string
  nombre: string
}

interface Props {
  secciones: Destino[]
  rincones?: Destino[]
  actual: string
  cargando?: boolean
  detalle?: string
  onElegir: (id: string) => void
}

const foco = 'outline-none focus-visible:outline-2 focus-visible:outline-brand-green-soft focus-visible:outline-offset-2'
const grande = `flex w-full min-h-14 items-center justify-between gap-3 py-2 text-left font-display text-[clamp(2rem,10.8vw,4rem)] font-extrabold leading-[0.96] tracking-[-0.035em] uppercase transition-colors hover:text-brand-green-soft ${foco}`
const chico = `flex w-full min-h-12 items-center justify-between gap-2 border border-brand-hair px-3 py-2 font-mono text-[12px] uppercase tracking-[0.09em] transition-colors hover:border-brand-green-soft hover:text-brand-green-soft ${foco}`
const enlaceContacto = `inline-flex min-h-11 items-center gap-2 font-mono text-[11px] text-brand-cream/80 transition-colors hover:text-brand-green-soft ${foco}`

/** El menú queda en la capa superior del navegador, con foco y scroll propios. */
export function MenuMovil({ secciones, rincones = [], actual, detalle, onElegir, cargando }: Props) {
  const ventana = useRef<HTMLDialogElement>(null)
  const desborde = useRef<string | null>(null)
  const [abierto, setAbierto] = useState(false)

  const destrabar = useCallback(() => {
    if (desborde.current === null) return
    document.documentElement.style.overflow = desborde.current
    desborde.current = null
  }, [])

  useEffect(() => destrabar, [destrabar])

  const abrir = () => {
    const d = ventana.current
    if (!d || d.open) return
    desborde.current = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    d.showModal()
    d.scrollTop = 0
    setAbierto(true)
  }

  const cerrar = () => {
    ventana.current?.close()
    destrabar()
    setAbierto(false)
  }

  const navegar = (hacer: () => void) => {
    cerrar()
    hacer()
  }

  const mover = (e: KeyboardEvent<HTMLElement>) => {
    const opciones = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-menu-opcion]:not(:disabled)')]
    const i = opciones.indexOf(document.activeElement as HTMLElement)
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (i < 0 || !paso) return
    e.preventDefault()
    opciones[(i + paso + opciones.length) % opciones.length].focus()
  }

  const opcion = (destino: Destino, clase: string) => {
    const activo = destino.id === actual
    return (
      <li key={destino.id}>
        <button
          type="button"
          data-lugar={destino.id}
          disabled={cargando}
          data-menu-opcion
          aria-current={activo ? 'true' : undefined}
          onClick={() => navegar(() => onElegir(destino.id))}
          className={`${clase} disabled:opacity-50 ${activo ? 'text-brand-green-soft' : 'text-brand-cream'}`}
        >
          {destino.nombre}
          {activo && <span aria-hidden="true" className="size-2 shrink-0 bg-brand-green-soft" />}
        </button>
      </li>
    )
  }

  return (
    <>
      <button
        type="button"
        aria-label="Abrir menú"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls="menu-movil"
        onClick={abrir}
        className={`pointer-events-auto touch-manipulation flex min-h-11 items-center gap-3 px-1 font-mono text-[11px] uppercase tracking-[0.13em] text-brand-cream hover:text-brand-green-soft ${foco}`}
      >
        Menú
        <span aria-hidden="true" className="flex w-6 flex-col gap-1.5 text-current">
          <span className="h-px w-full bg-current" />
          <span className="h-px w-full bg-current" />
        </span>
      </button>

      <dialog
        ref={ventana}
        id="menu-movil"
        aria-label="Menú de navegación"
        onClose={() => {
          if (ventana.current?.open) return
          destrabar()
          setAbierto(false)
        }}
        className="pointer-events-auto fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-black p-0 text-brand-cream backdrop:bg-black open:flex open:flex-col"
      >
        <div className="sticky top-0 z-10 flex h-[var(--alto-barra)] shrink-0 items-center justify-between border-b border-brand-hair bg-black px-4">
          <MarcaMovil />
          <button type="button" aria-label="Cerrar menú" onClick={cerrar} className={`flex min-h-11 items-center gap-3 px-1 font-mono text-[11px] uppercase tracking-[0.13em] text-brand-cream hover:text-brand-green-soft ${foco}`}>
            Cerrar
            <span aria-hidden="true" className="relative block size-6">
              <span className="absolute left-0 top-1/2 h-px w-6 rotate-45 bg-current" />
              <span className="absolute left-0 top-1/2 h-px w-6 -rotate-45 bg-current" />
            </span>
          </button>
        </div>

        <nav aria-label="Secciones" onKeyDown={mover} className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-[clamp(20px,6vw,48px)] pb-[max(24px,env(safe-area-inset-bottom))] pt-[clamp(18px,4vh,44px)]">
          {detalle && <p aria-live="polite" className="sr-only">{detalle}</p>}
          <ul className="divide-y divide-brand-hair border-b border-brand-hair">
            {secciones.map(destino => opcion(destino, grande))}
            <li>
              <a
                data-menu-opcion
                href="#proyectos"
                onClick={e => {
                  e.preventDefault()
                  navegar(() => {
                    publicarSeccion('inicio')
                    irAAnclaMovil('proyectos')
                  })
                }}
                className={`${grande} text-brand-cream`}
              >
                Proyectos
              </a>
            </li>
            <li>
              <a data-menu-opcion href="#contacto" onClick={e => {
                e.preventDefault()
                navegar(() => irAAnclaMovil('contacto'))
              }} className={`${grande} text-brand-cream`}>
                Contacto
              </a>
            </li>
          </ul>
          {rincones.length > 0 && (
            <div className="mt-7">
              <h2 id="rincones-movil" className="tipo-rotulo text-brand-cream/65">Rincones del estudio</h2>
              <ul aria-labelledby="rincones-movil" className="mt-3 grid grid-cols-2 gap-2">
                {rincones.map(destino => opcion(destino, chico))}
              </ul>
            </div>
          )}
          <div className="mt-auto pt-7">
            <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-brand-hair pt-2">
              <a data-menu-opcion href={contact.whatsapp} target="_blank" rel="noopener noreferrer" onClick={cerrar} className={enlaceContacto}>
                WhatsApp <span aria-hidden="true" className="text-brand-green-soft">↗</span>
              </a>
              <a data-menu-opcion href={contact.gmail} target="_blank" rel="noopener noreferrer" onClick={cerrar} aria-label={`Escribir a ${contact.email} en Gmail`} className={enlaceContacto}>
                {contact.email} <span aria-hidden="true" className="text-brand-green-soft">↗</span>
              </a>
            </div>
          </div>
        </nav>
      </dialog>
    </>
  )
}
