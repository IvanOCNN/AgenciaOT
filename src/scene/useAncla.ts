import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { Box3, Euler, Quaternion, Vector3 } from 'three'
import { buscarMueble, resolverAncla, NOMBRE_ESPACIO, type Ancla } from './anclas'

/**
 * El giro alrededor de la vertical de un nodo del espacio, en radianes. Es lo
 * que se lee de los `puesto_N` del estudio: Blender dice hacia dónde mira cada uno.
 */
export function useGiroDe(nombre: string | null) {
  const scene = useThree((s) => s.scene)
  const [giro, setGiro] = useState<number | null>(null)

  useEffect(() => {
    if (!nombre) return
    const buscar = () => {
      const espacio = scene.getObjectByName(NOMBRE_ESPACIO)
      const nodo = espacio && buscarMueble(espacio, nombre)
      if (!nodo) return false
      const q = nodo.getWorldQuaternion(new Quaternion())
      setGiro(new Euler().setFromQuaternion(q, 'YXZ').y)
      return true
    }
    if (buscar()) return
    const id = setInterval(() => buscar() && clearInterval(id), 250)
    return () => clearInterval(id)
  }, [scene, nombre])

  return giro
}

/**
 * Dónde cae un ancla, una vez que el estudio está en la escena.
 *
 * Si el mueble no aparece —porque cambió de nombre, o el modelo es otro— cae al
 * centro del estudio. Es una posición mediocre,
 * pero mucho mejor que quedarse sin nada: sin punto no se dibuja nadie y la
 * pantalla queda negra.
 *
 * **Con otra ancla devuelve `null` hasta resolverla, no el punto de la de
 * antes.** El efecto que la resuelve corre después del render, y en ese hueco
 * puede caer un cuadro: la cámara cortaba a la cocina parada sobre el ancla del
 * lugar anterior y después se deslizaba metros hasta la buena.
 */
export function useAncla(ancla: Ancla | null) {
  const scene = useThree((s) => s.scene)
  const [hallado, setHallado] = useState<{ clave: string; punto: Vector3 } | null>(null)
  // Por contenido y no por identidad: hay quien pasa un objeto nuevo en cada render.
  const clave = ancla ? JSON.stringify(ancla) : null

  useEffect(() => {
    if (!ancla) return
    const deEsta = JSON.stringify(ancla)
    const setPunto = (punto: Vector3) => setHallado({ clave: deEsta, punto })
    let intentos = 0

    // Declarado antes de `buscar` porque la primera llamada es inmediata: si
    // resuelve ahí, tiene que poder cortar un intervalo que todavía no existe.
    let id: ReturnType<typeof setInterval> | undefined
    let resuelto = false

    const buscar = () => {
      // Sin estudio se espera lo que haga falta: rendirse acá tomaba la caja de
      // la escena entera y la cámara quedaba en el cielo.
      const espacio = scene.getObjectByName(NOMBRE_ESPACIO)
      if (!espacio) return

      const p = resolverAncla(espacio, ancla)
      if (p) {
        resuelto = true
        if (id) clearInterval(id)
        setPunto(p)
        return
      }

      // Con el estudio puesto, unos segundos más y dejamos de esperar al mueble exacto.
      if (++intentos > 24) {
        resuelto = true
        if (id) clearInterval(id)
        const caja = new Box3().setFromObject(espacio)
        if (caja.isEmpty()) return

        const centro = caja.getCenter(new Vector3())
        const [dx, dy, dz] = ancla.offset ?? [0, 0, 0]
        setPunto(centro.add(new Vector3(dx, dy, dz)))
      }
    }

    // **Se busca ya, y después se reintenta.** Antes esto era sólo el
    // `setInterval`, así que el primer intento salía a los 250 ms aunque la
    // escena estuviera puesta desde hacía rato: un cuarto de segundo de espera
    // garantizada por cada cosa anclada, y encadenada para las que cuelgan de
    // otra —la computadora depende del ancla del escritorio—. Ahí se iba buena
    // parte del retraso con que aparecían los objetos.
    buscar()
    // Si la primera búsqueda ya resolvió, no hace falta ningún intervalo.
    if (!resuelto) id = setInterval(buscar, 250)

    return () => {
      if (id) clearInterval(id)
    }
  }, [scene, ancla])

  return hallado && hallado.clave === clave ? hallado.punto : null
}
