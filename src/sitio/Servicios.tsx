import { useState } from 'react'
import { services, proceso } from '../data/services'

/** Qué hacemos: los servicios, de a uno abierto; cómo trabajamos y qué queda del lado del cliente. */
export function Servicios() {
  const [abierto, setAbierto] = useState<number | null>(0)

  return (
    <div id="servicios" className="bg-black px-[clamp(18px,4vw,48px)] pb-[72px] pt-10">
      <div data-revela className="revela flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2 className="tipo-titulo">Qué hacemos</h2>
        <p className="max-w-[24rem] tipo-texto text-brand-cream/60">
          Software a medida para negocios que ya funcionan.
        </p>
      </div>

      {/* Un menú de consola: una fila por servicio y el detalle se abre a pedido. */}
      <div data-revela className="revela mt-8 border-t-4 border-double border-consola-borde">
        {services.map((s, i) => {
          const abierta = abierto === i
          const id = `servicio-${i}`
          return (
            <div key={s.title} className="border-b border-consola-borde/50">
              <h3>
                <button
                  type="button"
                  onClick={() => setAbierto(abierta ? null : i)}
                  aria-expanded={abierta}
                  aria-controls={id}
                  className="con-sel group relative flex w-full items-start gap-3.5 py-6 text-left outline-none sm:items-center sm:gap-8 sm:py-8"
                >
                  {/* La barra del renglón marcado entra a saltos de izquierda a
                      derecha y llega a los bordes de la pantalla, por encima del
                      margen del panel. También con el teclado. Es el azul de las
                      barras: la crema encima da 10,4:1. */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 -inset-x-[clamp(18px,4vw,48px)] origin-left scale-x-0 bg-consola-barra transition-transform duration-300 ease-[steps(6,end)] group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
                  />
                  <span className="relative flex w-10 flex-none items-center gap-1.5 pt-1 tipo-rotulo text-brand-green-soft sm:w-16 sm:pt-0">
                    <span aria-hidden="true" className="sel">
                      ▶
                    </span>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="relative flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-10">
                    <span className="tipo-pixel tam-pixel min-w-0 flex-1 break-words [--tam:clamp(32px,4.4vw,64px)]">
                      {s.title}
                    </span>
                    <span className="tipo-texto text-brand-cream/70 group-hover:text-brand-cream group-focus-visible:text-brand-cream sm:max-w-[20rem]">
                      {s.description}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="bisel relative grid size-11 flex-none place-items-center tipo-cta"
                  >
                    {abierta ? '−' : '+'}
                  </span>
                </button>
              </h3>

              {abierta && (
                <div id={id} className="flex flex-wrap gap-x-16 gap-y-7 pb-10 pl-[54px] sm:pb-14 sm:pl-[96px] sm:pr-[76px]">
                  <p className="min-w-0 max-w-[34rem] flex-[1_1_20rem] tipo-texto text-brand-cream/75">{s.detail}</p>
                  <div className="min-w-0 flex-[1_1_22rem]">
                    <p className="tipo-rotulo text-brand-green-soft">Qué incluye</p>
                    <ul className="bloques mt-3">
                      {s.incluye.map((linea) => (
                        <li key={linea} className="bloque tipo-texto text-brand-cream/85">
                          {linea}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <section className="mt-24 sm:mt-40">
        <h3 data-revela className="revela tipo-subtitulo">Cómo trabajamos</h3>
        <ol className="mt-8 flex list-none flex-wrap gap-10 p-0 sm:gap-12">
          {proceso.map((paso, i) => (
            <li key={paso.titulo} data-revela className="revela min-w-0 flex-[1_1_18rem] border-t-4 border-double border-consola-borde pt-6">
              <span
                aria-hidden="true"
                className="tipo-pixel tam-pixel block leading-none text-consola-borde [--tam:clamp(72px,7.8vw,112px)]"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h4 className="mt-6 tipo-subtitulo">{paso.titulo}</h4>
              <p className="mt-3.5 max-w-[24rem] tipo-texto text-brand-cream/70">{paso.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section data-revela className="revela mt-24 flex flex-wrap items-center gap-6 sm:mt-40">
        <div className="ventana flex min-w-0 flex-[1_1_22rem] flex-col">
          <p className="ventana-barra">
            <span aria-hidden="true" className="text-brand-green-soft">▶</span>
            Lo que entregamos
            <span aria-hidden="true" className="trama" />
          </p>
          <div className="flex flex-col gap-6 p-6 sm:p-9">
            <p className="tipo-pixel tam-pixel [--tam:clamp(32px,3.2vw,48px)]">
              El código, la base y los manuales quedan de tu lado.
            </p>
            <p className="max-w-[30rem] tipo-texto text-brand-cream/75">
              Capacitamos a tu equipo hasta que lo maneje sin nosotros. Si mañana trabajás con otros,
              no arrancan de cero.
            </p>
          </div>
        </div>
        {/* Vertical: entra entera, sin recorte. */}
        <div className="relative min-w-0 flex-[1_1_18rem] sm:flex-[0_1_26rem]">
          <img loading="lazy" decoding="async"
            src="/img/retro.webp"
            alt="Una terminal antigua sobre un escritorio"
            width={770}
            height={1024}
            className="block h-auto w-full opacity-85"
          />
        </div>
      </section>
    </div>
  )
}
