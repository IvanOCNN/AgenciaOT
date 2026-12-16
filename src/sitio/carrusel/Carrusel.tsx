import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { Project } from '../../data/projects'
import { haywebgl } from '../webgl'
import { dibujarPortadas } from './portadas'
import type { Motor } from './motor'

export interface ControlCarrusel {
  mover: (pasos: number) => void
}

interface Props {
  obras: Project[]
  onActivo: (indice: number) => void
  /** Se tocó un proyecto: hay que abrirlo. */
  onElegir: (indice: number) => void
  /** Con la ventana del proyecto abierta, el carrusel no deriva. */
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

  useImperativeHandle(ref, () => ({
    mover(pasos) {
      if (motor.current) return motor.current.mover(pasos)
      // En el respaldo, los botones llevan la tira con scroll.
      const caja = tira.current
      if (!caja) return
      const hijos = Array.from(caja.children) as HTMLElement[]
      const ahora = hijos.findIndex((h) => h.offsetLeft + h.offsetWidth / 2 >= caja.scrollLeft + caja.clientWidth / 2)
      const destino = (Math.max(0, ahora) + pasos + hijos.length) % hijos.length
      caja.scrollTo({ left: hijos[destino].offsetLeft - (caja.clientWidth - hijos[destino].offsetWidth) / 2, behavior: 'smooth' })
      avisar.current(destino)
    },
  }))

  useEffect(() => {
    let vivo = true
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    async function arrancar() {
      const portadas = await dibujarPortadas(obras)
      if (!vivo) return
      if (!haywebgl() || !lienzo.current) {
        setRespaldo(portadas.map((p) => p.toDataURL('image/webp', 0.9)))
        return
      }
      try {
        const { crearMotor } = await import('./motor')
        if (!vivo || !lienzo.current) return
        motor.current = crearMotor(lienzo.current, portadas, {
          reducido,
          onActivo: (i) => avisar.current(i),
          onElegir: (i) => elegir.current(i),
        })
        motor.current.quieto(pausa.current)
      } catch {
        if (vivo) setRespaldo(portadas.map((p) => p.toDataURL('image/webp', 0.9)))
      }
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
        className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-[18vw] py-6 sm:gap-3.5"
      >
        {respaldo.map((src, i) => (
          <button
            key={obras[i].id}
            type="button"
            onClick={() => elegir.current(i)}
            className="block w-[64vw] flex-none snap-center sm:w-[min(20.5vw,470px)]"
          >
            <img src={src} alt={`Ver ${obras[i].name}`} className="block w-full" />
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
      aria-roledescription="carrusel"
      aria-label="Proyectos. Arrastrá o usá las flechas para recorrerlos, y Enter para abrir el del centro."
      className="block h-full w-full cursor-grab touch-pan-y outline-none select-none focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-brand-green-soft active:cursor-grabbing"
    />
  )
}
