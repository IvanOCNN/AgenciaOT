/**
 * Arma `origen/texturas/posters.png`, la lámina de 512 × 512 con todos los
 * pósters del estudio. Dónde cae cada uno lo dice `POSTERS`, en `texturas.py`.
 *
 *   node scripts/posters.mjs [--ver]
 *
 * - **Los de artistas** que eligió Fabri: los cuatro de la fila de arriba y
 *   Soda Stereo, cuadrado y más grande. Salen de `origen/posters/`, recortados
 *   a su rectángulo y llevados a 24 colores con trama, como un CLUT de la
 *   consola. Son imágenes de terceros.
 * - **El resto, los de programación**, propios: `scripts/posters/lamina.html`,
 *   que se saca con el navegador. Cada píxel va al color más cercano de la
 *   paleta de su póster: así no queda suavizado en el borde de la letra.
 *
 * `--ver` deja además `blender/salida/posters/lamina-x2.png`, para mirarla.
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const LADO = 512
const SALIDA = 'origen/texturas/posters.png'

/**
 * Los de artistas: archivo, qué parte de la imagen es el póster (izquierda,
 * arriba, ancho, alto), sin marco ni paspartú, y dónde va en la lámina; sin
 * `en`, su columna en la fila de arriba.
 */
const ARTISTAS = [
  { archivo: 'beatles.png', recorte: [54, 28, 400, 544] },
  // Su fondo es azul marino casi negro: se levanta más que los otros.
  { archivo: 'king-of-pop.png', piso: 0.26 },
  { archivo: 'nirvana.webp' },
  { archivo: 'bieber.png' },
  // La tapa del primer disco, sobre la estantería del frente: va donde estaban "Hola, mundo" y el 404.
  { archivo: 'soda-stereo.webp', en: [0, 192, 256, 256] },
]
const ANCHO = 128
const ALTO = 192
/**
 * Cuánto se levanta el negro. Un póster con fondo negro, colgado en un rincón
 * con poca luz, se leía como un agujero en la pared: ver specs/escena.md,
 * "Nada es negro de verdad".
 */
const PISO = 0.16

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))

const lamina = Buffer.alloc(LADO * LADO * 3, 128)
const poner = (x, y, ancho, alto, rgb) => {
  for (let j = 0; j < alto; j++) rgb.copy(lamina, ((y + j) * LADO + x) * 3, j * ancho * 3, (j + 1) * ancho * 3)
}

// ── Los de artistas ───────────────────────────────────────────────────────
for (const [i, { archivo, recorte, piso = PISO, en = [i * ANCHO, 0, ANCHO, ALTO] }] of ARTISTAS.entries()) {
  const [x, y, ancho, alto] = en
  let img = sharp(`origen/posters/${archivo}`).removeAlpha()
  if (recorte) img = img.extract({ left: recorte[0], top: recorte[1], width: recorte[2], height: recorte[3] })
  const chico = await img
    .resize(ancho, alto, { fit: 'cover', kernel: 'lanczos3' })
    .linear(1 - piso, piso * 255)
    .modulate({ saturation: 1.15 })
    .png()
    .toBuffer()
  // A paleta corta, con trama: lo que le da el aire de textura de consola.
  const paleta = await sharp(chico).png({ palette: true, colours: 24, dither: 0.6 }).toBuffer()
  poner(x, y, ancho, alto, await sharp(paleta).removeAlpha().raw().toBuffer())
}

// ── Los de programación ───────────────────────────────────────────────────
const nav = await chromium.launch()
const p = await (await nav.newContext({ viewport: { width: LADO, height: LADO }, deviceScaleFactor: 1 })).newPage()
await p.goto(pathToFileURL(resolve('scripts/posters/lamina.html')).href)
await p.waitForSelector('body[data-lista]')
const cuadros = await p.$$eval('.p', (es) =>
  es.map((e) => {
    const r = e.getBoundingClientRect()
    return { id: e.id, x: r.x, y: r.y, ancho: r.width, alto: r.height, paleta: e.dataset.paleta.split(' ') }
  }),
)
const captura = await sharp(await p.screenshot()).removeAlpha().raw().toBuffer()
await nav.close()

for (const { id, x, y, ancho, alto, paleta } of cuadros) {
  const colores = paleta.map(hex)
  const rgb = Buffer.alloc(ancho * alto * 3)
  for (let j = 0; j < alto; j++) {
    for (let i = 0; i < ancho; i++) {
      const o = ((y + j) * LADO + x + i) * 3
      let mejor = 0
      let menor = Infinity
      for (const [k, c] of colores.entries()) {
        const d = (captura[o] - c[0]) ** 2 + (captura[o + 1] - c[1]) ** 2 + (captura[o + 2] - c[2]) ** 2
        if (d < menor) [menor, mejor] = [d, k]
      }
      rgb.set(colores[mejor], (j * ancho + i) * 3)
    }
  }
  poner(x, y, ancho, alto, rgb)
  console.log(`  ${id.padEnd(10)} ${ancho} × ${alto} en (${x}, ${y}), ${colores.length} colores`)
}

const png = sharp(lamina, { raw: { width: LADO, height: LADO, channels: 3 } })
await png.clone().png({ compressionLevel: 9 }).toFile(SALIDA)
console.log(`${SALIDA}  ${LADO} × ${LADO}`)
if (process.argv.includes('--ver')) {
  mkdirSync('blender/salida/posters', { recursive: true })
  await png.clone().resize(LADO * 2, LADO * 2, { kernel: 'nearest' }).png().toFile('blender/salida/posters/lamina-x2.png')
}
