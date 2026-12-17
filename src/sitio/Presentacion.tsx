import { useRef, useState } from 'react'
import { projects } from '../data/projects'
import { Marca } from './Marca'
import { Carrusel, type ControlCarrusel } from './carrusel/Carrusel'
import { VentanaProyecto } from './VentanaProyecto'

const flecha = 'bisel grid size-11 place-items-center tipo-cta'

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
        className="con-sel bisel mt-4 inline-flex min-h-11 items-center gap-2 px-4 tipo-cta"
      >
        <span aria-hidden="true" className="sel">
          ▶
        </span>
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
            className="pointer-events-none absolute left-[2.6%] top-[-10vw] aspect-[1116/636] w-[95%] text-brand-cream/40 sm:left-[20%] sm:top-[-3.2vw] sm:w-[80%]"
          />
          {/* En la pixel: 9,6vw redondeado a 8 px, así cada píxel de la letra es entero. */}
          <h1
            id="titular"
            className="tipo-pixel tam-pixel relative z-10 leading-[1.125] [--tam:9.6vw] 2xl:[--tam:152px]"
          >
            <span className="block">Agencia de</span>
            <span className="block pl-[12vw] sm:pl-[16vw]">desarrollo</span>
            <span className="block">
              de software
              {/* El cursor de bloque que espera, como al final de un renglón tecleado. */}
              <span
                aria-hidden="true"
                data-deco
                className="titila ml-[0.125em] inline-block h-[0.875em] w-[0.625em] bg-brand-green-soft align-baseline"
              />
            </span>
          </h1>
          {/* En celular el hero sobra de alto: la bajada baja y crece para llenarlo. */}
          <p className="relative z-10 mt-[12vh] w-fit max-w-[30rem] bg-black py-1 pr-3 tipo-texto text-brand-cream/85 max-sm:text-[16px] max-sm:leading-[1.75] sm:mt-8">
            Cuatro programadores del NEA argentino. <br className="hidden sm:inline" />
            CRMs, puntos de venta, integraciones con WhatsApp <br className="hidden sm:inline" />y
            facturación para negocios que ya funcionan.
          </p>
        </div>

        <div className="relative z-10 mt-auto pt-10">
          <a
            href="#proyectos"
            className="con-sel inline-flex w-fit items-center gap-2 tipo-cta text-brand-cream/80 hover:text-brand-cream"
          >
            <span aria-hidden="true" className="sel">
              ▶
            </span>
            Ver lo que hicimos ↓
          </a>
        </div>
      </section>

      <section id="proyectos" className="mt-7 border-t-4 border-double border-consola-borde pt-10">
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
        <p className="mt-2 text-center tipo-rotulo text-brand-cream/60">Arrastrá para recorrer · tocá uno para verlo</p>

        <Ficha
          indice={activo}
          mover={(pasos) => carrusel.current?.mover(pasos)}
          onAbrir={() => setAbierto(activo)}
        />
        <VentanaProyecto indice={abierto} onCerrar={() => setAbierto(null)} onMover={moverAbierto} />
      </section>

      <section className="mt-24 pb-2">
        <div data-revela className="revela flex flex-wrap items-stretch gap-6">
          <div className="relative min-h-[360px] min-w-0 flex-[1_1_20rem] overflow-hidden sm:min-h-[480px]">
            <img loading="lazy" decoding="async"
              src="/img/obra-pensamos.webp"
              alt=""
              className="absolute inset-0 h-full w-full object-contain opacity-85"
            />
          </div>
          <div className="ventana flex min-w-0 flex-[1_1_22rem] flex-col self-center">
            <p className="ventana-barra">
              <span aria-hidden="true" className="text-brand-green-soft">▶</span>
              Cómo lo pensamos
              <span aria-hidden="true" className="trama" />
            </p>
            <div className="flex flex-col gap-6 p-6 sm:p-9">
              <p className="tipo-pixel tam-pixel [--tam:clamp(32px,3.2vw,48px)]">
                No reemplazamos a quien atiende, factura o vende.
              </p>
              <p className="max-w-[30rem] tipo-texto text-brand-cream/75">
                Le sacamos de encima lo repetido, para que le quede el trabajo que sí requiere criterio.
              </p>
            </div>
          </div>
        </div>
      </section>

    </div>
  )
}
