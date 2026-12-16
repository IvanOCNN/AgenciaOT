import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { compilar } from './compilar'

/**
 * Antes del barrido, compila en paralelo los shaders de toda la escena: los de
 * la entrada y los que cada material va a usar cuando la entrada cierre.
 *
 * `compile` recorre también lo invisible, así que la gente y los objetos —que
 * esperan ocultos— entran en la misma tanda.
 */
export function Precompilar({ pedir, onListo }: { pedir: boolean; onListo: () => void }) {
  const gl = useThree((s) => s.gl)
  const camara = useThree((s) => s.camera)
  const escena = useThree((s) => s.scene)

  useEffect(() => {
    if (!pedir) return
    let vivo = true
    void compilar(gl, escena, camara, escena).then(() => vivo && onListo())
    return () => {
      vivo = false
    }
  }, [pedir, gl, camara, escena, onListo])

  return null
}
