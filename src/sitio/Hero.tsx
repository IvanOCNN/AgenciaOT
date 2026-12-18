import { Marca } from './Marca'
import { publicarSeccion } from './seccionActiva'

/**
 * Quiénes somos, en HTML: sube sobre el estudio 3D, que es lo primero que se
 * ve, y después sigue el contenido de cada sección. Ver specs/contenido.md.
 */
export function Hero() {
  return (
    <section
      aria-labelledby="titular"
      // El borde verde es el del párpado de arriba: los dos se encuentran al cerrar.
      className="relative flex border-t border-brand-green-soft min-h-[100dvh] flex-col overflow-hidden bg-black px-[clamp(18px,4vw,48px)] pb-8 pt-5 sm:pt-7"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/img/marca.webp" alt="OT Web" className="block w-6 sm:w-[30px]" />
          <span className="hidden tipo-rotulo sm:inline">OT Web</span>
        </div>
        <a
          href="#contacto"
          className="border border-brand-cream/20 px-3 py-2 tipo-cta text-brand-cream/70 transition-colors hover:border-brand-green-soft hover:text-brand-green-soft sm:px-4.5 sm:py-2.5"
        >
          Contacto
        </a>
      </div>

      <div className="relative mt-12 sm:mt-16">
        {/* Estirado a propósito, como en el diseño: por eso `preserveAspectRatio="none"`. */}
        <Marca
          aria-hidden="true"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-[2.6%] top-[-10vw] aspect-[1116/636] w-[95%] text-brand-cream/50 sm:left-[20%] sm:top-[-3.2vw] sm:w-[80%]"
        />
        <h1
          id="titular"
          className="relative z-10 font-display text-[10.4vw] font-extrabold uppercase leading-[0.86] tracking-[-0.025em] 2xl:text-[10rem]"
        >
          <span className="block">Agencia de</span>
          <span className="block pl-[12vw] sm:pl-[16vw]">desarrollo</span>
          <span className="block">
            de software
            <span aria-hidden="true" className="ml-[0.1em] inline-block size-[0.16em] bg-brand-green-soft" />
          </span>
        </h1>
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
    </section>
  )
}
