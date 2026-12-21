/**
 * Capturas de la vista de inspección: el hover, el vuelo, la ficha, el giro y la vuelta.
 *
 *   URL=http://localhost:4184/ node scripts/ver-inspeccion.mjs [carpeta] [lugar] [objeto]
 *
 * Abre `?inspeccion`, viaja a `lugar` (Cocina por omisión: ahí se ve la cocina),
 * busca el objeto (la cafetera por omisión; un póster, `poster-soda`) con `window.__inspeccion.enPantalla` y la recorre. Con
 * `--quieto` emula `prefers-reduced-motion`; con `--video` graba un .webm en la carpeta.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const QUIETO = process.argv.includes('--quieto')
const VIDEO = process.argv.includes('--video')
const [carpeta = 'blender/salida/inspeccion', lugar = 'Cocina', OBJETO = 'cafetera-filtro'] = args
const URL = process.env.URL ?? 'http://localhost:4173/'
mkdirSync(carpeta, { recursive: true })

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({
  viewport: { width: 1600, height: 900 },
  reducedMotion: QUIETO ? 'reduce' : 'no-preference',
  ...(VIDEO ? { recordVideo: { dir: carpeta, size: { width: 1280, height: 720 } } } : {}),
})
const p = await ctx.newPage()
const errores = []
p.on('pageerror', (e) => errores.push(e.message))
p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))

const sep = URL.includes('?') ? '&' : '?'
await p.goto(`${URL}${sep}inspeccion`, { waitUntil: 'domcontentloaded' })
await p.waitForFunction(() => window.__inspeccion, null, { timeout: 40_000 })
if (lugar !== 'Inicio') {
  await p.getByRole('navigation', { name: 'Secciones', exact: true }).getByRole('button', { name: lugar, exact: true }).click()
  await p.waitForTimeout(3500)
}
const sacar = (nombre) => p.screenshot({ path: `${carpeta}/${nombre}.png` })
const estado = () => p.evaluate(() => ({ ...window.__inspeccion.estado, escena: undefined, pedidos: [...window.__inspeccion.estado.pedidos] }))

// PUNTO=x,y lo pisa: de costado, el paralaje corre un póster angosto fuera de su centro.
let punto = process.env.PUNTO
  ? Object.fromEntries(process.env.PUNTO.split(',').map((v, i) => [i ? 'y' : 'x', Number(v)]))
  : await p.evaluate((id) => window.__inspeccion.enPantalla(id), OBJETO)
console.log(OBJETO, 'en pantalla', punto)
await sacar('0-estudio')

// Hover: se pide el modelo y aparece la etiqueta.
const t0 = Date.now()
if (!process.env.PUNTO) {
  // Al mover el cursor desde el menú cambia el paralaje. Medir de nuevo
  // para acertar el centro de piezas angostas junto a un mueble.
  await p.mouse.move(punto.x, punto.y)
  await p.waitForTimeout(1200)
  punto = await p.evaluate((id) => window.__inspeccion.enPantalla(id), OBJETO)
}
await p.mouse.move(punto.x - 20, punto.y - 10)
await p.mouse.move(punto.x, punto.y, { steps: 4 })
await p.waitForTimeout(400)
await sacar('1-hover')
console.log('hover', await estado())

// Clic: vuela. Capturas a mitad de camino y al llegar.
await p.waitForFunction((id) => window.__inspeccion.estado.pedidos.has(id), OBJETO)
await p.mouse.click(punto.x, punto.y)
const llegada = Date.now()
for (const ms of [90, 180, 320]) {
  await p.waitForTimeout(Math.max(0, ms - (Date.now() - llegada)))
  await sacar(`2-vuelo-${ms}`)
}
await p.waitForTimeout(1400)
await sacar('3-ficha')
console.log('abierta', await estado(), 'modelo listo en', Date.now() - t0, 'ms desde el hover')
console.log('foco en', await p.evaluate(() => document.activeElement?.textContent))

// Giro con el mouse, sobre el objeto.
const centro = { x: 1600 * 0.38, y: 450 }
await p.mouse.move(centro.x, centro.y)
await p.mouse.down()
await p.mouse.move(centro.x - 160, centro.y + 50, { steps: 12 })
await p.mouse.up()
await p.waitForTimeout(700)
await sacar('4-girada')

// Esc: vuelve.
await p.keyboard.press('Escape')
await p.waitForTimeout(200)
await sacar('5-volviendo')
await p.waitForTimeout(1500)
await sacar('6-de-vuelta')
console.log('cerrada', await estado())

// Teclado: Tab hasta el botón de la cafetera y Enter.
await p.mouse.move(5, 5)
let encontrado = false
for (let i = 0; i < 20 && !encontrado; i++) {
  await p.keyboard.press('Tab')
  encontrado = await p.evaluate(() => document.activeElement?.textContent?.includes('Mirar de cerca'))
}
console.log('botón por teclado', encontrado)
if (encontrado) {
  await sacar('7-foco-teclado')
  await p.keyboard.press('Enter')
  await p.waitForTimeout(1500)
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  await p.waitForTimeout(600)
  await sacar('8-teclado-abierta')
  await p.keyboard.press('Escape')
  await p.waitForTimeout(300)
  console.log('foco al cerrar', await p.evaluate(() => document.activeElement?.textContent))
}

if (errores.length) console.log('errores:', errores)
await ctx.close()
await nav.close()
