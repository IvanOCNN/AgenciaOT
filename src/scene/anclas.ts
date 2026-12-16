import { Box3, Vector3, type Object3D } from 'three'

/**
 * Ubicar cosas dentro del estudio **sin escribir coordenadas a mano**: cada
 * cosa se ancla a un mueble o a un Empty del modelo, y los números salen de ahí.
 */

/**
 * El nombre del espacio en la escena: todo lo que se ancla lo busca por acá.
 */
export const NOMBRE_ESPACIO = 'estudio'

export interface Ancla {
  /** Nombre de la malla de referencia, tal como viene de Blender. */
  objeto: string
  /**
   * De qué parte del mueble se cuelga:
   * `base` el punto de apoyo, `centro` el medio, `tope` la cara de arriba.
   *
   * `tope` es para apoyar cosas encima —una taza sobre una mesa— sin tener que
   * saber cuánto mide la mesa.
   */
  desde?: 'base' | 'centro' | 'tope'
  /** Corrimiento en metros desde ese punto. */
  offset?: [number, number, number]
}

/**
 * Buscar un mueble por nombre, **sin caer en los que la escena no dibuja**.
 *
 * `getObjectByName` devuelve el primero que encuentra recorriendo en
 * profundidad, y con dos mallas del mismo nombre puede dar con una oculta: en
 * la cabaña de antes eso puso un ancla 3,5 m lejos, sin aviso. Un ancla sobre
 * algo que no se dibuja nunca es lo que se quiso decir; si no aparece ninguno
 * visible se busca igual entre todos.
 */
export function buscarMueble(raiz: Object3D, nombre: string): Object3D | null {
  // El recorrido de a un nivel, que no entra en lo apagado. Va aparte porque el
  // respaldo de abajo tiene que correr **una sola vez**, al final de la
  // búsqueda entera y no en cada rama.
  const entreVisibles = (nodo: Object3D): Object3D | null => {
    for (const hijo of nodo.children) {
      if (!hijo.visible) continue
      if (hijo.name === nombre) return hijo
      const hallado = entreVisibles(hijo)
      if (hallado) return hallado
    }
    return null
  }

  return entreVisibles(raiz) ?? raiz.getObjectByName(nombre) ?? null
}

/** Dónde cae un ancla, o `null` si el mueble no está en el modelo. */
export function resolverAncla(raiz: Object3D, ancla: Ancla): Vector3 | null {
  const obj = buscarMueble(raiz, ancla.objeto)
  if (!obj) return null

  const [dx, dy, dz] = ancla.offset ?? [0, 0, 0]
  const caja = new Box3().setFromObject(obj)
  // Un Empty de Blender no tiene caja: es un punto, y el punto es lo que se quiso decir.
  if (caja.isEmpty()) {
    return obj.children.length === 0 ? obj.getWorldPosition(new Vector3()).add(new Vector3(dx, dy, dz)) : null
  }

  const punto = caja.getCenter(new Vector3())
  const desde = ancla.desde ?? 'base'
  if (desde === 'base') punto.y = caja.min.y
  else if (desde === 'tope') punto.y = caja.max.y

  return punto.add(new Vector3(dx, dy, dz))
}
