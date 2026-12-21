/** Impresión compartida por el termo de la mano, de la mesa y de la ficha. */
import {
  BufferAttribute, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace, Texture, Vector3,
} from 'three'
import type { BufferGeometry, Object3D } from 'three'

// Generado fuera de línea con ver-stickers-termo.mjs y su opción --generar.
export const impresionTermo = '/img/stickers-termo.webp'
export const ladoTexturaTermo = 512
// La pared usa el 90% superior. El resto incluye el blanco neutro para metal,
// asa, hombro y pico. Conservar estas dos medidas al volver a generar la imagen.
export const altoImpresoTermo = .9
export const inicioFranjaNeutraTermo = .925
export const azulTermo = '#193059'

let tinta: Texture | undefined
let esperando = true
const pendientes: WeakRef<Texture>[] = []

function imprimir() {
  if (typeof document === 'undefined') return
  if (!tinta) {
    // Dos rectángulos bastan mientras se descarga y decodifica la impresión.
    // Mantienen la orientación, el azul y el blanco neutro desde el primer cuadro.
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = ladoTexturaTermo
    const ctx = lienzo.getContext('2d')
    if (!ctx) return
    const inicioBlanco = Math.ceil(inicioFranjaNeutraTermo * ladoTexturaTermo)
    ctx.fillStyle = azulTermo
    ctx.fillRect(0, 0, ladoTexturaTermo, inicioBlanco)
    ctx.fillStyle = 'white'
    ctx.fillRect(0, inicioBlanco, ladoTexturaTermo, ladoTexturaTermo - inicioBlanco)

    const base = tinta = new Texture<HTMLCanvasElement | HTMLImageElement>(lienzo)
    // La ficha libera su mapa por separado. El de la mesa lleva otro nombre.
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
    imagen.src = impresionTermo
    const terminar = () => {
      esperando = false
      pendientes.length = 0
    }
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
  const mapa = tinta.clone()
  if (esperando) pendientes.push(new WeakRef(mapa))
  return mapa
}

// Las instancias del loader comparten geometría. La copia de presentación
// sólo agrega UV y neutraliza el tinte azul sobre la zona impresa. Los índices,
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
  const uv = new BufferAttribute(new Float32Array(position.count * 2), 2)
  const copia = geometria.clone()
  const luz = copia.attributes.color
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
      // El termo de Equipo tiene la costura rotada 135° respecto del asa.
      uv.setXY(j, u - (mesa ? 135 / 360 : 0), altoImpresoTermo * (266.1 - y) / 270)
      const intensidad = Math.max(color.getX(j), color.getY(j), color.getZ(j))
      const gris = Math.min(.14, Math.max(.055, intensidad * 18))
      luz.setXYZ(j, gris, gris, gris)
    }
    caras++
  }
  if (!caras) return
  copia.setAttribute('uv', uv)
  versiones.set(geometria, copia)
  return copia
}

export function aplicarStickersTermo(modelo: Object3D, textura?: Texture, mesa = false) {
  modelo.updateMatrixWorld(true)
  const inversa = new Matrix4().copy(modelo.matrixWorld).invert()
  modelo.traverse(o => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshBasicMaterial) || o.material.name !== 'suelto' || o.material.map) return
    const copia = envolver(o.geometry, new Matrix4().multiplyMatrices(inversa, o.matrixWorld), mesa)
    if (!copia) return
    const mapa = textura ?? imprimir()
    if (!mapa) return
    o.geometry = copia
    o.material.map = mapa
    o.material.needsUpdate = true
    // DeMano libera el material; la ficha lo reemplaza antes de dibujar y
    // libera el mismo mapa al cerrarse. dispose permite volver a subirlo.
    if (!textura) o.material.addEventListener('dispose', () => mapa.dispose())
  })
}

// La mesa trae el pigmento azul integrado en el atlas. Compensarlo sólo
// en la pared cilíndrica permite reutilizar la misma tinta y conservar la
// luz del cuarto sobre la tapa, el asa y el pico.
export function estamparEnMesa(malla: Mesh, material: MeshBasicMaterial, textura?: Texture) {
  const pared = malla.geometry.getAttribute('_termo_pared')
  const uv = malla.geometry.getAttribute('uv1')
  if (!pared || !uv) return
  const dibujo = textura?.clone() ?? imprimir()
  if (!dibujo) return
  const color = malla.userData.ot_termo_equipo.colorParedLineal as number[]
  if (!malla.geometry.getAttribute('color')) {
    const tonos = new Float32BufferAttribute(new Float32Array(3 * pared.count), 3)
    const coordenadas = uv.clone()
    for (let i = 0; i < pared.count; i++) {
      if (pared.getX(i)) {
        tonos.setXYZ(i, 1 / color[0], 1 / color[1], 1 / color[2])
        coordenadas.setY(i, uv.getY(i) * altoImpresoTermo)
      }
      else tonos.setXYZ(i, 1, 1, 1)
    }
    malla.geometry.setAttribute('color', tonos)
    malla.geometry.setAttribute('uv1', coordenadas)
  }
  material.vertexColors = true
  material.map = dibujo
  // Cuarto libera este mapa por su nombre al desmontar el estudio.
  material.map.name = 'stickers-termo'
  material.map.channel = 1
  material.map.needsUpdate = true
}
