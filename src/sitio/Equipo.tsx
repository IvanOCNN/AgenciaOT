import { useEffect, useRef, useState } from 'react'
import { team } from '../data/team'
import { reparto } from '../scene/reparto'
import { Terminal } from './Terminal'

const rotulo = 'tipo-rotulo text-brand-cream/60'
const tira = 'border-t-4 border-double border-consola-borde px-[clamp(18px,4vw,48px)]'
const FICHAS = team.map((persona) => ({
  persona,
  haciendo: reparto.find((r) => r.datos.id === persona.id)?.puesto.haciendo,
}))

/**
 * Quiénes somos. Se toca una cara y se abre su ficha.
 *
 * El "en la escena" sale del sorteo de esta carga y no de una lista fija: dice
 * dónde está esa persona **ahora mismo** adentro de la escena.
 */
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
  const donde = reparto.find((r) => r.datos.id === elegido)?.puesto

  return (
    <div id="equipo" className="bg-black">
      <div
        data-revela
        className="revela grid gap-x-10 gap-y-7 px-[clamp(18px,4vw,48px)] pb-11 pt-10 sm:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]"
      >
        <h2 className="tipo-titulo break-words">
          Quiénes
          <br />
          somos
        </h2>
        <p className="self-end tipo-texto text-brand-cream/70">
          Cuatro programadores del NEA argentino. Los mismos que ves trabajando ahí arriba, cada uno
          en su puesto del estudio. Tocá una foto para ver quién es.
        </p>
      </div>

      {/* Fotos en 2×2 a la izquierda y la terminal en el espacio que queda; en celular se apilan. */}
      <div className={`${tira} grid items-start gap-x-8 gap-y-6 pb-10 pt-[26px] lg:grid-cols-[minmax(0,24rem)_minmax(0,44rem)] lg:justify-center`}>
        <div className="min-w-0">
          <p className={`${rotulo} mb-[18px]`}>El equipo · {String(team.length).padStart(2, '0')}</p>
          <ul className="grid list-none grid-cols-2 gap-2.5 p-0">
            {team.map((m) => {
              const activo = m.id === elegido
              return (
                <li key={m.id} className="flex min-w-0">
                  {/* Cada cara es una ranura de memoria: marco del color de la consola
                      y, la elegida, del color de quien la ocupa. */}
                  <button
                    type="button"
                    onClick={() => setElegido(activo ? null : m.id)}
                    aria-pressed={activo}
                    style={{ borderColor: activo ? m.accentColor : undefined }}
                    className="con-sel group relative flex-1 overflow-hidden border-4 border-double border-consola-borde bg-consola p-0 text-left aspect-square"
                  >
                    {/* Sin alt: el nombre ya está en el botón, y leído dos veces sonaba "Retrato de Ivan Ivan". */}
                    <img loading="lazy" decoding="async"
                      src={m.photo}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover [object-position:center_12%]"
                    />
                    <span className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-consola from-[22%] to-transparent" />
                    <span className="absolute inset-x-2.5 bottom-2 flex items-baseline gap-1.5 tipo-rotulo">
                      <span aria-hidden="true" className="sel">
                        ▶
                      </span>
                      {m.name}
                    </span>
                    {/* Abrir o cerrar, en la esquina: con el nombre al lado no entraba en 16 px. */}
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 grid size-7 place-items-center bg-consola tipo-rotulo"
                      style={{ color: m.accentColor }}
                    >
                      {activo ? '×' : '+'}
                    </span>
                    {activo && (
                      <span
                        className="absolute inset-x-0 top-0 h-1"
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
          <Terminal persona={quien} haciendo={donde?.haciendo} todos={FICHAS} />
        </div>
      </div>

      <div
        data-revela
        className={`revela ${tira} grid items-center gap-x-10 gap-y-7 pb-10 pt-[34px] sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]`}
      >
        <h3 className="tipo-subtitulo break-words">
          Desde el
          <br />
          NEA
        </h3>
        <div className="ventana flex min-w-0 justify-center p-4">
          <img loading="lazy" decoding="async"
            src="/img/mapa.webp"
            alt="Mapa de Argentina"
            className="block h-[260px] w-auto max-w-full object-contain opacity-90"
          />
        </div>
        <p className="tipo-texto text-brand-cream/70">
          Resistencia y Corrientes como base, trabajo remoto para todo el país. La distancia dejó de
          ser un problema hace rato: lo que importa es responder cuando algo se rompe.
        </p>
      </div>

      <div
        data-revela
        className={`revela ${tira} grid items-center gap-x-10 gap-y-7 pb-10 pt-[34px] sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]`}
      >
        <h3 className="tipo-subtitulo break-words">
          Una noche
          <br />
          cualquiera
        </h3>
        <div className="ventana min-w-0 overflow-hidden sm:col-span-2">
          <img loading="lazy" decoding="async" src="/img/equipo.webp" alt="El equipo trabajando" width={1600} height={900} className="block h-auto w-full" />
        </div>
      </div>

      <div
        data-revela
        className={`revela ${tira} grid items-center gap-x-10 gap-y-7 pb-10 pt-[34px] sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]`}
      >
        <div className="min-w-0">
          <h3 className="tipo-subtitulo break-words">
            El cowork,
            <br />
            en timelapse
          </h3>
          <p className="mt-4 tipo-texto text-brand-cream/70">
            Un día entero comprimido: entradas, pantallas encendidas, reuniones cortas y el último
            que apaga la luz.
          </p>
        </div>
        <div className="ventana relative min-w-0 overflow-hidden sm:col-span-2">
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
            aria-label="Timelapse del cowork: un día entero de trabajo"
            className="block h-auto w-full"
          />
          <button
            type="button"
            onClick={() => setPausado(!pausado)}
            aria-pressed={pausado}
            className="bisel absolute bottom-3 right-3 px-3 py-1 tipo-rotulo"
          >
            {pausado ? 'Reproducir' : 'Pausar'}
          </button>
        </div>
      </div>

      <div
        className={`${tira} flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 pb-[26px] pt-[18px]`}
      >
        <p className={rotulo}>Resistencia · Corrientes · Trabajo remoto</p>
        <p className="tipo-rotulo text-brand-green-soft">
          Nordeste argentino
        </p>
      </div>
    </div>
  )
}
