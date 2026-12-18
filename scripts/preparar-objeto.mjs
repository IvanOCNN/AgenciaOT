/**
 * Deja un objeto recién salido de Rodin en condiciones de entrar a la portada.
 *
 * Rodin exporta pensando en render offline: la mesa vino en **20 MB**, casi
 * todo textura de 4096 px. Para un objeto que en pantalla ocupa la centésima
 * parte de lo que ocupa la cabaña, eso es absurdo — y son 20 MB que alguien
 * tiene que bajar antes de ver nada.
 *
 * Acá se le baja la textura a un tamaño acorde a lo chico que se ve, se pasa a
 * WebP y se limpia todo lo que el exportador dejó de más.
 *
 *   node scripts/preparar-objeto.mjs <entrada.glb> <salida.glb> [lado] [--sin-metal]
 *
 * `lado` es el tamaño máximo de textura en píxeles; por defecto 512, que a la
 * distancia a la que se ve un objeto sobre una mesa no se distingue de 4096.
 *
 * `--sin-metal` pone el factor metálico de todos los materiales en cero, y hay
 * que saber cuándo hace falta: **un material metálico sin entorno se dibuja
 * negro**. Un metal no tiene color propio, sólo refleja, y esta escena no tiene
 * mapa de entorno —el HDRI de drei se sacó porque lo baja de un CDN ajeno, ver
 * AGENTS.md—, así que lo único que le queda para reflejar son las luces
 * puntuales de la cabaña. La alfombra de pelo venía con `metallicFactor` en 1 y
 * entró como una mancha negra con destellos. Si un objeto sale negro y en el
 * .glb dice metálico, es esto.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, metalRough, prune, quantize, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const argumentos = process.argv.slice(2)
const sinMetal = argumentos.includes('--sin-metal')
const [entrada, salida, ladoArg = '512'] = argumentos.filter((a) => !a.startsWith('--'))
if (!entrada || !salida) {
  console.error('uso: node scripts/preparar-objeto.mjs <entrada.glb> <salida.glb> [lado] [--sin-metal]')
  process.exit(1)
}

const lado = Number(ladoArg)
await MeshoptEncoder.ready
await MeshoptDecoder.ready

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(entrada)

const antes = doc.getRoot().listTextures().length

if (sinMetal)
  for (const material of doc.getRoot().listMaterials()) {
    material.setMetallicFactor(0)
    // El mapa de metal-rugosidad se queda: su canal verde es la rugosidad, que
    // sí sirve. El azul —el metal— ya no multiplica nada.
    console.log(`  sin metal: ${material.getName() || '(sin nombre)'}`)
  }

await doc.transform(
  // three ya no lee specular-glossiness: sin esto el objeto sale blanco y sin textura.
  metalRough(),
  // Rodin repite la misma imagen en varios slots y deja materiales sin usar.
  dedup(),
  textureCompress({
    encoder: sharp,
    targetFormat: 'webp',
    resize: [lado, lado],
  }),
  // Al final: lo que quedó sin referencias después de deduplicar.
  prune(),
  /*
    **Y la geometría, que en estos objetos es todo el peso.**

    Las texturas de los cuatro objetos de la cabaña ya pesaban entre 1 y 12 KB
    cada una; lo que ocupaba eran los vértices en crudo, a unos 44 bytes cada
    uno: 20.849 para un escritorio, 8.923 para un reloj de pared. Entre los
    cuatro, 2,2 MB que hay que bajar **antes** de que la escena pueda mostrarse,
    porque la entrada los espera.

    `quantize` pasa las posiciones a enteros de 14 bits —un décimo de milímetro
    en un mueble de un metro— y `meshopt` comprime el resultado. Acá sí se puede
    usar, al revés que con la gente: estos objetos no tienen esqueleto, y el
    problema de meshopt con un `SkinnedMesh` es justamente que deja la escala
    compensatoria en un nodo que three ignora al deformar por huesos.
  */
  // El color de los vértices es luz horneada en lineal: con 8 bits, lo oscuro sale a escalones.
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 16 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high', quantizeColor: 16 }),
)

await io.write(salida, doc)

const { readFileSync } = await import('node:fs')
const pesa = (f) => (readFileSync(f).length / 1024 / 1024).toFixed(2)
console.log(`${entrada}  ${pesa(entrada)} MB  (${antes} texturas)`)
console.log(`${salida}  ${pesa(salida)} MB`)
