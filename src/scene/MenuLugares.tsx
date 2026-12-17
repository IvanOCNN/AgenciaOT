import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Lugar } from './lugares'

interface Props {
  lugares: Lugar[]
  actual: Lugar
  onElegir: (lugar: Lugar) => void
}

/** Cuánto queda el cartel del lugar después de llegar, en milisegundos. */
const CARTEL = 2_800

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
            'py-1 font-mono text-[11px] uppercase tracking-[0.22em] transition-colors duration-200',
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

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
      <nav aria-label="Secciones" className={`flex flex-col items-end gap-2 px-5 py-4 sm:px-8 ${SOMBRA}`}>
        {/* Dónde estás parado: el lector de pantalla lo anuncia; a la vista va el cartel. */}
        <p aria-live="polite" className="sr-only">
          {actual.detalle}
        </p>

        <div ref={caja} onKeyDown={mover} className="pointer-events-auto flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-0">
          <ul className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1">{secciones.map(boton)}</ul>
          {rincones.length > 0 && (
            <>
              <span aria-hidden="true" className="hidden bg-brand-hair sm:mx-5 sm:block sm:h-3 sm:w-px" />
              <ul aria-label="Rincones del estudio" className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1">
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
 * El nombre del lugar elegido mientras la cámara viaja, y que se va solo. No al
 * abrir la página: ahí el lugar es la portada y el cartel taparía la entrada.
 */
function Cartel({ lugar }: { lugar: Lugar }) {
  const [visible, setVisible] = useState<Lugar | null>(null)
  const primero = useRef(lugar.id)

  useEffect(() => {
    if (lugar.id === primero.current) return
    primero.current = ''
    setVisible(lugar)
    const irse = setTimeout(() => setVisible(null), CARTEL)
    return () => clearTimeout(irse)
  }, [lugar])

  if (!visible) return null
  return (
    <div aria-hidden="true" className="max-w-[min(22rem,calc(100vw-2.5rem))] text-right font-mono">
      <p className="text-[10px] uppercase tracking-[0.24em] text-brand-green-soft">{visible.nombre}</p>
      <p className="mt-1 text-[11px] leading-snug text-brand-cream/85">{visible.detalle}</p>
    </div>
  )
}
