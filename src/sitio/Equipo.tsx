import { useEffect, useRef, useState } from 'react'
import { t } from '../idioma'
import { team } from '../data/team'
import { Terminal } from './Terminal'

const rotulo = 'tipo-rotulo text-brand-cream/60'
const tira = 'border-t border-brand-hair px-[clamp(18px,4vw,48px)]'

/** Quiénes somos. Se toca una cara y se abre su ficha. */
export function Equipo() {
  const [elegido, setElegido] = useState<string | null>(null)
  const cinta = useRef<HTMLVideoElement>(null)
  // WCAG 2.2.2: lo que se mueve solo más de cinco segundos se tiene que poder frenar.
  const [pausado, setPausado] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  // Con `preload="none"` no baja nada hasta que se ve, y fuera de pantalla se
  // frena: son dos megas y la sección puede no visitarse nunca.
  useEffect(() => {
    const v = cinta.current
    if (!v) return
    if (pausado) {
      v.pause()
      return
    }
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => {})
      else v.pause()
    })
    obs.observe(v)
    return () => obs.disconnect()
  }, [pausado])

  const quien = team.find((m) => m.id === elegido)

  return (
    <div id="equipo" className="bg-black">
      <div
        data-revela
        className="revela grid gap-x-10 gap-y-7 px-[clamp(18px,4vw,48px)] pb-11 pt-10 sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]"
      >
        <h2 className="tipo-titulo break-words">
          {t('Quiénes', 'Who', 'Quem')}{' '}
          <br />
          {t('somos', 'we are', 'somos')}
        </h2>
        <p className="self-end tipo-texto text-brand-cream/70">
          {t(
            'Somos una agencia de cuatro programadores del NEA argentino, los mismos que ves trabajando en el estudio de arriba. Tocá una foto para conocernos.',
            'We’re a team of four developers from northeastern Argentina. That’s us working in the studio above. Tap a photo to meet us.',
            'Somos quatro desenvolvedores do nordeste da Argentina. Somos nós que você vê trabalhando no estúdio acima. Toque em uma foto para nos conhecer.',
          )}
        </p>
      </div>

      {/* Fotos en 2×2 a la izquierda y la terminal en el espacio que queda; en celular se apilan. */}
      <div className={`${tira} grid items-start gap-x-8 gap-y-6 pb-10 pt-[26px] lg:grid-cols-[minmax(0,24rem)_minmax(0,44rem)] lg:justify-center`}>
        <div className="min-w-0">
          <p className={`${rotulo} mb-[18px]`}>{t('El equipo', 'The team', 'A equipe')} · {String(team.length).padStart(2, '0')}</p>
          <ul className="grid list-none grid-cols-2 gap-2.5 p-0">
            {team.map((m) => {
              const activo = m.id === elegido
              return (
                <li key={m.id} className="flex min-w-0">
                  <button
                    type="button"
                    onClick={() => setElegido(activo ? null : m.id)}
                    aria-pressed={activo}
                    style={{ borderColor: activo ? m.accentColor : undefined }}
                    className="group relative flex-1 overflow-hidden border border-brand-hair bg-brand-ink p-0 text-left aspect-square"
                  >
                    {/* Sin alt: el nombre ya está en el botón, y leído dos veces sonaba "Retrato de Ivan Ivan". */}
                    <img loading="lazy" decoding="async"
                      src={m.photo}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover [object-position:center_12%]"
                    />
                    <span className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-brand-ink from-[18%] to-transparent" />
                    <span className="absolute inset-x-3.5 bottom-3 flex items-baseline justify-between gap-2">
                      <span className="display text-[0.95rem] tracking-[0.05em]">{m.name}</span>
                      <span
                        className="flex-none whitespace-nowrap tipo-rotulo"
                        style={{ color: m.accentColor }}
                      >
                        {activo ? t('Cerrar', 'Close', 'Fechar') : t('Ver +', 'View +', 'Ver +')}
                      </span>
                    </span>
                    {activo && (
                      <span
                        className="absolute inset-x-0 top-0 h-0.5"
                        style={{ background: m.accentColor }}
                      />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        {/* Toda la ficha vive adentro de la terminal; al cambiar de persona borra y reescribe sin remontar. */}
        <div className="min-w-0 lg:pt-[32px]">
          <Terminal persona={quien} todos={team} />
        </div>
      </div>

      <div
        data-revela
        className={`revela ${tira} grid items-center gap-x-10 gap-y-7 pb-10 pt-[34px] sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]`}
      >
        <div className="min-w-0">
          <h3 className="tipo-subtitulo break-words">
            {t('El cowork,', 'Our coworking space', 'Nosso coworking')}
            <br />
            {t('en timelapse', 'in time-lapse', 'em time-lapse')}
          </h3>
          <p className="mt-4 tipo-texto text-brand-cream/70">
            {t(
              'Un día de trabajo, desde que llega el primero hasta que el último apaga la luz.',
              'A day at work, from the first person through the door to the last one to turn out the lights.',
              'Um dia de trabalho, da chegada do primeiro à saída do último, que apaga a luz.',
            )}
          </p>
        </div>
        <div className="relative min-w-0 overflow-hidden border border-brand-hair sm:col-span-2">
          <video
            ref={cinta}
            src="/video/cowork-timelapse.mp4"
            poster="/img/cowork-poster.webp"
            width={960}
            height={540}
            muted
            loop
            playsInline
            preload="none"
            aria-label={t('Timelapse del cowork: un día entero de trabajo', 'A full day at our coworking space in time-lapse', 'Um dia inteiro de trabalho no coworking em time-lapse')}
            className="block h-auto w-full"
          />
          <button
            type="button"
            onClick={() => setPausado(!pausado)}
            aria-pressed={pausado}
            className="absolute bottom-3 right-3 border border-brand-cream/30 bg-black/70 px-3 py-1.5 tipo-rotulo text-brand-cream transition-colors hover:border-brand-green-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-soft"
          >
            {pausado ? t('Reproducir', 'Play', 'Reproduzir') : t('Pausar', 'Pause', 'Pausar')}
          </button>
        </div>
      </div>

      <div
        data-revela
        className={`revela ${tira} grid items-center gap-x-10 gap-y-7 pb-10 pt-[34px] sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]`}
      >
        <h3 className="tipo-subtitulo break-words">
          {t('Desde el', 'Based in', 'No nordeste')}
          <br />
          {t('NEA', 'northeastern Argentina', 'da Argentina')}
        </h3>
        <div className="flex min-w-0 justify-center border border-brand-hair p-4">
          <img loading="lazy" decoding="async"
            src="/img/mapa.webp"
            alt={t('Mapa de Argentina', 'Map of Argentina', 'Mapa da Argentina')}
            className="block h-[292px] w-auto max-w-full object-contain opacity-90"
          />
        </div>
        <p className="tipo-texto text-brand-cream/70">
          {t(
            'Trabajamos desde Resistencia y Corrientes con equipos de todo el país. Hablás directamente con quienes diseñan y desarrollan tu sistema.',
            'From Resistencia and Corrientes, we work with teams across Argentina. You talk directly to the people who design and build your system.',
            'Trabalhamos em Resistencia e Corrientes com equipes de toda a Argentina. Você fala diretamente com quem projeta e desenvolve seu sistema.',
          )}
        </p>
      </div>

      <div
        className={`${tira} flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 pb-[26px] pt-[18px]`}
      >
        <p className={rotulo}>Resistencia · Corrientes · {t('Trabajo remoto', 'Remote work', 'Trabalho remoto')}</p>
        <p className="tipo-rotulo text-brand-green-soft">
          {t('Nordeste argentino', 'Northeastern Argentina', 'Nordeste da Argentina')}
        </p>
      </div>
    </div>
  )
}
