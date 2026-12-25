import { useEffect, useRef, useState } from 'react'
import { t } from '../idioma'
import tema from '../scene/audio/parana.mp3'

/** Un solo reproductor para toda la visita, aunque cambie el menú o falle WebGL. */
export function Musica() {
  const pista = useRef<HTMLAudioElement>(null)
  const [estado, indicar] = useState<'pausa' | 'cargando' | 'sonando' | 'error'>('pausa')
  const activo = estado === 'sonando' || estado === 'cargando'

  function reproducir(audio: HTMLAudioElement) {
    indicar('cargando')
    if (!audio.src || audio.error) audio.src = tema
    audio.volume = 0.45
    void audio.play().catch(error => {
      // Una segunda pulsación puede pausar durante la descarga.
      if (error.name !== 'AbortError') indicar('error')
    })
  }

  useEffect(() => {
    const audio = pista.current!
    let retomar = false
    const visibilidad = () => {
      if (document.hidden) {
        retomar = !audio.paused
        audio.pause()
      } else if (retomar) {
        retomar = false
        reproducir(audio)
      }
    }
    document.addEventListener('visibilitychange', visibilidad)
    return () => {
      document.removeEventListener('visibilitychange', visibilidad)
      audio.pause()
    }
  }, [])

  return (
    <>
      <audio
        ref={pista}
        preload="none"
        loop
        onWaiting={e => { if (!e.currentTarget.paused) indicar('cargando') }}
        onPlaying={() => indicar('sonando')}
        onPause={e => { if (e.currentTarget.paused && !e.currentTarget.error) indicar('pausa') }}
        onError={() => indicar('error')}
      />
      <button
        type="button"
        aria-label={t('Música del estudio', 'Studio music', 'Música do estúdio')}
        aria-pressed={activo}
        aria-busy={estado === 'cargando'}
        title={activo ? t('Pausar música', 'Pause music', 'Pausar música') : t('Reproducir música', 'Play music', 'Reproduzir música')}
        onClick={() => {
          const audio = pista.current!
          if (audio.paused) reproducir(audio)
          else audio.pause()
        }}
        className={`pointer-events-auto grid size-11 touch-manipulation place-items-center transition-colors focus-visible:outline-2 focus-visible:outline-brand-green-soft motion-safe:aria-busy:animate-pulse ${activo ? 'text-brand-green-soft' : 'text-brand-cream hover:text-white'}`}
      >
        <svg aria-hidden="true" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-7 drop-shadow-sm">
          <rect x="1" y="1" width="26" height="18" rx="2" fill="black" fillOpacity=".65" />
          <path d="M5 19l2-5h14l2 5M10 8h8" />
          {[7.5, 20.5].map(x => (
            <g key={x} className={estado === 'sonando' ? 'origin-center [transform-box:fill-box] motion-safe:animate-[spin_2s_linear_infinite]' : undefined}>
              <circle cx={x} cy="8" r="2.75" />
              <path d={`M${x} 5.25v1.6`} />
            </g>
          ))}
          <path d="M11 16.5h6" stroke="var(--color-brand-green-soft)" />
        </svg>
      </button>
      {estado === 'error' && <p role="status" className="absolute top-full right-4 bg-black px-3 py-2 text-xs text-brand-cream">{t('No se pudo reproducir. Volvé a tocar el casete.', 'Playback failed. Tap the cassette to try again.', 'Não foi possível reproduzir a música. Toque na fita para tentar de novo.')}</p>}
    </>
  )
}
