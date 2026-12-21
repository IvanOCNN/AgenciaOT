// node scripts/agarre-mouse.mjs <pose-jugando.glb original> <salida.glb>
// Verificar con auditar-contactos.mjs <raíz> nilo/jugando --regresion --intermedios
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { Euler, MathUtils, Quaternion } from 'three'
import { lector } from './pies.ts'

const [, , entrada, salida] = process.argv
assert(entrada && salida, 'Indicá el clip de Nilo jugando y un archivo nuevo de salida')
const io = await lector()
const doc = await io.read(entrada)
const [clip] = doc.getRoot().listAnimations()
const canales = clip.listChannels()
assert(canales.some(c => c.getTargetNode().getName() === 'prop_mouse'), 'Falta la pista del mouse')

// Giros locales en grados sobre la pose de garra. La base del pulgar
// se acerca al lateral y sube del pad. El meñique acompaña al anular
// con una flexión decreciente, sin plegar la punta bajo la palma.
const ajustes = [
  ['Thumb1', 5, -4.4],
  ['Pinky1', 17, -31],
  ['Pinky2', 0, -58],
  ['Pinky3', 0, -28],
]
for (const [dedo, x, z] of ajustes) {
  const nombre = 'mixamorig:RightHand' + dedo
  const canal = canales.find(c => c.getTargetNode().getName() === nombre && c.getTargetPath() === 'rotation')
  const pista = canal.getSampler()
  const giros = pista.getOutput()
  assert(pista.getInterpolation() === 'STEP' && giros.getCount() === 2, 'Cambió la pista de ' + nombre)
  assert.deepEqual(giros.getElement(0, []), giros.getElement(1, []), 'Se esperaba un agarre fijo')
  const q = new Quaternion().fromArray(giros.getElement(0, [])).normalize()
  if (dedo === 'Pinky2') assert(Math.abs(q.z) > 0.65, 'El meñique ya está abierto')
  q.multiply(new Quaternion().setFromEuler(new Euler(MathUtils.degToRad(x), 0, MathUtils.degToRad(z))))
  for (let i = 0; i < giros.getCount(); i++) giros.setElement(i, q.toArray())
}

await writeFile(salida, await io.writeBinary(doc), { flag: 'wx' })
