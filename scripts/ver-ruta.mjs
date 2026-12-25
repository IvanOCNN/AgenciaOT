/**
 * Capturas de RUTA 12: Gamer con su señal, el botón al tocar el monitor, el
 * menú, la largada, la carrera con teclado, la pausa, el celular apaisado con
 * los botones y la vuelta al estudio con Esc. Mide los cuadros jugando.
 *
 *   URL=http://localhost:4190/ node scripts/ver-ruta.mjs [carpeta]
 *
 * Usa `window.__ruta` (dónde cae el monitor) y `window.__juegoRuta` (la
 * partida). Ver `specs/ruta.md`.
 */
import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'

const [carpeta = 'blender/salida/ruta'] = process.argv.slice(2)
const URL = process.env.URL ?? 'http://localhost:4190/'
mkdirSync(carpeta, { recursive: true })
const ARGS = ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist']

const nav = await chromium.launch({ args: ARGS })
const errores = []
const vigilar = (p) => {
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
}

const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, locale: 'es-AR', reducedMotion: 'no-preference' })
const p = await ctx.newPage()
vigilar(p)
const sacar = (nombre, pagina = p) => pagina.screenshot({ path: `${carpeta}/${nombre}.png` })
const estado = (pagina = p) =>
  pagina.evaluate(() => {
    const j = window.__juegoRuta.partida
    const c = j.carrera
    return { fase: j.fase, carrera: c.fase, pos: c.yo.pos.toFixed(1), x: c.yo.x.toFixed(2), v: c.yo.v.toFixed(1), t: c.t.toFixed(1) }
  })
const irAGamer = async (pagina, tactil = false) => {
  const movil = pagina.viewportSize().width < 900
  const dialogo = pagina.locator('dialog#menu-movil[open]')
  if (movil) {
    const abrir = pagina.locator('button[aria-label="Abrir menú"]')
    if (tactil) await abrir.tap({ timeout: 60_000 })
    else await abrir.click({ timeout: 60_000 })
    await dialogo.waitFor({ state: 'visible' })
  }
  const menu = movil ? dialogo : pagina.locator('nav[aria-label="Secciones"]:visible')
  const boton = menu.locator('button[data-lugar="gamer"]')
  if (tactil) await boton.tap({ timeout: 60_000 })
  else await boton.click({ timeout: 60_000 })
  if (movil) await dialogo.waitFor({ state: 'hidden' })
  // La zona del monitor se monta recién al entrar en Gamer.
  await pagina.waitForFunction(() => window.__ruta, null, { timeout: 40_000 })
  await pagina.locator('.ruta-oferta-fija').waitFor({ state: 'visible' })
}

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await irAGamer(p)
await p.waitForTimeout(3500)
await sacar('0-gamer')

const monitor = await p.evaluate(() => window.__ruta.enPantalla())
console.log('monitor en pantalla', monitor)
await p.mouse.move(monitor.x, monitor.y)
await p.waitForTimeout(300)
console.log('cursor', await p.evaluate(() => document.querySelector('canvas')?.style.cursor))
await p.mouse.click(monitor.x, monitor.y)
await p.locator('.ruta-oferta').waitFor({ state: 'visible' })
await sacar('1-oferta')

await p.locator('.ruta-oferta').click()
await p.waitForFunction(() => window.__juegoRuta, null, { timeout: 10_000 })
await p.waitForTimeout(1500)
await sacar('2-menu')
console.log('foco en', await p.evaluate(() => document.activeElement?.textContent))

await p.keyboard.press('Enter')
await p.waitForTimeout(1200)
await sacar('3-largada')
await p.keyboard.down('ArrowUp')
await p.waitForTimeout(6000)
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(500)
await sacar('4-corriendo')
await p.keyboard.up('ArrowRight')
console.log('corriendo', await estado())

const fps = await p.evaluate(
  () =>
    new Promise((listo) => {
      let n = 0
      const t0 = performance.now()
      const vuelta = () => (++n, performance.now() - t0 < 3000 ? requestAnimationFrame(vuelta) : listo((n * 1000) / (performance.now() - t0)))
      requestAnimationFrame(vuelta)
    }),
)
console.log('fps jugando', fps.toFixed(1))
await p.keyboard.up('ArrowUp')

await p.keyboard.press('p')
await p.waitForTimeout(300)
await sacar('5-pausa')
await p.keyboard.press('Escape')
await p.waitForTimeout(1500)
await sacar('6-de-vuelta')
console.log('abierto después de Esc', await p.evaluate(() => Boolean(window.__juegoRuta)))

// Celular apaisado, con los botones.
const cel = await nav.newContext({ ...devices['Pixel 7 landscape'], locale: 'es-AR', reducedMotion: 'no-preference' })
const q = await cel.newPage()
vigilar(q)
await q.goto(URL, { waitUntil: 'domcontentloaded' })
await irAGamer(q, true)
await q.locator('.ruta-oferta-fija').tap()
await q.waitForFunction(() => window.__juegoRuta, null, { timeout: 10_000 })
await q.waitForTimeout(500)
await sacar('7-celular-menu', q)
await q.getByRole('button', { name: /Correr/ }).tap()
await q.waitForTimeout(5000)
const der = await q.getByRole('button', { name: 'Doblar a la derecha' }).boundingBox()
const cdp = await cel.newCDPSession(q)
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: der.x + der.width / 2, y: der.y + der.height / 2 }] })
await q.waitForTimeout(600)
await sacar('8-celular-corriendo', q)
console.log('celular', await estado(q))
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

// Celular parado: el cuadro apaisado arriba y los botones abajo.
const parado = await nav.newContext({ ...devices['Pixel 7'], locale: 'es-AR', reducedMotion: 'no-preference' })
const r = await parado.newPage()
vigilar(r)
await r.goto(URL, { waitUntil: 'domcontentloaded' })
await irAGamer(r, true)
await r.locator('.ruta-oferta-fija').tap()
await r.waitForFunction(() => window.__juegoRuta, null, { timeout: 10_000 })
await r.getByRole('button', { name: /Correr/ }).tap()
await r.waitForTimeout(4500)
await sacar('9-celular-parado', r)

console.log(errores.length ? `errores:\n${errores.join('\n')}` : 'sin errores en consola')
await nav.close()
