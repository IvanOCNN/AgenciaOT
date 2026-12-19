/**
 * Pasa el cursor por toda la escena desde cada lugar y avisa si el estudio se
 * pone negro: cuenta, por captura, qué parte del cuadro es casi negra.
 *
 *   pnpm exec vite build --outDir blender/salida/mouse/dist
 *   node scripts/con-preview.mjs blender/salida/mouse/dist -- node scripts/barrer-mouse.mjs
 *
 * Deja en `SALIDA` la captura de cada lugar sin cursor y la peor con cursor.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SALIDA = process.env.SALIDA ?? 'blender/salida/mouse'
const PANTALLA = { width: 1600, height: 900 }
/** Grilla del barrido: columnas × filas. */
const [COLS, FILAS] = (process.env.GRILLA ?? '8,5').split(',').map(Number)

mkdirSync(SALIDA, { recursive: true })

/** Qué parte de la imagen tiene luma < 12/255. */
async function casiNegro(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let n = 0
  for (let i = 0; i < data.length; i += info.channels) {
    if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] < 12) n++
  }
  return n / (info.width * info.height)
}

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: PANTALLA, reducedMotion: 'no-preference' })
const p = await ctx.newPage()
const errores = []
p.on('pageerror', (e) => errores.push(e.message))
p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
await p.goto(URL + (process.env.QUERY ?? ''), { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(14_000)

const menu = p.locator('nav[aria-label="Secciones"]')
const botones = menu.locator('button[data-lugar]')
const n = await botones.count()
let peorTotal = 0
for (let i = 0; i < n; i++) {
  const id = await botones.nth(i).getAttribute('data-lugar')
  if (i > 0) {
    await botones.nth(i).click()
    await p.waitForTimeout(3_500)
  }
  await p.mouse.move(5, PANTALLA.height - 5)
  await p.waitForTimeout(600)
  const base = await p.screenshot()
  const negroBase = await casiNegro(base)
  await sharp(base).toFile(`${SALIDA}/${id}-quieto.png`)
  let peor = { negro: 0, x: 0, y: 0, png: base }
  for (let f = 0; f < FILAS; f++) {
    for (let c = 0; c < COLS; c++) {
      const x = Math.round(((c + 0.5) / COLS) * PANTALLA.width)
      const y = Math.round(((f + 0.5) / FILAS) * (PANTALLA.height - 120)) + 60
      await p.mouse.move(x, y)
      await p.waitForTimeout(250)
      const png = await p.screenshot()
      const negro = await casiNegro(png)
      if (negro > peor.negro) peor = { negro, x, y, png }
    }
  }
  await sharp(peor.png).toFile(`${SALIDA}/${id}-peor.png`)
  peorTotal = Math.max(peorTotal, peor.negro - negroBase)
  console.log(`${id}: quieto ${(negroBase * 100).toFixed(1)}% · peor con cursor ${(peor.negro * 100).toFixed(1)}% en ${peor.x},${peor.y}`)
}
if (errores.length) console.log('errores:\n  ' + [...new Set(errores)].join('\n  '))
console.log(`suba máxima de negro con el cursor: ${(peorTotal * 100).toFixed(1)} puntos`)
await nav.close()
