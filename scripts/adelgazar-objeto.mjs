/**
 * Le baja los triángulos a un objeto que ya está publicado.
 *
 * `preparar-objeto.mjs` es el primer paso y se ocupa de las **texturas**: un
 * modelo de Rodin o de Sketchfab llega con imágenes de 4096 px que a la
 * distancia a la que se ve un mueble no se distinguen de 512. Eso resuelve el
 * peso del archivo, y durante un tiempo alcanzó porque los objetos eran de
 * catálogo y traían pocas caras.
 *
 * **Los modelos escaneados son otra cosa.** La cafetera vino con 80 mil
 * triángulos y se ve de un metro a cuatro metros; la silla gamer, con 54 mil. El
 * archivo pesa poco —la geometría comprime bien— pero los triángulos se pagan
 * en **cada cuadro**, y ahí el navegador no sabe que el objeto es chico.
 *
 *   node scripts/adelgazar-objeto.mjs <entrada.glb> <salida.glb> <triángulos> [lado]
 *
 * `triángulos` es el objetivo, no una promesa: `simplify` para cuando llega al
 * error máximo que se le permite, y en una malla con muchas piezas sueltas ese
 * techo se toca antes que el objetivo. El resultado real se imprime al final.
 *
 * **El orden importa y cada paso está por algo:**
 *
 *   aplanarPiel los modelos de Sketchfab vienen atados a un esqueleto aunque no
 *               tengan una sola animación. Ver la función, más abajo.
 *   dequantize  las posiciones enteras se vuelven float. Sin esto `simplify`
 *               mide el error en unidades de cuantización y colapsa la malla.
 *   dedup       el exportador repite la misma imagen en varios slots.
 *   weld        `simplify` no puede plegar un borde si los dos vértices que lo
 *               forman están duplicados por tener normales distintas, y un
 *               .glb de Sketchfab viene partido en cada costura. Sin soldar,
 *               la reducción se planta a mitad de camino.
 *   simplificar el que hace el trabajo, pieza por pieza. Ver la función.
 *   textureCompress  a WebP y al lado que se le pida.
 *   prune       lo que quedó sin referencias.
 *   quantize    posiciones a enteros de 14 bits: un décimo de milímetro en un
 *               mueble de un metro.
 *   meshopt     comprime el resultado.
 *
 * **No junta primitivas.** `join` fusionaría mallas que comparten material, y
 * en estos modelos casi ninguna lo hace: cada pieza trae el suyo. Intentarlo no
 * baja llamadas y sí puede romper la jerarquía que el objeto usa para sus
 * propias transformaciones.
 */
import { NodeIO, Primitive } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import {
  createTransform,
  dedup,
  dequantize,
  meshopt,
  prune,
  quantize,
  simplifyPrimitive,
  textureCompress,
  weld,
} from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { statSync } from 'node:fs'

const [, , entrada, salida, objetivoArg, ladoArg = '512', errorArg = '0.01'] = process.argv
if (!entrada || !salida || !objetivoArg) {
  console.error(
    'uso: node scripts/adelgazar-objeto.mjs <entrada.glb> <salida.glb> <triángulos> [lado] [error]',
  )
  process.exit(1)
}

const objetivo = Number(objetivoArg)
const lado = Number(ladoArg)
const error = Number(errorArg)

await MeshoptEncoder.ready
await MeshoptDecoder.ready
await MeshoptSimplifier.ready

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

/* ---------- matrices de 4x4, en columnas como las guarda glTF ---------- */

const IDENTIDAD = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** a·b. El elemento de la fila f y la columna c vive en el índice c*4+f. */
function por(a, b) {
  const o = new Array(16).fill(0)
  for (let c = 0; c < 4; c++)
    for (let f = 0; f < 4; f++)
      for (let k = 0; k < 4; k++) o[c * 4 + f] += a[k * 4 + f] * b[c * 4 + k]
  return o
}

