import type { Camera } from 'three'
import { Vector3 } from 'three'

/**
 * Las señales de HTML que van pegadas a un punto del estudio: la del estante
 * en Pool y la de cada objeto en el estante. Cada una se anota con su punto y
 * su nodo; un `useFrame` de `Inspeccion` las mueve en cada cuadro.
 */
export interface Marca {
  /** El lugar donde se muestra: en el viaje hacia otro, no. */
  lugar: string
  /** El punto del estudio, en metros de three. */
  punto: [number, number, number]
  nodo: HTMLElement
  /** Un contorno pegado al estudio: cuatro esquinas y el polígono que las dibuja. */
  contorno?: { esquinas: [number, number, number][]; poligono: SVGPolygonElement }
}

export const marcas = new Map<string, Marca>()

export function anotarMarca(id: string, marca: Marca) {
  marcas.set(id, marca)
  return () => {
    if (marcas.get(id) === marca) marcas.delete(id)
  }
}

/** Lo que hace falta para mostrar una señal: la cámara llegó y no hay nada abierto. */
export interface Momento {
  quieta: boolean
  abierto: boolean
  progreso: number
}

export const sePuedeMostrar = ({ quieta, abierto, progreso }: Momento) => quieta && !abierto && progreso === 0

const _p = new Vector3()

/**
 * Dónde cae un punto en el lienzo, en píxeles CSS desde la esquina de arriba
 * a la izquierda. `null` si queda detrás de la cámara o fuera del cuadro, con
 * `margen` píxeles de gracia.
 */
export function enLienzo(punto: [number, number, number], camara: Camera, ancho: number, alto: number, margen = 0) {
  _p.set(...punto).project(camara)
  if (_p.z > 1 || _p.z < -1) return null
  const x = ((_p.x + 1) / 2) * ancho
  const y = ((1 - _p.y) / 2) * alto
  if (x < -margen || x > ancho + margen || y < -margen || y > alto + margen) return null
  return { x, y }
}

/** Como `enLienzo` pero sin recortar al cuadro: un contorno puede salirse. `null` sólo detrás de la cámara. */
export function proyectar(punto: [number, number, number], camara: Camera, ancho: number, alto: number) {
  _p.set(...punto).project(camara)
  if (_p.z > 1 || _p.z < -1) return null
  return { x: ((_p.x + 1) / 2) * ancho, y: ((1 - _p.y) / 2) * alto }
}
