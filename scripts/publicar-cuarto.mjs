/**
 * Lleva el estudio horneado al sitio: comprime la geometría, pasa las texturas
 * a KTX2 y le pone a cada malla lo que el sitio espera.
 *
 *   node scripts/publicar-cuarto.mjs [--variante b]
 *
 * Con `--variante b` lleva `cuarto-b.glb` y sus atlas —un horneado de prueba de
 * `hornear-cuarto.py --nombre b`— a `cuarto-b.glb`, que el sitio abre con
 * `?horneado=b`. No se versiona.
 *
 * Lee de `blender/salida/cuarto/` lo que dejan `hornear-cuarto.py` y
 * `ciudad.py` —`cuarto.glb`, `cuarto-luz.json` con sus `cuarto-luz-<zona>.png`,
 * `texturas/*.png`, `ciudad.png`— y escribe `public/models/escena/cuarto.<hash>.glb`.
 *
 * **El nombre lleva el hash del contenido**, para que se pueda cachear un año:
 * un horneado nuevo es un archivo nuevo, y nadie recibe el `.glb` viejo con el
 * JS nuevo. La ruta queda en `src/scene/cuarto-publicado.json`, que leen
 * `Cuarto.tsx` y la precarga de `index.html` (`%CUARTO_GLB%`, en
 * `vite.config.ts`), y el anterior se borra.
 *
 * **Las texturas van en KTX2, que es lo que deja subir la definición.** Un PNG o
 * un WebP se descomprimen enteros en la placa: 4 bytes por píxel. KTX2 llega
 * comprimido a la GPU, a 1 byte. Los seis atlas de luz pesan ahí 5 MB en vez de
 * 21, y por eso entran además las texturas de superficie y la ciudad.
 * Se codifica con `ktx2-encoder` (el codificador de Basis en wasm): no hace
 * falta instalar KTX-Software.
 *
 * Qué queda en cada malla:
 *
 * - `sup_<textura>`: el color en `map` (la textura que se repite, con su UV).
 * - `props` y `hojas`: nada; el atlas les trae color y luz juntos.
 * - Las que llevan atlas, el atributo `_ZONA_LUZ`: en qué atlas lee cada cara.
 *   Blender lo manda en el UV del atlas, corrido dos unidades por zona.
 * - `vidrio`: la ciudad, que el sitio dibuja detrás de la lluvia.
 * - `suelto`: lo que mueve una pose (`suelto_<nombre>`), con la luz en los
 *   vértices (`COLOR_0`): es la única que los conserva.
 * - `luz_<zona>`: un material que no usa ninguna malla, para que el atlas viaje
 *   adentro del `.glb`. El sitio lo busca por nombre.
 *
 * **El manifiesto de la luz** va en los extras de la escena (`ot_luz`) y en
 * `cuarto-publicado.json`: las zonas en orden, con su material, y el canal de UV
 * del atlas de cada malla. Ya no hay una textura de oclusión que diga qué UV leer.
 *
 * **Los `puesto_*` y `vista_*` se anotan y se reponen si hace falta.** Son nodos
 * vacíos, y más de una función de gltf-transform los borra por eso.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { dedup, meshopt, prune } from '@gltf-transform/functions'
import { encodeToKTX2 } from 'ktx2-encoder'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { agregarPeluche } from './kaneki-cuarto.mjs'

const CARPETA = 'blender/salida/cuarto'
const iVariante = process.argv.indexOf('--variante')
const SUFIJO = iVariante > 0 ? `-${process.argv[iVariante + 1]}` : ''
const ENTRADA = `${CARPETA}/cuarto${SUFIJO}.glb`
const ESCENA = 'public/models/escena'
const SALIDA = `${ESCENA}/cuarto${SUFIJO}.glb`
/** Dónde queda la ruta del publicado: la leen el sitio y `vite.config.ts`. */
const PUBLICADO = 'src/scene/cuarto-publicado.json'
const CACHE = `${CARPETA}/ktx`
const [REPITE, AL_BORDE, LINEAL, CON_MIPS, AL_PIXEL] = [10497, 33071, 9729, 9987, 9728]
/**
 * A cuánto viaja la ciudad. Se saca a 4096 × 1024 y va a la mitad: detrás del
 * vidrio empañado se la lee borrosa, y entera eran 5,3 MB de placa contra 1,3.
 */
const CIUDAD = [2048, 512]

