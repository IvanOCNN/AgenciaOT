/** Intercambio de la malla con Blender. El atlas KTX2 queda en el documento original. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { deepStrictEqual } from 'node:assert'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const ruta = '5848957:public/models/objetos/mate-equipo.glb'
const doc = await io.readBinary(execFileSync('git', ['show', ruta]))
const nodo = doc.getRoot().listNodes()[0]
const malla = nodo.getMesh().listPrimitives()[0]
const atributos = ['POSITION', 'NORMAL', 'TEXCOORD_0']

function elementos(accesor) {
  return Array.from({ length: accesor.getCount() }, (_, i) => accesor.getElement(i, []))
}

const salida = process.argv[2]
if (!salida) {
  const datos = Object.fromEntries(atributos.map(nombre => [nombre, elementos(malla.getAttribute(nombre))]))
  console.log(JSON.stringify({
    ...datos, indices: [...malla.getIndices().getArray()],
    escala: nodo.getScale(), origen: nodo.getTranslation(),
  }))
} else {
  const datos = JSON.parse(readFileSync(0, 'utf8'))
  for (const nombre of atributos) {
    const accesor = malla.getAttribute(nombre)
    const valores = datos[nombre]
    const Tipo = accesor.getArray().constructor
    accesor.setArray(new Tipo(valores.length * accesor.getElementSize()))
    valores.forEach((v, i) => accesor.setElement(i, v))
  }
  malla.getIndices().setArray(Uint16Array.from(datos.indices))
  await io.write(salida, doc)

  const publicado = await io.read(salida)
  const primitiva = publicado.getRoot().listMeshes()[0].listPrimitives()[0]
  for (const nombre of atributos) {
    deepStrictEqual(primitiva.getAttribute(nombre).getArray(), malla.getAttribute(nombre).getArray())
  }
  // Meshopt puede rotar el primer índice de cada triángulo al codificarlo.
  const esperados = datos.indices
  const reales = primitiva.getIndices().getArray()
  deepStrictEqual(reales.length, esperados.length)
  for (let i = 0; i < reales.length; i += 3) {
    const triangulo = esperados.slice(i, i + 3)
    const inicio = triangulo.indexOf(reales[i])
    deepStrictEqual([...reales.slice(i, i + 3)], [0, 1, 2].map(k => triangulo[(inicio + k) % 3]))
  }
  deepStrictEqual(publicado.getRoot().listTextures()[0].getImage(), doc.getRoot().listTextures()[0].getImage())
}
