/**
 * Pone caras una al lado de la otra y mide cuánto se lavó la piel.
 *
 * **Por qué existe.** La identidad de una cara se pierde en un paso del
 * recorrido, y desde el resultado no se ve en cuál. Cada imagen del camino
 * —la foto de la persona, la lámina que genera las vistas, el render del
 * modelo— está en una carpeta distinta, con otro encuadre y otro tamaño, y
 * comparar de memoria entre dos ventanas no sirve: el parecido se juzga con
 * las dos caras pegadas, al mismo alto.
 *
 * Es el chequeo que va **antes de pagar el crédito de Rodin**, igual que
 * `verificar-rig.mjs` va antes de perder un día en Mixamo. Si la cara de la
 * lámina ya no es la de la foto, no hay reconstrucción 3D que la devuelva.
 *
 *   node scripts/comparar-caras.mjs tira.png \
 *     FrenteFabri.jpg#0.40,0.305,0.20,0.135#foto real \
 *     FabriCompleto.jpg#0.175,0.04,0.09,0.15#lámina generada \
 *     blender/salida/caras/fabricio-liviano-textura.png#modelo v3
 *
 * Cada fuente es `ruta`, y opcionalmente `#x,y,w,h` —el recorte, en fracción
 * de la imagen— y `#etiqueta`. Sin recorte entra la imagen entera.
 *
 * **Las fotos de iPhone hay que pasarlas a JPG antes.** sharp lee la cabecera
 * de un HEIC y dice bien el tamaño, pero al decodificar los píxeles revienta
 * con `bad seek`: el libheif que trae no tiene decodificador. El script lo
 * detecta y escribe el comando que las convierte.
 *
 * Además de la tira imprime dos números por cara.
 *
 * **Cuántos píxeles de cara trae la fuente**, antes de escalar. En la tira las
 * tres caras miden lo mismo y eso tapa lo que importa: si una lámina de tres
 * figuras de cuerpo entero le deja 250 px a la cara, la textura del modelo sale
 * de esos 250 por más que el atlas tenga lugar para mil.
 *
 * **El color medio de la mejilla y su saturación.** Va aparte del parecido: el
 * generador de la lámina le baja la saturación a la piel, y una cara lavada se
 * lee como de plástico aunque los rasgos estén bien. La luminancia no sirve
 * para comparar —la foto está sacada en un cuarto y la lámina en un estudio
 * blanco, así que difieren por exposición y no por piel—; la saturación no
 * depende de cuánta luz había.
 */
import { basename } from 'node:path'
import sharp from 'sharp'

/** Alto de cada cara en la tira. Suficiente para ver un ojo o una boca. */
const ALTO = 620

/** Aire entre cara y cara, y la franja de abajo donde va la etiqueta. */
const AIRE = 14
const PIE = 40

/**
 * De dónde se saca el color de la piel, en fracción del recorte.
 *
 * Es la mejilla: abajo y a un costado del centro. Da por sentado que la cara
 * está centrada en el recorte, que es lo mismo que supone toda la tira. Si el
 * encuadre quedó corrido, el número sale de donde no es y se nota mirando la
 * tira, que está justo al lado.
 */
const MEJILLA = { x: 0.24, y: 0.58, w: 0.14, h: 0.12 }

const args = process.argv.slice(2)
if (args.length < 2) {
  console.error('uso: node scripts/comparar-caras.mjs <salida.png> <ruta[#x,y,w,h][#etiqueta]> ...')
  process.exit(1)
}

const [salida, ...fuentes] = args

/** Parte `ruta#recorte#etiqueta`, cuidando la letra de unidad de Windows. */
function partir(texto) {
  const trozos = texto.split('#')
  const ruta = trozos[0]
  let recorte = null
  let etiqueta = null
  for (const t of trozos.slice(1)) {
    const n = t.split(',').map(Number)
    if (n.length === 4 && n.every((v) => Number.isFinite(v))) recorte = n
    else etiqueta = t
  }
  return { ruta, recorte, etiqueta: etiqueta ?? basename(ruta) }
}

/** Promedio de un rectángulo, ignorando lo transparente (el fondo del render). */
async function colorMedio(imagen, ancho, alto) {
  const region = {
    left: Math.round(ancho * MEJILLA.x),
    top: Math.round(alto * MEJILLA.y),
    width: Math.max(1, Math.round(ancho * MEJILLA.w)),
    height: Math.max(1, Math.round(alto * MEJILLA.h)),
  }
  const { data } = await sharp(imagen)
    .extract(region)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    n++
  }
  if (n === 0) return null
  const medio = [r / n, g / n, b / n].map((v) => Math.round(v))
  const max = Math.max(...medio)
  const min = Math.min(...medio)
  return { rgb: medio, saturacion: max === 0 ? 0 : (max - min) / max }
}