/**
 * Cómo se codifica cada textura.
 *
 * - `uastc`: casi sin pérdida, para el atlas de luz —sus degradés en lo oscuro
 *   son justo donde ETC1S hace bloques— y para las texturas PS1, que son de
 *   paleta corta: ETC1S les cambia los colores y mancha los bordes del píxel.
 * - `etc1s`: mucho más chico, para la ciudad, que se ve tras un vidrio mojado.
 */
const MODOS = {
  uastc: { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true, enableRDO: true, rdoQualityLevel: 1.5 },
  etc1s: { isUASTC: false, qualityLevel: 235, compressionLevel: 3 },
}

const leerImagen = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8Array(data) }
}

/** PNG → KTX2 con sus mipmaps. Se guarda lo codificado: el atlas tarda un par de minutos. */
async function aKTX2(ruta, modo, medida) {
  let png = readFileSync(ruta)
  if (medida) png = await sharp(png).resize(medida[0], medida[1], { kernel: 'lanczos3', fit: 'fill' }).png().toBuffer()
  const llave = createHash('sha1').update(png).update(JSON.stringify(MODOS[modo])).digest('hex').slice(0, 16)
  const guardado = `${CACHE}/${llave}.ktx2`
  if (existsSync(guardado)) return readFileSync(guardado)
  const silencio = console.log
  console.log = () => {}
  try {
    const ktx = await encodeToKTX2(new Uint8Array(png), {
      ...MODOS[modo], isKTX2File: true, generateMipmap: true, isPerceptual: true, isSetKTX2SRGBTransferFunc: true,
      imageDecoder: leerImagen,
    })
    writeFileSync(guardado, ktx)
    return ktx
  } finally {
    console.log = silencio
  }
}

mkdirSync(CACHE, { recursive: true })
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(ENTRADA)
const raiz = doc.getRoot()
const escena = raiz.getDefaultScene() ?? raiz.listScenes()[0]

const puestos = raiz
  .listNodes()
  .filter((n) => /^(puesto|vista|ancla)_/.test(n.getName()))
  .map((n) => ({ nombre: n.getName().replace(/\.\d{3}$/, ''), extras: n.getExtras(), matriz: n.getWorldMatrix(), nodo: n }))
if (puestos.length === 0) throw new Error(`${ENTRADA} no trae ningún puesto_N`)
// Un `.001` de Blender rompe el nombre que busca el sitio.
for (const p of puestos) p.nodo.setName(p.nombre)
prepararStickersTermo(doc)

doc.createExtension(KHRTextureBasisu).setRequired(true)
const pesos = []
async function textura(nombre, ruta, modo, medida) {
  const bytes = await aKTX2(ruta, modo, medida)
  pesos.push(`${nombre} ${(bytes.length / 1024).toFixed(0)} KB`)
  return doc.createTexture(nombre).setImage(bytes).setMimeType('image/ktx2')
}

const { zonas } = JSON.parse(readFileSync(`${CARPETA}/cuarto-luz${SUFIJO}.json`, 'utf8'))
const ciudad = existsSync(`${CARPETA}/ciudad.png`) ? await textura('ciudad', `${CARPETA}/ciudad.png`, 'etc1s', CIUDAD) : null
const filtros = (info, envuelveS, envuelveT) => info.setWrapS(envuelveS).setWrapT(envuelveT).setMinFilter(CON_MIPS).setMagFilter(LINEAL)
/** El canal de UV del atlas de cada malla, por nombre de material. */
const canales = {}

/** El UV por esquina de Blender ya separa la costura y el hombro del termo.
 * Cambiar el marcador U=-1 por la zona blanca del dibujo y una máscara de
 * pared explícita, antes de cuantizar. TEXCOORD_0 sigue siendo el atlas. */
