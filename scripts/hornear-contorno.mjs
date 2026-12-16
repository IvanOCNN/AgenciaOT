/**
 * Hornear el contorno de la cabaña.
 *
 * El revelado de entrada dibuja el espacio en líneas antes de que exista el
 * render real. Esas líneas salen de `EdgesGeometry`, y sacarlas en el navegador
 * cuesta entre 510 y 700 ms de hilo principal —medido con
 * `scripts/medir-contorno.mjs`, y no baja con el umbral porque el costo es
 * recorrer los 63.914 triángulos, no cuántas aristas sobreviven—. Medio segundo
 * de freeze justo cuando tiene que arrancar la animación es exactamente lo que
 * el efecto no puede pagar.
 *
 * Así que se calcula una vez acá y se guarda. De paso el archivo queda mucho
 * más liviano que la cabaña, así que llega antes: el wireframe se puede mostrar
 * mientras el .glb pesado todavía está bajando.
 *
 *   node scripts/hornear-contorno.mjs [umbral]
 *
 * El umbral es el ángulo en grados a partir del cual dos caras cuentan como
 * arista. Bajo, dibuja la malla; alto, sólo la arquitectura. Medido:
 *
 *     25°  53.742 segmentos   257 KB gzip
 *     40°  41.282 segmentos   222 KB gzip
 *     60°  21.192 segmentos   122 KB gzip   <- el que usamos
 *     75°  19.602 segmentos   113 KB gzip
 *
 * A 60° se cae a la mitad de las líneas y casi no se pierde arquitectura; de
 * ahí para arriba ya casi no baja el peso. 
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, quantize, weld } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { BufferAttribute, BufferGeometry, EdgesGeometry, Matrix4, Vector3 } from 'three'

/**
 * `--cuarto`: el plano del estudio de `?cuarto`. La entrada es
 * `cuarto-obra.glb`, que `hornear-cuarto.py` ya exporta con la obra sola —sin
 * muebles—, así que ahí entra todo y no hace falta la lista de nombres.
 */
const ESTUDIO = process.argv.includes('--cuarto')
const umbralArg = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '60'
const UMBRAL = Number(umbralArg)

/**
 * Cada cuánto se raya una superficie grande, en metros.
 *
 * **Las paredes de la cabaña no tienen aristas, y por eso hacía falta esto.**
 * `EdgesGeometry` dibuja los quiebres de la geometría, y la cáscara interior
 * son **179 triángulos para todo**: cuatro planos enormes. El resultado era un
 * wireframe de muebles flotando en el vacío — la escalera, el sillón y la mesa
 * dibujados, y las paredes, el piso y el techo completamente negros. Fabricio
 * lo marcó así: "faltan vigas con líneas en las paredes".
 *
 * El detalle de los tablones existe sólo en la textura, así que no hay de dónde
 * sacarlo: hay que trazarlo. Estas son las líneas de un plano de arquitecto, no
 * aristas del modelo.
 *
 * Era 28 cm, el paso del tablón, para acompañar el veteado de la cabaña ya
 * pintada — pero hoy el plano se va entero con el color y nunca convive con
 * ella. A 28, con las dos direcciones rayadas, quedaba una malla sólida.
 */
const PASO = 0.5

/**
 * Desde qué tamaño una cara cuenta como superficie y no como detalle.
 *
 * Es lo que separa "la pared" de "el respaldo de una silla" sin tener que
 * escribir una lista de nombres que después se desactualiza. Medio metro
 * cuadrado deja adentro las paredes, el piso, el techo y los paños del tejado,
 * y afuera absolutamente todos los muebles: el triángulo más grande de un
 * mueble de esta cabaña no llega a la décima parte.
 */
const CARA_MINIMA = 0.2

