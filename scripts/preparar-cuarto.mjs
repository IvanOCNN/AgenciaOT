/**
 * Deja listo para Blender lo que el cuarto usa del sitio: los cuatro
 * personajes con las poses. Los muebles son todos propios y se arman en
 * Blender (`scripts/propios/`): de `public/` no sale ninguno.
 *
 *   node scripts/preparar-cuarto.mjs
 *   node scripts/preparar-cuarto.mjs --v3    con los cuerpos de `?gente=v3`
 *
 * Es el paso previo de `armar-cuarto.py`. Los .glb de `public/` viajan
 * comprimidos para la web (Draco, meshopt, cuantización, KTX2) y Blender no
 * abre ni meshopt ni KTX2. Y una pose sin malla la importa como empties, no
 * como huesos: acá se le pegan al personaje por nombre de hueso, que es lo
 * mismo que hace three.
 *
 * Deja en `blender/salida/cuarto/`:
 *   personajes/<id>.glb   cuerpo, textura y poses, como las muestra el sitio
 *   personajes/sin-ajuste/<id>.glb   lo mismo sin el ajuste de brazos, y
 *   personajes/referencia/<id>.glb   las poses sin tocar: de las dos sale el ajuste (`ajustar-poses.py`)
 *
 * Quien tiene un clip propio para una acción (`clips`, en `team.ts`) lo lleva en
 * lugar de la pose compartida de ese nombre, igual en las tres: no se ajusta.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'
import vm from 'node:vm'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import draco3d from 'draco3d'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { ALTURA, conGente, equipo as base, todasLasVersiones } from '../src/data/team.ts'
import { CLIP_ALIASES } from '../src/scene/clips.ts'
import { REEMPLAZA, cosasDelGlb } from '../src/scene/cosasDeClip.ts'
import { copiarPose, copiarPosePropia } from '../src/scene/poseParaBlender.ts'

const SALIDA = 'blender/salida/cuarto'
const AJUSTES = JSON.parse(readFileSync('src/data/ajustes-de-pose.json', 'utf8'))

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'draco3d.decoder': await draco3d.createDecoderModule(),
})

// El mismo transcodificador de KTX2 que usa el sitio. Va envuelto a mano porque
// con "type": "module" Node no lo carga como CommonJS.
const TRANSCODER = 'public/basis/basis_transcoder.js'
const modulo = { exports: {} }
vm.runInThisContext(`(function (module, exports, require, __filename, __dirname) {${readFileSync(TRANSCODER, 'utf8')}\n})`)(
  modulo,
  modulo.exports,
  createRequire(import.meta.url),
  TRANSCODER,
  'public/basis',
)
const basis = await modulo.exports({ wasmBinary: readFileSync('public/basis/basis_transcoder.wasm') })
basis.initializeBasis()
const RGBA32 = 13

async function ktx2APng(datos) {
  const ktx2 = new basis.KTX2File(new Uint8Array(datos))
  try {
    if (!ktx2.isValid() || !ktx2.startTranscoding()) throw new Error('KTX2 inválido')
    const rgba = new Uint8Array(ktx2.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32))
    if (!ktx2.transcodeImage(rgba, 0, 0, 0, RGBA32, 0, -1, -1)) throw new Error('no se pudo transcodificar')
    return sharp(rgba, { raw: { width: ktx2.getWidth(), height: ktx2.getHeight(), channels: 4 } }).png().toBuffer()
  } finally {
    ktx2.close()
    ktx2.delete()
  }
}

/** Sin compresión de web y con texturas que Blender abre. */
async function paraBlender(doc) {
  await doc.transform(dequantize())
  for (const t of doc.getRoot().listTextures()) {
    const tipo = t.getMimeType()
    if (tipo === 'image/png' || tipo === 'image/jpeg') continue
    const png = tipo === 'image/ktx2' ? await ktx2APng(t.getImage()) : await sharp(t.getImage()).png().toBuffer()
    t.setImage(png).setMimeType('image/png')
    if (t.getURI()) t.setURI(t.getURI().replace(/\.\w+$/, '.png'))
  }
  for (const ext of doc.getRoot().listExtensionsUsed()) ext.dispose()
}

// Cada personaje sale tres veces: como lo muestra el sitio, sin el ajuste y con la pose sin tocar.
const SALIDAS = [
  { carpeta: [], ajustada: true, cruda: false },
  { carpeta: ['sin-ajuste'], ajustada: false, cruda: false },
  { carpeta: ['referencia'], ajustada: false, cruda: true },
]
for (const { carpeta } of SALIDAS) mkdirSync(join(SALIDA, 'personajes', ...carpeta), { recursive: true })

