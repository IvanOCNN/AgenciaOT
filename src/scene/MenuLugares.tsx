import type { Lugar } from './lugares'

interface Props {
  lugares: Lugar[]
  actual: Lugar
  onElegir: (lugar: Lugar) => void
}

/**
 * El menú del sitio, que es también la navegación por la cabaña.
 *
 * Elegir una sección no baja a un ancla de scroll: **lleva la cámara al lugar
 * de la cabaña donde vive ese contenido**. Recorrer la web y recorrer el
 * espacio son la misma cosa.
 *
 * Es HTML sobre el canvas, no geometría: se lee con lector de pantalla, se
 * navega con teclado y no cuesta un triángulo.
 *
 * Inicio va en la lista porque sin el logo no quedaba otra forma de volver
 * desde el teclado.
 */
export function MenuLugares({ lugares, actual, onElegir }: Props) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
      <nav
        aria-label="Secciones"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 sm:flex-nowrap sm:px-8"
      >
        {/* Dónde estás parado ya no se ve, pero el lector de pantalla lo sigue anunciando. */}
        <p aria-live="polite" className="sr-only">
          {actual.detalle}
        </p>

        <ul className="pointer-events-auto ml-auto flex flex-wrap items-center justify-end gap-x-5 gap-y-1">
          {lugares.map((lugar) => {
            const activo = lugar.id === actual.id
            return (
              <li key={lugar.id}>
                <button
                  type="button"
                  onClick={() => onElegir(lugar)}
                  aria-current={activo ? 'true' : undefined}
                  title={lugar.detalle}
                  className={[
                    'font-mono text-[11px] uppercase tracking-[0.22em] transition-colors duration-200',
                    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft',
                    // /45 daba 4,15:1 sobre el fondo de la escena, por debajo del
                    // 4,5:1 que pide WCAG AA, y a 11 px no califica como texto
                    // grande. Encima esto va sobre el canvas, donde el fondo
                    // cambia con la vista: el contraste real era impredecible.
                    // /60 llega a 6,59:1 y deja margen para el peor fotograma.
                    activo ? 'text-brand-cream' : 'text-brand-cream/60 hover:text-brand-cream',
                  ].join(' ')}
                >
                  {lugar.nombre}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
