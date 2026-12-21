/** Desde la raíz, pnpm exec node scripts/termo-cebador.mjs [ruta a Blender 5.3]. */
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { Triangle, Vector3 } from 'three'

const blender = process.argv[2] ?? (process.platform === 'win32'
  ? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe' : 'blender')
execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'scripts/termo-cebador.py'],
  { stdio: 'inherit' })
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
})
const doc = await io.read('blender/salida/ter16/termo.glb')
// Mantener las posiciones en flotante para no correr la salida del agua.
await doc.transform(
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ pattern: /^(NORMAL|COLOR_0)$/, quantizeColor: 16, quantizeNormal: 8 }),
)
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
const bytes = await io.writeBinary(doc)
const modelo = await io.readBinary(bytes)
const piezas = modelo.getRoot().listMeshes()[0].listPrimitives()
assert.deepEqual(piezas.map(p => p.getMaterial().getName()), ['suelto', 'termo_acero'])
// Tras exportar, las costuras y los dos materiales duplican vértices.
// Cada arista geométrica debe tener una única pareja de sentido opuesto.
const aristas = new Set()
let triangulos = 0
for (const p of piezas) {
  assert(p.getAttribute('COLOR_0'))
  const pos = p.getAttribute('POSITION')
  const ix = p.getIndices()
  for (let i = 0; i < ix.getCount(); i += 3) {
    const puntos = [0, 1, 2].map(j => pos.getElement(ix.getScalar(i + j), []))
    const cara = new Triangle(...puntos.map(a => new Vector3().fromArray(a)))
    assert(cara.getArea() > 1e-12, 'Triángulo degenerado')
    for (let j = 0; j < 3; j++) {
      const clave = puntos[j] + '/' + puntos[(j + 1) % 3]
      assert(!aristas.has(clave), 'Arista duplicada')
      aristas.add(clave)
    }
    triangulos++
  }
}
for (const clave of aristas) {
  const [a, b] = clave.split('/')
  assert(aristas.has(b + '/' + a), 'Borde abierto')
}
console.log(triangulos, 'triángulos,', bytes.length, 'bytes')
await writeFile('public/models/objetos/prop-termo.glb', bytes)
