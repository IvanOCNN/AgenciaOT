/**
 * Cuenta candidatos a píxeles muertos en capturas, sin confundir una sombra
 * pareja con un punto oscuro rodeado de luz.
 *
 *   node scripts/medir-muertos.mjs captura.png [otra.png…] [--marcar carpeta]
 *   node scripts/medir-muertos.mjs captura.png --escala 2 [--marcar carpeta]
 *
 * La medida histórica trabaja en píxeles de pantalla. Con --escala se añade
 * la comparación en la grilla PS1 (2 para 1600 × 900 con búfer de 800 × 450).
 * --region x,y,ancho,alto mide y marca un recorte, sin las fichas o el menú.
 * Sus cuatro valores deben estar alineados a la escala.
 * Rojo: medida histórica; amarillo: sueltos relativos; celeste: pares.
 * La comparación con Post aproxima la luz lineal invirtiendo sRGB; el PNG ya
 * lleva grado, halo, cuantización y HTML. Sirve para comparar criterios, no
 * para reproducir el shader ni atribuirle el origen de un punto.
 */
import { mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const OSCURO = 24
const SALTO = 40
const R = 3
const MANCHA = 6
const RELACION = 0.5
// Evita contar como puntos las variaciones apenas visibles del fondo negro.
const SALTO_RELATIVO = 8

const lumaRGB = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const lineal = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4

/** La medida de la spec del 18/12, para mantener comparable el historial. */
export function medirHistorico(data, w, h) {
  const luma = new Float32Array(w * h)
  for (let k = 0; k < w * h; k++) luma[k] = lumaRGB(data[3 * k], data[3 * k + 1], data[3 * k + 2])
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
      let oscuros = 0
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (luma[(y + dy) * w + x + dx] < fondo - SALTO / 2) oscuros++
      if (oscuros <= MANCHA) muertos.push([x, y])
    }
  }
  return muertos
}

/** Promedia cada bloque de pantalla, sin interpolar con píxeles vecinos. */
export function grilla(data, w, h, escala) {
  if (!Number.isSafeInteger(escala) || escala < 1 || w % escala || h % escala) {
    throw new Error(`La escala debe ser un entero que divida ambas medidas (${w} × ${h}).`)
  }
  const ancho = w / escala, alto = h / escala
  const pantalla = new Float64Array(ancho * alto)
  const luz = new Float64Array(pantalla.length)
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) {
    const k = y * ancho + x
    for (let dy = 0; dy < escala; dy++) for (let dx = 0; dx < escala; dx++) {
      const i = 3 * ((y * escala + dy) * w + x * escala + dx)
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      pantalla[k] += lumaRGB(r, g, b)
      luz[k] += lumaRGB(lineal(r / 255), lineal(g / 255), lineal(b / 255))
    }
    pantalla[k] /= escala ** 2
    luz[k] /= escala ** 2
  }
  return { ancho, alto, pantalla, luz }
}

const vecinosDe = (w) => [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]

/** Compara las tres reglas de Post sobre luma lineal: 0,2/8 (actual),
 * 0,4/8 y 0,4/7 (descartadas en la spec por borrar detalles). */
export function medirShader(luz, w, h) {
  const vecinos = vecinosDe(w)
  const actual = [], ocho = [], siete = []
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x
    let minimo = Infinity, segundo = Infinity
    for (const d of vecinos) {
      const l = luz[k + d]
      if (l < minimo) { segundo = minimo; minimo = l }
      else if (l < segundo) segundo = l
    }
    if (luz[k] < 0.2 * minimo) actual.push(k)
    if (luz[k] < 0.4 * minimo) ocho.push(k)
    if (luz[k] < 0.4 * segundo) siete.push(k)
  }
  return { actual, ocho, siete }
}

/** Una mancha de uno o dos píxeles del búfer, hasta la mitad de luma de
 * TODO su borde exterior (ocho conexiones, incluidas las diagonales). */
