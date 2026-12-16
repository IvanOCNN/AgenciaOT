/**
 * Deja las tres texturas de un personaje v3 listas para la web.
 *
 * **Por qué no es el mismo script que `preparar-texturas-gente.mjs`.** Aquél
 * resuelve un defecto de los v2 que acá no existe: sus texturas venían de Rodin
 * como JPEG muy comprimido y había que sacarles la grilla de bloques. Las de los
 * v3 salen en PNG, sin pérdida. El problema de estas es otro: **pesan 15 MB por
 * persona** y hay tres mapas en vez de uno, cada uno con su propia regla.
 *
 * Qué le toca a cada mapa, y por qué:
 *
 * - **albedo** → WebP con pérdida. Es color que alguien mira; la pérdida de
 *   WebP a calidad alta no se ve a cuatro metros.
 * - **normal** → WebP **sin pérdida**. No es color: son tres canales que
 *   guardan una dirección, y el error de una compresión con pérdida se lee como
 *   relieve sucio.
 *
 *   **Y con pérdida el error no se arregla pagando calidad.** Barriendo el
 *   normal de Fabricio a 1024:
 *
 *   ```
 *   q80     79 KB   2,08°        q98    228 KB   1,48°
 *   q90    124 KB   1,71°        q100   257 KB   1,44°
 *   q95    178 KB   1,55°        sin pérdida   779 KB   0,00°
 *   ```
 *
 *   De q80 a q100 el archivo se triplica y el error baja medio grado: se queda
 *   clavado en 1,44° y no pasa de ahí. No es la cuantización, es que el WebP con
 *   pérdida pasa a YUV con el croma a la mitad de resolución, y en un normal map
 *   el croma **son** las componentes X e Y del vector. Subir la calidad afina lo
 *   que ya se tiró. Por eso acá no hay término medio: o sin pérdida, o el mapa no
 *   sirve.
 *
 *   Lo que cuesta, medido sobre el mismo archivo:
 *
 *   ```
 *          webp sin pérdida    VRAM como RGBA
 *    512        253 KB             1,3 MB
 *   1024        779 KB             5,3 MB
 *   2048      2.347 KB            21,3 MB
 *   ```
 *
 *   **La respuesta de verdad es KTX2 con UASTC**, que viaja comprimido y llega
 *   comprimido a la GPU en vez de descomprimirse a RGBA. Ya está escrito en
 *   `scripts/texturas-ktx2.mjs`, que justamente manda los normales por `uastc`;
 *   lo único que falta es tener `ktx` en el PATH (KTX-Software de Khronos, hoy
 *   no está instalado en esta máquina). Mientras tanto, 1024 sin pérdida.
 * - **roughness** → un solo canal, en gris. Rodin lo entrega en RGB con los tres
 *   canales iguales: guardar los tres es pagar el triple por nada.
 *
 * **El lado sale de medir, no de elegir un número redondo.** `ver-caras.py` dice
 * qué parte del atlas se lleva la cabeza —entre 7,7% y 8,7% en los tres— así que
 * un atlas de 1024 le deja a la cabeza unos 290 px de lado y uno de 2048, 585.
 * Hoy alcanza con 1024: la lámina que generó la textura le dio a la cara 200 px,
 * o sea que por encima de eso no hay información, sólo interpolación. El día que
 * la cara entre a Rodin con resolución de verdad, este número sube a 2048 y es
 * cambiar una constante.
 *
 *   node scripts/preparar-texturas-v3.mjs                 # los tres
 *   node scripts/preparar-texturas-v3.mjs fabricio        # uno
 *
 * Lee de `origen/horneado/` y escribe en `public/models/<quien>-v3/`.
 */
import sharp from 'sharp'
import { existsSync, mkdirSync, statSync } from 'node:fs'

const GENTE = ['fabricio', 'ivan', 'nilo']

/** Ver el párrafo del lado, arriba. */
const LADO = 1024