const caras = []
for (const fuente of fuentes) {
  const { ruta, recorte, etiqueta } = partir(fuente)
  let img = sharp(ruta)
  const meta = await img.metadata()

  // Cuántos píxeles de cara trae la imagen *antes* de escalar. Es la mitad del
  // diagnóstico que no se ve mirando la tira: dos caras que en pantalla miden
  // lo mismo pueden venir una de 500 px y otra de 250, y la de 250 no tiene
  // con qué parecerse a nadie de cerca.
  let nativo = [meta.width, meta.height]

  if (recorte) {
    const [fx, fy, fw, fh] = recorte
    const caja = {
      left: Math.round(meta.width * fx),
      top: Math.round(meta.height * fy),
      width: Math.max(1, Math.round(meta.width * fw)),
      height: Math.max(1, Math.round(meta.height * fh)),
    }
    nativo = [caja.width, caja.height]
    img = sharp(ruta).extract(caja)
  }

  // `flatten` no: el render de Blender viene con fondo transparente y aplastarlo
  // contra blanco mete píxeles blancos en la medición de la mejilla.
  let buf
  try {
    buf = await img.resize({ height: ALTO }).png().toBuffer()
  } catch (e) {
    if (/\.heic$/i.test(ruta) || /bad seek|heif/i.test(String(e.message))) {
      console.error(`\n${ruta}\n  sharp no puede decodificar este HEIC.\n`)
      console.error('  Pasalo a JPG con lo que ya trae Windows:\n')
      console.error('    powershell -NoProfile -Command "Add-Type -AssemblyName PresentationCore;')
      console.error('      $s=[IO.File]::OpenRead(\'FOTO.HEIC\');')
      console.error("      $d=[Windows.Media.Imaging.BitmapDecoder]::Create($s,'None','OnLoad');")
      console.error('      $e=New-Object Windows.Media.Imaging.JpegBitmapEncoder;')
      console.error('      $e.QualityLevel=92; $e.Frames.Add($d.Frames[0]);')
      console.error('      $o=[IO.File]::Create(\'FOTO.jpg\'); $e.Save($o); $o.Close()"\n')
      process.exit(1)
    }
    throw e
  }
  const { width, height } = await sharp(buf).metadata()
  const piel = await colorMedio(buf, width, height)
  caras.push({ buf, width, height, etiqueta, piel, nativo })
}

const ancho = caras.reduce((s, c) => s + c.width, 0) + AIRE * (caras.length + 1)
const alto = ALTO + AIRE * 2 + PIE

const capas = []
let x = AIRE
for (const c of caras) {
  capas.push({ input: c.buf, left: x, top: AIRE })
  const texto = c.etiqueta.replace(/[<>&]/g, '')
  capas.push({
    input: Buffer.from(
      `<svg width="${c.width}" height="${PIE}">` +
        `<text x="${c.width / 2}" y="26" font-family="sans-serif" font-size="22"` +
        ` fill="#e8e8e8" text-anchor="middle">${texto}</text></svg>`,
    ),
    left: x,
    top: AIRE * 2 + ALTO,
  })
  x += c.width + AIRE
}

await sharp({
  create: { width: ancho, height: alto, channels: 3, background: { r: 24, g: 24, b: 26 } },
})
  .composite(capas)
  .png()
  .toFile(salida)

console.log(`\n${salida}   ${ancho}x${alto}\n`)
const ancho_etiqueta = Math.max(...caras.map((c) => c.etiqueta.length))
for (const c of caras) {
  if (!c.piel) {
    console.log(`  ${c.etiqueta.padEnd(ancho_etiqueta)}  ${c.nativo[0]}x${c.nativo[1]} px   mejilla sin píxeles opacos`)
    continue
  }
  const [r, g, b] = c.piel.rgb
  console.log(
    `  ${c.etiqueta.padEnd(ancho_etiqueta)}  ` +
      `${String(c.nativo[0]).padStart(4)}x${String(c.nativo[1]).padStart(4)} px` +
      `   mejilla RGB ${String(r).padStart(3)} ${String(g).padStart(3)} ${String(b).padStart(3)}` +
      `   saturación ${c.piel.saturacion.toFixed(3)}`,
  )
}
console.log('\nMiralas juntas. Si la cara ya cambió en la lámina, Rodin no la va a devolver.')
