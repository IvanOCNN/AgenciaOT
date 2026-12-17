import { useEffect, useRef, useState } from 'react'
import { Portada } from './Portada'
import { Servicios } from './Servicios'
import { Equipo } from './Equipo'
import { Contacto } from './Contacto'
import { Presentacion } from './Presentacion'
import { escucharSeccion, seccionActual, publicarSeccion, publicarActo } from './seccionActiva'
import { revelar } from './revelar'
import { altoDelPanel } from './altoDelPanel'
import { parpado } from './parpado'

const SECCIONES = [
  { id: 'inicio', rotulo: 'Inicio' },
  { id: 'servicios', rotulo: 'Servicios' },
  { id: 'equipo', rotulo: 'Equipo' },
]

/**
 * La landing: el estudio clavado arriba y, encima, el panel con el contenido
 * **del lugar donde estés parado**. El lugar se elige en el estudio o en la
 * barra del panel, y las dos vías publican en `seccionActiva`.
 *
 * Una sola barra de scroll: el panel fluye en la página y sube tapando el
 * estudio. Lo único clavado es su barra de arriba. Anidar un scroll adentro de
 * otro dejaba la rueda peleando entre los dos y la pantalla a mitad de camino.
 *
 * Las tres secciones están siempre en el DOM y sólo se muestra la elegida, para
 * que el contenido siga siendo indexable.
 */
