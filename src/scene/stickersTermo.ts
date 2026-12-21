/**
 * En useModelo, sobre la copia ya vestida con materialSuelto:
 *   if (ruta === modeloDeCosa('termo')) aplicarStickersTermo(modelo)
 * La textura y las UV son sólo de presentación. El GLB no necesita imágenes
 * ni un decodificador de imágenes al medirlo en Node.
 */
import {
  BufferAttribute, CanvasTexture, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial,
  RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three'
import type { BufferGeometry, Object3D, Texture } from 'three'

// Milímetros sobre el desarrollo del cilindro (radio 43). El asa marca el
// cero. Servicios ve el centro entre 135 y 163 mm, la mano tapa la parte alta.
// Trazos cerrados sin tipografía ni recursos de red, compartidos con la prueba.
type Trazo = [relleno: string, d: string, borde?: string, ancho?: number]
interface Sticker {
  x: number
  y: number
  giro: number
  trazos: Trazo[]
}

const papel = '#fff6da'
const negro = '#101326'
const sol = '#ffcb32'
const rojo = '#fd422b'
const celeste = '#4fcfff'
const menta = '#45f7bd'

const dorsal = 'M-35 -19H33L37 -14L29 18H-38L-32 -5H-41Z'
const escudo = 'M-24 -20Q-10 -20 0 -25Q10 -20 24 -20V-1Q24 21 0 31Q-24 21 -24 -1Z'
const terminal = 'M-20 -19H20Q24 -19 24 -15V14Q24 19 19 19H-19Q-24 19 -24 14V-15Q-24 -19 -20 -19Z'
const disco = 'M-26 0A26 26 0 1 1 26 0A26 26 0 1 1 -26 0Z'
const rayo = 'M9 -29L-17 4H-3L-10 28L18 -6H4Z'

export const azulTermo = '#193059'
export const stickersTermo: Sticker[] = [
  // El río al atardecer, con un sol rayado y el monograma del estudio.
  {
    x: 148, y: 65, giro: -5,
    trazos: [
      [negro, 'M-31 -9Q0 -39 31 -9V14L0 30L-31 14Z', papel, 4],
      [sol, 'M-18 -5A19 19 0 0 1 18 -5Z'],
      ['#ff8147', 'M-19 -3H19V1H-19Z M-18 3H18V6H-18Z'],
      [negro, 'M-31 0L-18 -8L-11 -2L-5 -4L2 1L15 -6L19 -3L27 -9L31 -5V10H-31Z'],
      [celeste, 'M-25 4H25L19 7H-20Z M-16 10H14L7 13H-10Z'],
      [papel, 'M-9 11H-2V21H-9Z M0 11H9V14H6V21H3V14H0Z'],
      [negro, 'M-7 14H-4V18H-7Z'],
    ],
  },
  // Número de carrera de RUTA 12, bandera a cuadros y doble filete.
  {
    x: 140, y: 135, giro: -9,
    trazos: [
      [negro, dorsal, negro, 8],
      [rojo, dorsal, papel, 5],
      [negro, 'M-35 -19H-9L-14 0H-33L-32 -5H-41Z'],
      [papel, 'M-35 -19H-28L-30 -12H-37Z M-23 -19H-16L-18 -12H-25Z M-30 -12H-24L-26 -5H-32Z M-18 -12H-11L-13 -5H-20Z'],
      [sol, 'M-32 2H-13L-14 6H-33Z M-34 9H-15L-16 13H-35Z'],
      [negro, 'M-8 -13H4L-3 15H-14L-9 -4H-15Z M9 -13H31L28 3L15 7L14 9H27L25 15H2L5 2L19 -3L20 -5H7Z'],
      [papel, 'M-9 -15H2L-5 13H-13L-8 -6H-14Z M8 -15H29L26 0L12 5L12 6H26L24 13H1L4 0L18 -5L19 -8H6Z'],
    ],
  },
  // Disco de vinilo con un rayo recortado en dos tintas.
  {
    x: 106, y: 196, giro: 8,
    trazos: [
      [negro, disco, negro, 8],
      [negro, disco, papel, 5],
      ['', 'M-20 -3A20 20 0 0 1 -9 -18M-15 -1A15 15 0 0 1 -8 -13M20 3A20 20 0 0 1 8 18M15 1A15 15 0 0 1 9 12', '#ae96ff', 2.8],
      ['#ff518c', 'M-11 0A11 11 0 1 1 11 0A11 11 0 1 1 -11 0Z'],
      [sol, rayo, negro, 2.4],
      [papel, 'M8 -26L-9 0H-12Z'],
    ],
  },
  // Escudo de potrero, pelota de gajos y tres estrellas.
  {
    x: 168, y: 200, giro: 9,
    trazos: [
      [negro, escudo, negro, 8],
      [negro, escudo, papel, 5],
      [celeste, 'M-19 -15Q-9 -15 0 -19Q9 -15 19 -15V0Q19 16 0 25Q-19 16 -19 0Z'],
      [papel, 'M-13 -16L-5 -17V22L-13 16Z M5 -17L13 -16V16L5 22Z'],
      [papel, 'M-13 1A13 13 0 1 1 13 1A13 13 0 1 1 -13 1Z', negro, 2.8],
      [negro, 'M0 -6L7 -1L4 7H-4L-7 -1Z M-5 -11L0 -7L5 -11Z M-12 -3L-8 0L-12 5Z M12 -3L8 0L12 5Z M-8 10L-5 8L-2 13Z M8 10L5 8L2 13Z'],
      ['', 'M0 -10V-3M-10 1L-4 0M10 1L4 0M-6 10L-3 5M6 10L3 5', negro, 1.4],
      [sol, 'M-16 -36L-14 -32L-9 -31L-13 -28L-12 -24L-16 -26L-20 -24L-19 -28L-23 -31L-18 -32Z M0 -41L2 -36L8 -35L4 -31L5 -26L0 -29L-5 -26L-4 -31L-8 -35L-2 -36Z M16 -36L18 -32L23 -31L19 -28L20 -24L16 -26L12 -24L13 -28L9 -31L14 -32Z', negro, 1.5],
    ],
  },
  // Consola con cursor de bloque. Los botones quedan visibles de cerca.
  {
    x: 209, y: 139, giro: 10,
    trazos: [
      [negro, terminal, negro, 7],
      [negro, terminal, papel, 4.5],
      [menta, 'M-22 -16H22V-9H-22Z'],
      [negro, 'M-18 -14H-15V-11H-18Z M-12 -14H-9V-11H-12Z M-6 -14H-3V-11H-6Z'],
      [menta, 'M-17 -6L-3 3V6L-17 15V8L-10 4L-17 0Z M1 8H17V14H1Z'],
    ],
  },
]

let tinta: CanvasTexture | undefined

function imprimir() {
  if (tinta) return tinta
  if (typeof document === 'undefined') return
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = 512
  const ctx = lienzo.getContext('2d')
  if (!ctx) return
  ctx.scale(512 / 270, 512 / 270)
  ctx.fillStyle = azulTermo
  ctx.fillRect(0, 0, 270, 270)
  // Blanco neutro para las piezas con su color horneado (asa, tapa y pico).
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 248, 270, 22)
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const { x, y, giro, trazos } of stickersTermo) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(giro * Math.PI / 180)
    for (const [relleno, d, borde, ancho] of trazos) {
      const camino = new Path2D(d)
      if (relleno) {
        ctx.fillStyle = relleno
        ctx.fill(camino)
      }
      if (borde && ancho) {
        ctx.strokeStyle = borde
        ctx.lineWidth = ancho
        ctx.stroke(camino)
      }
    }
    ctx.restore()
  }
  tinta = new CanvasTexture(lienzo)
  tinta.name = 'stickers-termo'
  tinta.colorSpace = SRGBColorSpace
  tinta.flipY = false
  tinta.wrapS = RepeatWrapping
  tinta.anisotropy = 2
  return tinta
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
      uv.setXY(j, u - (mesa ? 135 / 360 : 0), (266.1 - y) / 270)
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
  })
}

// La mesa trae el pigmento azul integrado en el atlas. Compensarlo sólo
// en la pared cilíndrica permite reutilizar la misma tinta y conservar la
// luz del cuarto sobre la tapa, el asa y el pico.
export function estamparEnMesa(malla: Mesh, material: MeshBasicMaterial) {
  const pared = malla.geometry.getAttribute('_termo_pared')
  const dibujo = imprimir()
  if (!pared || !dibujo || !malla.geometry.getAttribute('uv1')) return
  const color = malla.userData.ot_termo_equipo.colorParedLineal as number[]
  if (!malla.geometry.getAttribute('color')) {
    const tonos = new Float32BufferAttribute(new Float32Array(3 * pared.count), 3)
    for (let i = 0; i < pared.count; i++) {
      if (pared.getX(i)) tonos.setXYZ(i, 1 / color[0], 1 / color[1], 1 / color[2])
      else tonos.setXYZ(i, 1, 1, 1)
    }
    malla.geometry.setAttribute('color', tonos)
  }
  material.vertexColors = true
  material.map = dibujo.clone()
  material.map.channel = 1
  material.map.needsUpdate = true
}
