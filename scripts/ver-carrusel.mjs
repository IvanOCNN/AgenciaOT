// Capturas del carrusel: escritorio y celular, quieto y arrastrando.
import { chromium } from 'playwright'

const URL = process.argv[2] ?? 'http://localhost:4173/'
const SALIDA = process.argv[3]

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })

for (const [nombre, vista] of [
  ['escritorio', { width: 1440, height: 900 }],
  ['celular', { width: 390, height: 844 }],
]) {
  const ctx = await nav.newContext({ viewport: vista, reducedMotion: 'no-preference', deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  const errores = []
  p.on('pageerror', (e) => errores.push(String(e)))
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  await p.goto(URL, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(3000)
  const lienzo = p.locator('canvas[aria-roledescription="carrusel"]')
  await lienzo.scrollIntoViewIfNeeded()
  await p.evaluate(() => {
    const c = document.querySelector('canvas[aria-roledescription="carrusel"]')
    window.scrollBy(0, c.getBoundingClientRect().top - 80)
  })
  await p.waitForTimeout(3500)
  await p.screenshot({ path: `${SALIDA}/${nombre}-quieto.png` })

  const caja = await lienzo.boundingBox()
  const y = caja.y + caja.height / 2
  await p.mouse.move(caja.x + caja.width * 0.6, y)
  await p.mouse.down()
  for (let k = 1; k <= 12; k++) {
    await p.mouse.move(caja.x + caja.width * 0.6 - k * 25, y)
    await p.waitForTimeout(16)
  }
  await p.screenshot({ path: `${SALIDA}/${nombre}-arrastre.png` })
  await p.mouse.up()
  await p.mouse.move(5, 5)
  await p.waitForTimeout(1200)
  await p.screenshot({ path: `${SALIDA}/${nombre}-soltado.png` })
  const ficha = await p.locator('#proyectos h3').first().textContent()
  console.log(nombre, 'ficha:', ficha, 'errores:', errores)
  await ctx.close()
}
await nav.close()
