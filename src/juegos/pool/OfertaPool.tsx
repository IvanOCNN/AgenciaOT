import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { abrirPool, cargarJuego, cerrarPool, leerOferta, retirarOferta, suscribir } from './abierto'

const ANCHO_BOTON = 190

/**
 * El botón "Jugar al pool" que aparece donde se tocó la mesa. Se va con Esc,
 * con un clic en otro lado o al mover la página. Para el teclado hay otro,
 * invisible hasta que tiene el foco.
 */
export function OfertaPool() {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  const boton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!oferta) return
    const fuera = (e: PointerEvent) => {
      if (!boton.current?.contains(e.target as Node)) retirarOferta()
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && retirarOferta()
    // El mismo toque que la trajo no la tiene que sacar: se escucha desde el próximo.
    const reloj = setTimeout(() => window.addEventListener('pointerdown', fuera), 0)
    window.addEventListener('keydown', tecla)
    window.addEventListener('scroll', retirarOferta, { passive: true })
    window.addEventListener('wheel', retirarOferta, { passive: true })
    return () => {
      clearTimeout(reloj)
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', retirarOferta)
      window.removeEventListener('wheel', retirarOferta)
    }
  }, [oferta])

  const x = oferta ? Math.max(8, Math.min(window.innerWidth - ANCHO_BOTON - 8, oferta.x - ANCHO_BOTON / 2)) : 0
  const y = oferta ? Math.max(8, Math.min(window.innerHeight - 56, oferta.y + 14)) : 0

  return (
    <>
      {oferta && (
        <button
          ref={boton}
          type="button"
          onClick={abrirPool}
          className="pool-oferta fixed left-0 top-0 z-40 flex items-center gap-2 border border-brand-hair bg-black/80 px-3 py-2.5 text-brand-cream hover:border-brand-green-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
          style={{ transform: `translate(${x}px, ${y}px)`, width: ANCHO_BOTON }}
        >
          <span aria-hidden="true" className="text-brand-green-soft">
            ▶
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.22em]">Jugar al pool</span>
        </button>
      )}
      {/* Para el teclado: invisible hasta que tiene el foco. */}
      <button
        type="button"
        onFocus={() => void cargarJuego()}
        onClick={abrirPool}
        className="sr-only fixed bottom-16 left-6 z-30 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream focus-visible:not-sr-only focus-visible:border focus-visible:border-brand-hair focus-visible:bg-black/80 focus-visible:px-3 focus-visible:py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
      >
        Jugar al pool
      </button>
    </>
  )
}

/** Mientras baja el juego: la escena ya está en pausa, así que algo tiene que verse, y Esc tiene que andar. */
export function CargandoPool() {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      cerrarPool()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [])
  // Por un portal, como el juego: dentro de la portada quedaría debajo del panel del sitio.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75" role="status">
      <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream/80">Cargando el pool…</span>
    </div>,
    document.body,
  )
}

/** Si el juego no bajó (sin red, un deploy nuevo): se cierra y el estudio sigue. */
export function FallaPool() {
  useEffect(() => cerrarPool(), [])
  return null
}
