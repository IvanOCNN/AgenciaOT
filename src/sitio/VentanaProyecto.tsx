import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Project } from '../data/projects'
import { t } from '../idioma'
import { caseStudies } from '../data/caseStudies'

import { Recorrido } from './Recorrido'

interface Props {
  obra: Project
  ampliada: boolean
  onAmpliar: (si: boolean) => void
  controles: ReactNode
}

const accion =
  'inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 border border-brand-cream/25 px-3 text-center tipo-cta leading-normal transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline-brand-green-soft max-md:text-xs md:min-h-11 md:flex-none md:px-4'

export function VentanaProyecto({ obra, ampliada, onAmpliar, controles }: Props) {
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
    // Al sacar el recorrido del panel sticky, preservá su lugar para que
    // Contacto no suba por encima de los botones al cerrar la ventana.
    const hueco = enPagina.current
    if (ampliada && hueco) hueco.style.height = hueco.offsetHeight + 'px'
    lugar.appendChild(soporte)
    if (!ampliada && hueco) hueco.style.height = ''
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
  const [paso, setPaso] = useState({ proyecto: obra.id, vista: caso.initial })
  if (paso.proyecto !== obra.id) setPaso({ proyecto: obra.id, vista: caso.initial })
  const vista = paso.proyecto === obra.id ? paso.vista : caso.initial
  const [titulo, pista] = caso.screens[vista] ?? caso.screens[caso.initial]
  const partes = [
    [t('El problema', 'The challenge', 'O desafio'), caso.problem],
    [t('Qué hicimos', 'What we built', 'O que desenvolvemos'), caso.solution],
    [t('Por qué así', 'Why this approach', 'Por que fizemos assim'), caso.why],
    [t('Con qué', 'Tech stack', 'Tecnologias'), obra.stack.join(' · ')],
  ]

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2 sm:mb-7 sm:gap-3">
        <button type="button" onClick={() => onAmpliar(true)} aria-haspopup="dialog" className={accion}>
          <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-4">
            <path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" />
          </svg>
          {t('Ampliar demo', 'Expand demo', 'Ampliar demo')}
        </button>
        {obra.url && (
          <a href={obra.url} target="_blank" rel="noopener noreferrer" className={`${accion} text-brand-green-soft`}>
            {t('Ver el sitio', 'Visit site', 'Visitar site')} <span aria-hidden="true" className="text-base">↗</span>
          </a>
        )}
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_clamp(18rem,26vw,25rem)] lg:gap-[3vw]">
        <div
          ref={enPagina}
          role="region"
          aria-label={t(`Demo interactiva de ${obra.name}`, `${obra.name} interactive demo`, `Demo interativa de ${obra.name}`)}
          className="min-h-64 min-w-0 [&_.overscroll-contain]:overscroll-y-auto"
        />
        <aside aria-label={t('Sobre el proyecto', 'About the project', 'Sobre o projeto')} className="grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <div aria-live="polite" aria-atomic="true" className="hidden border-l-2 border-brand-green-soft pl-4 md:block sm:col-span-2 lg:col-span-1">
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
        aria-label={t(`Demo de ${obra.name}`, `${obra.name} demo`, `Demo de ${obra.name}`)}
        onClose={() => onAmpliar(false)}
        onClick={(e) => { if (e.target === e.currentTarget) onAmpliar(false) }}
        className="m-auto h-dvh max-h-dvh w-full max-w-none overscroll-contain bg-brand-ink text-brand-cream backdrop:bg-black/85 md:h-auto md:max-h-[96dvh] md:w-[min(92vw,80rem)] md:border md:border-brand-hair"
      >
        <div>
          <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-brand-hair bg-brand-ink p-3 md:flex-nowrap md:gap-3 md:border-0 md:px-5">
            <span className="min-w-0 break-words tipo-rotulo" aria-live="polite">{obra.name}</span>
            <div className="ml-auto flex shrink-0 items-center gap-2 max-md:[&_[data-contador-proyecto]]:hidden md:gap-3">
              {controles}
              <button type="button" onClick={() => onAmpliar(false)} aria-label={t('Cerrar demo', 'Close demo', 'Fechar demo')} className="grid size-11 place-items-center border border-brand-hair hover:text-brand-green-soft">✕</button>
            </div>
          </div>
          <p aria-live="polite" className="hidden px-5 pb-3 tipo-texto md:block">{pista}</p>
          <div ref={enVentana} className="min-w-0 px-2 pb-6 pt-2 md:px-5 md:pb-5 md:pt-0" />
        </div>
      </dialog>

      {(cargada === obra.id || ampliada) && createPortal(
        <Recorrido key={obra.id} proyecto={obra.id} vista={vista} cambiar={vista => setPaso({ proyecto: obra.id, vista })} />,
        soporte,
      )}
    </>
  )
}
