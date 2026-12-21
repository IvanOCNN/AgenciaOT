/** El termo de cada puesto conserva su impresión al inspeccionarlo. */
import {
  BufferAttribute, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace, Texture, Vector3,
} from 'three'
import type { BufferGeometry, Object3D } from 'three'

// Generado fuera de línea con imprimir-termos.mjs y su opción --generar.
export const impresiones = { mesa: '/img/termo-mesa.webp', mano: '/img/termo-mano.webp' }
export const ladoTexturaTermo = 512
// La pared usa el 90% superior. El resto incluye el blanco neutro para metal,
// asa, hombro y pico. Conservar estas dos medidas al volver a generar la imagen.
export const altoImpresoTermo = .9
export const inicioFranjaNeutraTermo = .925
const negroTermo = '#212127'

type Tinta = { base: Texture; pendientes: WeakRef<Texture>[] | null }
const tintas = new Map<string, Tinta>()

function imprimir(mesa: boolean) {
  if (typeof document === 'undefined') return
  const ruta = mesa ? impresiones.mesa : impresiones.mano
  let tinta = tintas.get(ruta)
  if (!tinta) {
    // Dos rectángulos bastan mientras se descarga y decodifica la impresión.
    // Mantienen la orientación, el negro y el blanco neutro desde el primer cuadro.
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = ladoTexturaTermo
    const ctx = lienzo.getContext('2d')
    if (!ctx) return
    const inicioBlanco = Math.ceil(inicioFranjaNeutraTermo * ladoTexturaTermo)
    ctx.fillStyle = negroTermo
    ctx.fillRect(0, 0, ladoTexturaTermo, inicioBlanco)
    ctx.fillStyle = 'white'
    ctx.fillRect(0, inicioBlanco, ladoTexturaTermo, ladoTexturaTermo - inicioBlanco)

    const base = new Texture<HTMLCanvasElement | HTMLImageElement>(lienzo)
    const pendientes: WeakRef<Texture>[] = []
    tinta = { base, pendientes }
    tintas.set(ruta, tinta)
    base.name = 'impresion-termo'
    base.colorSpace = SRGBColorSpace
    base.flipY = false
    base.wrapS = RepeatWrapping
    base.magFilter = LinearFilter
    base.minFilter = LinearMipmapLinearFilter
    base.generateMipmaps = true
    base.anisotropy = 2
    base.unpackAlignment = 1

    const imagen = new Image()
    imagen.decoding = 'async'
    imagen.src = ruta
    const carga = tinta
    const terminar = () => { carga.pendientes = null }
    void imagen.decode().then(() => {
      if (imagen.naturalWidth === ladoTexturaTermo && imagen.naturalHeight === ladoTexturaTermo) {
        // Cambiar una fuente compartida sólo cuando la imagen está lista.
        // No hay composición, lectura de píxeles ni cambio del material.
        base.image = imagen
        for (const pendiente of pendientes) {
          const copia = pendiente.deref()
          if (copia) copia.needsUpdate = true
        }
      }
      terminar()
    }, terminar)
  }
  // Comparten Source, pero cada consumidor libera su propio mapa.
  // La textura base queda en CPU y nunca se asigna a un material.
  const mapa = tinta.base.clone()
  tinta.pendientes?.push(new WeakRef(mapa))
  return mapa
}

/** En Equipo se sustituye la referencia horneada por el mismo GLB que lleva
 * Joaquín. Si no llegó el archivo, queda el termo original sobre la mesa.
 * El eje del cilindro está desplazado respecto del centro de la caja por el asa.
 */
export function montarTermoMesa(cuarto: Object3D, fuente: Object3D) {
  const anterior = cuarto.getObjectByName('suelto_termo_equipo')
  const eje = anterior?.userData.ot_termo_equipo
  if (!anterior?.parent || !eje || !fuente.children.length) return
  const modelo = fuente.clone(true)
  modelo.name = anterior.name
  modelo.visible = anterior.visible
  modelo.position.fromArray(eje.origenCilindro)
  modelo.rotation.y = eje.giro
  anterior.parent.add(modelo)
  anterior.removeFromParent()
  return modelo
}

// Sin variar el volumen de agarre, la rosca y el zócalo llevan el mismo
// esmalte oscuro que la pared. El GLB original separa estas piezas en una
// segunda primitiva de acero con todos sus vértices blancos.
const acabados = new WeakMap<BufferGeometry, BufferGeometry>()
function pintarHerrajes(geometria: BufferGeometry, puntos: Vector3[]) {
  const previa = acabados.get(geometria)
  if (previa) return previa
  const copia = geometria.clone()
  const color = new Float32BufferAttribute(new Float32Array(puntos.length * 3), 3)
  for (const [i, p] of puntos.entries()) {
    const radio = Math.hypot(p.x, p.z)
    const v = p.y < 30 ? .0038 : radio > 39 ? .0062 : .0033
    color.setXYZ(i, v, v * .98, v * 1.09)
  }
  copia.setAttribute('color', color)
  acabados.set(geometria, copia)
  return copia
}

