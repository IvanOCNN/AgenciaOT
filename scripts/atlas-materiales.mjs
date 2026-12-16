/**
 * Junta en una sola malla las piezas que sólo se distinguen por la textura.
 *
 *   node scripts/atlas-materiales.mjs <entrada.glb> <salida.glb> <regex de material> [--celda=128x64] [--chico=<regex>:<lado>]
 *
 * Las 16 bolas del pool eran 16 materiales, 16 texturas de 512² y 16 llamadas
 * de dibujo, para esferas de 6 cm. Acá sus colores van a un atlas, las UV se
 * corren a su celda, las piezas pasan a compartir un material y `join` las
 * funde. De paso junta cualquier otra pieza que ya compartiera material.
 *
 * Cada celda recorta sólo la parte de la textura que las UV usan, con 2 px de
 * borde copiado para que el mipmap no mezcle una bola con la de al lado.
 *
 * El normal map de esas piezas se descarta y la rugosidad pasa a número: en las
 * bolas eran imágenes lisas, y leerlas con UV de atlas las desalinearía.
 *
 * `--chico` achica las texturas de otros materiales: la tiza, un cubo de 3 cm,
 * tenía tres de 512².
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, flatten, join, meshopt, prune, quantize } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { statSync } from 'node:fs'

const args = process.argv.slice(2)
const [entrada, salida, patron] = args.filter((a) => !a.startsWith('--'))
const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]
if (!entrada || !salida || !patron) {
  console.error('uso: node scripts/atlas-materiales.mjs <entrada.glb> <salida.glb> <regex de material> [--celda=128x64] [--chico=<regex>:<lado>]')
  process.exit(1)
}
const [CW, CH] = (opcion('celda') ?? '128x64').split('x').map(Number)
const BORDE = 2

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const doc = await io.read(entrada)
await doc.transform(dequantize())
const raiz = doc.getRoot()
const llamadas = () => raiz.listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0)
const antes = { llamadas: llamadas(), texturas: raiz.listTextures().length, kb: statSync(entrada).size / 1024 }

const re = new RegExp(patron)
const materiales = raiz.listMaterials().filter((m) => re.test(m.getName()) && m.getBaseColorTexture())
if (!materiales.length) throw new Error(`Ningún material con textura coincide con ${patron}`)

const columnas = Math.ceil(Math.sqrt(materiales.length))
const filas = Math.ceil(materiales.length / columnas)
const AW = columnas * CW
const AH = filas * CH

const celdas = []
let rugosidad = 0
let metal = 0
for (const [i, m] of materiales.entries()) {
  const prims = m.listParents().filter((p) => p.propertyType === 'Primitive')
  const uvs = prims.map((p) => p.getAttribute('TEXCOORD_0'))
  const min = [Infinity, Infinity]
  const max = [-Infinity, -Infinity]
  for (const uv of uvs) {
    const a = uv.getMin([])
    const b = uv.getMax([])
    for (const k of [0, 1]) (min[k] = Math.min(min[k], a[k])), (max[k] = Math.max(max[k], b[k]))
  }
  // Un 1% de tolerancia: el exportador deja UV en 1,0001 por redondeo.
  if (min[0] < -0.01 || min[1] < -0.01 || max[0] > 1.01 || max[1] > 1.01)
    throw new Error(`${m.getName()}: UV fuera de [0,1], no entra en un atlas`)
  for (const k of [0, 1]) (min[k] = Math.max(0, min[k])), (max[k] = Math.min(1, max[k]))

  const imagen = sharp(Buffer.from(m.getBaseColorTexture().getImage()))
  const { width: W, height: H } = await imagen.metadata()
  const x0 = Math.floor(min[0] * W)
  const y0 = Math.floor(min[1] * H)
  const recorte = await imagen
    .extract({ left: x0, top: y0, width: Math.max(1, Math.ceil(max[0] * W) - x0), height: Math.max(1, Math.ceil(max[1] * H) - y0) })
    .resize(CW - 2 * BORDE, CH - 2 * BORDE, { fit: 'fill' })
    .extend({ top: BORDE, bottom: BORDE, left: BORDE, right: BORDE, extendWith: 'copy' })
    .png()
    .toBuffer()
  const col = i % columnas
  const fila = Math.floor(i / columnas)
  celdas.push({ input: recorte, left: col * CW, top: fila * CH })

  // Las UV, a su celda. Se clona el accesor por si alguna otra pieza lo comparte.
  const escalaU = (CW - 2 * BORDE) / AW / Math.max(1e-6, max[0] - min[0])
  const escalaV = (CH - 2 * BORDE) / AH / Math.max(1e-6, max[1] - min[1])
  for (const p of prims) {
    const uv = p.getAttribute('TEXCOORD_0').clone()
    const e = [0, 0]
    for (let k = 0; k < uv.getCount(); k++) {
      uv.getElement(k, e)
      uv.setElement(k, [(col * CW + BORDE) / AW + (e[0] - min[0]) * escalaU, (fila * CH + BORDE) / AH + (e[1] - min[1]) * escalaV])
    }
    p.setAttribute('TEXCOORD_0', uv)
    p.setAttribute('TANGENT', null)
  }

  // La rugosidad y el metal de su mapa, promediados.
  const mr = m.getMetallicRoughnessTexture()
  if (mr) {
    const { channels } = await sharp(Buffer.from(mr.getImage())).stats()
    rugosidad += (channels[1].mean / 255) * m.getRoughnessFactor()
    metal += (channels[2].mean / 255) * m.getMetallicFactor()
  } else {
    rugosidad += m.getRoughnessFactor()
    metal += m.getMetallicFactor()
  }
}

const atlas = await sharp({ create: { width: AW, height: AH, channels: 3, background: '#000' } })
  .composite(celdas)
  .webp({ quality: 90 })
  .toBuffer()

const comun = materiales[0]
  .clone()
  .setName(`${patron.replace(/\W/g, '')}_atlas`)
  .setBaseColorTexture(doc.createTexture('atlas').setImage(new Uint8Array(atlas)).setMimeType('image/webp'))
  .setNormalTexture(null)
  .setMetallicRoughnessTexture(null)
  .setRoughnessFactor(rugosidad / materiales.length)
  .setMetallicFactor(metal / materiales.length)
for (const m of materiales)
  for (const p of m.listParents().filter((x) => x.propertyType === 'Primitive')) p.setMaterial(comun)

const chico = opcion('chico')
if (chico) {
  const [reChico, ladoChico] = chico.split(':')
  for (const m of raiz.listMaterials().filter((x) => new RegExp(reChico).test(x.getName())))
    for (const t of m.listParents().length ? [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture()] : [])
      if (t) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).resize(Number(ladoChico), Number(ladoChico), { fit: 'inside' }).webp({ quality: 90 }).toBuffer())).setMimeType('image/webp')
}

await doc.transform(
  // Sin jerarquía las piezas quedan hermanas, y `join` puede fundirlas.
  flatten(),
  join({ keepNamed: false }),
  prune({ keepLeaves: false }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder }),
)
await io.write(salida, doc)

console.log(`${entrada} → ${salida}`)
console.log(`  llamadas de dibujo  ${antes.llamadas} → ${llamadas()}`)
console.log(`  texturas            ${antes.texturas} → ${raiz.listTextures().length}  (atlas ${AW}×${AH} con ${materiales.length} celdas)`)
console.log(`  archivo             ${antes.kb.toFixed(0)} KB → ${(statSync(salida).size / 1024).toFixed(0)} KB`)
