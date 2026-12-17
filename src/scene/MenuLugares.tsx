import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Lugar } from './lugares'

interface Props {
  lugares: Lugar[]
  actual: Lugar
  onElegir: (lugar: Lugar) => void
}

/** Cuánto queda el cartel del lugar después de llegar, en milisegundos. */
const CARTEL = 2_800
/** Cada cuánto aparece una letra del cartel. */
const LETRA = 22

const QUIETO = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/*
  La ventana de un menú de PS1: un vidrio azul de noche con borde claro, bisel
  de un píxel (luz arriba a la izquierda, sombra abajo a la derecha) y una
  sombra dura corrida, sin desenfoque. Las letras con su sombra de un píxel,
  que es lo que las hacía legibles sobre cualquier fondo en la tele.
*/
const VENTANA = [
  'border border-[#cfd8ea]/70 bg-[linear-gradient(180deg,rgba(18,34,64,0.86),rgba(6,12,26,0.86))]',
  'shadow-[inset_1px_1px_0_rgba(255,255,255,0.28),inset_-1px_-1px_0_rgba(0,0,0,0.7),3px_3px_0_rgba(0,0,0,0.55)]',
  '[text-shadow:1px_1px_0_#000]',
].join(' ')

/**
 * El menú del sitio, que es también la navegación por la escena.
 *
 * Elegir una sección no baja a un ancla de scroll: **lleva la cámara al lugar
 * de la escena donde vive ese contenido**. Recorrer la web y recorrer el
 * espacio son la misma cosa. Las tres secciones van primero; los rincones —que
 * abren la de Inicio— aparte, como la segunda columna de un menú de juego.
 *
 * Es HTML sobre el canvas, no geometría: se lee con lector de pantalla, se
 * navega con teclado (Tab o las flechas, como un menú de consola) y no cuesta
 * un triángulo.
 */
export function MenuLugares({ lugares, actual, onElegir }: Props) {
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
          title={lugar.detalle}
          className={[
            'group flex items-center py-1 font-mono text-[11px] uppercase tracking-[0.18em]',
            'focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-brand-green-soft',
            // /60 llega a 6,59:1 sobre la escena: el 4,5:1 de WCAG AA con margen.
            activo ? 'text-brand-cream' : 'text-brand-cream/60 hover:text-brand-cream focus-visible:text-brand-cream',
          ].join(' ')}
        >
          {/* El cursor de consola: parpadea en el elegido y aparece quieto bajo el mouse. */}
          <span
            aria-hidden="true"
            data-deco={activo ? '' : undefined}
            className={[
              'mr-1 inline-block w-[1.1em] text-[9px] text-brand-green-soft',
              activo ? 'animate-[parpadeo_1.06s_infinite]' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
            ].join(' ')}
          >
            {/* Con el selector de texto: sin él, iOS lo dibuja como emoji azul. */}
            {'\u25B6\uFE0E'}
          </span>
          {lugar.nombre}
        </button>
      </li>
    )
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
      <nav aria-label="Secciones" className="flex flex-col items-end gap-2 px-3 py-3 sm:px-6 sm:py-4">
        {/* Dónde estás parado: el lector de pantalla lo anuncia; a la vista va el cartel. */}
        <p aria-live="polite" className="sr-only">
          {actual.detalle}
        </p>

        <div ref={caja} onKeyDown={mover} className={`pointer-events-auto flex flex-col gap-1 px-2.5 py-1.5 sm:flex-row sm:items-center sm:gap-0 ${VENTANA}`}>
          <ul className="flex flex-wrap items-center gap-x-3">{secciones.map(boton)}</ul>
          {rincones.length > 0 && (
            <>
              <span aria-hidden="true" className="h-px w-full bg-[#cfd8ea]/25 sm:mx-3 sm:h-4 sm:w-px" />
              <ul aria-label="Rincones del estudio" className="flex flex-wrap items-center gap-x-3">
                {rincones.map(boton)}
              </ul>
            </>
          )}
        </div>

        <Cartel lugar={actual} />
      </nav>
    </div>
  )
}

/**
 * El nombre del lugar elegido, escrito de a una letra como el rótulo de un
 * área en un juego de PS1 mientras la cámara viaja, y que se va solo. No al
 * abrir la página: ahí el lugar es la portada y el cartel taparía la entrada.
 */
function Cartel({ lugar }: { lugar: Lugar }) {
  const [visible, setVisible] = useState<Lugar | null>(null)
  const [letras, setLetras] = useState(0)
  const primero = useRef(lugar.id)

  useEffect(() => {
    if (lugar.id === primero.current) return
    primero.current = ''
    setVisible(lugar)
    setLetras(QUIETO ? Infinity : 0)
    const escribir = QUIETO ? undefined : setInterval(() => setLetras((n) => n + 1), LETRA)
    const irse = setTimeout(() => setVisible(null), CARTEL)
    return () => {
      clearInterval(escribir)
      clearTimeout(irse)
    }
  }, [lugar])

  if (!visible) return null
  return (
    <div aria-hidden="true" className={`max-w-[min(22rem,calc(100vw-1.5rem))] px-3 py-2 font-mono ${VENTANA}`}>
      <p className="text-[10px] uppercase tracking-[0.24em] text-brand-green-soft">{visible.nombre}</p>
      <p className="mt-1 text-[11px] leading-snug text-brand-cream/85">
        {visible.detalle.slice(0, letras)}
        {letras < visible.detalle.length && <span className="text-brand-green-soft">▌</span>}
      </p>
    </div>
  )
}
