import { useEffect, useRef } from 'react'
import { projects } from '../data/projects'
import { caseStudies } from '../data/caseStudies'

interface Props {
  /** El proyecto abierto, o `null` con la ventana cerrada. */
  indice: number | null
  onCerrar: () => void
  /** Pasar al proyecto anterior o siguiente sin cerrar. */
  onMover: (pasos: number) => void
}

const flecha = 'bisel grid size-11 place-items-center tipo-cta'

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
      className="dialogo-consola m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-brand-cream sm:m-auto sm:h-auto sm:max-h-[88dvh] sm:w-[min(64rem,92vw)]"
    >
      {obra && (
        <div className="ventana flex h-full max-h-[inherit] flex-col">
          <div className="ventana-barra gap-4 py-2 sm:px-6">
            <span>
              <span aria-hidden="true" className="text-brand-green-soft">▶ </span>
              Proyecto {String(indice! + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
            </span>
            <span aria-hidden="true" className="trama" />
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
              className="tipo-pixel tam-pixel mt-3 break-words [--tam:clamp(32px,5vw,64px)]"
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
                className="con-sel bisel mt-5 inline-flex min-h-11 items-center gap-2 px-4 tipo-cta"
              >
                <span aria-hidden="true" className="sel">
                  ▶
                </span>
                Ver el sitio ↗
              </a>
            )}

            {partes.length > 0 && (
              <dl className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-3">
                {partes.map(([titulo, texto]) => (
                  <div key={titulo} className="border-t-4 border-double border-consola-borde pt-4">
                    <dt className="tipo-rotulo text-brand-green-soft">{titulo}</dt>
                    <dd className="mt-2.5 tipo-texto text-brand-cream/75">{texto}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-[2fr_1fr]">
              <div className="border-t-4 border-double border-consola-borde pt-4">
                <p className="tipo-rotulo text-brand-green-soft">Lo que hace</p>
                <ul className="bloques mt-3">
                  {obra.features.map((f) => (
                    <li key={f.text} className="bloque tipo-texto text-brand-cream/85">
                      {f.text}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t-4 border-double border-consola-borde pt-4">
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
