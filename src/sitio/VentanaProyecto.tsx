import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { projects } from '../data/projects'
import { caseStudies } from '../data/caseStudies'

// Cada maqueta va en su propio chunk: sólo se baja al abrir su proyecto.
const MaquetaRequena = lazy(() => import('./maquetas/requena/MaquetaRequena'))
const MaquetaCadama = lazy(() => import('./maquetas/cadama/MaquetaCadama'))
const MaquetaMobot = lazy(() => import('./maquetas/mobot/MaquetaMobot'))

/** La demo de cada proyecto que tiene una, con lo que se le indica al visitante. */
const DEMOS: Record<string, { pista: string; demo: ReactNode }> = {
  'repuestos-requena': { pista: 'Elegí un chat, escribí, usá "/" para respuestas rápidas', demo: <MaquetaRequena /> },
  cadama: { pista: 'Buscá, filtrá, elegí talle y terminá la compra', demo: <MaquetaCadama /> },
  mobot: { pista: 'Reservá una unidad, arrastrá leads en el pipeline y contestá con la IA', demo: <MaquetaMobot /> },
}

interface Props {
  /** El proyecto abierto, o `null` con la ventana cerrada. */
  indice: number | null
  onCerrar: () => void
  /** Pasar al proyecto anterior o siguiente sin cerrar. */
  onMover: (pasos: number) => void
}

const flecha =
  'grid size-11 place-items-center border border-brand-cream/20 tipo-texto text-brand-cream/70 transition-colors hover:border-brand-green-soft hover:text-brand-green-soft'

/**
 * La ficha entera de un proyecto, encima de todo. Es un `<dialog>` nativo: el
 * foco queda adentro, Escape cierra y al cerrar vuelve a donde estaba. En el
 * teléfono ocupa la pantalla y se scrollea sola, en vez de estirar la página.
 */
export function VentanaProyecto({ indice, onCerrar, onMover }: Props) {
  const ventana = useRef<HTMLDialogElement>(null)
  const abierta = indice !== null

  useEffect(() => {
    const d = ventana.current
    if (!d) return
    if (abierta && !d.open) d.showModal()
    if (!abierta && d.open) d.close()
    if (!abierta) return
    // Sin esto la rueda scrollea la página de atrás.
    const raiz = document.documentElement
    const antes = raiz.style.overflow
    raiz.style.overflow = 'hidden'
    return () => {
      raiz.style.overflow = antes
    }
  }, [abierta])

  // Cada proyecto arranca leído desde arriba.
  useEffect(() => {
    ventana.current?.querySelector('[data-desliza]')?.scrollTo(0, 0)
  }, [indice])

  const obra = indice === null ? null : projects[indice]
  const caso = obra ? caseStudies[obra.id] : undefined
  const demo = obra ? DEMOS[obra.id] : undefined
  const partes: Array<[string, string]> = caso
    ? [
        ['El problema', caso.problem],
        ['Qué hicimos', caso.solution],
        ['Por qué así', caso.why],
      ]
    : []

  return (
    <dialog
      ref={ventana}
      aria-labelledby="ventana-proyecto-titulo"
      onClose={onCerrar}
      // Tocar afuera del panel, sobre el fondo oscuro, también cierra.
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-brand-cream backdrop:bg-black/75 backdrop:backdrop-blur-[2px] sm:m-auto sm:h-auto sm:max-h-[88dvh] sm:w-[min(64rem,92vw)] opacity-0 translate-y-4 transition-[opacity,translate,display,overlay] transition-discrete duration-300 open:translate-y-0 open:opacity-100 starting:open:translate-y-4 starting:open:opacity-0 motion-reduce:transition-none"
    >
      {obra && (
        <div className="flex h-full max-h-[inherit] flex-col border-brand-hair bg-brand-ink sm:border">
          <div className="flex items-center justify-between gap-4 border-b border-brand-hair px-5 py-3 sm:px-8">
            <span className="tipo-rotulo text-brand-green-soft">
              {String(indice! + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onMover(-1)} aria-label="Proyecto anterior" className={flecha}>
                ←
              </button>
              <button type="button" onClick={() => onMover(1)} aria-label="Proyecto siguiente" className={flecha}>
                →
              </button>
              <button type="button" onClick={onCerrar} aria-label="Cerrar" className={`${flecha} ml-3`}>
                ✕
              </button>
            </div>
          </div>

          <div data-desliza className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 pt-7 sm:px-8 sm:pt-9">
            <p className="tipo-rotulo text-brand-cream/60">{obra.category}</p>
            <h2
              id="ventana-proyecto-titulo"
              className="mt-3 break-words font-display text-[clamp(2.2rem,5vw,4rem)] font-extrabold uppercase leading-[0.92] tracking-[-0.015em]"
            >
              {obra.name}
            </h2>
            <p className="mt-4 max-w-[40rem] text-[15px] leading-[1.7] text-brand-cream/85">{obra.tagline}</p>
            <p className="mt-3 max-w-[40rem] tipo-texto text-brand-cream/65">{obra.description}</p>

            {obra.url && (
              <a
                href={obra.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex min-h-11 items-center gap-2 border border-brand-cream/20 px-4 tipo-cta text-brand-cream/80 transition-colors hover:border-brand-green-soft hover:text-brand-green-soft"
              >
                Ver el sitio ↗
              </a>
            )}

            {demo && (
              <section aria-labelledby="maqueta-titulo" className="mt-9">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h3 id="maqueta-titulo" className="tipo-rotulo text-brand-green-soft">Probalo</h3>
                  <p className="tipo-rotulo text-brand-cream/55">{demo.pista}</p>
                </div>
                <Suspense
                  fallback={<div className="h-[min(660px,85dvh)] animate-pulse rounded-xl border border-brand-hair bg-white/5 motion-reduce:animate-none" />}
                >
                  {demo.demo}
                </Suspense>
              </section>
            )}

            {partes.length > 0 && (
              <dl className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-3">
                {partes.map(([titulo, texto]) => (
                  <div key={titulo} className="border-t border-brand-hair pt-4">
                    <dt className="tipo-rotulo text-brand-green-soft">{titulo}</dt>
                    <dd className="mt-2.5 tipo-texto text-brand-cream/75">{texto}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-[2fr_1fr]">
              <div className="border-t border-brand-hair pt-4">
                <p className="tipo-rotulo text-brand-green-soft">Lo que hace</p>
                <ul className="mt-2.5 grid list-none gap-x-8 p-0 sm:grid-cols-2">
                  {obra.features.map((f) => (
                    <li key={f.text} className="border-b border-brand-hair py-2.5 tipo-texto text-brand-cream/80">
                      {f.text}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-brand-hair pt-4">
                <p className="tipo-rotulo text-brand-green-soft">Con qué</p>
                <p className="mt-2.5 tipo-texto text-brand-cream/70">{obra.stack.join(' · ')}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