/**
 * Cuánto se tuerce una normal al comprimirla, en grados.
 *
 * Es la medida que decide si el normal map puede ir con pérdida. Un normal map
 * guarda un vector por píxel; comprimirlo no "se ve borroso", **apunta para
 * otro lado**, y eso en una superficie iluminada se lee como suciedad. El
 * número es el ángulo medio entre la normal original y la comprimida.
 *
 * Bajo medio grado no se ve nada. Arriba de dos, la ropa empieza a tener
 * manchas que no están en la geometría.
 */
async function errorDeNormal(original, comprimida) {
  const a = await sharp(original).resize(LADO, LADO, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true })
  const b = await sharp(comprimida).raw().toBuffer({ resolveWithObject: true })
  const canalesA = a.info.channels
  const canalesB = b.info.channels
  let suma = 0
  let n = 0
  for (let i = 0; i < a.info.width * a.info.height; i++) {
    const va = [0, 1, 2].map((c) => (a.data[i * canalesA + c] / 255) * 2 - 1)
    const vb = [0, 1, 2].map((c) => (b.data[i * canalesB + c] / 255) * 2 - 1)
    const la = Math.hypot(...va)
    const lb = Math.hypot(...vb)
    if (la < 0.2 || lb < 0.2) continue
    const punto = (va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]) / (la * lb)
    suma += Math.acos(Math.min(1, Math.max(-1, punto)))
    n++
  }
  return n === 0 ? 0 : ((suma / n) * 180) / Math.PI
}

const kb = (n) => (n / 1024).toFixed(0).padStart(6)
const quienes = process.argv.slice(2).length ? process.argv.slice(2) : GENTE

for (const quien of quienes) {
  const carpeta = `public/models/${quien}-v3`
  if (!existsSync(carpeta)) mkdirSync(carpeta, { recursive: true })

  const albedo = `origen/horneado/${quien}-albedo.png`
  const normal = `origen/horneado/${quien}-normal.png`
  const rough = `origen/horneado/${quien}-roughness.png`
  if (!existsSync(albedo)) {
    console.log(`${quien}: no está ${albedo}, lo salteo`)
    continue
  }

  console.log(`\n${quien}`)

  const salidaAlbedo = `${carpeta}/${quien}-albedo.webp`
  await sharp(albedo).resize(LADO, LADO, { kernel: 'lanczos3' }).webp({ quality: 90 }).toFile(salidaAlbedo)
  console.log(`  albedo     ${kb(statSync(albedo).size)} KB → ${kb(statSync(salidaAlbedo).size)} KB`)

  if (existsSync(normal)) {
    const salidaNormal = `${carpeta}/${quien}-normal.webp`
    await sharp(normal).resize(LADO, LADO, { kernel: 'lanczos3' }).webp({ lossless: true }).toFile(salidaNormal)
    // Se mide igual aunque la respuesta esperada sea cero: es lo que avisa si
    // alguna vez alguien le saca el `lossless` al llamado de arriba.
    const grados = await errorDeNormal(normal, salidaNormal)
    console.log(
      `  normal     ${kb(statSync(normal).size)} KB → ${kb(statSync(salidaNormal).size)} KB` +
        `   error ${grados.toFixed(2)}°` +
        (grados > 0.5 ? '  ← esto no es sin pérdida, revisar' : ''),
    )
  }

  if (existsSync(rough)) {
    const salidaRough = `${carpeta}/${quien}-roughness.webp`
    // Un canal: Rodin lo entrega en RGB con los tres iguales.
    await sharp(rough)
      .resize(LADO, LADO, { kernel: 'lanczos3' })
      .greyscale()
      .webp({ quality: 88 })
      .toFile(salidaRough)
    console.log(`  roughness  ${kb(statSync(rough).size)} KB → ${kb(statSync(salidaRough).size)} KB   un canal`)
  }
}

console.log(
  '\nPara que la escena los use hay que agregar `normalPath` y `roughnessPath`' +
    '\nen src/data/team.ts. CharacterModel ya los acepta, los dos opcionales.',
)
