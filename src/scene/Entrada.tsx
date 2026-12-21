import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { escalaBufer } from './bufer'
import { SIN_POST } from './luz'
import { avanzarBarrido, entrada } from './revelado'

/** Se solapa con la carga. Si la red tarda, el color entra apenas está todo listo. */
const MINIMO_PLANO = 2.1
const prefiereQuieto =
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// ?entrada= congela únicamente el frente. Las ondas siguen corriendo.
const pedido = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('entrada') : null
const congelado = pedido !== null && Number.isFinite(+pedido) ? Math.min(1, Math.max(0, +pedido)) : null

/** Un solo reloj para el plano y el estudio, antes de decidir qué dibujar en este cuadro. */
export function Entrada({ activo, conPlano, onTerminado }: {
  activo: boolean
  conPlano: boolean
  onTerminado: () => void
}) {
  const transcurrido = useRef(0)
  const avisado = useRef(false)

  useFrame(({ gl }, delta) => {
    if (SIN_POST) escalaBufer.value = gl.getPixelRatio()
    if (avisado.current) return

    if (conPlano && !prefiereQuieto) entrada.tiempo.value += Math.min(delta, 0.05)
    entrada.contorno.value = prefiereQuieto ? 1 : Math.min(1, entrada.tiempo.value / 0.32)
    if (!activo) return
    if (conPlano && congelado !== null) {
      entrada.progreso.value = congelado
      return
    }

    if (conPlano && !prefiereQuieto && !entrada.terminado) {
      if (entrada.tiempo.value < MINIMO_PLANO) return
      const { tiempo, progreso } = avanzarBarrido(transcurrido.current, delta)
      transcurrido.current = tiempo
      entrada.progreso.value = progreso
      if (progreso < 1) return
    }

    avisado.current = true
    entrada.progreso.value = 1
    entrada.contorno.value = 0
    entrada.terminado = true
    onTerminado()
  }, -1)

  return null
}