/**
 * Hasta dónde llegan los tablones dibujados: el interior y nada más.
 *
 * **Sin esto el plano se sale de la cabaña.** Las caras grandes no son sólo las
 * de adentro: `sm_porch` es el piso de la planta baja **y** el deck, y se
 * estira hasta x 7,29; `sm_roof` y `sm_walls` son la cáscara de afuera. Rayadas
 * enteras, el wireframe se llenaba de líneas que salían disparadas más allá de
 * las paredes y convertían el plano del cuarto en un campo de rayas.
 *
 * Recortar el segmento es más simple y más robusto que decidir por nombre qué
 * malla es de adentro: una cara que cruza la pared entra hasta donde se ve y no
 * más.
 *
 * **Es el volumen construido, no la caja de los muebles.** Con la de los
 * muebles, `sm_walls` tenía 118 caras grandes y aportaba cero segmentos: una
 * pared entera del A-frame sin una línea. Sigue dejando afuera el deck.
 */
const INTERIOR = ESTUDIO
  ? // Un centímetro de más: la cara de adentro de la pared cae justo en el borde.
    // Del lado de los ventanales —el fondo y la derecha— entra el espesor de la
    // pared: ahí están los marcos.
    { x: [-8.01, 8.21], y: [-0.01, 3.91], z: [-5.21, 5.01] }
  : { x: [-4.4, 4.4], y: [0.1, 8.9], z: [-6.9, 5.9] }

/*
  **Va al final del pipeline, y el orden no da lo mismo.** Este archivo se
  calcula sobre el `.glb` que se publica: primero `hornear-luz.py`, después
  `preparar-cabana.mjs`, después `comprimir-cabana.mjs`, y recién acá. Corriéndolo
  antes de comprimir las aristas salen de posiciones sin cuantizar y no son las
  mismas: medido, 12.764 segmentos contra 13.100.

  Y hay que volver a correrlo **cada vez que cambia `OCULTAR`**. El contorno
  saltea lo que la escena no dibuja, así que un archivo viejo sigue dibujando en
  líneas muebles que ya no están. Pasó: el que estuvo publicado tenía 31.255
  segmentos, de cuando el altillo todavía mostraba los palets.
*/
/**
 * Lo que `OBRA` trae y el plano del estudio no dibuja: es mobiliario, y en la
 * carga se ve sólo el espacio. Las tapas de las mesas flotaban sin sus patas.
 */
const FUERA_DEL_PLANO = ['h_mesa_tapa']

/**
 * El umbral de lo redondo. Un caño no tiene quiebres de 60°: sin esto el
 * conducto tapaba las vigas y no se dibujaba, un hueco con forma de tubo.
 */
const UMBRAL_DE = { h_conducto_tubo: 10 }

const ENTRADA = ESTUDIO ? 'blender/salida/cuarto/cuarto-obra.glb' : 'public/models/escena/cabana.glb'
const SALIDA = ESTUDIO ? 'public/models/escena/cuarto-contorno.glb' : 'public/models/escena/cabana-contorno.glb'

// La lista sale de `src/scene/muebles.ts`, el mismo módulo que usa la escena.
// Node 24 hace type-stripping nativo, así que se importa el .ts directamente y
// no hay dos copias que se puedan desincronizar.
import { FUERA_DEL_CONTORNO } from '../src/scene/muebles.ts'

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

const doc = await io.read(ENTRADA)

// La cabaña viaja con KHR_mesh_quantization: sus posiciones son enteros y la
// escala que los devuelve a metros vive en el nodo. Leer `getArray()` sin
// deshacer eso da coordenadas de cientos de miles, y el contorno termina en
// otra galaxia. Medido: sin esta línea la caja da X -238.187..199.100.
await doc.transform(dequantize())

/**
 * Los nombres a saltear, resueltos como los resuelve la escena.
 *
 * **Antes esto se comparaba con `startsWith` y se llevaba puesto medio living.**
 * La lista trae nombres exactos y elegidos con cuidado —`muebles.ts` avisa con
 * todas las letras que `sm_pallet` se oculta pero "los demás `sm_pallet0NN`
 * **sí van**, son la estructura del sillón"— y el prefijo tiraba ese cuidado a
 * la basura: `sm_pallet` alcanzaba a los once palets del sillón y de la mesa
 * ratona, `sm_table` a `sm_table_top`, `sm_door` a `sm_door_2`, `sm_pillow` a
 * los tres almohadones. Diecinueve muebles que **sí se ven** quedaban sin una
 * sola línea, y el sillón entero era un hueco en el plano.
 *
 * El puente con Blender es el punto: el importador de glTF de three lo saca,
 * así que `sm_pallet.012` allá es `sm_pallet012` en la lista. Se normalizan los
 * dos lados y se compara entero.
 */
