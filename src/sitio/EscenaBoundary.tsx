import { Component, useEffect } from 'react'
import { t } from '../idioma'
import { publicarSinEscena } from './saltos'
import { Marca } from './Marca'
import type { ErrorInfo, ReactNode } from 'react'

/**
 * La portada cuando no hay escena que mostrar.
 *
 * No es una pantalla de error: es la portada, en plano. Dice lo mismo que dice
 * la escena —quiénes somos y qué hacemos— y deja seguir al resto del sitio, que
 * está entero y no depende de nada de esto.
 *
 * Por eso no lleva un "algo salió mal": para quien entra con WebGL apagado no
 * salió nada mal, y el sitio funciona igual.
 */
export function PortadaPlana({ motivo }: { motivo?: string }) {
  useEffect(publicarSinEscena, [])
  return (
    <section
      className="relative flex h-full w-full flex-col justify-center overflow-hidden bg-brand-dark px-7"
      aria-label={t('Portada', 'Home', 'Início')}
    >
      {/* La misma grilla de la sección de presentación, quieta: da fondo sin
          pedir una sola línea de 3D. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(rgba(242,242,240,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(242,242,240,0.05)_1px,transparent_1px)] [background-size:60px_60px] [mask-image:radial-gradient(120%_90%_at_65%_50%,#000_20%,transparent_75%)]"
      />

      <div className="relative mx-auto w-full max-w-[62rem]">
        <p className="tipo-rotulo text-brand-green-soft">
          {t('Chaco y Corrientes, Argentina', 'Chaco and Corrientes, Argentina', 'Chaco e Corrientes, Argentina')}
        </p>

        <h1 className="mt-5">
          <Marca role="img" aria-label="OT Web" className="w-[clamp(5rem,12vw,10rem)]" />
        </h1>

        <p className="mt-6 max-w-[38rem] tipo-texto text-brand-cream/60">
          {t(
            'Software a medida, e-commerce y herramientas operativas. Nuestro trabajo está en producción, con usuarios reales.',
            'We build custom software, online stores and tools for day-to-day operations. Our projects are live and in use.',
            'Criamos software sob medida, lojas virtuais e ferramentas para o dia a dia das empresas. Nossos projetos já estão em uso.',
          )}
        </p>

        <p className="mt-10 tipo-rotulo text-brand-cream/50">
          {t(
            'Seguí bajando para ver el estudio',
            'Scroll down to explore the studio',
            'Role para baixo para conhecer o estúdio',
          )}
        </p>

        {/* Sólo en desarrollo: en producción, a quien mira no le sirve de nada
            saber que el navegador no tiene WebGL, y decirlo suena a que el sitio
            está roto cuando no lo está. */}
        {import.meta.env.DEV && motivo && (
          <p className="mt-4 font-mono text-[10px] text-brand-cream/50">[dev] {motivo}</p>
        )}
      </div>
    </section>
  )
}

interface Props {
  children: ReactNode
}

interface State {
  fallo: boolean
  motivo?: string
}

/**
 * Aísla la escena entera.
 *
 * `ModelBoundary` ya cubre la falla de **un modelo**, pero si `CabinScene`
 * completo lanza —el contexto WebGL se pierde, el `.glb` de la escena llega
 * corrupto, el navegador se queda sin memoria de video— no había nada por
 * encima: `Portada` sólo tenía un `<Suspense>`, que atrapa la carga y no los
 * errores.
 *
 * El resultado era una pantalla negra sin una palabra, justo en lo primero que
 * se ve del sitio. Ahora en ese hueco va la portada en plano.
 */
export class EscenaBoundary extends Component<Props, State> {
  state: State = { fallo: false }

  static getDerivedStateFromError(error: Error): State {
    return { fallo: true, motivo: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn(
      "[OT Web] La escena 3D no pudo dibujarse. Se muestra la portada en plano; " +
        'el resto del sitio no se ve afectado.',
      error.message,
      info.componentStack,
    )
  }

  render() {
    if (this.state.fallo) return <PortadaPlana motivo={this.state.motivo} />
    return this.props.children
  }
}
