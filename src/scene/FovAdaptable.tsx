import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from 'three'
import { FOV, fovVertical, movimiento, suavizar } from './encuadres'
import type { Lugar } from './lugares'

// Suelta y no en el efecto: el compilador de React no deja escribirle a un
// valor que viene de un hook, y acá la cámara es un parámetro cualquiera.
function ajustar(camara: PerspectiveCamera, fov: number) {
  if (camara.fov === fov) return
  camara.fov = fov
  camara.updateProjectionMatrix()
}

/**
 * El FOV de cada lugar, llevado de uno a otro durante el viaje.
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
    if (camara instanceof PerspectiveCamera && alto) ajustar(camara, fovVertical(ahora.current, ancho / alto))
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
    avance.current = Math.min(1, avance.current + delta / movimiento.viaje)
    ahora.current = desde.current + (fov - desde.current) * suavizar(avance.current)
    const { camera, size } = estado
    if (camera instanceof PerspectiveCamera && size.height) ajustar(camera, fovVertical(ahora.current, size.width / size.height))
  })

  return null
}