const sinPunto = (nombre) => nombre.split('.').join('')
const fueraDelContorno = new Set(FUERA_DEL_CONTORNO.map(sinPunto))

/**
 * Lo único que entra al plano: **la cabaña, no lo que hay adentro**.
 *
 * Se pasó de una lista de exclusiones a una de inclusiones, y el pedido fue
 * literal: "las líneas no las pongas en los objetos, sólo en la geometría de la
 * cabaña". Dibujando todo, el wireframe terminaba siendo un catálogo de muebles
 * —la estufa sola aportaba 2.455 segmentos, más que el techo y las vigas
 * juntos— con la arquitectura perdida en el medio. Un plano muestra el
 * edificio; las sillas van adentro del edificio, no en el plano.
 *
 * Los nombres son los de three, sin punto. `sm_stairs002` es la escalera
 * interior —las otras dos son del jardín y ya estaban ocultas—, y `sm_railings`
 * incluye la baranda del altillo y la de la escalera: las dos son obra, no
 * mobiliario.
 */
const ESTRUCTURA = new Set([
  'sm_cabin_walls',
  'sm_walls_inner',
  'sm_walls',
  'sm_roof',
  'sm_support_frames',
  'sm_chimney',
  'sm_stairs002',
  'sm_railings',
  'sm_porch',
  'sm_door_2',
])

/**
 * Aportan sus aristas pero no se rayan: la cáscara de afuera.
 *
 * El A-frame tiene dos pieles y rayando las dos quedan dos grillas encimadas y
 * corridas. Desde adentro esa pared no se ve nunca.
 */
const SIN_RAYAR = new Set(['sm_walls'])

/**
 * Recorta un segmento a la caja del interior, en el lugar.
 *
 * El recorte por rebanadas de toda la vida: para cada eje se mira en qué tramo
 * del segmento se está adentro, y se van achicando los extremos. Devuelve
 * `false` cuando no queda nada, que es el caso de todo lo que pasa por afuera.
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

/**
 * El segmento donde el plano `eje = k · PASO` cruza un triángulo.
 *
 * Es el corte de toda la vida: se mira de qué lado del plano cae cada vértice y
 * se interpolan las dos aristas que lo cruzan. Cuando no cruza exactamente dos
 * —el plano pasa por un vértice, o roza— se saltea: una línea de menos en una
 * pared no se nota, y el caso raro no vale el código.
 */
function cortar(tri, eje, puntos) {
  const valores = tri.map((v) => v.getComponent(eje))
  const min = Math.min(...valores)
  const max = Math.max(...valores)

  for (let k = Math.ceil(min / PASO); k * PASO <= max; k++) {
    const plano = k * PASO
    const cruces = []

    for (let i = 0; i < 3; i++) {
      const p = tri[i]
      const q = tri[(i + 1) % 3]
      const dp = p.getComponent(eje) - plano
      const dq = q.getComponent(eje) - plano
      if (dp > 0 === dq > 0) continue
      cruces.push(new Vector3().lerpVectors(p, q, dp / (dp - dq)))
    }

    if (cruces.length !== 2) continue
    if (!recortar(cruces[0], cruces[1])) continue
    puntos.push(cruces[0].x, cruces[0].y, cruces[0].z, cruces[1].x, cruces[1].y, cruces[1].z)
  }
}

/**
 * Le dibuja los tablones a las superficies grandes.
 *
 * **En qué dirección va cada una sale de su propia normal**, no de una lista:
 * una cara horizontal —piso, techo del altillo— se raya en los dos ejes del
 * suelo y queda un damero; una vertical, por alturas y por el eje horizontal
 * que no es el suyo.
 *
 * **En dos direcciones y no en una.** Con una sola, una pared salía como un
 * rayado horizontal: no se leía dónde terminaba ni a qué distancia estaba. El
 * segundo eje es el horizontal menos alineado con la normal; el otro daría
 * planos de corte casi paralelos a la cara.
 */
