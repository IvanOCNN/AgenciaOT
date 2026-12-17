import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { aplicarFov, FOV, movimiento, suavizar } from './encuadres'
import type { Lugar } from './lugares'

/**
 * El FOV de cada lugar con `?ajustar`, donde no hay `CamaraLugares`: ahí la
 * cámara la maneja el mouse y el FOV lo lleva esto. Fuera de `?ajustar` lo
 * lleva `CamaraLugares`, que sabe cuánto dura cada viaje.
 *
 * En un teléfono en vertical se abre para que entre lo mismo de costado.
 * Alejar la cámara no es opción: a sus espaldas hay una pared.
 */
export function FovAdaptable({ lugar }: { lugar?: Lugar }) {
  const camara = useThree((s) => s.camera)
  const ancho = useThree((s) => s.size.width)
  const alto = useThree((s) => s.size.height)

  const fov = lugar?.fov ?? FOV

  /** El de ahora, el del que salió el viaje, al que va y cuánto lleva (1, ya llegó). */
  const ahora = useRef(fov)
  const desde = useRef(fov)
  const destino = useRef(fov)
  const avance = useRef(1)

  useEffect(() => {
    if (alto) aplicarFov(camara, ahora.current, ancho / alto)
  }, [camara, ancho, alto])

  // Mismo reloj y misma curva que `CamaraLugares`: el ángulo llega con la cámara.
  // El cambio se mira acá y no en un efecto, igual que el de lugar allá: un
  // cuadro entre el render y el efecto interpolaba hacia el nuevo desde el viejo.
  useFrame((estado, delta) => {
    if (destino.current !== fov) {
      destino.current = fov
      desde.current = ahora.current
      avance.current = 0
    }
    if (avance.current >= 1) return
    avance.current = Math.min(1, avance.current + delta / movimiento.viajeLargo)
    ahora.current = desde.current + (fov - desde.current) * suavizar(avance.current)
    const { camera, size } = estado
    if (size.height) aplicarFov(camera, ahora.current, size.width / size.height)
  })

  return null
}
