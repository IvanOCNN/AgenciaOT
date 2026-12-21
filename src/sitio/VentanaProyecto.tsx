import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Project } from '../data/projects'
import { caseStudies } from '../data/caseStudies'

const demos = {
  'repuestos-requena': lazy(() => import('./maquetas/requena/MaquetaRequena')),
  cadama: lazy(() => import('./maquetas/cadama/MaquetaCadama')),
  mobot: lazy(() => import('./maquetas/mobot/MaquetaMobot')),
}

interface Props {
  obra: Project
  visible: boolean
  ampliada: boolean
  onAmpliar: (si: boolean) => void
  controles: ReactNode
}

const accion =
  'inline-flex min-h-11 items-center justify-center gap-2 border border-brand-cream/25 px-4 tipo-cta transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline-brand-green-soft'

/** Si falla la descarga de una demo, el resto del portfolio sigue disponible. */
class LimiteDemo extends Component<{ children: ReactNode }> {
  state = { fallo: false }
  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <p role="alert" className="border border-brand-hair p-6 tipo-texto">
        No pudimos cargar la demo. <button type="button" className="underline" onClick={() => location.reload()}>Volvé a cargar la página</button>
      </p>
    )
  }
}

/** El portal conserva el chat, la reserva o el carrito al ampliar y volver. */
export function VentanaProyecto({ obra, visible, ampliada, onAmpliar, controles }: Props) {
  const ventana = useRef<HTMLDialogElement>(null)
  const enPagina = useRef<HTMLDivElement>(null)
  const enVentana = useRef<HTMLDivElement>(null)
  const [soporte] = useState(() => document.createElement('div'))
  const [cargada, setCargada] = useState<string>()

  useEffect(() => {
    const hueco = enPagina.current
    if (!hueco) return
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      setCargada(obra.id)
      obs.disconnect()
    }, { rootMargin: '240px' })
    obs.observe(hueco)
    return () => obs.disconnect()
  }, [obra.id])

  useLayoutEffect(() => {
    const d = ventana.current
    const lugar = ampliada ? enVentana.current : enPagina.current
    if (!lugar || !d) return
    lugar.appendChild(soporte)
    if (!ampliada) return
    d.showModal()
    const raiz = document.documentElement
    const antes = raiz.style.overflow
    raiz.style.overflow = 'hidden'
    return () => {
      d.close()
      raiz.style.overflow = antes
    }
  }, [ampliada, soporte])

  const caso = caseStudies[obra.id]
  const Demo = demos[obra.id]
  const [pantalla, setPantalla] = useState({ id: obra.id, vista: caso.initial })
  const onVista = useCallback((vista: string) => setPantalla({ id: obra.id, vista }), [obra.id])
  const vista = pantalla.id === obra.id ? pantalla.vista : caso.initial
  const [titulo, pista] = caso.screens[vista] ?? caso.screens[caso.initial]
  const partes = [
    ['El problema', caso.problem],
    ['Qué hicimos', caso.solution],
    ['Por qué así', caso.why],
    ['Con qué', obra.stack.join(' · ')],
  ]

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-3 sm:mb-7">
        <button type="button" onClick={() => onAmpliar(true)} aria-haspopup="dialog" className={accion}>
          <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
            <path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" />
          </svg>
          Ampliar demo
        </button>
        {obra.url && (
          <a href={obra.url} target="_blank" rel="noopener noreferrer" className={`${accion} text-brand-green-soft`}>
            Ver el sitio <span aria-hidden="true" className="text-base">↗</span>
          </a>
        )}
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_clamp(18rem,26vw,25rem)] lg:gap-[3vw]">
        <div
          ref={enPagina}
          role="region"
          aria-label={`Demo interactiva de ${obra.name}`}
          className="min-h-[calc(min(640px,80dvh)+40px)] min-w-0 [&_.overscroll-contain]:overscroll-y-auto"
        />
        <aside aria-label="Sobre el proyecto" className="grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <div aria-live="polite" aria-atomic="true" className="border-l-2 border-brand-green-soft pl-4 sm:col-span-2 lg:col-span-1">
            <p className="tipo-rotulo text-brand-green-soft">{titulo}</p>
            <p className="mt-2 tipo-texto text-brand-cream">{pista}</p>
          </div>
          {partes.map(([nombre, texto]) => (
            <div key={nombre} className="border-t border-brand-hair pt-4">
              <h4 className="tipo-rotulo text-brand-cream/60">{nombre}</h4>
              <p className="mt-2 tipo-texto text-brand-cream/85">{texto}</p>
            </div>
          ))}
        </aside>
      </div>

      <dialog
        ref={ventana}
        aria-label={`Demo de ${obra.name}`}
        onClose={() => onAmpliar(false)}
        onClick={(e) => { if (e.target === e.currentTarget) onAmpliar(false) }}
        className="m-auto max-h-dvh w-full max-w-none overscroll-contain bg-brand-ink text-brand-cream backdrop:bg-black/85 sm:max-h-[96dvh] sm:w-[min(92vw,80rem)] sm:border sm:border-brand-hair"
      >
        <div>
          <div className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-brand-ink p-3 sm:px-5">
            <span className="min-w-0 break-words tipo-rotulo" aria-live="polite">{obra.name}</span>
            <div className="flex items-center gap-3">
              {controles}
              <button type="button" onClick={() => onAmpliar(false)} aria-label="Cerrar demo" className="grid size-11 place-items-center border border-brand-hair hover:text-brand-green-soft">✕</button>
            </div>
          </div>
          <div ref={enVentana} className="sm:px-5 sm:pb-5" />
        </div>
      </dialog>

      {(cargada === obra.id || ampliada) && createPortal(
        <LimiteDemo key={obra.id}>
          <Suspense fallback={<p role="status" className="grid h-[min(640px,80dvh)] place-items-center bg-white/5 tipo-rotulo">Cargando demo…</p>}>
            <Demo visible={visible || ampliada} onVista={onVista} />
          </Suspense>
        </LimiteDemo>,
        soporte,
      )}
    </>
  )
}
