/**
 * Hornear el plano del estudio: las líneas de la carga.
 *
 * El revelado de entrada dibuja el espacio en líneas antes de que exista el
 * render real. Sacarlas con `EdgesGeometry` en el navegador costaba medio
 * segundo de hilo principal justo cuando arranca la animación —medido con
 * `scripts/medir-contorno.mjs`—, así que se calcula una vez acá. De paso el
 * archivo es mucho más liviano que el estudio y llega antes.
 *
 *   node scripts/hornear-contorno.mjs [umbral]
 *
 * La entrada es `cuarto-obra.glb`, que `hornear-cuarto.py` exporta con la obra
 * sola, sin muebles. El umbral es el ángulo en grados desde el cual dos caras
 * cuentan como arista: 60 deja la arquitectura. `--cuarto` se acepta y no hace
 * nada: era el modo del estudio cuando también estaba la cabaña.
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, quantize, weld } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { BufferAttribute, BufferGeometry, EdgesGeometry, Matrix4, Vector3 } from 'three'

const umbralArg = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '60'
const UMBRAL = Number(umbralArg)

/**
 * Hasta dónde llegan las líneas. Un centímetro de más: la cara de adentro de la
 * pared cae justo en el borde. Del lado de los ventanales —el fondo y la
 * derecha— entra el espesor de la pared: ahí están los marcos.
 */
const INTERIOR = { x: [-8.01, 8.21], y: [-0.01, 3.91], z: [-5.21, 5.01] }

/**
 * Lo que `OBRA` trae y el plano no dibuja: es mobiliario, y en la carga se ve
 * sólo el espacio. Las tapas de las mesas flotaban sin sus patas.
 */
const FUERA_DEL_PLANO = ['h_mesa_tapa']

/**
 * El umbral de lo redondo. Un caño no tiene quiebres de 60°: sin esto el
 * conducto tapaba las vigas y no se dibujaba, un hueco con forma de tubo.
 */
const UMBRAL_DE = { h_conducto_tubo: 10 }

const ENTRADA = 'blender/salida/cuarto/cuarto-obra.glb'
const SALIDA = 'public/models/escena/cuarto-contorno.glb'

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

const doc = await io.read(ENTRADA)

// Con posiciones cuantizadas, `getArray()` da enteros: la escala vive en el
// nodo. Sin esto el contorno termina en coordenadas de cientos de miles.
await doc.transform(dequantize())

/** Los nombres como los deja el cargador de three: sin punto. */
const sinPunto = (nombre) => nombre.split('.').join('')

/**
 * Recorta un segmento a la caja del interior, en el lugar. Devuelve `false`
 * cuando no queda nada.
 */
function recortar(a, b) {
  let desde = 0
  let hasta = 1

  for (const [eje, [min, max]] of [[0, INTERIOR.x], [1, INTERIOR.y], [2, INTERIOR.z]]) {
    const p = a.getComponent(eje)
    const d = b.getComponent(eje) - p
    if (Math.abs(d) < 1e-9) {
      if (p < min || p > max) return false
      continue
    }
    const t0 = (min - p) / d
    const t1 = (max - p) / d
    desde = Math.max(desde, Math.min(t0, t1))
    hasta = Math.min(hasta, Math.max(t0, t1))
    if (desde >= hasta) return false
  }

  const dx = b.x - a.x
  const dy = b.y - a.y
  const dz = b.z - a.z
  b.set(a.x + dx * hasta, a.y + dy * hasta, a.z + dz * hasta)
  a.set(a.x + dx * desde, a.y + dy * desde, a.z + dz * desde)
  return true
}

const escena = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]

const t0 = performance.now()
const puntos = []
let saltadas = 0
/** Cuántos segmentos aportó cada malla. Sin esto, una que deja de dibujar no
    se nota: baja el total y no se sabe cuál fue. Ya pasó. */
const porMalla = []
/**
 * Los triángulos de la obra, en el mundo. Van en el mismo archivo que las
 * líneas: son lo que las tapa por detrás y donde viven los cuadraditos
 * mientras `cuarto.glb` baja. Los vidrios aparte, que van negros y sin trama.
 */
