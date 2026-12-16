/**
 * Comprime los .glb de la gente con meshopt, que es lo que la escena ya sabe leer.
 *
 * **Por qué meshopt y no Draco.** Blender exporta con Draco si se lo pide, y
 * comprime parecido, pero Draco necesita un decodificador aparte: 336 KB de
 * wasm más su wrapper, bajados por cada visita. Meshopt viene **adentro de
 * three** y drei lo enchufa solo, así que su decodificador cuesta cero: es el
 * mismo camino por el que ya viaja la cabaña.
 *
 * Encima de meshopt va `quantize`, que es de donde sale la mayor parte del
 * ahorro: las posiciones pasan de float de 32 bits a enteros de 14, y los pesos
 * del esqueleto de 32 a 8. En un cuerpo humano de metro setenta, 14 bits dan una
 * resolución de un décimo de milímetro.
 *
 *   node scripts/preparar-personajes.mjs
 *
 * Trabaja sobre los .glb que deja `scripts/pasar-personajes.py`, en el lugar.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { statSync } from 'node:fs'

const ARCHIVOS = [
  'public/models/poses/pose-tipeando.glb',
  'public/models/poses/pose-cafe.glb',
  'public/models/poses/pose-telefono.glb',
  'public/models/poses/pose-sentado.glb',
  'public/models/poses/pose-durmiendo.glb',
  'public/models/poses/pose-recostado.glb',
  'public/models/poses/pose-viendo.glb',
]

/**
 * Con un nombre suelto en la línea de comandos se comprime sólo ése.
 *
 * Sin esto, agregar una pose reescribe los ocho archivos: el compresor no es
 * determinista byte a byte y el commit se llena de binarios que cambiaron sin
 * que nadie los tocara.
 */
const soloPedido = process.argv[2]
const aProcesar = soloPedido ? ARCHIVOS.filter((a) => a.includes(soloPedido)) : ARCHIVOS

await MeshoptEncoder.ready
await MeshoptDecoder.ready

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const kb = (n) => (n / 1024).toFixed(0).padStart(6)
let antes = 0
let despues = 0

for (const archivo of aProcesar) {
  const pesoAntes = statSync(archivo).size
  const doc = await io.read(archivo)

  await doc.transform(
    dedup(),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  )

  await io.write(archivo, doc)
  const pesoDespues = statSync(archivo).size
  antes += pesoAntes
  despues += pesoDespues
  console.log(`  ${kb(pesoAntes)} KB -> ${kb(pesoDespues)} KB  ${archivo}`)
}

console.log(`  ${kb(antes)} KB -> ${kb(despues)} KB  TOTAL`)

// Una comprobación barata de que no quedó nada roto: que el archivo abra y
// traiga lo que tiene que traer.
for (const archivo of ARCHIVOS) {
  const doc = await io.read(archivo)
  const raiz = doc.getRoot()
  const mallas = raiz.listMeshes().length
  const pieles = raiz.listSkins().length
  const clips = raiz.listAnimations().map((a) => a.getName())
  console.log(
    `  ${archivo.split('/').pop().padEnd(22)} mallas ${mallas}  esqueletos ${pieles}` +
      `  clips [${clips.join(', ')}]`,
  )
}
