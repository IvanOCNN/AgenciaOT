import { useEffect, useRef, useState } from 'react'
import { t } from '../idioma'
import { projects } from '../data/projects'
import { Carrusel, type ControlCarrusel } from './carrusel/Carrusel'
import { VentanaProyecto } from './VentanaProyecto'

const flecha =
  'grid size-11 place-items-center border border-brand-cream/25 text-xl transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline-brand-green-soft'

/** La portada, el caso y la demo siempre muestran el mismo proyecto. */
export function Presentacion() {
  const [activo, setActivo] = useState(0)
  const [visible, setVisible] = useState(false)
  const [ampliada, setAmpliada] = useState(false)
  const [conFoco, setConFoco] = useState(false)
  const carrusel = useRef<ControlCarrusel>(null)
  const ficha = useRef<HTMLElement>(null)
  const demo = useRef<HTMLDivElement>(null)
  const obra = projects[activo]

  // Al llegar a la demo se detiene la deriva. Las flechas y el arrastre siguen
  // disponibles, incluso si el lienzo ya quedó arriba de la pantalla.
  useEffect(() => {
    const zona = demo.current
    if (!zona) return
    // No alcanza con que asomen los botones al pie de una pantalla alta.
    const obs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      rootMargin: '0px 0px -144px 0px',
    })
    obs.observe(zona)
    return () => obs.disconnect()
  }, [])

  const elegir = (indice: number) => {
    setActivo(indice)
    ficha.current?.focus({ preventScroll: true })
    ficha.current?.scrollIntoView({ block: 'start' })
  }

  const controles = (
    <div className="flex shrink-0 items-center gap-2">
      <span data-contador-proyecto className="mr-1 tipo-rotulo tabular-nums text-brand-cream/65 md:mr-2">
        <span className="text-brand-green-soft">{String(activo + 1).padStart(2, '0')}</span>
        {' / '}{String(projects.length).padStart(2, '0')}
      </span>
      <button type="button" onClick={() => carrusel.current?.mover(-1)} aria-label={t('Proyecto anterior', 'Previous project', 'Projeto anterior')} className={flecha}>
        ←
      </button>
      <button type="button" onClick={() => carrusel.current?.mover(1)} aria-label={t('Proyecto siguiente', 'Next project', 'Próximo projeto')} className={flecha}>
        →
      </button>
    </div>
  )

  return (
    <div id="inicio" className="bg-black px-[clamp(18px,4vw,48px)] pb-14 sm:pb-24">
      <section id="proyectos" className="pt-14">
        <h2 data-revela className="revela tipo-titulo">{t('Lo que hicimos', 'Our work', 'Nossos projetos')}</h2>

        {/* A todo el ancho para que la lente doble la tira contra los bordes. */}
        <div className="-mx-[clamp(18px,4vw,48px)] mt-4 h-[min(84vw,30rem)] sm:h-[min(32vw,64vh,48rem)]">
          <Carrusel
            ref={carrusel}
            obras={projects}
            onActivo={setActivo}
            onElegir={elegir}
            quieto={visible || conFoco || ampliada}
          />
        </div>
        <p className="text-center tipo-rotulo text-brand-cream/55">{t('Arrastrá para recorrer · Tocá para probar', 'Drag to browse · Tap to try it out', 'Arraste para explorar · Toque para testar')}</p>

        <article
          ref={ficha}
          tabIndex={-1}
          aria-labelledby="proyecto-activo"
          onFocus={() => setConFoco(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setConFoco(false)
          }}
          className="mt-8 scroll-mt-[var(--alto-barra)] border-t border-brand-hair pt-6 outline-none sm:mt-12"
        >
          <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
            <div aria-live="polite" aria-atomic="true" className="min-w-0 flex-[1_1_30rem]">
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
                <h3 id="proyecto-activo" className="font-display text-[clamp(1.75rem,3.2vw,3.75rem)] font-bold uppercase leading-none">
                  {obra.name}
                </h3>
                <span className="tipo-rotulo text-brand-green-soft">{obra.category}</span>
              </div>
              <p className="mt-2.5 tipo-texto text-brand-cream/75">{obra.tagline}</p>
            </div>
            {controles}
          </div>

          <div ref={demo} className="mt-5">
            <VentanaProyecto
              obra={obra}
              ampliada={ampliada}
              onAmpliar={setAmpliada}
              controles={controles}
            />
          </div>
        </article>
      </section>
    </div>
  )
}
