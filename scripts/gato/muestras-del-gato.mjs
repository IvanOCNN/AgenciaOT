/**
 * Prepara lo que necesita `chequear-gato.py`: el estudio publicado sin
 * compresión (Blender no lee meshopt ni KTX2) y dónde está el gato, con qué
 * clip y en qué segundo, a lo largo de toda su vuelta.
 *
 *   node scripts/gato/muestras-del-gato.mjs [cada=0.2]
 *
 * Deja `blender/salida/gato/cuarto-plano.glb` y `muestras.json`. Ver specs/gato.md.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, prune } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
import { altoDelPiso, armarHorario, estadoDelGato } from '../../src/scene/gato/recorrido.ts'

const cada = Number(process.argv[2] ?? 0.2)
const SALIDA = 'blender/salida/gato'
fs.mkdirSync(SALIDA, { recursive: true })

const pub = JSON.parse(fs.readFileSync('src/scene/cuarto-publicado.json', 'utf8'))
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read('public' + pub.archivo)
await doc.transform(dequantize())
// Sin texturas ni extensiones: para chocar alcanza la geometría.
for (const t of doc.getRoot().listTextures()) t.dispose()
for (const e of doc.getRoot().listExtensionsUsed()) e.dispose()
await doc.transform(prune({ keepAttributes: true }))
await new NodeIO().write(`${SALIDA}/cuarto-plano.glb`, doc)

const h = armarHorario()
const muestras = []
for (let t = 0; t < h.periodo; t += cada) {
  const e = estadoDelGato(h, t)
  // El clip que más pesa: en un fundido, el que entra o el que sale.
  const capa = e.capas.reduce((a, b) => (b.peso > a.peso ? b : a))
  muestras.push({ t: +t.toFixed(3), x: e.x, z: e.z, y: altoDelPiso(e), rumbo: e.rumbo, clip: capa.clip, tiempo: capa.tiempo, parada: e.parada })
}
fs.writeFileSync(`${SALIDA}/muestras.json`, JSON.stringify(muestras))
console.log(`[gato] ${muestras.length} muestras de una vuelta de ${h.periodo.toFixed(0)} s → ${SALIDA}/muestras.json`)