const caras = { obra: [], vidrios: [] }

function juntarCaras(prim, mundo, destino) {
  const pos = prim.getAttribute('POSITION')
  const idx = prim.getIndices()
  const total = idx ? idx.getCount() : pos.getCount()
  const v = new Vector3()
  for (let i = 0; i < total; i++) {
    v.fromArray(pos.getElement(idx ? idx.getScalar(i) : i, [0, 0, 0])).applyMatrix4(mundo)
    destino.push(v.x, v.y, v.z)
  }
}

escena.traverse((nodo) => {
  const malla = nodo.getMesh()
  if (!malla) return

  const nombre = sinPunto(nodo.getName() || malla.getName() || '')
  if (FUERA_DEL_PLANO.some((p) => nombre.startsWith(p))) {
    saltadas++
    return
  }

  // El contorno se guarda ya en coordenadas del mundo: una sola malla suelta.
  const mundo = new Matrix4().fromArray(nodo.getWorldMatrix())
  const antesDeEsta = puntos.length

  for (const prim of malla.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')
    if (!pos) continue

    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos.getArray(), pos.getElementSize()))
    const idx = prim.getIndices()
    if (idx) g.setIndex(new BufferAttribute(idx.getArray(), 1))

    const aristas = new EdgesGeometry(g, UMBRAL_DE[nombre] ?? UMBRAL)
    const a = aristas.getAttribute('position')
    const p1 = new Vector3()
    const p2 = new Vector3()
    for (let i = 0; i + 1 < a.count; i += 2) {
      p1.fromBufferAttribute(a, i).applyMatrix4(mundo)
      p2.fromBufferAttribute(a, i + 1).applyMatrix4(mundo)
      if (!recortar(p1, p2)) continue
      puntos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z)
    }
    // Sin grilla en piso, techo y paredes: se leía como una cuadrícula puesta
    // porque sí. El plano lleva sólo las aristas que el espacio tiene.
    juntarCaras(prim, mundo, nombre.includes('_vidrio_') ? caras.vidrios : caras.obra)

    aristas.dispose()
    g.dispose()
  }

  porMalla.push([nombre, (puntos.length - antesDeEsta) / 6])
})

const ms = performance.now() - t0
const segmentos = puntos.length / 6

// --- a .glb, como primitiva de líneas ---
const salida = new Document()
const buffer = salida.createBuffer()

const posiciones = salida
  .createAccessor('contorno')
  .setType('VEC3')
  .setArray(new Float32Array(puntos))
  .setBuffer(buffer)

const prim = salida
  .createPrimitive()
  .setMode(1) // LINES
  .setAttribute('POSITION', posiciones)

const mesh = salida.createMesh('contorno').addPrimitive(prim)
const escenaSalida = salida.createScene().addChild(salida.createNode('contorno').setMesh(mesh))

for (const [nombre, lista] of Object.entries(caras)) {
  if (!lista.length) continue
  const acc = salida.createAccessor(nombre).setType('VEC3').setArray(new Float32Array(lista)).setBuffer(buffer)
  const malla = salida.createMesh(nombre).addPrimitive(salida.createPrimitive().setAttribute('POSITION', acc))
  escenaSalida.addChild(salida.createNode(nombre).setMesh(malla))
}

// Los extremos de los segmentos se repiten muchísimo: soldar e indexar saca la
// mayor parte del peso. Posiciones a 14 bits: sobra para algo que se ve dos
// segundos.
await salida.transform(weld(), quantize({ quantizePosition: 14 }))

await io.write(SALIDA, salida)

const { size } = await import('node:fs').then((fs) => fs.promises.stat(SALIDA))
console.log(`umbral ${UMBRAL}°`)
console.log(`  segmentos   ${segmentos.toLocaleString('es-AR')}`)
console.log(`  mallas omitidas  ${saltadas}`)
for (const [n, s] of porMalla.sort((a, b) => b[1] - a[1]))
  console.log(`    ${n.padEnd(22)} ${String(s).padStart(6)}`)
console.log(`  calculado en   ${ms.toFixed(0)} ms`)
console.log(`  ${SALIDA}   ${(size / 1024).toFixed(0)} KB`)
