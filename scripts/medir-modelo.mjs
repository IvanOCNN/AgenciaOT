/**
 * Medir un .glb sin abrir el navegador.
 *
 * Imprime la caja de cada malla en coordenadas del mundo. Sirve para saber
 * dónde están de verdad las paredes, el piso y el techo antes de decidir dónde
 * poner una cámara.
 *
 * Existe porque medir a ojo no funciona: las herramientas de los agentes no ven
 * el WebGL, y la caja del modelo entero no dice dónde está cada cosa.
 *
 *   node scripts/medir-modelo.mjs [archivo.glb] [filtro]
 *
 * Sin archivo, mide el estudio publicado.
 */
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/functions'
// El decodificador viene con three, para no sumar una dependencia solo por esto.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const publicado = JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8')).archivo
const [, , archivo = `public${publicado}`, filtro] = process.argv

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

const doc = await io.read(archivo)
const escena = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]

const filas = []
escena.traverse((nodo) => {
  const malla = nodo.getMesh()
  if (!malla) return
  const nombre = nodo.getName() || malla.getName() || '(sin nombre)'
  if (filtro && !nombre.toLowerCase().includes(filtro.toLowerCase())) return
  const { min, max } = getBounds(nodo)
  filas.push({ nombre, min, max })
})

filas.sort((a, b) => a.nombre.localeCompare(b.nombre))

const n = (v) => v.toFixed(2).padStart(7)
console.log(`${filas.length} mallas en ${archivo}\n`)
console.log('nombre'.padEnd(28) + '      X min    X max |      Y min    Y max |      Z min    Z max')
console.log('-'.repeat(96))
for (const f of filas) {
  console.log(
    f.nombre.padEnd(28) +
      `${n(f.min[0])} ${n(f.max[0])} |${n(f.min[1])} ${n(f.max[1])} |${n(f.min[2])} ${n(f.max[2])}`,
  )
}
