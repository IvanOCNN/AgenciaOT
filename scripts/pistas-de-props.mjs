/**
 * Suma a un clip de pose las pistas de las cosas que se usan en él: el mate, el
 * termo, la taza. Las escribe `scripts/secuencias-mpfb.py`.
 *
 *   node scripts/pistas-de-props.mjs <clip.glb> <pistas.json>
 *
 * Cada cosa queda como un nodo `prop_<nombre>` en la raíz de la escena, con su
 * lugar, su giro y —si cambia— su escala cuadro por cuadro, en los ejes del
 * modelo (metros, y arriba). El sitio cuelga el objeto de un nodo con ese
 * nombre al lado del esqueleto y el mismo clip lo mueve: ver
 * specs/personajes.md. Después comprime con meshopt, como los demás clips.
 *
 * Si el json trae `bucle` o `arranca` (segundos), van en los extras de la
 * animación: el sitio repite desde `bucle` hasta el final, y empieza en `arranca`.
 */
import { readFileSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [clip, json] = process.argv.slice(2)
if (!clip || !json) {
  console.error('uso: node scripts/pistas-de-props.mjs <clip.glb> <pistas.json>')
  process.exit(1)
}

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const antes = statSync(clip).size
const doc = await io.read(clip)
const raiz = doc.getRoot()
const [animacion] = raiz.listAnimations()
const [escena] = raiz.listScenes()
const bufer = raiz.listBuffers()[0]
const { fps, props, bucle, arranca } = JSON.parse(readFileSync(json, 'utf8'))
const extras = { ...animacion.getExtras() }
if (bucle != null) extras.bucle = bucle
if (arranca != null) extras.arranca = arranca
animacion.setExtras(extras)

const cuadros = Object.values(props)[0]?.pos.length ?? 0
const tiempos = doc
  .createAccessor('prop_tiempos')
  .setType('SCALAR')
  .setArray(Float32Array.from({ length: cuadros }, (_, i) => i / fps))
  .setBuffer(bufer)

for (const [nombre, p] of Object.entries(props)) {
  const nodo = doc.createNode(`prop_${nombre}`).setTranslation(p.pos[0]).setRotation(p.rot[0])
  escena.addChild(nodo)
  const pistas = [
    ['translation', p.pos, 'VEC3'],
    ['rotation', p.rot, 'VEC4'],
    ['scale', p.esc, 'VEC3'],
  ]
  for (const [camino, datos, tipo] of pistas) {
    if (!datos) continue
    const salida = doc.createAccessor().setType(tipo).setArray(new Float32Array(datos.flat())).setBuffer(bufer)
    const muestra = doc.createAnimationSampler().setInput(tiempos).setOutput(salida).setInterpolation('LINEAR')
    const canal = doc.createAnimationChannel().setTargetNode(nodo).setTargetPath(camino).setSampler(muestra)
    animacion.addSampler(muestra).addChannel(canal)
  }
}

// Sin `prune`: los nodos de las cosas no tienen malla y se irían con él.
await doc.transform(dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(clip, doc)
console.log(
  `[clip] ${clip}: ${Object.keys(props).length} cosas, ${cuadros} cuadros; ` +
    `${(antes / 1024).toFixed(0)} KB -> ${(statSync(clip).size / 1024).toFixed(0)} KB`,
)