/** La inversa, por adjunta. Devuelve la identidad si es singular. */
function inversa(m) {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m
  const s = [
    f * (k * q - l * p) - j * (g * q - h * p) + o * (g * l - h * k),
    -(b * (k * q - l * p) - j * (c * q - d * p) + o * (c * l - d * k)),
    b * (g * q - h * p) - f * (c * q - d * p) + o * (c * h - d * g),
    -(b * (g * l - h * k) - f * (c * l - d * k) + j * (c * h - d * g)),
    -(e * (k * q - l * p) - i * (g * q - h * p) + n * (g * l - h * k)),
    a * (k * q - l * p) - i * (c * q - d * p) + n * (c * l - d * k),
    -(a * (g * q - h * p) - e * (c * q - d * p) + n * (c * h - d * g)),
    a * (g * l - h * k) - e * (c * l - d * k) + i * (c * h - d * g),
    e * (j * q - l * o) - i * (f * q - h * o) + n * (f * l - h * j),
    -(a * (j * q - l * o) - i * (b * q - d * o) + n * (b * l - d * j)),
    a * (f * q - h * o) - e * (b * q - d * o) + n * (b * h - d * f),
    -(a * (f * l - h * j) - e * (b * l - d * j) + i * (b * h - d * f)),
    -(e * (j * p - k * o) - i * (f * p - g * o) + n * (f * k - g * j)),
    a * (j * p - k * o) - i * (b * p - c * o) + n * (b * k - c * j),
    -(a * (f * p - g * o) - e * (b * p - c * o) + n * (b * g - c * f)),
    a * (f * k - g * j) - e * (b * k - c * j) + i * (b * g - c * f),
  ]
  const det = a * s[0] + b * s[4] + c * s[8] + d * s[12]
  if (!det) return [...IDENTIDAD]
  return s.map((v) => v / det)
}

const punto = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
]
/** Una dirección no se traslada. Alcanza para normales sin escala despareja. */
const direccion = (m, [x, y, z]) => [
  m[0] * x + m[4] * y + m[8] * z,
  m[1] * x + m[5] * y + m[9] * z,
  m[2] * x + m[6] * y + m[10] * z,
]

/**
 * **Le saca el esqueleto a un objeto que no se mueve.**
 *
 * Sketchfab exporta todo envuelto en un armature, tenga o no animación: la
 * silla gamer llegó con 7 pieles y 12 huesos para un mueble que está quieto. Un
 * `SkinnedMesh` se paga en cada cuadro —three sube la paleta de huesos y el
 * vértice se deforma en el shader— y encima arrastra dos atributos por vértice,
 * `JOINTS_0` y `WEIGHTS_0`, que son 8 bytes de geometría que nadie mira.
 *
 * Acá se aplica la pose de reposo de una vez y se tira el andamio. La fórmula
 * es la del spec de glTF:
 *
 *   piel[j] = inversa(mundo del nodo de la malla) · mundo del hueso j · IBM[j]
 *
 * y la posición final es la suma de las posiciones por su peso. No es una
 * aproximación: con el esqueleto en reposo da exactamente lo que dibujaba
 * antes, y se puede verificar mirando el objeto renderizado.
 *
 * **Sólo vale si no hay animaciones**, y por eso se comprueba: un modelo con
 * clips se deja como está.
 */
