/**
 * Cuenta los píxeles muertos de una captura: puntos casi negros sueltos, mucho
 * más oscuros que lo que los rodea y de no más de `MANCHA` píxeles. Lo oscuro parejo (una sombra, el termo) no
 * cuenta: hace falta que el vecindario sea claro.
 *
 *   node scripts/medir-muertos.mjs captura.png [otra.png…] [--marcar carpeta]
 *
 * Con `--marcar` deja cada captura con los puntos en rojo, para ver dónde caen.
 */
import { mkdirSync } from 'node:fs'
import { basename } from 'node:path'
import sharp from 'sharp'

/** Luma del punto, de 0 a 255, para contarlo como muerto. */
const OSCURO = 24
/** Cuánto más claro tiene que ser el vecindario (su cuartil de abajo). */
const SALTO = 40
/** Radio del vecindario, en píxeles. */
const R = 3
/** Lo más grande que cuenta como punto, en píxeles: más que esto ya es una línea o una sombra. */
const MANCHA = 6

const args = process.argv.slice(2)
const i = args.indexOf('--marcar')
const marcar = i >= 0 ? args.splice(i, 2)[1] : null
if (marcar) mkdirSync(marcar, { recursive: true })

for (const archivo of args) {
  const { data, info } = await sharp(archivo).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const luma = new Float32Array(w * h)
  for (let k = 0; k < w * h; k++) luma[k] = 0.2126 * data[3 * k] + 0.7152 * data[3 * k + 1] + 0.0722 * data[3 * k + 2]
  const muertos = []
  const vecinos = []
  for (let y = R; y < h - R; y++) {
    for (let x = R; x < w - R; x++) {
      const l = luma[y * w + x]
      if (l >= OSCURO) continue
      vecinos.length = 0
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (Math.abs(dx) === R || Math.abs(dy) === R) vecinos.push(luma[(y + dy) * w + x + dx])
      vecinos.sort((a, b) => a - b)
      const fondo = vecinos[vecinos.length >> 2]
      if (fondo - l <= SALTO) continue
      // Suelto: en la ventana de 7 × 7 casi nada más es oscuro. Una línea fina (un marco, una letra) la cruza entera.
      let oscuros = 0
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (luma[(y + dy) * w + x + dx] < fondo - SALTO / 2) oscuros++
      if (oscuros <= MANCHA) muertos.push([x, y])
    }
  }
  // El color dice de dónde sale: negro exacto es un NaN o un cero del shader;
  // el azul de la noche, una grieta por donde se ve el fondo.
  const colores = new Map()
  for (const [x, y] of muertos) {
    const k = 3 * (y * w + x)
    const c = `${data[k]},${data[k + 1]},${data[k + 2]}`
    colores.set(c, (colores.get(c) ?? 0) + 1)
  }
  const comunes = [...colores].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c}×${n}`).join(' ')
  console.log(`${basename(archivo)}: ${muertos.length} píxeles muertos (${((muertos.length / (w * h)) * 1e4).toFixed(2)} por 10.000) ${comunes}`)
  if (marcar) {
    const copia = Buffer.from(data)
    for (const [x, y] of muertos)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const k = 3 * (yy * w + xx)
          copia[k] = 255; copia[k + 1] = 0; copia[k + 2] = 0
        }
    await sharp(copia, { raw: { width: w, height: h, channels: 3 } }).png().toFile(`${marcar}/${basename(archivo)}`)
  }
}
