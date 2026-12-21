import { useEffect, useRef } from 'react'
import { Marca } from './Marca'
import { publicarSeccion } from './seccionActiva'
import { trazar } from './trazado'

/**
 * Quiénes somos, en HTML: sube sobre el estudio 3D, que es lo primero que se
 * ve, y después sigue el contenido de cada sección. Ver specs/contenido.md.
 */
export function Hero() {
  const zona = useRef<HTMLElement>(null)
  const titular = useRef<HTMLHeadingElement>(null)
  const puntos = useRef<HTMLCanvasElement>(null)
  const tiradores = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!zona.current || !titular.current || !puntos.current || !tiradores.current) return
    return trazar({
      zona: zona.current,
      titular: titular.current,
      puntos: puntos.current,
      tiradores: tiradores.current,
    })
  }, [])

  return (
    <section
      ref={zona}
      aria-labelledby="titular"
      // La marca y Contacto están en la barra fija (`Barra.tsx`): arriba queda su alto libre.
      className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-black px-[clamp(18px,4vw,48px)] pb-8 pt-[var(--alto-barra)]"
    >
      <div className="relative mt-12 sm:mt-16">
        {/* Estirado a propósito, como en el diseño: por eso `preserveAspectRatio="none"`. */}
        <Marca
          aria-hidden="true"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-[2.6%] top-[-10vw] aspect-[1116/636] w-[95%] text-brand-cream/50 sm:left-[20%] sm:top-[-3.2vw] sm:w-[80%]"
        />
        <div className="relative z-10">
          <h1
            ref={titular}
            id="titular"
            className="trazado-lleno font-display text-[10.4vw] font-extrabold uppercase leading-[0.86] tracking-[-0.025em] 2xl:text-[10rem]"
          >
            <span className="block">Agencia de</span>
            <span className="block pl-[12vw] sm:pl-[16vw]">desarrollo</span>
            <span className="block">
              de software
              <span aria-hidden="true" className="ml-[0.1em] inline-block size-[0.16em] bg-brand-green-soft" />
            </span>
          </h1>
          {/* El contorno en puntos que asoma donde el mouse borra el relleno: `trazado.ts`. */}
          <canvas ref={puntos} aria-hidden="true" className="trazado-puntos" />
        </div>
        {/* En celular el hero sobra de alto: la bajada baja y crece para llenarlo. */}
        <p className="relative z-10 mt-[12vh] max-w-[26rem] tipo-texto text-brand-cream/70 max-sm:text-[16px] max-sm:leading-[1.75] sm:mt-7">
          Cuatro programadores del NEA argentino. <br className="hidden sm:inline" />
          CRMs, puntos de venta, integraciones con WhatsApp <br className="hidden sm:inline" />y
          facturación para negocios que ya funcionan.
        </p>
      </div>

      <div className="relative z-10 mt-auto flex flex-wrap gap-x-8 gap-y-4 pt-10">
        <a
          href="#estudio"
          className="w-fit tipo-texto text-brand-cream/70 underline underline-offset-4 transition-colors hover:text-brand-cream"
        >
          Volvé al estudio ↑
        </a>
        <a
          href="#proyectos"
          // Proyectos vive en Inicio: con otra sección elegida está oculto y el salto no anda.
          onClick={(e) => {
            e.preventDefault()
            publicarSeccion('inicio')
            requestAnimationFrame(() => document.getElementById('proyectos')?.scrollIntoView({ behavior: 'smooth' }))
          }}
          className="w-fit tipo-texto text-brand-cream/70 underline underline-offset-4 transition-colors hover:text-brand-cream"
        >
          Ver lo que hicimos
        </a>
      </div>

      {/* Los tres tiradores con sus coordenadas, alrededor del mouse. */}
      <svg
        ref={tiradores}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 size-full text-brand-cream/50 opacity-0"
      >
        <path fill="none" stroke="currentColor" strokeDasharray="5 5" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect width={109} height={109} fill="none" stroke="currentColor" />
            <text x={2} y={11} fill="currentColor" className="font-mono text-[11px] tracking-[0.08em]" />
          </g>
        ))}
      </svg>
    </section>
  )
}
