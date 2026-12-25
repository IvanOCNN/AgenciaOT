import { t } from '../idioma'
import { useSyncExternalStore } from 'react'
import { actoVivo, escucharActo, publicarSeccion } from './seccionActiva'
import { ID_MENU, escucharSinEscena, haySinEscena, saltarA } from './saltos'
import { MenuMovil } from './MenuMovil'
import { MarcaInicio } from './Marca'
import { Musica } from './Musica'
import { Traducir } from './Traducir'
import { irAAnclaMovil, useMenuMovil } from './navegacionMovil'

const SECCIONES = [
  { id: 'inicio', nombre: t('Inicio', 'Home', 'Início') },
  { id: 'servicios', nombre: t('Servicios', 'Services', 'Serviços') },
  { id: 'equipo', nombre: t('Equipo', 'Team', 'Equipe') },
]

/**
 * La barra de arriba, fija en toda la página: el menú al centro, y la marca y
 * Contacto a los costados. El casete queda a mano también sobre el estudio.
 *
 * El menú lo pone la escena, que es la que sabe de lugares. Sin WebGL o con la
 * escena caída va uno de respaldo con las tres secciones.
 */
export function Barra({ seccion }: { seccion: string }) {
  const enLaEscena = useSyncExternalStore(escucharActo, actoVivo)
  const sinEscena = useSyncExternalStore(escucharSinEscena, haySinEscena)
  const movil = useMenuMovil()
  const costado = `transition-opacity duration-500 ${enLaEscena ? 'opacity-0' : 'pointer-events-auto opacity-100'}`

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-0 z-40 grid h-[var(--alto-barra)] grid-cols-[1fr_auto_auto] items-center gap-1 border-b px-4 transition-colors duration-500 [reading-flow:grid-rows] min-[900px]:grid-cols-[1fr_auto_1fr] min-[900px]:gap-3 min-[900px]:px-7 ${
        enLaEscena ? 'border-brand-hair bg-black min-[900px]:border-transparent min-[900px]:bg-transparent' : 'border-brand-hair bg-black'
      }`}
    >
      <div className="flex items-center justify-self-start min-[900px]:gap-2">
        <MarcaInicio />
        <Traducir />
      </div>

      <div id={ID_MENU} className="min-w-0 justify-self-end max-[900px]:order-last min-[900px]:justify-self-center">
        {sinEscena && (movil ? (
          <MenuMovil
            secciones={SECCIONES}
            actual={seccion}
            onElegir={id => {
              publicarSeccion(id)
              irAAnclaMovil(id === 'inicio' ? 'contenido' : id)
            }}
          />
        ) : (
          <nav aria-label={t('Secciones', 'Sections', 'Seções')} className="pointer-events-auto flex justify-center gap-1">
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
                {s.nombre}
              </button>
            ))}
          </nav>
        ))}
      </div>

      <div className="flex items-center justify-self-end min-[900px]:gap-2 min-[1120px]:gap-5">
        <a
          inert={enLaEscena}
          href="#contacto"
          className={`hidden border border-brand-cream/20 px-2 py-2.5 tipo-cta text-brand-cream/70 hover:border-brand-green-soft hover:text-brand-green-soft min-[900px]:block min-[1120px]:px-4.5 ${costado}`}
        >
          {t('Contacto', 'Contact', 'Contato')}
        </a>
        <Musica />
      </div>
    </div>
  )
}