export function Sitio() {
  const [seccion, setSeccion] = useState(seccionActual)
  useEffect(() => escucharSeccion(setSeccion), [])

  // La escena es sticky y nunca sale de vista: hace falta avisarle cuándo la
  // tapa el bloque de abajo para que deje de dibujar. Con el párpado de arriba
  // eso pasa a mitad de camino: cuando el panel llega al medio, el ojo ya se
  // cerró. La marca está a media altura y se mira contra la ventana entera:
  // sale por arriba justo ahí, y no hay otro borde que cruzar. Con una franja
  // de media pantalla, un salto que la pasaba de largo —Inicio desde Contacto—
  // no avisaba nada y la escena quedaba congelada a la vista.
  //
  // Se publica `isIntersecting` y no la posición: el observador avisa cuando
  // eso cambia, y al volver a entrar la marca puede tener top -1. Con
  // `top >= 0` publicaba "tapada" justo al destaparse, y no volvía a avisar.
  useEffect(() => {
    const marca = document.querySelector('[data-fin-acto]')
    if (!marca) return
    const obs = new IntersectionObserver(([e]) => publicarActo(e.isIntersecting))
    obs.observe(marca)
    return () => obs.disconnect()
  }, [])

  const cabecera = useRef<HTMLElement>(null)
  useEffect(() => (cabecera.current ? parpado(cabecera.current) : undefined), [])

  // Un solo observador para todo `main`, no sólo para el panel: contacto es
  // hermano y sus bloques se quedaban invisibles. Los ocultos no intersecan y
  // se revelan recién cuando se los elige.
  const cuerpo = useRef<HTMLElement>(null)
  useEffect(() => (cuerpo.current ? revelar(cuerpo.current) : undefined), [])

  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => (panel.current ? altoDelPanel(panel.current) : undefined), [])

  const bloques = [
    { id: 'inicio', contenido: <Presentacion /> },
    { id: 'servicios', contenido: <Servicios /> },
    { id: 'equipo', contenido: <Equipo /> },
  ]

  return (
    <>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-brand-cream focus:px-5 focus:py-2 focus:tipo-cta focus:text-brand-ink"
      >
        Saltar a la información
      </a>

      <div className="relative bg-black text-brand-cream">
        <div data-fin-acto className="pointer-events-none absolute inset-x-0 top-[50dvh] h-px" aria-hidden="true" />

        <header ref={cabecera} className="sticky top-0 z-0 h-[100dvh]">
          <Portada />
          {/* El borde verde es el mismo que corona el panel: los dos párpados
              se ven iguales al encontrarse. */}
          <div
            aria-hidden="true"
            className="parpado pointer-events-none absolute inset-x-0 top-0 z-30 h-1/2 border-b border-brand-green-soft bg-black"
          />
        </header>

        <main id="contenido" ref={cuerpo} className="relative z-10">
          {/* Sube sobre el estudio y sigue de largo: el scroll es el de la página. */}

          {/* La barra va afuera del panel y no adentro: al panel lo movemos con
              `transform`, y un `transform` en el padre le cambia el marco de
              referencia al `sticky` — la barra terminaba flotando a media
              pantalla. Acá se pega a la ventana y listo. */}
          {/* La barra de menú de la consola: azul noche con marco doble abajo. */}
          <div className="sticky top-0 z-20 border-t border-brand-green-soft bg-consola">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3 border-b-4 border-double border-consola-borde px-4 py-2 sm:gap-x-6 sm:px-7 sm:py-2.5">
              {/* El nombre sólo en pantallas anchas: con él, la barra se partía
                  en tres renglones y se comía el 17% de un teléfono. */}
              <div className="flex items-center gap-3">
                <img loading="lazy" decoding="async"
                  src="/img/marca.webp"
                  alt="OT Web"
                  className="block w-6 sm:w-[30px]"
                />
                <span className="hidden tipo-rotulo sm:inline">
                  OT·Web
                </span>
              </div>

              <nav aria-label="Secciones del contenido" className="flex gap-1 sm:gap-2">
                  {SECCIONES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => publicarSeccion(s.id)}
                      aria-current={s.id === seccion ? 'true' : undefined}
                      className={`con-sel flex items-center gap-1.5 px-1.5 py-1 tipo-cta max-sm:tracking-normal sm:px-3 ${
                        // Lo elegido va invertido, como el renglón marcado de un
                        // menú: tinta sobre verde, 12,3:1. Lo demás, crema/70
                        // sobre la consola, 8,7:1.
                        s.id === seccion
                          ? 'bg-brand-green-soft text-brand-ink'
                          : 'text-brand-cream/70 hover:text-brand-cream'
                      }`}
                    >
                      {/* El ▶ no entra en el nombre: los scripts de capturas
                          buscan el botón por su nombre exacto. */}
                      <span aria-hidden="true" className={`sel max-sm:hidden ${s.id === seccion ? 'text-brand-ink' : ''}`}>
                        ▶
                      </span>
                      {s.rotulo}
                    </button>
                  ))}
              </nav>

              <a href="#contacto" className="bisel px-3 py-1 tipo-cta sm:px-4">
                Contacto
              </a>
            </div>
          </div>

          {/* Clavado por el pie: scrollea normal hasta que su última pantalla
              toca el borde de abajo, y ahí se queda mientras contacto sube y lo
              tapa. Es el mismo `sticky` que sostiene el estudio. El alto se lo
              pasa `altoDelPanel`; el valor de reserva es enorme a propósito,
              para que no se clave antes de estar medido. */}
          <div
            ref={panel}
            className="sticky top-[calc(100dvh-var(--alto,9999px))] z-10 bg-brand-ink"
          >
            {bloques.map((b) => (
              <div key={b.id} hidden={b.id !== seccion}>
                {b.contenido}
              </div>
            ))}
          </div>

          {/* Por encima de la barra: cuando sube, tapa el panel entero. */}
          <div className="relative z-30 bg-black">
            <Contacto />

            <footer className="px-5 pb-7 sm:px-7">
              {/* /60 sobre negro, 6,7:1: el pie sigue leyéndose como pie. */}
              <p className="flex items-center gap-2 tipo-rotulo text-brand-cream/60">
                <img loading="lazy" decoding="async" src="/img/marca.webp" alt="" className="w-5 opacity-70" aria-hidden="true" />
                OT·Web · Chaco y Corrientes, Argentina
              </p>
            </footer>
          </div>
        </main>
      </div>

      {/* Grano sobre HTML y canvas por igual. No intercepta el mouse. */}
      <div
        className="grano pointer-events-none fixed inset-0 z-50 opacity-[0.07]"
        aria-hidden="true"
      />
    </>
  )
}
