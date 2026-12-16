/**
 * Le saca el bloqueo de JPEG a las texturas de la gente y las pasa a WebP.
 *
 * **El defecto.** Fabricio lo vio antes que nadie: "el personaje que tiene gorra
 * tiene los píxeles bugeados". No era el modelo ni el material: eran las
 * texturas, que salieron de Rodin comprimidas a muy baja calidad. `nilo` pesa
 * **79 KB para 2048×2048** y `joaquin` 96, contra los 336 de `ivan`.
 *
 * Se puede medir sin mirar. JPEG comprime en bloques de 8×8, así que cuando
 * aprieta de más las juntas de esos bloques quedan con más contraste que el
 * interior. Comparando el salto medio entre píxeles vecinos **en el borde de
 * bloque** contra el de **adentro**:
 *
 *   fabricio  2,46
 *   ivan      3,49
 *   joaquin   9,46
 *   nilo     10,04   ← la gorra
 *
 * Diez a uno es una grilla de 8 píxeles dibujada sobre la cara.
 *
 * **Qué hace este paso, y qué no.** No recupera nada: lo que el JPEG tiró no
 * vuelve. Lo que hace es **no arrastrar el defecto**:
 *
 *   1. Baja a 1024 con Lanczos. Cada bloque de 8×8 pasa a 4×4 y el promediado
 *      se come la mitad de la grilla. No se pierde detalle real: estos cuerpos
 *      se ven a cuatro metros y ocupan doscientos píxeles de alto, así que la
 *      GPU ya estaba leyendo un mip de 256. De paso, la VRAM de los cuatro baja
 *      de 64 MB a 16.
 *   2. Un desenfoque de sigma 0,5 — menos de un píxel. Alcanza para las juntas
 *      que sobreviven a la bajada y no toca los rasgos, que ocupan decenas.
 *   3. WebP con calidad 92, que a esta altura ya no agrega pérdida propia.
 *
 * **Lo que sí arreglaría esto de verdad** es reexportar las texturas desde los
 * .glb originales de Rodin, que son de 15 a 45 MB y viven fuera del repo. El
 * día que aparezcan, este script se corre igual pero partiendo de ellas.
 *
 *   node scripts/preparar-texturas-gente.mjs
 */
import sharp from 'sharp'
import { statSync } from 'node:fs'

const GENTE = ['fabricio', 'ivan', 'joaquin', 'nilo']

/** A cuánto se bajan. Ver el punto 1 de arriba. */
// 512 y no 1024: con el look PS1 una cara ocupa unos pocos píxeles.
const LADO = 512

/**
 * Cuánto desenfoque le toca a cada uno, en píxeles de sigma.
 *
 * **Se decide por lo medido y no por un número fijo.** Con 0,5 parejo para los
 * cuatro, el bloqueo de `nilo` bajaba de 10 a 5,1 —mejor, pero todavía el doble
 * que el de `ivan`— mientras que a `ivan`, que no lo necesitaba, se lo aplicaba
 * igual. Escalando con el defecto, al que tiene la grilla marcada se le da más y
 * al que está limpio casi nada.
 *
 * El techo es 1,2 y no más: estos cuerpos se ven a cuatro metros y ocupan unos
 * doscientos píxeles de alto sobre una textura de 1024, así que la GPU lee
 * alrededor del mip de 256. Un sigma de uno a esa escala no se ve; de tres, sí.
 */
function cuantoSuavizar(bloqueo) {
  return Math.min(1.2, Math.max(0.3, (bloqueo - 2.4) * 0.16))
}

/**
 * Cuánto salta el color en el borde de un bloque de 8 contra adentro.
 *
 * Es la medida del defecto, y está acá para poder decir si el arreglo sirvió en
 * vez de mirarlo y opinar. Uno es "no hay bloqueo"; diez es una grilla.
 */
async function bloqueo(ruta) {
  const { data, info } = await sharp(ruta).greyscale().raw().toBuffer({ resolveWithObject: true })
  let borde = 0
  let nBorde = 0
  let dentro = 0
  let nDentro = 0
  for (let y = 8; y < info.height - 8; y++) {
    for (let x = 8; x < info.width - 8; x++) {
      const salto = Math.abs(data[y * info.width + x] - data[y * info.width + x - 1])
      if (x % 8 === 0) {
        borde += salto
        nBorde++
      } else {
        dentro += salto
        nDentro++
      }
    }
  }
  return borde / nBorde / (dentro / nDentro)
}

const kb = (n) => (n / 1024).toFixed(0).padStart(5)

for (const quien of GENTE) {
  const origen = `origen/texturas/${quien}-textura.jpg`
  const destino = `public/models/${quien}-v2/${quien}-textura.webp`

  const antes = await bloqueo(origen)
  const suave = cuantoSuavizar(antes)
  await sharp(origen)
    .resize(LADO, LADO, { kernel: 'lanczos3' })
    .blur(suave)
    .webp({ quality: 92 })
    .toFile(destino)
  const despues = await bloqueo(destino)

  console.log(
    `${quien.padEnd(10)} ${kb(statSync(origen).size)} KB → ${kb(statSync(destino).size)} KB · ` +
      `bloqueo ${antes.toFixed(2)} → ${despues.toFixed(2)} (sigma ${suave.toFixed(2)})`,
  )
}
