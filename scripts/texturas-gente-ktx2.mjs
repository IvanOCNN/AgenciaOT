/**
 * Pasa las texturas de color de la gente de WebP a KTX2, al lado.
 *
 *   node scripts/texturas-gente-ktx2.mjs            # todas
 *   node scripts/texturas-gente-ktx2.mjs ivan       # una
 *
 * Un WebP se descomprime entero en la placa: 512² con mipmaps son 1,4 MB por
 * persona. El KTX2 llega comprimido, a 1 byte por téxel: 0,35 MB.
 *
 * Toma cada `public/models/<quien>-vN/<quien>-textura.webp` —ahí los deja
 * `pasar-personajes.py`; las de `-ps1/`, `publicar-ps1.py`— y escribe el `.ktx2` con el mismo nombre. El WebP
 * queda donde está: es la fuente.
 *
 * - **UASTC y no ETC1S.** Los atlas de Meshy son cientos de islas de pocos
 *   píxeles, y ETC1S mezcla los colores de las vecinas: 34 dB contra 40.
 * - **Con mipmaps adentro**: una comprimida no los puede generar en la placa.
 * - **sRGB y sin dar vuelta**: es color, y una comprimida no admite `flipY`.
 *
 * Ojo con la caché: `-v2/` y `-v3/` se sirven `immutable`. Un `.ktx2` ya
 * publicado que se vuelve a codificar distinto necesita otro nombre.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { encodeToKTX2 } from 'ktx2-encoder'
import sharp from 'sharp'
import { KHR_DF_TRANSFER_SRGB, read } from 'three/examples/jsm/libs/ktx-parse.module.js'

// Durante la exportación se comprime en una carpeta temporal por personaje.
const MODELOS = process.argv[3] ?? 'public/models'

/** El modo `uastc` de `publicar-cuarto.mjs`, el del atlas de luz. */
const UASTC = { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true, enableRDO: true, rdoQualityLevel: 1.5 }

const leerImagen = async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8Array(data) }
}

async function aKTX2(imagen, fiel) {
  // El codificador cuenta lo que hace por consola.
  const silencio = console.log
  console.log = () => {}
  try {
    return await encodeToKTX2(new Uint8Array(imagen), {
      ...UASTC,
      // La de un PS1 junta la cara entera en poco lugar: sin RDO y más fiel.
      ...(fiel && { enableRDO: false, uastcLDRQualityLevel: 4 }),
      isKTX2File: true,
      generateMipmap: true,
      isPerceptual: true,
      isSetKTX2SRGBTransferFunc: true,
      isYFlip: false,
      imageDecoder: leerImagen,
    })
  } finally {
    console.log = silencio
  }
}

const potenciaDe2 = (n) => n >= 4 && (n & (n - 1)) === 0
const kb = (bytes) => `${(bytes / 1024).toFixed(1).padStart(6)} KB`

const [solo] = process.argv.slice(2)
const texturas = readdirSync(MODELOS, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /-(v\d+|ps1)$/.test(d.name))
  .flatMap((d) => readdirSync(`${MODELOS}/${d.name}`).map((f) => `${MODELOS}/${d.name}/${f}`))
  .filter((f) => f.endsWith(`${solo ?? ''}-textura.webp`))
if (texturas.length === 0) throw new Error(`No hay ningún ${solo ?? '*'}-textura.webp en ${MODELOS}/*-vN/ ni *-ps1/`)

let antes = 0
let despues = 0
for (const entrada of texturas) {
  const salida = entrada.replace(/\.webp$/, '.ktx2')
  const webp = readFileSync(entrada)
  const { width, height } = await sharp(webp).metadata()
  // Los bloques son de 4 × 4, y la cadena de mipmaps pide potencias de 2.
  if (!potenciaDe2(width) || !potenciaDe2(height)) throw new Error(`${entrada} mide ${width} × ${height}: tiene que ser potencia de 2`)

  const ktx = await aKTX2(webp, entrada.includes('-ps1/'))

  // Leída como la va a leer el sitio: sin mipmaps titila, y sin sRGB sale lavada.
  const { levels, dataFormatDescriptor } = read(ktx)
  if (levels.length < 2) throw new Error(`${salida} salió sin mipmaps`)
  if (dataFormatDescriptor[0].transferFunction !== KHR_DF_TRANSFER_SRGB) throw new Error(`${salida} no quedó marcada como sRGB`)

  writeFileSync(salida, ktx)
  antes += webp.length
  despues += ktx.length
  console.log(`  ${salida.padEnd(48)} ${width} × ${height}, ${levels.length} niveles   ${kb(webp.length)} → ${kb(ktx.length)}`)
}
console.log(`${texturas.length === 1 ? 'una textura' : `${texturas.length} texturas`}: ${kb(antes)} → ${kb(despues)} de descarga`)