function prepararStickersTermo(doc) {
  const nodos = doc.getRoot().listNodes()
  const termo = nodos.find(n => n.getName() === 'suelto_termo_equipo')
  const ancla = nodos.find(n => n.getName() === 'ancla_termo_equipo')
  const info = termo?.getExtras().ot_termo_equipo
  const prims = termo?.getMesh()?.listPrimitives() ?? []
  const color = info?.colorParedLineal
  if (!ancla || !ancla.getExtras().ot_eje_cilindro || !Array.isArray(color) ||
      color.length !== 3 || !color.every(v => Number.isFinite(v) && v > 0) || prims.length !== 1)
    throw new Error('El horneado no trae el termo de Equipo y su ancla. Regenerá con armar-cuarto.py y hornear-cuarto.py.')
  const [prim] = prims
  const uv = prim.getAttribute('TEXCOORD_1')
  if (prim.getMaterial()?.getName() !== 'props' || !prim.getAttribute('TEXCOORD_0') ||
      prim.getAttribute('COLOR_0') || !uv || !prim.getIndices())
    throw new Error('El termo de Equipo perdió el material de atlas o el segundo UV.')
  const valores = uv.getArray().slice()
  const pared = new Uint8Array(uv.getCount())
  for (let i = 0; i < pared.length; i++) {
    if (valores[i * 2] < -.5) {
      valores[i * 2] = .5
      valores[i * 2 + 1] = .96
    } else {
      if (valores[i * 2] < 0 || valores[i * 2] > 1 || valores[i * 2 + 1] < 0 || valores[i * 2 + 1] > 1)
        throw new Error('UV de stickers del termo fuera de 0..1')
      pared[i] = 1
    }
  }
  let caras = 0
  const indices = prim.getIndices().getArray()
  for (let i = 0; i < indices.length; i += 3) {
    const ids = [indices[i], indices[i+1], indices[i+2]]
    if (!ids.every(j => pared[j] === pared[ids[0]]))
      throw new Error('Una cara del termo mezcla pared impresa y resto.')
    if (!pared[ids[0]]) continue
    caras++
    const us = ids.map(j => valores[j*2])
    if (Math.max(...us) - Math.min(...us) >= .05) throw new Error('Costura de stickers abierta en el termo.')
  }
  if (caras !== 48) throw new Error(`Se esperaban 48 triángulos de pared del termo, hay ${caras}.`)
  prim.setAttribute('TEXCOORD_1', doc.createAccessor().setType('VEC2').setArray(valores).setBuffer(uv.getBuffer()))
  prim.setAttribute('_TERMO_PARED', doc.createAccessor().setType('SCALAR').setArray(pared).setBuffer(uv.getBuffer()))
  console.log('[termo] 48 triángulos con UV de stickers y atlas independiente')
}

for (const mat of raiz.listMaterials()) {
  const nombre = mat.getName()
  mat.setMetallicFactor(0).setRoughnessFactor(1)
  if (nombre.startsWith('sup_')) {
    // Blender dejó la textura en el color y el atlas en la emisión, cada uno con su UV.
    const canalColor = mat.getBaseColorTextureInfo().getTexCoord()
    canales[nombre] = mat.getEmissiveTextureInfo().getTexCoord()
    mat.setBaseColorTexture(await textura(nombre.slice(4), `${CARPETA}/texturas/${nombre.slice(4)}.png`, 'uastc'))
    filtros(mat.getBaseColorTextureInfo().setTexCoord(canalColor), REPITE, REPITE)
    mat.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])
    // El exportador las marca de dos caras; la de atrás nunca se ve y se pagaba igual.
    mat.setDoubleSided(false)
  } else if (nombre === 'props' || nombre === 'hojas') {
    canales[nombre] = mat.getBaseColorTextureInfo().getTexCoord()
    mat.setBaseColorTexture(null)
    mat.setDoubleSided(nombre === 'hojas')
  } else if (nombre === 'vidrio') {
    if (!ciudad) throw new Error(`Falta ${CARPETA}/ciudad.png: corré antes scripts/ciudad.py`)
    mat.setBaseColorTexture(ciudad)
    filtros(mat.getBaseColorTextureInfo(), REPITE, AL_BORDE)
  } else {
    // Lo que brilla y las pantallas: paletas de pocos píxeles, sin filtrar.
    for (const info of [mat.getBaseColorTextureInfo(), mat.getEmissiveTextureInfo()]) info?.setMagFilter(AL_PIXEL).setMinFilter(AL_PIXEL)
  }
}

// El vidrio no usa UV: su shader trabaja con la posición. Y los colores por
// vértice que deja Blender no los lee ningún material: eran 1,2 MB de búfer.
for (const malla of raiz.listMeshes())
  for (const prim of malla.listPrimitives()) {
    if (prim.getMaterial()?.getName() === 'vidrio') prim.setAttribute('TEXCOORD_0', null)
    if (prim.getMaterial()?.getName() === 'suelto') continue
    for (const s of prim.listSemantics()) if (s.startsWith('COLOR_')) prim.setAttribute(s, null)
  }

