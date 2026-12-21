/** node scripts/mate-de-mano.mjs — deriva el prop de ambos clips viendo del mate de inspección. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { MathUtils, Matrix4 } from 'three'

// El transcodificador del sitio, como en preparar-cuarto.mjs. El nivel 0
// decodificado conserva el orden de filas que espera TEXCOORD_0 del GLB.
async function atlasDeMano(bytes) {
  const ruta = 'public/basis/basis_transcoder.js'
  const modulo = { exports: {} }
  const cargar = vm.runInThisContext(
    `(function(module,exports,require,__filename,__dirname){${readFileSync(ruta, 'utf8')}\n})`,
  )
  cargar(modulo, modulo.exports, createRequire(import.meta.url), ruta, 'public/basis')
  const basis = await modulo.exports({ wasmBinary: readFileSync('public/basis/basis_transcoder.wasm') })
  basis.initializeBasis()
  const ktx = new basis.KTX2File(bytes)
  try {
    const rgba32 = 13
    assert(ktx.isValid() && ktx.startTranscoding(), 'Atlas KTX2 inválido')
    const rgba = new Uint8Array(ktx.getImageTranscodedSizeInBytes(0, 0, 0, rgba32))
    assert(ktx.transcodeImage(rgba, 0, 0, 0, rgba32, 0, -1, -1), 'Falló la conversión a RGBA')
    return await sharp(rgba, { raw: { width: ktx.getWidth(), height: ktx.getHeight(), channels: 4 } })
      .resize(512, 512).webp({ lossless: true }).toBuffer()
  } finally {
    ktx.close()
    ktx.delete()
  }
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})
const doc = await io.read('public/models/objetos/mate-equipo.glb')
const root = doc.getRoot()
const [nodo] = root.listNodes()
const [atlas] = root.listTextures()
assert.equal(atlas.getMimeType(), 'image/ktx2')
atlas.setImage(await atlasDeMano(atlas.getImage())).setMimeType('image/webp').setURI('')
root.listExtensionsUsed().find(e => e.extensionName === 'KHR_texture_basisu').dispose()
doc.createExtension(EXTTextureWebP).setRequired(true)

// Del centro del pie medido en la ficha a la palma, en metros glTF.
// Girar el rumbo de la bombilla hacia +X y mantener vertical la copa.
// El pie queda a 6 mm del origen para darle lugar al meñique.
const escala = .83
const ajuste = new Matrix4().makeTranslation(0, .006, 0)
  .multiply(new Matrix4().makeRotationY(MathUtils.degToRad(-40)))
  .multiply(new Matrix4().makeScale(escala, escala, escala))
  .multiply(new Matrix4().makeTranslation(.02532744, 0, -.01736359))
// La transformación vive en el nodo. Atributos, costuras y componentes de
// la malla siguen siendo los de inspección, incluida la bombilla separada.
nodo.setName('mate').setMatrix(ajuste.multiply(new Matrix4().fromArray(nodo.getMatrix())).toArray())
nodo.getMesh().setName('mate')
await io.write('public/models/objetos/prop-mate.glb', doc)
