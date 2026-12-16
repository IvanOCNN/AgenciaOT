/**
 * Pasa las texturas de un .glb a KTX2 (Basis Universal).
 *
 * KTX2 viaja comprimida **y llega comprimida a la GPU**. Un WebP de 1024² se
 * descomprime entero en la placa —5,6 MB con sus mipmaps—; el mismo en KTX2 con
 * ETC1S ocupa menos de 1. Es lo que evita el `Context Lost` en los teléfonos.
 *
 *   node scripts/texturas-ktx2.mjs entrada.glb salida.glb [--lado=512]
 *
 * `--lado` achica antes de comprimir: con el look PS1 la escena se dibuja a 240
 * de alto y una textura de 1024 no aporta nada que no dé una de 512.
 *
 * `--sin-normal` saca los normal maps (con PS1 no se dibujan) y `--solo-color`
 * además rugosidad, metal y oclusión: la cabaña pasa a material sin luz en
 * `horneado.ts` y de sus texturas sólo usa el color.
 *
 * Necesita KTX-Software 4.4+. Lo busca en el PATH y, si no está, en la carpeta
 * donde lo deja el instalador por usuario; `KTX=<ruta a ktx.exe>` lo fuerza.
 *
 * - Las imágenes pasan por sharp a PNG antes: `ktx` no lee WebP.
 * - **Color en sRGB, datos en lineal.** Base y emisión son color; normal,
 *   rugosidad/metal y oclusión guardan números, y marcados como sRGB se leen
 *   torcidos sin un solo error.
 * - Color con ETC1S (chico, con pérdida); los normales con UASTC, que no
 *   admiten la pérdida de ETC1S (ver specs/personajes.md sobre normales).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const argumentos = process.argv.slice(2)
const [entrada, salida] = argumentos.filter((a) => !a.startsWith('--'))
const LADO = Number(argumentos.find((a) => a.startsWith('--lado='))?.split('=')[1] ?? 0)
if (!entrada || !salida) {
  console.error('uso: node scripts/texturas-ktx2.mjs entrada.glb salida.glb [--lado=512]')
  process.exit(1)
}

const porUsuario = join(homedir(), 'AppData', 'Local', 'Programs', 'KTX-Software', 'bin', 'ktx.exe')
const KTX = process.env.KTX ?? (existsSync(porUsuario) ? porUsuario : 'ktx')

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(entrada)
const raiz = doc.getRoot()

const soloColor = argumentos.includes('--solo-color')
if (soloColor || argumentos.includes('--sin-normal'))
  for (const m of raiz.listMaterials()) {
    m.setNormalTexture(null)
    if (soloColor) m.setMetallicRoughnessTexture(null).setOcclusionTexture(null)
  }
// Sólo para soltar las texturas que se sacaron. `keepAttributes` es
// imprescindible: el TEXCOORD_1 del atlas de luz no lo nombra ningún material
// de glTF —lo usa `horneado.ts`— y sin esto `prune` lo borra: la cabaña sale negra.
await doc.transform(prune({ keepAttributes: true, keepLeaves: true }))

/** Qué uso tiene cada textura: 'normal', 'datos' o 'color'. */
function usoDe(textura) {
  let uso = 'color'
  for (const m of raiz.listMaterials()) {
    if (m.getNormalTexture() === textura) return 'normal'
    if (m.getMetallicRoughnessTexture() === textura || m.getOcclusionTexture() === textura) uso = 'datos'
  }
  return uso
}

const tmp = mkdtempSync(join(tmpdir(), 'ktx-'))
let antes = 0
let despues = 0
let n = 0

for (const textura of raiz.listTextures()) {
  const img = textura.getImage()
  if (!img || textura.getMimeType() === 'image/ktx2') continue

  const src = join(tmp, `t${n}.png`)
  const dst = join(tmp, `t${n}.ktx2`)
  // Potencias de 2 en cada eje, topeadas en `--lado`: la compresión por bloques
  // pide múltiplos de 4 y una de 512×341 no sube a la placa (sale negra). La
  // proporción no importa, porque las UV van de 0 a 1.
  const { width: w, height: h } = await sharp(Buffer.from(img)).metadata()
  const potencia = (n) => Math.min(LADO || Infinity, 2 ** Math.ceil(Math.log2(Math.max(4, n))))
  writeFileSync(src, await sharp(Buffer.from(img)).resize(potencia(w), potencia(h), { fit: 'fill' }).png().toBuffer())

  const uso = usoDe(textura)
  const args = [
    'create',
    '--format', uso === 'color' ? 'R8G8B8A8_SRGB' : 'R8G8B8A8_UNORM',
    '--encode', uso === 'normal' ? 'uastc' : 'basis-lz',
    // UASTC sin supercompresión pesa un byte por téxel: 342 KB un normal de 512².
    ...(uso === 'normal' ? ['--zstd', '18'] : []),
    '--generate-mipmap',
    src,
    dst,
  ]
  try {
    execFileSync(KTX, args, { stdio: 'pipe' })
  } catch (e) {
    console.warn(`  textura ${n}: falló (${String(e.stderr ?? e).trim().slice(0, 200)}), queda como estaba`)
    n++
    continue
  }

  const ktx2 = readFileSync(dst)
  antes += img.byteLength
  despues += ktx2.byteLength
  textura.setImage(ktx2).setMimeType('image/ktx2')
  console.log(`  ${`textura ${n}`.padEnd(12)} ${uso.padEnd(7)} ${(img.byteLength / 1024).toFixed(0).padStart(6)} KB → ${(ktx2.byteLength / 1024).toFixed(0).padStart(6)} KB`)
  n++
}

doc.createExtension(KHRTextureBasisu).setRequired(true)
// Si ya no queda ningún WebP, la extensión sobra y hasta confunde a los lectores.
if (!raiz.listTextures().some((t) => t.getMimeType() === 'image/webp'))
  raiz.listExtensionsUsed().find((e) => e.extensionName === 'EXT_texture_webp')?.dispose()

await io.write(salida, doc)
rmSync(tmp, { recursive: true, force: true })

const kb = (b) => (b / 1024).toFixed(0)
console.log(`${entrada} → ${salida}: texturas ${kb(antes)} KB → ${kb(despues)} KB, archivo ${kb(statSync(entrada).size)} KB → ${kb(statSync(salida).size)} KB`)