function aplanarPiel(doc) {
  const raiz = doc.getRoot()
  if (raiz.listAnimations().length) return 0

  // El mundo de cada nodo, bajando desde la escena.
  const mundo = new Map()
  const bajar = (nodo, m) => {
    const w = por(m, nodo.getMatrix())
    mundo.set(nodo, w)
    for (const hijo of nodo.listChildren()) bajar(hijo, w)
  }
  for (const escena of raiz.listScenes())
    for (const nodo of escena.listChildren()) bajar(nodo, IDENTIDAD)

  const hechas = new Set()
  let cuantas = 0

  for (const nodo of raiz.listNodes()) {
    const piel = nodo.getSkin()
    const malla = nodo.getMesh()
    if (!piel || !malla) continue

    const huesos = piel.listJoints()
    const ibm = piel.getInverseBindMatrices()
    const inv = inversa(mundo.get(nodo) ?? IDENTIDAD)
    const matrices = huesos.map((hueso, j) => {
      const bind = ibm ? ibm.getElement(j, new Array(16)) : IDENTIDAD
      return por(por(inv, mundo.get(hueso) ?? IDENTIDAD), bind)
    })

    for (const prim of malla.listPrimitives()) {
      if (hechas.has(prim)) continue
      hechas.add(prim)

      const pos = prim.getAttribute('POSITION')
      const jnt = prim.getAttribute('JOINTS_0')
      const pes = prim.getAttribute('WEIGHTS_0')
      if (!pos || !jnt || !pes) continue

      const nor = prim.getAttribute('NORMAL')
      const p = [0, 0, 0]
      const n = [0, 0, 0]
      const cuatroH = [0, 0, 0, 0]
      const cuatroP = [0, 0, 0, 0]

      for (let v = 0; v < pos.getCount(); v++) {
        pos.getElement(v, p)
        jnt.getElement(v, cuatroH)
        pes.getElement(v, cuatroP)
        if (nor) nor.getElement(v, n)

        const suma = cuatroP[0] + cuatroP[1] + cuatroP[2] + cuatroP[3]
        const np = [0, 0, 0]
        const nn = [0, 0, 0]
        for (let k = 0; k < 4; k++) {
          const w = suma ? cuatroP[k] / suma : k === 0 ? 1 : 0
          if (!w) continue
          const m = matrices[cuatroH[k]] ?? IDENTIDAD
          const tp = punto(m, p)
          for (let e = 0; e < 3; e++) np[e] += tp[e] * w
          if (nor) {
            const tn = direccion(m, n)
            for (let e = 0; e < 3; e++) nn[e] += tn[e] * w
          }
        }
        pos.setElement(v, np)
        if (nor) {
          const largo = Math.hypot(nn[0], nn[1], nn[2]) || 1
          nor.setElement(v, [nn[0] / largo, nn[1] / largo, nn[2] / largo])
        }
      }

      prim.setAttribute('JOINTS_0', null)
      prim.setAttribute('WEIGHTS_0', null)
      cuantas++
    }

    nodo.setSkin(null)
  }

  // Los huesos quedan como nodos vacíos; `prune`, más abajo, se los lleva.
  for (const piel of raiz.listSkins()) piel.dispose()
  return cuantas
}

// El error de meshoptimizer es relativo al lado más largo; en algo largo y fino
// (un taco) eso borra la sección entera. Se topea al 10% del lado más corto.
const FINO = 0.1

function simplificar(ratio, error) {
  return createTransform('simplificar', (doc) => {
    for (const malla of doc.getRoot().listMeshes()) {
      for (const prim of malla.listPrimitives()) {
        if (prim.getMode() !== Primitive.Mode.TRIANGLES) continue
        const pos = prim.getAttribute('POSITION')
        const min = pos.getMin([])
        const max = pos.getMax([])
        const lados = [0, 1, 2].map((e) => max[e] - min[e])
        const largo = Math.max(...lados)
        const corto = Math.min(...lados.filter((l) => l > 0))
        const tope = largo ? (FINO * corto) / largo : error
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: Math.min(error, tope) })
      }
    }
  })
}

/** Cuántos triángulos dibuja el documento entero. */
function triangulos(doc) {
  let total = 0
  for (const malla of doc.getRoot().listMeshes())
    for (const prim of malla.listPrimitives()) {
      const indices = prim.getIndices()
      const pos = prim.getAttribute('POSITION')
      total += (indices ? indices.getCount() : (pos?.getCount() ?? 0)) / 3
    }
  return Math.round(total)
}

const doc = await io.read(entrada)
const antes = triangulos(doc)
const ratio = Math.min(1, objetivo / antes)
const pieles = aplanarPiel(doc)

await doc.transform(
  dequantize(),
  dedup(),
  weld(),
  /*
    El error se mide **relativo al tamaño de la malla**, así que el número vale
    igual para la cafetera que para la silla: 1% del largo de una pieza de 1 m
    es 1 cm, y a los cuatro metros a los que se ve la mesa del altillo eso es
    menos de un píxel. Se probó con 0,1% y la reducción se plantaba muy por
    encima del objetivo sin que la diferencia se viera.
  */
  simplificar(ratio, error),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [lado, lado] }),
  prune({ keepLeaves: false }),
  quantize(),
  meshopt({ encoder: MeshoptEncoder }),
)

await io.write(salida, doc)

const despues = triangulos(doc)
const kb = (f) => (statSync(f).size / 1024).toFixed(0)
console.log(
  `${entrada} → ${salida}\n` +
    `  triángulos ${antes} → ${despues} (${Math.round((1 - despues / antes) * 100)}% menos, pedido ${objetivo})\n` +
    `  archivo    ${kb(entrada)} KB → ${kb(salida)} KB\n` +
    `  piel       ${pieles ? `${pieles} primitivas horneadas, sin esqueleto` : 'no tenía'}`,
)
