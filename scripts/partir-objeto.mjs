/**
 * Se queda con una parte de un .glb y tira el resto.
 *
 * Un modelo de Sketchfab suele venir armado como escena, no como objeto: el
 * juego de comedor son una mesa y ocho sillas en el mismo archivo, y el setup
 * gamer trae la notebook, el teclado, el mouse y la torre juntos. Cuando cada
 * pieza tiene que ir a un lugar distinto —o, como el comedor, a **alturas**
 * distintas— hay que poder separarlas antes de acomodarlas.
 *
 *   node scripts/partir-objeto.mjs <entrada.glb> <salida.glb> <patrón> [sobra]
 *
 * `patrón` es una expresión regular contra el **nombre del nodo**: se queda con
 * los que coinciden, con todo lo que cuelga de ellos y con sus padres. `sobra`
 * es la de lo que se tira aunque haya coincidido, y vale la pena: en el juego
 * de comedor cada silla trae cuatro regatones de un centímetro con 212
 * triángulos y su propia llamada de dibujo cada uno. Ocho sillas son 32
 * llamadas por unas piezas que a cuatro metros no existen.
 *
 * **Los padres se quedan aunque no coincidan, y es lo único que importa acá.**
 * En estos archivos la transformación no está en la malla sino repartida en la
 * cadena —el exportador de FBX deja un nodo con la escala 0,01 y otro con el
 * giro de Z-up a Y-up— así que cortar por arriba movería la pieza a cualquier
 * lado. Conservando la cadena, lo que sale queda **exactamente donde estaba**,
 * y dos partes del mismo archivo se pueden volver a juntar en la escena
 * apuntándolas al mismo ancla.
 *
 * Es el paso de antes: lo que sale de acá todavía hay que pasarlo por
 * `preparar-objeto.mjs` o `adelgazar-objeto.mjs`.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { statSync } from 'node:fs'

const [, , entrada, salida, patronArg, sobraArg] = process.argv
if (!entrada || !salida || !patronArg) {
  console.error('uso: node scripts/partir-objeto.mjs <entrada.glb> <salida.glb> <patrón> [sobra]')
  process.exit(1)
}

const patron = new RegExp(patronArg, 'i')
const sobra = sobraArg ? new RegExp(sobraArg, 'i') : null

await MeshoptEncoder.ready
await MeshoptDecoder.ready

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const doc = await io.read(entrada)
const escena = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]

/** Los que coinciden, los que cuelgan de ellos y los que están arriba. */
const quedan = new Set()
const marcar = (nodo, heredado) => {
  const nombre = nodo.getName() ?? ''
  if (sobra?.test(nombre)) return false
  const propio = heredado || patron.test(nombre)
  let sirve = propio
  for (const hijo of nodo.listChildren()) sirve = marcar(hijo, propio) || sirve
  if (sirve) quedan.add(nodo)
  return sirve
}
for (const raiz of escena.listChildren()) marcar(raiz, false)

if (!quedan.size) {
  console.error(`ningún nodo coincide con /${patronArg}/`)
  process.exit(1)
}

/**
 * Se poda de arriba hacia abajo y sin recorrer lo que ya se tiró: `dispose()`
 * desengancha el nodo del grafo, así que bajar a sus hijos después es recorrer
 * un árbol que ya no existe.
 */
const podar = (nodo) => {
  if (!quedan.has(nodo)) return nodo.dispose()
  for (const hijo of [...nodo.listChildren()]) podar(hijo)
}
for (const raiz of [...escena.listChildren()]) podar(raiz)

// Mallas, materiales, texturas y accesores que quedaron sin dueño.
await doc.transform(prune())

await io.write(salida, doc)

const pesa = (f) => (statSync(f).size / 1024 / 1024).toFixed(2)
console.log(`${entrada}  ${pesa(entrada)} MB`)
console.log(`${salida}  ${pesa(salida)} MB  (${quedan.size} nodos con /${patronArg}/)`)
