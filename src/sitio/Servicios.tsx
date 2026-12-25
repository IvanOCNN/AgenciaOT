import { useState } from 'react'
import { t } from '../idioma'
import { services, proceso } from '../data/services'
import { TiraStack } from './TiraStack'

/** Qué hacemos: los servicios, de a uno abierto; cómo trabajamos y qué queda del lado del cliente. */
export function Servicios() {
  const [abierto, setAbierto] = useState<number | null>(null)

  return (
    <div id="servicios" className="bg-black px-[clamp(18px,4vw,48px)] pb-[72px] pt-10">
      <div data-revela className="revela flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2 className="tipo-titulo">{t('Qué hacemos', 'What we do', 'O que fazemos')}</h2>
        <p className="max-w-[24rem] tipo-texto text-brand-cream/60">
          {t(
            'Diseñamos, conectamos y mantenemos las herramientas que usás para vender y atender a tus clientes.',
            'We design, integrate and maintain the tools you use to sell and support your customers.',
            'Criamos, integramos e mantemos as ferramentas que você usa para vender e atender seus clientes.',
          )}
        </p>
      </div>

      {/* Una fila por servicio, sin tarjetas: el detalle se abre a pedido. */}
      <div data-revela className="revela mt-8 border-t border-brand-hair">
        {services.map((s, i) => {
          const abierta = abierto === i
          const id = `servicio-${i}`
          return (
            <div key={s.title} className="border-b border-brand-hair">
              <h3>
                <button
                  type="button"
                  onClick={() => setAbierto(abierta ? null : i)}
                  aria-expanded={abierta}
                  aria-controls={id}
                  className="group relative flex w-full items-start gap-3.5 py-6 text-left outline-none sm:items-center sm:gap-10 sm:py-9"
                >
                  {/* El verde entra de izquierda a derecha y llega a los bordes de la
                      pantalla, por encima del margen del panel. También con el teclado. */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 -inset-x-[clamp(18px,4vw,48px)] origin-left scale-x-0 bg-brand-green-soft transition-transform duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] group-hover:scale-x-100 group-focus-visible:scale-x-100 motion-reduce:transition-none"
                  />
                  <span className="relative w-6 flex-none pt-1.5 tipo-rotulo text-brand-green-soft transition-colors duration-300 group-hover:text-brand-cream group-focus-visible:text-brand-cream sm:w-12 sm:pt-0">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="relative flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-10">
                    <span className="min-w-0 flex-1 break-words font-display text-[clamp(1.75rem,4.4vw,4rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.01em]">
                      {s.title}
                    </span>
                    <span className="tipo-texto text-brand-cream/60 transition-colors duration-300 group-hover:text-brand-cream group-focus-visible:text-brand-cream sm:max-w-[20rem]">
                      {s.description}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="relative grid size-11 flex-none place-items-center border border-brand-cream/20 tipo-texto text-brand-cream/70 transition-colors duration-300 group-hover:border-brand-cream group-hover:text-brand-cream group-focus-visible:border-brand-cream group-focus-visible:text-brand-cream"
                  >
                    {/* Apunta hacia abajo; abierta, se da vuelta. */}
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      className={`size-4 transition-transform duration-300 motion-reduce:transition-none ${abierta ? 'rotate-180' : ''}`}
                    >
                      <path d="M2.5 5.5 8 11l5.5-5.5" />
                    </svg>
                  </span>
                </button>
              </h3>

              {abierta && (
                <div id={id} className="flex flex-wrap gap-x-16 gap-y-7 pb-10 pl-[38px] sm:pb-14 sm:pl-[88px] sm:pr-[84px]">
                  <p className="min-w-0 max-w-[34rem] flex-[1_1_20rem] tipo-texto text-brand-cream/70">{s.detail}</p>
                  <div className="min-w-0 flex-[1_1_18rem]">
                    <p className="tipo-rotulo text-brand-green-soft">{t('Qué incluye', 'What’s included', 'O que está incluído')}</p>
                    <ul className="mt-3 grid list-none gap-x-8 p-0 sm:grid-cols-2">
                      {s.incluye.map((linea) => (
                        <li key={linea} className="border-t border-brand-hair py-3 tipo-texto text-brand-cream/85">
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
        <h3 data-revela className="revela tipo-subtitulo">{t('Cómo trabajamos', 'How we work', 'Como trabalhamos')}</h3>
        <ol className="mt-8 flex list-none flex-wrap gap-10 p-0 sm:gap-12">
          {proceso.map((paso, i) => (
            <li key={paso.titulo} data-revela className="revela min-w-0 flex-[1_1_18rem] border-t border-brand-hair pt-6">
              {/* El 2 de Helvena se cruza consigo mismo: el relleno negro, pintado
                  encima del trazo, tapa el cruce y deja sólo la mitad de afuera. */}
              <span
                aria-hidden="true"
                className="block font-display text-[clamp(4.5rem,7.8vw,7rem)] font-extrabold leading-[0.9] text-black [-webkit-text-stroke:2px_rgba(242,242,240,0.45)] [paint-order:stroke_fill]"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <h4 className="mt-6 tipo-subtitulo">{paso.titulo}</h4>
              <p className="mt-3.5 max-w-[24rem] tipo-texto text-brand-cream/65">{paso.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <TiraStack />

      <section data-revela className="revela mt-24 flex flex-wrap items-stretch sm:mt-40">
        <div className="flex min-w-0 flex-[1_1_22rem] flex-col justify-center gap-6 pb-8 sm:py-10 sm:pr-16">
          <p className="tipo-rotulo text-brand-green-soft">{t('Lo que entregamos', 'What you get', 'O que entregamos')}</p>
          <p className="font-display text-[clamp(1.9rem,3.6vw,3.4rem)] font-extrabold uppercase leading-[0.98] tracking-[-0.01em]">
            {t(
              'Te entregamos el código, la base de datos y los manuales.',
              'You get the source code, the database and the manuals.',
              'Você recebe o código-fonte, o banco de dados e os manuais.',
            )}
          </p>
          <p className="max-w-[30rem] tipo-texto text-brand-cream/70">
            {t(
              'Capacitamos a tu equipo para que pueda usar el sistema y dejamos documentado cómo mantenerlo.',
              'We train your team to use the system and document how to maintain it.',
              'Treinamos sua equipe para usar o sistema e documentamos como fazer a manutenção.',
            )}
          </p>
        </div>
        {/* Vertical: entra entera, sin recorte. */}
        <div className="relative min-w-0 flex-[1_1_18rem] sm:flex-[0_1_26rem]">
          <img loading="lazy" decoding="async"
            src="/img/retro.webp"
            alt={t('Una terminal antigua sobre un escritorio', 'A vintage computer terminal on a desk', 'Um terminal antigo sobre uma escrivaninha')}
            width={770}
            height={1024}
            className="block h-auto w-full opacity-85"
          />
          <div className="absolute inset-0 hidden bg-gradient-to-r from-black to-transparent to-30% sm:block" />
        </div>
      </section>
    </div>
  )
}
