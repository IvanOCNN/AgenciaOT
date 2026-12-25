import { t } from '../idioma'
import { isMuted, setMuted } from './audio/sfx'
import { useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Lugar } from './lugares'
import { ID_MENU } from '../sitio/saltos'
import { MenuMovil } from '../sitio/MenuMovil'
import { useMenuMovil } from '../sitio/navegacionMovil'

interface Props {
  lugares: Lugar[]
  actual: Lugar
  onElegir: (lugar: Lugar) => void
  /** Entra cuando la escena ya se ve; antes, invisible y fuera del Tab. */
  visible: boolean
}

/*
  Con las letras y el estilo de la landing: el PS1 queda en el render 3D
  (decidido por Fabri el 2026-12-17). La sombra de un píxel es lo único que se
  suma, para que se lea sobre cualquier vista de la escena.
*/
const SOMBRA = '[text-shadow:0_1px_2px_rgba(0,0,0,0.8)]'

/**
 * El menú del sitio, que es también la navegación por la escena.
 *
 * Elegir una sección no baja a un ancla de scroll: **lleva la cámara al lugar
 * de la escena donde vive ese contenido**. Recorrer la web y recorrer el
 * espacio son la misma cosa. Las tres secciones van primero; los rincones —que
 * abren la de Inicio— aparte, como la segunda columna de un menú de juego.
 *
 * Va al centro de la barra fija del sitio, con un portal: así sigue a mano
 * cuando el ojo se cierra y se baja a la landing.
 *
 * Es HTML sobre el canvas, no geometría: se lee con lector de pantalla, se
 * navega con teclado (Tab o las flechas, como un menú de consola) y no cuesta
 * un triángulo.
 */
export function MenuLugares({ lugares, actual, onElegir, visible }: Props) {
  const [barra] = useState(() => document.getElementById(ID_MENU))
  const movil = useMenuMovil()
  const secciones = lugares.filter((l) => (l.seccion ?? l.id) === l.id)
  const rincones = lugares.filter((l) => (l.seccion ?? l.id) !== l.id)

  // Las flechas mueven el foco de botón en botón, en el orden en que se leen.
  const caja = useRef<HTMLDivElement>(null)
  const mover = (e: KeyboardEvent) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!paso || !caja.current) return
    const botones = [...caja.current.querySelectorAll<HTMLButtonElement>('button[data-lugar]')]
    const ahora = botones.indexOf(document.activeElement as HTMLButtonElement)
    if (ahora < 0) return
    e.preventDefault()
    botones[(ahora + paso + botones.length) % botones.length].focus()
  }

  const boton = (lugar: Lugar) => {
    const activo = lugar.id === actual.id
    return (
      <li key={lugar.id}>
        <button
          type="button"
          data-lugar={lugar.id}
          onClick={() => onElegir(lugar)}
          aria-current={activo ? 'true' : undefined}
          className={[
            'py-1 font-mono text-[10px] uppercase tracking-[0.06em] sm:text-[11px] sm:tracking-[0.22em] transition-colors duration-200',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft',
            // /60 llega a 6,59:1 sobre la escena: el 4,5:1 de WCAG AA con margen.
            activo ? 'text-brand-cream' : 'text-brand-cream/60 hover:text-brand-cream focus-visible:text-brand-cream',
          ].join(' ')}
        >
          {lugar.nombre}
        </button>
      </li>
    )
  }

  const menu = (
    <div
      inert={!visible}
      className={`relative transition-opacity duration-700 ease-out ${visible ? 'opacity-100' : 'opacity-0'}`}
    >
      <nav aria-label={t('Secciones', 'Sections', 'Seções')} className={`flex flex-col items-center ${SOMBRA}`}>
        {/* Dónde estás parado: sólo lo anuncia el lector de pantalla. */}
        <p aria-live="polite" className="sr-only">
          {actual.detalle}
        </p>

        <div ref={caja} onKeyDown={mover} className="pointer-events-auto flex flex-col items-center min-[900px]:flex-row">
          <ul className="flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-5">{secciones.map(boton)}</ul>
          {rincones.length > 0 && (
            <>
              <span aria-hidden="true" className="hidden bg-brand-hair min-[900px]:mx-5 min-[900px]:block min-[900px]:h-3 min-[900px]:w-px" />
              <ul aria-label={t('Rincones del estudio', 'Around the studio', 'Cantos do estúdio')} className="flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-5">
                {rincones.map(boton)}
              </ul>
            </>
          )}
        </div>
      </nav>
    </div>
  )

  // En el teléfono, cada elección de cámara vuelve al estudio. El salto al
  // contenido de una sección sigue siendo el comportamiento de escritorio.
  if (movil && barra) return createPortal(
    <MenuMovil
      efectos={<SonidoMovil />}
      cargando={!visible}
      secciones={secciones}
      rincones={rincones}
      actual={actual.id}
      detalle={actual.detalle}
      onElegir={id => {
        const elegido = lugares.find(l => l.id === id)
        if (!elegido) return
        onElegir(elegido)
        requestAnimationFrame(() => window.scrollTo({ top: 0 }))
      }}
    />,
    barra,
  )

  // Sin la barra del sitio (la escena sola), arriba a la derecha como antes.
  if (!barra) return <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-end px-5 py-4 sm:px-8">{menu}</div>
  return createPortal(menu, barra)
}


function SonidoMovil() {
  const [silencio, guardar] = useState(isMuted)
  return (
    <button type="button" data-menu-opcion aria-pressed={!silencio}
      className="flex min-h-11 w-full items-center justify-between border-t border-brand-hair font-mono text-[11px] uppercase tracking-widest focus-visible:outline-brand-green-soft"
      onClick={() => {
        setMuted(!silencio)
        guardar(!silencio)
      }}>
      {t('Efectos de sonido', 'Sound effects', 'Efeitos sonoros')}
      <span aria-hidden="true" className={silencio ? 'text-brand-cream/65' : 'text-brand-green-soft'}>
        {silencio ? t('No', 'Off', 'Não') : t('Sí', 'On', 'Sim')}
      </span>
    </button>
  )
}
