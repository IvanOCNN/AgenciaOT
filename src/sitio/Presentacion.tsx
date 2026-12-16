import { useRef, useState } from 'react'
import { projects } from '../data/projects'
import { Marca } from './Marca'
import { Carrusel, type ControlCarrusel } from './carrusel/Carrusel'
import { VentanaProyecto } from './VentanaProyecto'

const flecha =
  'grid size-11 place-items-center border border-brand-cream/20 tipo-texto text-brand-cream/70 transition-colors hover:border-brand-green-soft hover:text-brand-green-soft'

/** La ficha del proyecto que está al centro del carrusel; el resto, en la ventana. */
function Ficha({
  indice,
  mover,
  onAbrir,
}: {
  indice: number
  mover: (pasos: number) => void
  onAbrir: () => void
}) {
  const obra = projects[indice]

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
        <div aria-live="polite" className="min-w-0 flex-[1_1_22rem]">
          <div className="flex flex-wrap items-baseline gap-x-[18px] gap-y-1.5">
            <span className="tipo-rotulo text-brand-green-soft">{String(indice + 1).padStart(2, '0')}</span>
            <h3 className="tipo-subtitulo min-w-0 break-words">{obra.name}</h3>
            <span className="tipo-rotulo text-brand-cream/60">{obra.category}</span>
          </div>
          <p className="mt-3 max-w-[34rem] tipo-texto text-brand-cream/70">{obra.tagline}</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="mr-3 tipo-rotulo text-brand-cream/60">
            {String(indice + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
          </span>
          <button type="button" onClick={() => mover(-1)} aria-label="Proyecto anterior" className={flecha}>
            ←
          </button>
          <button type="button" onClick={() => mover(1)} aria-label="Proyecto siguiente" className={flecha}>
            →
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onAbrir}
        aria-haspopup="dialog"
        className="mt-3 min-h-11 tipo-texto text-brand-cream/70 underline underline-offset-4 transition-colors hover:text-brand-cream"
      >
        Ver el proyecto →
      </button>
    </div>
  )
}

/** Lo que aparece parado en la entrada: quiénes somos y qué dejamos hecho. */
export function Presentacion() {
  const [activo, setActivo] = useState(0)
  const [abierto, setAbierto] = useState<number | null>(null)
  const carrusel = useRef<ControlCarrusel>(null)

  // Dentro de la ventana, pasar de proyecto también mueve el carrusel de atrás.
  const moverAbierto = (pasos: number) => {
    setAbierto((i) => (i === null ? i : (i + pasos + projects.length) % projects.length))
    carrusel.current?.mover(pasos)
  }

  return (
    <div
      id="inicio"
      className="flex flex-col gap-2.5 bg-black px-[clamp(18px,4vw,48px)] pb-6 pt-[18px]"
    >
      {/* El hero llena la primera pantalla del panel, descontando la barra: título, bajada y
          el enlace a proyectos, con el logo en grande detrás. Sin grilla ni imagen de fondo. */}
      <section
        aria-labelledby="titular"
        className="relative flex min-h-[calc(100dvh-5.5rem)] flex-col overflow-hidden pb-8 pt-6 sm:pt-7"
      >
        <div className="relative mt-6 sm:mt-10">
          {/* Estirado a propósito, como en el diseño: por eso `preserveAspectRatio="none"`. */}
          <Marca
            aria-hidden="true"
            preserveAspectRatio="none"
            className="pointer-events-none absolute left-[2.6%] top-[-10vw] aspect-[1116/636] w-[95%] text-brand-cream/50 sm:left-[20%] sm:top-[-3.2vw] sm:w-[80%]"
          />
          <h1
            id="titular"
            className="relative z-10 font-display text-[10.4vw] font-extrabold uppercase leading-[0.86] tracking-[-0.025em] 2xl:text-[10rem]"
          >
            <span className="block">Agencia de</span>
            <span className="block pl-[12vw] sm:pl-[16vw]">desarrollo</span>
            <span className="block">
              de software
              <span aria-hidden="true" className="ml-[0.1em] inline-block size-[0.16em] bg-brand-green-soft" />
            </span>
          </h1>
          {/* En celular el hero sobra de alto: la bajada baja y crece para llenarlo. */}
          <p className="relative z-10 mt-[12vh] max-w-[26rem] tipo-texto text-brand-cream/70 max-sm:text-[16px] max-sm:leading-[1.75] sm:mt-7">
            Cuatro programadores del NEA argentino. <br className="hidden sm:inline" />
            CRMs, puntos de venta, integraciones con WhatsApp <br className="hidden sm:inline" />y
            facturación para negocios que ya funcionan.
          </p>
        </div>

        <div className="relative z-10 mt-auto pt-10">
          <div className="flex flex-col gap-4">
            <a
              href="#proyectos"
              className="w-fit tipo-texto text-brand-cream/70 underline underline-offset-4 transition-colors hover:text-brand-cream"
            >
              Ver lo que hicimos ↓
            </a>
          </div>
        </div>
      </section>

      <section id="proyectos" className="mt-7 border-t border-brand-hair pt-10">
        <div data-revela className="revela flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="tipo-titulo">Lo que hicimos</h2>
          <p className="max-w-[24rem] tipo-texto text-brand-cream/60">
            Sistemas propios y a medida, del problema a producción.
          </p>
        </div>

        {/* A todo el ancho, sin el margen del panel: la lente dobla la tira contra los bordes. */}
        <div className="-mx-[clamp(18px,4vw,48px)] mt-8 h-[min(92vw,32rem)] sm:h-[min(40vw,72vh)]">
          <Carrusel
            ref={carrusel}
            obras={projects}
            onActivo={setActivo}
            onElegir={setAbierto}
            quieto={abierto !== null}
          />
        </div>
        <p className="mt-2 text-center tipo-rotulo text-brand-cream/50">Arrastrá para recorrer · tocá uno para verlo</p>

        <Ficha
          indice={activo}
          mover={(pasos) => carrusel.current?.mover(pasos)}
          onAbrir={() => setAbierto(activo)}
        />
        <VentanaProyecto indice={abierto} onCerrar={() => setAbierto(null)} onMover={moverAbierto} />
      </section>

      <section className="mt-24 pb-2">
        <div data-revela className="revela flex flex-wrap items-stretch">
          <div className="relative min-h-[360px] min-w-0 flex-[1_1_20rem] overflow-hidden sm:min-h-[480px]">
            <img loading="lazy" decoding="async"
              src="/img/obra-pensamos.webp"
              alt=""
              className="absolute inset-0 h-full w-full object-contain opacity-85"
            />
            <div className="absolute inset-0 hidden bg-gradient-to-r from-transparent from-45% to-black sm:block" />
          </div>
          <div className="flex min-w-0 flex-[1_1_22rem] flex-col justify-center gap-6 py-8 sm:p-10">
            <p className="tipo-rotulo text-brand-green-soft">Cómo lo pensamos</p>
            <p className="font-display text-[clamp(1.9rem,3.6vw,3.4rem)] font-extrabold uppercase leading-[0.98] tracking-[-0.01em]">
              No reemplazamos a quien atiende, factura o vende.
            </p>
            <p className="max-w-[30rem] tipo-texto text-brand-cream/70">
              Le sacamos de encima lo repetido, para que le quede el trabajo que sí requiere criterio.
            </p>
          </div>
        </div>
      </section>

    </div>
  )
}