// La zona de cada vértice viene en el UV del atlas: zona n es u entre 2n y 2n+1.
// Se pasa a un atributo de un byte y el UV vuelve a 0..1, que es lo que cuantiza bien.
for (const malla of raiz.listMeshes())
  for (const prim of malla.listPrimitives()) {
    const canal = canales[prim.getMaterial()?.getName()]
    if (canal === undefined) continue
    const uv = prim.getAttribute(`TEXCOORD_${canal}`)
    const valores = uv.getArray().slice()
    const zona = new Uint8Array(uv.getCount())
    for (let i = 0; i < zona.length; i++) {
      zona[i] = Math.floor(valores[i * 2] / 2 + 0.25)
      valores[i * 2] -= 2 * zona[i]
      if (zona[i] >= zonas.length || valores[i * 2] < -0.01 || valores[i * 2] > 1.01)
        throw new Error(`${prim.getMaterial().getName()}: u ${valores[i * 2] + 2 * zona[i]} no cae en ninguna zona`)
    }
    prim.setAttribute(`TEXCOORD_${canal}`, doc.createAccessor().setType('VEC2').setArray(valores).setBuffer(uv.getBuffer()))
    prim.setAttribute('_ZONA_LUZ', doc.createAccessor().setType('SCALAR').setArray(zona).setBuffer(uv.getBuffer()))
  }

// El peluche trae su propia luz de Blender. Añadirlo después de limpiar
// los colores del cuarto evita perder el bordado al rehacer el horneado.
await agregarPeluche(doc, escena)

// `prune` se lleva las imágenes de Blender que ya nadie nombra. `keepAttributes`
// es imprescindible: sin eso borra el UV del atlas en las mallas `sup_*`.
await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }))
// 14 bits en los UV: con los 12 de fábrica el atlas único de 2048 perdía medio píxel.
// 16 en las posiciones: con 14 el paso es de 1 mm y cruzaba la pantalla con su vidrio.
// 16 en el color: es la luz de lo suelto, en lineal, y con 8 lo oscuro sale a escalones.
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeTexcoord: 14, quantizePosition: 16, quantizeColor: 16 }))

// Los atlas, después de comprimir: `meshopt` poda los materiales que no usa nadie.
const luz = { zonas: [], mallas: canales }
for (const { nombre, lado, archivo } of zonas) {
  const atlas = await textura(`luz_${nombre}`, `${CARPETA}/${archivo}`, 'uastc')
  const mat = doc.createMaterial(`luz_${nombre}`).setBaseColorTexture(atlas)
  filtros(mat.getBaseColorTextureInfo(), AL_BORDE, AL_BORDE)
  luz.zonas.push({ nombre, lado, material: mat.getName() })
}
escena.setExtras({ ...escena.getExtras(), ot_luz: luz })

const quedan = new Set(raiz.listNodes().map((n) => n.getName()))
for (const p of puestos) {
  if (!quedan.has(p.nombre)) escena.addChild(doc.createNode(p.nombre).setMatrix(p.matriz).setExtras(p.extras))
}

const termoPublicado = raiz.listNodes().find(n => n.getName() === 'suelto_termo_equipo')
const primTermo = termoPublicado?.getMesh()?.listPrimitives()[0]
if (!termoPublicado?.getExtras().ot_termo_equipo || !primTermo?.getAttribute('TEXCOORD_1') ||
    !primTermo.getAttribute('_TERMO_PARED') || !primTermo.getAttribute('_ZONA_LUZ') || canales.props !== 0 ||
    !raiz.listNodes().find(n => n.getName() === 'ancla_termo_equipo')?.getExtras().ot_eje_cilindro)
  throw new Error('La publicación perdería el atlas, stickers o ancla del termo de Equipo.')

await io.write(SALIDA, doc)
let publicado = SALIDA
if (!SUFIJO) {
  // Las variantes son de prueba y no se versionan: sólo el de siempre lleva hash.
  const hash = createHash('sha256').update(readFileSync(SALIDA)).digest('hex').slice(0, 10)
  publicado = `${ESCENA}/cuarto.${hash}.glb`
  for (const viejo of readdirSync(ESCENA)) if (/^cuarto\.[0-9a-f]{10}\.glb$/.test(viejo)) rmSync(`${ESCENA}/${viejo}`)
  renameSync(SALIDA, publicado)
  writeFileSync(PUBLICADO, `${JSON.stringify({ archivo: publicado.slice('public'.length), luz }, null, 2)}\n`)
}

let triangulos = 0
const mallas = []
for (const m of raiz.listMeshes())
  for (const prim of m.listPrimitives()) {
    const n = (prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION').getCount()) / 3
    triangulos += n
    mallas.push(`${prim.getMaterial()?.getName()} ${n}`)
  }
console.log(`${publicado}: ${(statSync(publicado).size / 1048576).toFixed(2)} MB, ${mallas.length} llamadas de dibujo, ${triangulos} triángulos`)
console.log(`  mallas:   ${mallas.join(' · ')}`)
console.log(`  texturas: ${pesos.join(' · ')}`)
console.log(`  puestos:  ${puestos.map((p) => p.nombre).join(' ')}`)
