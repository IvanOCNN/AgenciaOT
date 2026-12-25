import { useEffect, useLayoutEffect, useRef } from 'react'
import { caseStudies } from '../data/caseStudies'
import { projects, type Project } from '../data/projects'
import { t } from '../idioma'
import { enlaceDeProyecto, vaEntera } from './proyectoAbierto'

const foco = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-soft'

/**
 * La página de un proyecto: a la izquierda sus datos, fijos; a la derecha, las
 * imágenes. Es un `<dialog>` a pantalla completa: trae el foco y Escape.
 */
export function FichaProyecto({ obra, onCerrar }: { obra: Project; onCerrar: () => void }) {
  const ventana = useRef<HTMLDialogElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    const d = ventana.current
    if (!d) return
    d.showModal()
    const raiz = document.documentElement
    const antes = raiz.style.overflow
    raiz.style.overflow = 'hidden'
    return () => {
      d.close()
      raiz.style.overflow = antes
    }
  }, [])

  // Al pasar a otro proyecto, desde arriba.
  useEffect(() => {
    ventana.current?.scrollTo({ top: 0, behavior: 'instant' })
    titulo.current?.focus({ preventScroll: true })
  }, [obra.id])

  const caso = caseStudies[obra.id]
  const datos: [string, string[]][] = [
    [t('Cliente', 'Client', 'Cliente'), [obra.client ?? t('Producto propio', 'Our own product', 'Produto próprio')]],
    ...(obra.year ? [[t('Año', 'Year', 'Ano'), [obra.year]] as [string, string[]]] : []),
    [t('Tipo', 'Type', 'Tipo'), obra.category.split(' · ')],
  ]
  const otros = projects.filter((p) => p.id !== obra.id)

  return (
    <dialog
      ref={ventana}
      aria-labelledby="ficha-proyecto"
      onCancel={(e) => {
        e.preventDefault()
        onCerrar()
      }}
      // Un segundo Escape lo cierra aunque se haya frenado el primero. Con StrictMode
      // llega tarde el aviso del primer montaje, con la ventana ya abierta de nuevo.
      onClose={(e) => { if (!e.currentTarget.open) onCerrar() }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-black text-brand-cream backdrop:bg-black"
    >
      <div className="grid items-start gap-x-3 px-[clamp(18px,3vw,48px)] lg:grid-cols-[clamp(17rem,20vw,22rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-8 lg:sticky lg:top-0 lg:h-dvh lg:justify-between lg:overflow-y-auto lg:pb-4">
          <div>
            <div className="sticky top-0 z-10 bg-black py-1.5">
              <button type="button" onClick={onCerrar} className={`flex min-h-11 items-center gap-2 tipo-texto leading-none hover:text-brand-green-soft ${foco}`}>
                <span aria-hidden="true">←</span> {t('Todos los proyectos', 'All projects', 'Todos os projetos')}
              </button>
            </div>
            <h2 id="ficha-proyecto" ref={titulo} tabIndex={-1} className="tipo-subtitulo pb-4 pt-1 outline-none">{obra.name}</h2>
            <dl className="tipo-texto leading-normal">
              {datos.map(([nombre, valores]) => (
                <div key={nombre} className="grid grid-cols-[5.5rem_1fr] border-t border-brand-hair py-1.5 last:border-b">
                  <dt className="text-brand-cream/60">{nombre}</dt>
                  <dd>{valores.map((v) => <span key={v} className="block">{v}</span>)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 grid gap-3 tipo-texto leading-relaxed text-brand-cream/80">
              {[obra.description, caso.problem, caso.solution, caso.why].map((parrafo) => <p key={parrafo}>{parrafo}</p>)}
            </div>
          </div>
          <OtrosProyectos otros={otros} className="max-lg:hidden" />
        </div>

        <ul className="grid grid-cols-1 gap-2 pt-6 sm:grid-cols-2 lg:pb-3 lg:pt-3">
          {obra.gallery.map((imagen, i) => (
            <li key={imagen.src} className={`border border-brand-hair ${vaEntera(i, obra.gallery.length) ? 'sm:col-span-2' : ''}`}>
              <img
                src={imagen.src}
                alt={imagen.alt}
                loading={i < 2 ? 'eager' : 'lazy'}
                decoding="async"
                className="block aspect-[16/10] w-full object-cover object-top"
              />
            </li>
          ))}
        </ul>
        <OtrosProyectos otros={otros} className="pb-8 pt-10 lg:hidden" />
      </div>
    </dialog>
  )
}

/** Con `replace`: ir de uno a otro no suma pasos, y Atrás vuelve a la lista. */
function OtrosProyectos({ otros, className }: { otros: Project[]; className: string }) {
  return (
    <nav aria-label={t('Más proyectos', 'More projects', 'Mais projetos')} className={className}>
      <p className="pb-2 tipo-texto text-brand-cream/60">{t('Más proyectos', 'More projects', 'Mais projetos')}</p>
      <ul>
        {otros.map((p) => (
          <li key={p.id} className="border-t border-brand-hair last:border-b">
            <a
              href={enlaceDeProyecto(p.id)}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return
                e.preventDefault()
                window.location.replace(enlaceDeProyecto(p.id))
              }}
              className={`flex min-h-11 items-center justify-between gap-3 tipo-texto leading-normal hover:text-brand-green-soft ${foco}`}
            >
              {p.name} <span aria-hidden="true">→</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
