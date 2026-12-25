import { useEffect, useRef, useState } from 'react'
import { t } from '../idioma'
import { Portada } from './Portada'
import { Hero } from './Hero'
import { Servicios } from './Servicios'
import { Equipo } from './Equipo'
import { Contacto } from './Contacto'
import { Presentacion } from './Presentacion'
import { escucharSeccion, seccionActual, publicarActo } from './seccionActiva'
import { revelar } from './revelar'
import { altoDelPanel } from './altoDelPanel'
import { parpado } from './parpado'
import { CIERRE, disolver } from './disolucion'
import { Barra } from './Barra'
import { MarcaInicio } from './Marca'
import { Curva } from './Curva'

/** `?ojo`: el cierre de antes, con los dos párpados, para comparar. */
const OJO = new URLSearchParams(window.location.search).has('ojo')

/**
 * La landing: el estudio clavado arriba y, encima, el panel con el contenido
 * **del lugar donde estés parado**. El lugar se elige en el menú de la barra
 * fija, que pone la escena, y se publica en `seccionActiva`.
 *
 * Una sola barra de scroll: el panel fluye en la página y sube tapando el
 * estudio. Lo único fijo es la barra de arriba. Anidar un scroll adentro de
 * otro dejaba la rueda peleando entre los dos y la pantalla a mitad de camino.
 *
 * Las tres secciones están siempre en el DOM y sólo se muestra la elegida, para
 * que el contenido siga siendo indexable.
 */
export function Sitio() {
  const [seccion, setSeccion] = useState(seccionActual)
  useEffect(() => escucharSeccion(setSeccion), [])

  // La escena es sticky y nunca sale de vista: hace falta avisarle cuándo la
  // tapa el bloque de abajo para que deje de dibujar. Eso pasa antes de que el
  // hero llegue arriba: en `CIERRE` los cuadraditos ya se comieron todo. La
  // marca está a esa altura y se mira contra la ventana entera: sale por
  // arriba justo ahí, y no hay otro borde que cruzar. Con una franja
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
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!cabecera.current) return
    if (OJO) return parpado(cabecera.current)
    return lienzo.current ? disolver(lienzo.current, cabecera.current) : undefined
  }, [])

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

  // /30 eran 2,46:1, la mitad del mínimo. /50 pasa AA con 4,87:1 y el pie
  // sigue leyéndose como pie, no como cuerpo de texto.
  const textoPie = (
    <p className="flex items-center gap-2 tipo-rotulo text-brand-cream/50">
      <MarcaInicio pie />
      {t('Chaco y Corrientes, Argentina', 'Chaco and Corrientes, Argentina', 'Chaco e Corrientes, Argentina')}
    </p>
  )

  return (
    <>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-brand-cream focus:px-5 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:tracking-[0.2em] focus:text-brand-ink"
      >
        {t('Saltar a la información', 'Skip to content', 'Ir para o conteúdo')}
      </a>

      <Barra seccion={seccion} />

      <div className="bg-black text-brand-cream">
        <div id="estudio" data-seccion={seccion} className="relative">
        <div data-fin-acto className="pointer-events-none absolute inset-x-0 h-px" style={{ top: `calc(var(--alto-estudio) * ${OJO ? 0.5 : CIERRE})` }} aria-hidden="true" />

        <header ref={cabecera} className="sticky top-0 z-0 h-[var(--alto-estudio)] max-[900px]:pt-[var(--alto-barra)]">
          <Portada />
          {OJO ? (
            // El párpado de arriba; el de abajo es el hero. El filo de cada uno
            // es una curva, y las dos se ven iguales al encontrarse.
            <div aria-hidden="true" className="parpado pointer-events-none absolute inset-x-0 top-0 z-30 h-1/2 overflow-x-clip bg-black">
              <Curva lado="arriba" />
            </div>
          ) : (
            // Los cuadraditos que se comen el estudio al bajar: `disolucion.ts`.
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
              <canvas ref={lienzo} className="absolute bottom-0 left-0 max-w-none [image-rendering:pixelated]" />
            </div>
          )}
        </header>

        <main id="contenido" ref={cuerpo} className="relative z-10">
          {/* Al abrir se ve el estudio; bajando, el hero sube y lo tapa. Con `?ojo`,
              su filo curvo va afuera del hero, que recorta lo que se le sale. */}
          {OJO && (
            <div className="relative h-0 overflow-x-clip">
              <Curva lado="abajo" />
            </div>
          )}
          <Hero />

          {/* Donde termina el hero: lo que mide la barra fija, para que el
              panel no arranque debajo de ella. Los botones del menú saltan acá. */}
          <div id="secciones" aria-hidden="true" className="h-[var(--alto-barra)] bg-black" />

          {/* En Inicio el panel fluye para que Contacto nunca tape los botones de la demo. En Servicios y Equipo queda clavado por el pie: scrollea normal hasta que su última pantalla
              toca el borde de abajo, y ahí se queda mientras contacto sube y lo
              tapa. Es el mismo `sticky` que sostiene el estudio. El alto se lo
              pasa `altoDelPanel`; el valor de reserva es enorme a propósito,
              para que no se clave antes de estar medido. */}
          <div
            ref={panel}
            className={seccion === 'inicio'
              ? 'relative z-10 bg-brand-ink'
              : 'sticky top-[calc(100dvh-var(--alto,9999px))] z-10 bg-brand-ink'}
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
            {/* El lugar del pie: el panel se clava hasta el final de main, y sin
                esto se despegaría antes. Es una copia invisible, así mide lo
                mismo aunque el texto se parta; el pie va afuera, para los lectores. */}
            <div inert aria-hidden="true" className="invisible px-5 pb-7 sm:px-7">
              {textoPie}
            </div>
          </div>
        </main>

        <footer className="absolute inset-x-0 bottom-0 z-30 bg-black px-5 pb-7 sm:px-7">{textoPie}</footer>
        </div>
      </div>

      {/* Grano sobre HTML y canvas por igual. No intercepta el mouse. */}
      <div
        className="grano pointer-events-none fixed inset-0 z-50 opacity-[0.07]"
        aria-hidden="true"
      />
    </>
  )
}