const poses = new Map()
const pose = async (ruta) => {
  if (!poses.has(ruta)) poses.set(ruta, await io.read(`public${ruta}`))
  return poses.get(ruta)
}

/** Con este nombre le llega la pose a Blender: `pose-viendo.glb` es `viendo`. */
const nombreDe = (ruta) => basename(ruta, '.glb').replace(/^pose-/, '')

const equipo = conGente(base, process.argv.includes('--v3') ? 'v3' : null)
/** Las poses propias de cada uno, por el nombre con que llegan a Blender. */
const propiosDe = {}
/** Lo suelto del cuarto que cada clip propio lleva él (`REEMPLAZA`), sin el `suelto_`: el chequeo no lo cuenta como mueble. */
const reemplazaDe = {}
const loQueReemplaza = (ruta) => {
  const b = readFileSync(`public${ruta}`)
  const cosas = cosasDelGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  return cosas.flatMap((c) => REEMPLAZA[c] ?? []).map((n) => n.replace(/^suelto_/, ''))
}
for (const m of equipo.filter((m) => m.modelPath && !m.modelPending)) {
  for (const { carpeta, ajustada, cruda } of SALIDAS) {
    const doc = await io.read(`public${m.modelPath}`)
    if (doc.getRoot().listBuffers().length === 0) doc.createBuffer()
    // En el sitio la textura se aplica por código; acá va adentro.
    if (m.texturePath && ajustada) {
      const bytes = readFileSync(`public${m.texturePath}`)
      const png = m.texturePath.endsWith('.ktx2') ? await ktx2APng(bytes) : await sharp(bytes).png().toBuffer()
      const tex = doc.createTexture(`${m.id}-textura`).setImage(png).setMimeType('image/png')
      for (const mat of doc.getRoot().listMaterials()) mat.setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1])
    }
    // Un clip propio va en lugar de la pose compartida de su acción (`trabajar` es `tipeando`), y sin ajuste, en las tres salidas.
    const compartidas = (m.clipPaths ?? []).map(nombreDe)
    const propios = new Map(
      Object.entries(m.clips ?? {}).map(([accion, ruta]) => [
        compartidas.find((n) => n === accion || CLIP_ALIASES[accion]?.some((alias) => n.includes(alias))) ?? nombreDe(ruta),
        ruta,
      ]),
    )
    propiosDe[m.id] = [...propios.keys()]
    reemplazaDe[m.id] = Object.fromEntries([...propios].map(([nombre, ruta]) => [nombre, loQueReemplaza(ruta)]))
    for (const ruta of m.clipPaths ?? []) {
      const nombre = nombreDe(ruta)
      if (propios.has(nombre)) continue
      copiarPose(await pose(ruta), doc, nombre, ajustada ? AJUSTES[m.modelPath]?.[nombre] : undefined, cruda)
    }
    for (const [nombre, ruta] of propios) copiarPosePropia(await pose(ruta), doc, nombre)
    await paraBlender(doc)
    await io.write(join(SALIDA, 'personajes', ...carpeta, `${m.id}.glb`), doc)
  }
  console.log('  personaje', m.id)
}
// `ajustar-poses.py` guarda el ajuste por modelo: un cuerpo rehecho no hereda el del anterior.
const modelos = Object.fromEntries(equipo.filter((m) => m.modelPath && !m.modelPending).map((m) => [m.id, m.modelPath]))
writeFileSync(join(SALIDA, 'personajes', 'modelos.json'), JSON.stringify(modelos, null, 2))
// Qué poses son clips propios: el chequeo no les cuelga la cosa de la pose compartida.
writeFileSync(join(SALIDA, 'personajes', 'propios.json'), JSON.stringify(propiosDe, null, 2))
writeFileSync(join(SALIDA, 'personajes', 'reemplaza.json'), JSON.stringify(reemplazaDe, null, 2))
// Y lo que mide cada uno: Blender los para a la misma altura que el sitio.
const alturas = Object.fromEntries(equipo.filter((m) => m.modelPath && !m.modelPending).map((m) => [m.id, m.altura ?? ALTURA]))
writeFileSync(join(SALIDA, 'personajes', 'alturas.json'), JSON.stringify(alturas, null, 2))
// Y todos los cuerpos que el sitio puede mostrar, para que no borre el ajuste del que hoy no se prepara.
const vigentes = todasLasVersiones().filter((m) => m.modelPath && !m.modelPending).map((m) => m.modelPath)
writeFileSync(join(SALIDA, 'personajes', 'vigentes.json'), JSON.stringify(vigentes, null, 2))
