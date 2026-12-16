import { Mesh, MeshBasicMaterial, SkinnedMesh } from 'three'
import type { Material, Object3D, Side } from 'three'

/**
 * `?mascara`: la escena pintada por clases, para medir sin el vidrio.
 *
 * El vidrio no se puede separar por color en una captura —es malva y el techo
 * también—, así que lo dice la propia escena: vidrio en rojo, pantallas en
 * verde, gente en azul y el resto en negro. Lo lee `scripts/medir-imagen.mjs`.
 */
const COLORES = { vidrio: '#ff0000', pantallas: '#00ff00', gente: '#0000ff', resto: '#000000' }

type Clase = keyof typeof COLORES

const hechos = new Map<string, MeshBasicMaterial>()

function materialDe(clase: Clase, lado: Side) {
  const clave = `${clase}-${lado}`
  let m = hechos.get(clave)
  if (!m) {
    m = new MeshBasicMaterial({ color: COLORES[clase], side: lado, fog: false, toneMapped: false })
    hechos.set(clave, m)
  }
  return m
}

/** Lo que alguien lleva en la mano cuelga de un hueso: se mueve con la gente. */
function enLaMano(o: Object3D) {
  for (let p = o.parent; p; p = p.parent) if ((p as Object3D & { isBone?: boolean }).isBone) return true
  return false
}

function claseDe(deGente: boolean, material: Material): Clase {
  if (deGente) return 'gente'
  if (material.name === 'vidrio') return 'vidrio'
  if (material.name === 'pantallas') return 'pantallas'
  return 'resto'
}

/** Líneas, puntos y sprites no son de ninguna clase: no se dibujan en la máscara. */
function esSuelto(o: Object3D) {
  const s = o as Object3D & { isLine?: boolean; isPoints?: boolean; isSprite?: boolean }
  return !!(s.isLine || s.isPoints || s.isSprite)
}

/** Cambia los materiales por los de la máscara y devuelve cómo deshacerlo. */
export function pintarMascara(escena: Object3D) {
  const originales: [Mesh, Material | Material[]][] = []
  const ocultos: Object3D[] = []
  escena.traverse((o) => {
    // Los conos de luz no tapan nada: pintados, se comían el vidrio de atrás.
    if (esSuelto(o) || (o instanceof Mesh && !Array.isArray(o.material) && o.material?.name === 'cono')) {
      if (o.visible) ocultos.push(o)
      o.visible = false
      return
    }
    if (!(o instanceof Mesh)) return
    const deGente = o instanceof SkinnedMesh || enLaMano(o)
    // El que no se ve o no pinta color queda como está: sigue sin verse.
    const pintar = (m: Material) => (m.visible && m.colorWrite ? materialDe(claseDe(deGente, m), m.side) : m)
    const material: Material | Material[] = o.material
    if (!material) return
    originales.push([o, material])
    o.material = Array.isArray(material) ? material.map(pintar) : pintar(material)
  })
  return () => {
    for (const [malla, material] of originales) malla.material = material
    for (const o of ocultos) o.visible = true
  }
}
