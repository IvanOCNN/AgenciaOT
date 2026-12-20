import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { recordarFoco } from './foco'

const ANCHO_BOTON = 210
const BOTON =
  'flex items-center gap-2 border border-brand-hair bg-black/80 px-3 py-2.5 text-brand-cream hover:border-brand-green-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft'

interface PropsOferta {
  /** Dónde se tocó, en píxeles de la ventana; null, sin botón flotante. */
  oferta: { x: number; y: number } | null
  retirar: () => void
  abrir: () => void
  /** Baja el juego antes de abrirlo. */
  cargar: () => unknown
  texto: string
  /** Para los scripts que la buscan. */
  clase: string
  /** Fija a la vista, como señal del lugar; si no, sólo aparece con el foco del teclado. */
  fija?: boolean
  /** Una segunda acción en el botón flotante: ir al lugar de lo que se tocó, si no se está ahí. */
  ir?: { texto: string; hacer: () => void }
}

/**
 * El botón "Jugar…" que aparece donde se tocó lo que se juega. Se va con Esc,
 * con un clic en otro lado o al mover la página. Hay otro para el teclado,
 * invisible hasta que tiene el foco, o fijo si el lugar lo pide.
 */
export function Oferta({ oferta, retirar, abrir, cargar, texto, clase, fija = false, ir }: PropsOferta) {
  const boton = useRef<HTMLDivElement>(null)
  const jugar = () => {
    recordarFoco()
    abrir()
  }

  useEffect(() => {
    if (!oferta) return
    const fuera = (e: PointerEvent) => {
      if (!boton.current?.contains(e.target as Node)) retirar()
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && retirar()
    // El mismo toque que la trajo no la tiene que sacar: se escucha desde el próximo.
    const reloj = setTimeout(() => window.addEventListener('pointerdown', fuera), 0)
    window.addEventListener('keydown', tecla)
    window.addEventListener('scroll', retirar, { passive: true })
    window.addEventListener('wheel', retirar, { passive: true })
    return () => {
      clearTimeout(reloj)
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', retirar)
      window.removeEventListener('wheel', retirar)
    }
  }, [oferta, retirar])

  useEffect(() => {
    if (fija) void cargar()
  }, [fija, cargar])

  const x = oferta ? Math.max(8, Math.min(window.innerWidth - ANCHO_BOTON - 8, oferta.x - ANCHO_BOTON / 2)) : 0
  const y = oferta ? Math.max(8, Math.min(window.innerHeight - (ir ? 104 : 56), oferta.y + 14)) : 0
  const contenido = (
    <>
      <span aria-hidden="true" className="text-brand-green-soft">
        ▶
      </span>
      <span className="font-mono text-[11px] uppercase tracking-[0.22em]">{texto}</span>
    </>
  )

  return (
    <>
      {oferta && (
        <div ref={boton} className="fixed left-0 top-0 z-40 flex flex-col gap-1" style={{ transform: `translate(${x}px, ${y}px)`, width: ANCHO_BOTON }}>
          <button type="button" onClick={jugar} className={`${clase} ${BOTON}`}>
            {contenido}
          </button>
          {/* Un toque, una cosa: la mesa ofrece las dos y elige quien toca. */}
          {ir && (
            <button
              type="button"
              onClick={() => {
                retirar()
                ir.hacer()
              }}
              className={`${clase}-ir ${BOTON}`}
            >
              <span aria-hidden="true" className="text-brand-green-soft">
                ▸
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.22em]">{ir.texto}</span>
            </button>
          )}
        </div>
      )}
      {fija ? (
        <button type="button" data-oferta={clase} onClick={jugar} className={`${clase}-fija ${BOTON} fixed bottom-16 left-6 z-30`}>
          {contenido}
        </button>
      ) : (
        <button
          type="button"
          data-oferta={clase}
          onFocus={() => void cargar()}
          onClick={jugar}
          className="sr-only fixed bottom-16 left-6 z-30 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream focus-visible:not-sr-only focus-visible:border focus-visible:border-brand-hair focus-visible:bg-black/80 focus-visible:px-3 focus-visible:py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
        >
          {texto}
        </button>
      )}
    </>
  )
}

/** Mientras baja el juego: la escena ya está en pausa, así que algo tiene que verse, y Esc tiene que andar. */
export function Cargando({ cerrar, texto }: { cerrar: () => void; texto: string }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      cerrar()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [cerrar])
  // Por un portal, como el juego: dentro de la portada quedaría debajo del panel del sitio.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75" role="status">
      <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream/80">{texto}</span>
    </div>,
    document.body,
  )
}

/** Si el juego no bajó (sin red, un deploy nuevo): se cierra y el estudio sigue. */
export function Falla({ cerrar }: { cerrar: () => void }) {
  useEffect(() => cerrar(), [cerrar])
  return null
}