function rayarSuperficies(prim, mundo, puntos) {
  const pos = prim.getAttribute('POSITION')
  if (!pos) return
  const idx = prim.getIndices()
  const total = idx ? idx.getCount() : pos.getCount()

  const tri = [new Vector3(), new Vector3(), new Vector3()]
  const ab = new Vector3()
  const ac = new Vector3()
  const normal = new Vector3()

  for (let i = 0; i + 2 < total; i += 3) {
    for (let v = 0; v < 3; v++) {
      const j = idx ? idx.getScalar(i + v) : i + v
      tri[v].fromArray(pos.getElement(j, [0, 0, 0])).applyMatrix4(mundo)
    }

    ab.subVectors(tri[1], tri[0])
    ac.subVectors(tri[2], tri[0])
    normal.crossVectors(ab, ac)
    // El módulo del producto cruz es el doble del área, así que no hace falta
    // la raíz de nadie para saber si esta cara es pared o es detalle.
    if (normal.length() / 2 < CARA_MINIMA) continue

    normal.normalize()
    const ejes =
      Math.abs(normal.y) > 0.8
        ? [0, 2]
        : Math.abs(normal.x) > Math.abs(normal.z)
          ? [1, 2]
          : [1, 0]
    for (const eje of ejes) cortar(tri, eje, puntos)
  }
}

const escena = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]

const t0 = performance.now()
const puntos = []
let saltadas = 0
/** Cuántos segmentos aportó cada malla. Sin esto, una que deja de dibujar no
    se nota: baja el total y no se sabe cuál fue. Ya pasó. */
const porMalla = []
/**
 * Los triángulos de la obra del estudio, en el mundo. Van en el mismo archivo
 * que las líneas: son lo que las tapa por detrás y donde viven los cuadraditos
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
  const fuera = ESTUDIO
    ? FUERA_DEL_PLANO.some((p) => nombre.startsWith(p))
    : !ESTRUCTURA.has(nombre) || fueraDelContorno.has(nombre)
  if (fuera) {
    saltadas++
    return
  }

  // El contorno se guarda ya aplanado a coordenadas del mundo: es una sola
  // malla suelta, no cuelga del árbol de la cabaña.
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
    // De a dos, porque cada arista es un segmento y hay que recortarlo entero.
    // Sin el recorte, `sm_walls` y `sm_porch` —la cáscara de afuera y el deck—
    // dibujan medio jardín alrededor del cuarto: son estructura, pero la cámara
    // nunca sale, así que de ellas sólo interesa lo que asoma adentro.
    const p1 = new Vector3()
    const p2 = new Vector3()
    for (let i = 0; i + 1 < a.count; i += 2) {
      p1.fromBufferAttribute(a, i).applyMatrix4(mundo)
      p2.fromBufferAttribute(a, i + 1).applyMatrix4(mundo)
      if (!recortar(p1, p2)) continue
      puntos.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z)
    }
    // Y las líneas que el modelo no trae: los tablones de las superficies
    // grandes, que es casi todo lo que se ve de una cabaña de madera. La
    // cáscara de afuera queda afuera de esto: ver SIN_RAYAR.
    //
    // **El estudio no se raya.** Tuvo la grilla de 50 cm en piso, techo y
    // paredes, y se leía como una cuadrícula puesta porque sí: el plano es el
    // seguimiento del espacio, así que lleva sólo las aristas que el espacio
    // tiene.
    if (!ESTUDIO && !SIN_RAYAR.has(nombre)) rayarSuperficies(prim, mundo, puntos)
    if (ESTUDIO) juntarCaras(prim, mundo, nombre.includes('_vidrio_') ? caras.vidrios : caras.obra)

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

// Los extremos de los segmentos se repiten muchísimo —cada esquina de la
// arquitectura es el fin de varias líneas—, así que soldar y indexar saca la
// mayor parte del peso. Después, posiciones a 14 bits: sobra para un contorno
// que se ve dos segundos, y el error queda muy por debajo de un pixel.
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
