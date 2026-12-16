/**
 * Deja listo para el sitio un objeto suelto que sale de `hornear_objeto.py`.
 *
 *   node scripts/propios/cafe/empacar-objeto.mjs <crudo.glb> <salida.glb> [--webp] [--sin-meshopt]
 *
 * No simplifica: la malla ya viene con los triángulos que tiene que tener.
 *
 *   weld      el exportador de Blender parte los vértices de más.
 *   quantize  posiciones a 14 bits: en una máquina de un metro, 0,06 mm.
 *   textura   KTX2 (UASTC con mipmaps) por omisión: en la placa ocupa un byte
 *             por téxel, contra cuatro de un WebP. `--webp` la deja en WebP,
 *             que es lo que Blender sabe abrir para sacar las láminas.
 *   meshopt   comprime lo que queda. `--sin-meshopt`, también para Blender.
 *
 * `prune` va con `keepAttributes`: ver AGENTS.md.
 */
import { statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, quantize, textureCompress, weld } from '@gltf-transform/functions'
import { encodeToKTX2 } from 'ktx2-encoder'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const args = process.argv.slice(2)
const [entrada, salida] = args.filter((a) => !a.startsWith('--'))
const webp = args.includes('--webp')
const sinMeshopt = args.includes('--sin-meshopt')
if (!entrada || !salida) {
  console.error('uso: node scripts/propios/cafe/empacar-objeto.mjs <crudo.glb> <salida.glb> [--webp] [--sin-meshopt]')
  process.exit(1)
}

/** El modo de `texturas-gente-ktx2.mjs`: ETC1S mezcla los colores de islas vecinas. */
const UASTC = { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true, enableRDO: true, rdoQualityLevel: 1.5 }

const leerImagen = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8Array(data) }
}

/** Las texturas del documento, a KTX2 con mipmaps y marcadas como sRGB. */
const aKTX2 = () => async (doc) => {
  const silencio = console.log
  console.log = () => {}
  try {
    for (const textura of doc.getRoot().listTextures()) {
      const ktx = await encodeToKTX2(new Uint8Array(textura.getImage()), {
        ...UASTC,
        isKTX2File: true,
        generateMipmap: true,
        isPerceptual: true,
        isSetKTX2SRGBTransferFunc: true,
        isYFlip: false,
        imageDecoder: leerImagen,
      })
      textura.setImage(new Uint8Array(ktx)).setMimeType('image/ktx2')
    }
  } finally {
    console.log = silencio
  }
  doc.createExtension(KHRTextureBasisu).setRequired(true)
}

await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(entrada)

await doc.transform(
  dedup(),
  weld(),
  webp ? textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 90 }) : aKTX2(),
  prune({ keepAttributes: true, keepLeaves: false }),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  ...(sinMeshopt ? [] : [meshopt({ encoder: MeshoptEncoder })]),
)
await io.write(salida, doc)

let triangulos = 0
let vertices = 0
for (const malla of doc.getRoot().listMeshes())
  for (const p of malla.listPrimitives()) {
    triangulos += p.getIndices().getCount() / 3
    vertices += p.getAttribute('POSITION').getCount()
  }
const kb = (n) => `${(n / 1024).toFixed(0)} KB`
for (const textura of doc.getRoot().listTextures()) {
  const [ancho, alto] = textura.getSize() ?? [0, 0]
  // Con mipmaps, un tercio más. Un WebP se abre entero: cuatro bytes por téxel; UASTC llega a la placa a uno.
  const placa = ((ancho * alto * (webp ? 4 : 1) * 4) / 3 / 1024 / 1024).toFixed(2)
  console.log(`textura ${ancho} × ${alto} ${textura.getMimeType()}: ${kb(textura.getImage().byteLength)} en el archivo, ${placa} MB en la placa`)
}
console.log(`${salida}: ${kb(statSync(salida).size)}, ${triangulos} triángulos, ${vertices} vértices`)
