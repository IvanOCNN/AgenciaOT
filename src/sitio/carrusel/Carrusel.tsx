import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { Project } from '../../data/projects'
import { t } from '../../idioma'
import { haywebgl } from '../webgl'
import { PROPORCION, anchoTarjeta, dibujarPortadas, portadaCompleta } from './portadas'
import type { Motor } from './motor'

export interface ControlCarrusel {
  mover: (pasos: number) => void
}

interface Props {
  obras: Project[]
  onActivo: (indice: number) => void
  /** Se eligió un proyecto para probarlo en la ficha. */
  onElegir: (indice: number) => void
  /** Mientras se prueba la demo, el carrusel no deriva. */
  quieto?: boolean
  ref?: Ref<ControlCarrusel>
}

/**
 * El escenario del carrusel. El motor importa three, así que entra con
 * `import()`: el bundle principal no se lleva la librería. Sin WebGL, una tira
 * de portadas quietas que se recorre con los botones de la ficha.
 */
export function Carrusel({ obras, onActivo, onElegir, quieto = false, ref }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const motor = useRef<Motor | null>(null)
  const tira = useRef<HTMLDivElement>(null)
  const [respaldo, setRespaldo] = useState<string[] | null>(null)
  const avisar = useRef(onActivo)
  const elegir = useRef(onElegir)
  const pausa = useRef(quieto)
  useEffect(() => {
    avisar.current = onActivo
    elegir.current = onElegir
  })
  useEffect(() => {
    pausa.current = quieto
    motor.current?.quieto(quieto)
  }, [quieto])

  // Sin WebGL también se sincroniza la ficha al deslizar con el dedo. La
  // primera y la última tienen margen suficiente para centrarse.
  function centro(caja: HTMLDivElement) {
    const medio = caja.scrollLeft + caja.clientWidth / 2
    const tarjetas = Array.from(caja.children) as HTMLElement[]
    const distancia = (el: HTMLElement) => Math.abs(el.offsetLeft + el.offsetWidth / 2 - medio)
    return tarjetas.reduce((mejor, el, i) => distancia(el) < distancia(tarjetas[mejor]) ? i : mejor, 0)
  }

  function centrar(caja: HTMLDivElement, indice: number) {
    const destino = caja.children[indice] as HTMLElement
    caja.scrollLeft = destino.offsetLeft - (caja.clientWidth - destino.offsetWidth) / 2
    avisar.current(indice)
  }

  useImperativeHandle(ref, () => ({
    mover(pasos) {
      if (motor.current) return motor.current.mover(pasos)
      // En el respaldo, los botones llevan la tira con scroll.
      const caja = tira.current
      if (!caja) return
      const n = caja.children.length
      centrar(caja, (centro(caja) + pasos + n) % n)
    },
  }))

  useEffect(() => {
    let vivo = true
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    async function respaldar() {
      // Las mismas medidas que en el motor: 80vw en el celular, un tercio del ancho en la compu.
      const ancho = Math.round(anchoTarjeta(window.innerWidth) * Math.min(window.devicePixelRatio || 1, 2))
      const portadas = await dibujarPortadas(obras, ancho, Math.round(ancho / PROPORCION))
      // Sin WebGL no rota: va la primera captura.
      if (vivo) setRespaldo(obras.map((_, i) => portadaCompleta(portadas, i).toDataURL('image/webp', 0.9)))
    }

    async function arrancar() {
      if (haywebgl() && lienzo.current) {
        try {
          const { crearMotor } = await import('./motor')
          if (!vivo || !lienzo.current) return
          // El motor pide las portadas al tamaño que la tarjeta ocupa en pantalla.
          motor.current = crearMotor(lienzo.current, obras.length, {
            pintar: (ancho, alto) => dibujarPortadas(obras, ancho, alto),
            reducido,
            onActivo: (i) => avisar.current(i),
            onElegir: (i) => elegir.current(i),
            onFallo: () => {
              motor.current?.destruir()
              motor.current = null
              void respaldar()
            },
          })
          motor.current.quieto(pausa.current)
          return
        } catch {
          // Sigue al respaldo.
        }
      }
      await respaldar()
    }
    arrancar()

    return () => {
      vivo = false
      motor.current?.destruir()
      motor.current = null
    }
  }, [obras])

  if (respaldo) {
    return (
      <div
        ref={tira}
        onScroll={(e) => avisar.current(centro(e.currentTarget))}
        className="relative flex h-full snap-x snap-mandatory items-center gap-2.5 overflow-x-auto px-[10vw] sm:gap-3.5 sm:px-[max(50vw_-_380px,33.35vw)]"
      >
        {respaldo.map((src, i) => (
          <button
            key={obras[i].id}
            type="button"
            onClick={(e) => {
              centrar(e.currentTarget.parentElement as HTMLDivElement, i)
              elegir.current(i)
            }}
            className="block w-[80vw] flex-none snap-center sm:w-[min(33.3vw,760px)]"
          >
            <img src={src} alt={`${t('Ver', 'View', 'Ver')} ${obras[i].name}`} className="block w-full" />
          </button>
        ))}
      </div>
    )
  }

  return (
    <canvas
      ref={lienzo}
      tabIndex={0}
      role="group"
      aria-roledescription={t('carrusel', 'carousel', 'carrossel')}
      aria-label={t(
        'Proyectos. Arrastrá o usá las flechas para recorrerlos y Enter para probar el del centro.',
        'Projects. Drag or use the arrow keys to browse. Press Enter to try the project in the center.',
        'Projetos. Arraste ou use as teclas de seta para navegar. Pressione Enter para testar o projeto do centro.',
      )}
      className="block h-full w-full cursor-grab touch-pan-y outline-none select-none focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-brand-green-soft active:cursor-grabbing"
    />
  )
}
