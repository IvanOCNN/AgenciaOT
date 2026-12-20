/**
 * Comprime los clips del gato: saca las claves que sobran y pasa todo a meshopt.
 *
 *   node scripts/gato/comprimir-clips.mjs public/models/gato-ps1/gato-clips.glb
 *
 * La escala de los huesos no cambia nunca y el lugar sólo en la cadera: esas
 * pistas quedan en dos claves. Los controles de IK no deforman nada: sus pistas
 * no viajan. Ver specs/gato.md.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, resample } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'

const ruta = process.argv[2]
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const antes = fs.statSync(ruta).size
const doc = await io.read(ruta)
for (const a of doc.getRoot().listAnimations())
  for (const c of a.listChannels()) if (/^(ik_|polo_)/.test(c.getTargetNode()?.getName() ?? '')) c.dispose()
// Tolerancia chica: un milímetro en una pata se ve como patinar.
await doc.transform(resample({ tolerance: 1e-4 }), dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(ruta, doc)
const clips = doc.getRoot().listAnimations().map((a) => a.getName())
console.log(`[gato] ${ruta}: ${(antes / 1024).toFixed(0)} KB → ${(fs.statSync(ruta).size / 1024).toFixed(0)} KB, ${clips.length} clips: ${clips.join(', ')}`)