// Las instancias del loader comparten geometría. La copia de presentación
// sólo agrega UV y neutraliza el pigmento sobre la zona impresa. Los índices,
// las posiciones y las normales conservan exactamente los valores del GLB.
const copias = new WeakMap<BufferGeometry, BufferGeometry>()

const copiasMesa = new WeakMap<BufferGeometry, BufferGeometry>()

function envolver(geometria: BufferGeometry, local: Matrix4, mesa: boolean) {
  const versiones = mesa ? copiasMesa : copias
  const previa = versiones.get(geometria)
  if (previa) return previa
  const { position, color } = geometria.attributes
  const ix = geometria.index
  if (!ix || !color) return
  const puntos = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i).applyMatrix4(local).multiplyScalar(1000))
  // El acero original (tapa y base) tiene color uniforme sin luz horneada.
  if (color.getX(0) === 1 && color.getY(0) === 1 && color.getZ(0) === 1) {
    const herrajes = pintarHerrajes(geometria, puntos)
    versiones.set(geometria, herrajes)
    versiones.set(herrajes, herrajes)
    return herrajes
  }
  const uv = new BufferAttribute(new Float32Array(position.count * 2), 2)
  const copia = geometria.clone()
  // Conservar el relieve suave a oscuras sin cuantizarlo a ocho bits.
  const luz = new Float32BufferAttribute(new Float32Array(position.count * 3), 3)
  copia.setAttribute('color', luz)
  for (const [i, p] of puntos.entries()) {
    const r = color.getX(i), g = color.getY(i), b = color.getZ(i)
    if (p.y > 318 && r > 2 * g) {
      // Conservar el reflejo del plástico y el rebaje oscuro de la boquilla.
      const rojo = Math.min(.14, 8 * r)
      const brillo = Math.max(0, rojo - .078) * .55
      luz.setXYZ(i, rojo, rojo * .012 + brillo, rojo * .01 + brillo)
    } else {
      // El tapón tiene surcos más oscuros que la pintura del cilindro.
      const gris = p.y >= 289 ? .48 * r : Math.max(.0022, (r + g + b) / 3)
      luz.setXYZ(i, gris, gris * .97, gris * 1.07)
    }
  }
  // Un único vértice de la costura también toca el hombro. Mantener la
  // columna del extremo para que esa cara nunca interpole sobre un dibujo.
  for (let i = 0; i < position.count; i++) uv.setXY(i, 1, .96)

  // Sólo la pared recta, entre el pie de acero y el hombro. La costura
  // queda bajo el asa, en +Z. Cada gajo ya tiene sus propios vértices.
  let caras = 0
  for (let i = 0; i < ix.count; i += 3) {
    const indices = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]
    const vertices = indices.map(j => puntos[j])
    if (!vertices.some(v => v.y < 27) || !vertices.some(v => v.y > 265)) continue
    const izquierda = vertices.some(v => v.x < -.1)
    for (const j of indices) {
      const { x, y, z } = puntos[j]
      const angulo = Math.atan2(x, z) / (2 * Math.PI)
      const costura = Math.abs(x) < .1 && z > 0
      const u = costura ? Number(izquierda) : (angulo + 1) % 1
      // La pared lisa va de 26 a 266 mm. La lámina entera cabe antes
      // del bisel del pie, incluso en la última fila de calcomanías.
      uv.setXY(j, u - (mesa ? 135 / 360 : 0), altoImpresoTermo * (266 - y) / 240)
      const intensidad = Math.max(color.getX(j), color.getY(j), color.getZ(j))
      const gris = Math.min(.14, Math.max(.055, intensidad * 18))
      luz.setXYZ(j, gris, gris, gris)
    }
    caras++
  }
  if (!caras) return
  copia.setAttribute('uv', uv)
  versiones.set(geometria, copia)
  versiones.set(copia, copia)
  return copia
}

export function aplicarStickersTermo(modelo: Object3D, textura?: Texture, mesa = false) {
  modelo.updateMatrixWorld(true)
  const inversa = new Matrix4().copy(modelo.matrixWorld).invert()
  modelo.traverse(o => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshBasicMaterial) || o.material.name !== 'suelto' || o.material.map) return
    const copia = envolver(o.geometry, new Matrix4().multiplyMatrices(inversa, o.matrixWorld), mesa)
    if (!copia) return
    o.geometry = copia
    if (!copia.hasAttribute('uv')) return
    const mapa = textura ?? imprimir(mesa)
    if (!mapa) return
    o.material.map = mapa
    o.material.needsUpdate = true
  })
}