export function medirRelativos(luma, w, h) {
  const vecinos = vecinosDe(w)
  const minimo = (k, excluir = -1) => {
    let fondo = Infinity
    for (const d of vecinos) if (k + d !== excluir) fondo = Math.min(fondo, luma[k + d])
    return fondo
  }
  const oscuro = (l, fondo) => l <= RELACION * fondo && fondo - l >= SALTO_RELATIVO
  const sueltos = [], pares = []
  const enPar = new Set()
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x
    if (oscuro(luma[k], minimo(k))) sueltos.push(k)
    // Cuatro direcciones alcanzan para no contar dos veces cada par.
    for (const [dx, dy] of [[1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const xx = x + dx, yy = y + dy
      if (xx < 1 || xx >= w - 1 || yy >= h - 1) continue
      const j = yy * w + xx
      const fondo = Math.min(minimo(k, j), minimo(j, k))
      if (!oscuro(Math.max(luma[k], luma[j]), fondo)) continue
      pares.push([k, j])
      enPar.add(k)
      enPar.add(j)
    }
  }
  return { sueltos: sueltos.filter((k) => !enPar.has(k)), pares }
}

function pintar(data, w, h, x, y, color, radio = 2) {
  for (let dy = -radio; dy <= radio; dy++) for (let dx = -radio; dx <= radio; dx++) {
    const xx = x + dx, yy = y + dy
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
    data.set(color, 3 * (yy * w + xx))
  }
}

async function medirArchivo(archivo, escala, marcar, region) {
  const imagen = sharp(archivo)
  if (region) imagen.extract(region)
  const { data, info } = await imagen.toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const muertos = medirHistorico(data, w, h)
  // El RGB ayuda a localizar el problema, pero el negro exacto tampoco
  // demuestra un NaN; puede ser una sombra, geometría o la cuantización.
  const colores = new Map()
  for (const [x, y] of muertos) {
    const k = 3 * (y * w + x)
    const c = `${data[k]},${data[k + 1]},${data[k + 2]}`
    colores.set(c, (colores.get(c) ?? 0) + 1)
  }
  const comunes = [...colores].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c}×${n}`).join(' ')
  console.log(`${basename(archivo)}: ${muertos.length} píxeles muertos (${((muertos.length / (w * h)) * 1e4).toFixed(2)} por 10.000) ${comunes}`)
  const copia = marcar ? Buffer.from(data) : null
  if (escala !== null) {
    const { ancho, alto, pantalla, luz } = grilla(data, w, h, escala)
    const { sueltos, pares } = medirRelativos(pantalla, ancho, alto)
    const { actual, ocho, siete } = medirShader(luz, ancho, alto)
    console.log(`  Grilla ${ancho} × ${alto}: ${sueltos.length} sueltos, ${pares.length} pares; Post aproximado (0,2/8: ${actual.length}; 0,4/8: ${ocho.length}; 0,4/7: ${siete.length})`)
    if (copia) {
      const punto = (k, color) => pintar(copia, w, h, (k % ancho) * escala + Math.floor(escala / 2), Math.floor(k / ancho) * escala + Math.floor(escala / 2), color, Math.max(2, escala))
      for (const k of sueltos) punto(k, [255, 255, 0])
      for (const k of new Set(pares.flat())) punto(k, [0, 255, 255])
    }
  }
  if (copia) {
    for (const [x, y] of muertos) pintar(copia, w, h, x, y, [255, 0, 0])
    await sharp(copia, { raw: { width: w, height: h, channels: 3 } }).png().toFile(join(marcar, basename(archivo)))
  }
}

async function main(args) {
  const opcion = (nombre) => {
    const i = args.indexOf(nombre)
    if (i < 0) return null
    const valor = args[i + 1]
    if (!valor || valor.startsWith('--')) throw new Error(`Falta el valor de ${nombre}`)
    args.splice(i, 2)
    return valor
  }
  const marcar = opcion('--marcar')
  const escalaCruda = opcion('--escala')
  const escala = escalaCruda === null ? null : Number(escalaCruda)
  if (escala !== null && (!Number.isSafeInteger(escala) || escala < 1)) throw new Error('La escala debe ser un entero positivo')
  const regionCruda = opcion('--region')
  let region = null
  if (regionCruda !== null) {
    const partes = regionCruda.split(',').map(Number)
    const [left, top, width, height] = partes
    if (partes.length !== 4 || partes.some((n) => !Number.isSafeInteger(n) || n < 0 || n % (escala ?? 1)) || !width || !height) {
      throw new Error('La región debe ser x,y,ancho,alto, con tamaño positivo y alineada a la escala')
    }
    region = { left, top, width, height }
  }
  if (!args.length || args.some((a) => a.startsWith('--'))) throw new Error('Uso: medir-muertos.mjs captura.png […] [--escala N] [--region x,y,ancho,alto] [--marcar carpeta]')
  if (marcar) mkdirSync(marcar, { recursive: true })
  for (const archivo of args) await medirArchivo(archivo, escala, marcar, region)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2))
}
