import { useSyncExternalStore } from 'react'
import { actoVivo, escucharActo, publicarSeccion } from './seccionActiva'
import { ID_MENU, escucharSinEscena, haySinEscena, saltarA } from './saltos'

const SECCIONES = [
  { id: 'inicio', rotulo: 'Inicio' },
  { id: 'servicios', rotulo: 'Servicios' },
  { id: 'equipo', rotulo: 'Equipo' },
]

/**
 * La barra de arriba, fija en toda la página: el menú al centro, y la marca y
 * Contacto a los costados. Sobre el estudio es transparente y sólo se ve el
 * menú; cuando el estudio terminó de irse, toma fondo y aparecen los costados.
 *
 * El menú lo pone la escena, que es la que sabe de lugares. Sin WebGL o con la
 * escena caída va uno de respaldo con las tres secciones.
 */
export function Barra({ seccion }: { seccion: string }) {
  const enLaEscena = useSyncExternalStore(escucharActo, actoVivo)
  const sinEscena = useSyncExternalStore(escucharSinEscena, haySinEscena)
  const costado = `transition-opacity duration-500 ${enLaEscena ? 'opacity-0' : 'pointer-events-auto opacity-100'}`

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-0 z-40 grid h-[var(--alto-barra)] grid-cols-[auto_1fr_auto] items-center gap-3 border-b px-4 transition-colors duration-500 sm:grid-cols-[1fr_auto_1fr] sm:px-7 ${
        enLaEscena ? 'border-transparent bg-transparent' : 'border-brand-hair bg-black'
      }`}
    >
      <div inert={enLaEscena} className={`flex items-center gap-3 ${costado}`}>
        <img src="/img/marca.webp" alt="OT Web" className="block w-6 sm:w-[30px]" />
        <span className="hidden tipo-rotulo sm:inline">OT Web</span>
      </div>

      <div id={ID_MENU} className="min-w-0">
        {sinEscena && (
          <nav aria-label="Secciones" className="pointer-events-auto flex justify-center gap-1">
            {SECCIONES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  publicarSeccion(s.id)
                  // Arriba está la portada plana, que no cambia: siempre se baja al contenido.
                  saltarA('contenido')
                }}
                aria-current={s.id === seccion ? 'true' : undefined}
                className={`px-2 py-2 tipo-cta transition-colors hover:text-brand-cream sm:px-3.5 ${
                  s.id === seccion ? 'text-brand-cream' : 'text-brand-cream/60'
                }`}
              >
                {s.rotulo}
              </button>
            ))}
          </nav>
        )}
      </div>

      <a
        inert={enLaEscena}
        href="#contacto"
        className={`justify-self-end border border-brand-cream/20 px-3 py-2 tipo-cta text-brand-cream/70 hover:border-brand-green-soft hover:text-brand-green-soft sm:px-4.5 sm:py-2.5 ${costado}`}
      >
        Contacto
      </a>
    </div>
  )
}
