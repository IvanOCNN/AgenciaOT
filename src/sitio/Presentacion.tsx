import { useCallback, useRef, useState, useSyncExternalStore, type FocusEvent } from 'react'
import { t } from '../idioma'
import { projects } from '../data/projects'
import { FichaProyecto } from './FichaProyecto'
import { ImagenesQueRotan } from './ImagenesQueRotan'
import { cerrarProyecto, enlaceDeProyecto, escucharHash, proyectoDelHash } from './proyectoAbierto'

/** Una ventana baja no deja lugar para clavar las tarjetas: ahí pasan de largo. */
const CLAVADA = '[@media(min-height:600px)]:sticky'

/**
 * Lo que hicimos: cada proyecto queda clavado bajo el título y el que sigue sube
 * y lo tapa. Es `position: sticky` y nada más: lo mueve el navegador.
 */
export function Presentacion() {
  const obra = proyectoDelHash(useSyncExternalStore(escucharHash, () => window.location.hash))
  const desdeLaLista = useRef(false)
  const lista = useRef<HTMLOListElement>(null)
  /** El proyecto con el mouse o el foco encima: el que va pasando sus imágenes. */
  const [encima, setEncima] = useState<string | null>(null)
  const soltar = (id: string) => setEncima((e) => (e === id ? null : e))
  const cerrar = useCallback(() => {
    cerrarProyecto(desdeLaLista.current)
    desdeLaLista.current = false
  }, [])

  // Con Tab se llega a una tarjeta tapada por la siguiente, y el navegador la da
  // por visible: se la lleva a donde se la ve entera.
  const destapar = (e: FocusEvent<HTMLAnchorElement>, indice: number) => {
    const tarjetas = lista.current?.children
    if (!tarjetas || !e.currentTarget.matches(':focus-visible')) return
    let y = lista.current!.getBoundingClientRect().top + window.scrollY
    for (let i = 0; i < indice; i++) y += (tarjetas[i] as HTMLElement).offsetHeight
    window.scrollTo({ top: y - parseFloat(getComputedStyle(tarjetas[indice]).top || '0'), behavior: 'instant' })
  }

  return (
    <div id="inicio" className="bg-black px-[clamp(18px,4vw,48px)] pb-14 sm:pb-24">
      <section id="proyectos" aria-labelledby="titulo-proyectos">
        <div className={`${CLAVADA} top-[var(--alto-barra)] z-10 flex h-[var(--alto-proyectos)] items-center bg-black`}>
          <h2 id="titulo-proyectos" data-revela className="revela tipo-titulo whitespace-nowrap">
            {t('Lo que hicimos', 'Our work', 'Nossos projetos')}
          </h2>
        </div>

        <ol ref={lista}>
          {/* El `after` tapa lo que sobresalga de una tarjeta anterior más alta. */}
          {projects.map((p, i) => (
            <li key={p.id} className={`${CLAVADA} top-[calc(var(--alto-barra)+var(--alto-proyectos))] border-t border-brand-hair bg-black py-4 [@media(min-height:600px)]:after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-black`}>
              <a
                href={enlaceDeProyecto(p.id)}
                aria-labelledby={`proyecto-${p.id}`}
                aria-describedby={`proyecto-${p.id}-que`}
                onClick={(e) => { desdeLaLista.current = !(e.ctrlKey || e.metaKey || e.shiftKey) }}
                onPointerEnter={(e) => { if (e.pointerType !== 'touch') setEncima(p.id) }}
                onPointerLeave={() => soltar(p.id)}
                onFocus={(e) => {
                  destapar(e, i)
                  if (e.currentTarget.matches(':focus-visible')) setEncima(p.id)
                }}
                onBlur={() => soltar(p.id)}
                className="group grid gap-x-3 gap-y-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft md:grid-cols-[58fr_42fr]"
              >
                <div className="overflow-hidden border border-brand-hair">
                  <ImagenesQueRotan
                    imagenes={p.gallery}
                    rota={encima === p.id && !obra}
                    className="aspect-video max-h-[calc(100dvh-var(--alto-barra)-var(--alto-proyectos)-2.25rem)] w-full transition-transform duration-700 group-hover:scale-[1.02] motion-reduce:transition-none"
                  />
                </div>
                <div className="flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-x-6 gap-y-2.5 md:flex-row-reverse md:items-start md:justify-between">
                    <h3 id={`proyecto-${p.id}`} className="tipo-subtitulo transition-colors group-hover:text-brand-green-soft md:max-w-[45%] md:text-right">
                      {p.name}
                    </h3>
                    <p id={`proyecto-${p.id}-que`} className="tipo-texto leading-normal text-brand-cream/75 md:max-w-[24rem] md:min-w-0 md:flex-1">
                      {p.description}
                    </p>
                  </div>
                  <ul className="tipo-texto leading-normal">
                    {p.category.split(' · ').map((tipo) => <li key={tipo}>{tipo}</li>)}
                  </ul>
                </div>
              </a>
            </li>
          ))}
        </ol>
      </section>

      {obra && <FichaProyecto obra={obra} onCerrar={cerrar} />}
    </div>
  )
}
