/**
 * Funde las piezas de un objeto que comparten material: una llamada de dibujo
 * por material en vez de una por pieza.
 *
 *   node scripts/juntar-objeto.mjs <entrada.glb> [salida.glb]
 *
 * El sillón eran quince piezas con dos materiales; la mesa en L, dieciocho con
 * cuatro. Con la CPU de una notebook de gama media, despachar llamadas es lo
 * que baja los fps (ver specs/rendimiento.md).
 *
 * `flatten` deja las piezas como hermanas conservando dónde están en el mundo,
 * y ahí `join` las puede juntar. Las texturas no se tocan. **Los nombres de las
 * piezas se pierden**: no usarlo en algo que el código busque por nombre, como
 * la cabaña.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, flatten, join, meshopt, prune, quantize } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { statSync } from 'node:fs'

const [entrada, salida = entrada] = process.argv.slice(2)
if (!entrada) {
  console.error('uso: node scripts/juntar-objeto.mjs <entrada.glb> [salida.glb]')
  process.exit(1)
}

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const doc = await io.read(entrada)
const llamadas = () => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0)
const antes = llamadas()
const kb = statSync(entrada).size / 1024

await doc.transform(
  dequantize(),
  flatten(),
  join({ keepNamed: false }),
  prune({ keepLeaves: false }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder }),
)
await io.write(salida, doc)

console.log(`${entrada}: llamadas ${antes} → ${llamadas()}, ${kb.toFixed(0)} KB → ${(statSync(salida).size / 1024).toFixed(0)} KB`)
