/**
 * Capturas del pool: la mesa en el estudio, el botón, el menú, el saque, el
 * taco con la guía, la bola rodando, el turno de la compu, el celular parado
 * y la vuelta al estudio con Esc.
 *
 *   URL=http://localhost:4173/ node scripts/ver-pool.mjs [carpeta]
 *
 * Usa `window.__pool` (dónde cae la mesa en pantalla) y `window.__juegoPool`
 * (el motor, y dónde cae un punto de la mesa). Ver `specs/pool.md`.
 */
import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'

const [carpeta = 'blender/salida/pool'] = process.argv.slice(2)
const URL = process.env.URL ?? 'http://localhost:4173/'
mkdirSync(carpeta, { recursive: true })
const ARGS = ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist']

const nav = await chromium.launch({ args: ARGS })
const errores = []
const vigilar = (p) => {
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
}

// Escritorio.
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, locale: 'es-AR', reducedMotion: 'no-preference' })
const p = await ctx.newPage()
vigilar(p)
const sacar = (nombre, pagina = p) => pagina.screenshot({ path: `${carpeta}/${nombre}.png` })
const motor = (pagina = p) => pagina.evaluate(() => {
  const m = window.__juegoPool.motor
  return { fase: m.fase, turno: m.partida.turno, aviso: m.partida.aviso, grupos: m.partida.grupos }
})
const irAPool = async (pagina, tactil = false) => {
  const movil = pagina.viewportSize().width < 900
  const dialogo = pagina.locator('dialog#menu-movil[open]')
  if (movil) {
    const abrir = pagina.locator('button[aria-label="Abrir menú"]')
    if (tactil) await abrir.tap({ timeout: 60_000 })
    else await abrir.click({ timeout: 60_000 })
    await dialogo.waitFor({ state: 'visible' })
  }
  const menu = movil ? dialogo : pagina.locator('nav[aria-label="Secciones"]:visible')
  const boton = menu.locator('button[data-lugar="pool"]')
  if (tactil) await boton.tap({ timeout: 60_000 })
  else await boton.click({ timeout: 60_000 })
  if (movil) await dialogo.waitFor({ state: 'hidden' })
  // La zona de la mesa se monta recién al entrar en Pool.
  await pagina.waitForFunction(() => window.__pool, null, { timeout: 40_000 })
  await pagina.locator('.pool-oferta-fija').waitFor({ state: 'visible' })
}

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await irAPool(p)
await p.waitForTimeout(3500)
await sacar('0-estudio')

const mesa = await p.evaluate(() => window.__pool.enPantalla())
console.log('mesa en pantalla', mesa)
await p.mouse.move(mesa.x, mesa.y)
await p.waitForTimeout(300)
await p.mouse.click(mesa.x, mesa.y)
await p.locator('.pool-oferta').waitFor({ state: 'visible' })
await sacar('1-oferta')

await p.locator('.pool-oferta').click()
await p.waitForFunction(() => window.__juegoPool, null, { timeout: 10_000 })
await p.waitForTimeout(500)
await sacar('2-menu')
console.log('foco en', await p.evaluate(() => document.activeElement?.textContent))

await p.getByRole('button', { name: 'Contra la compu' }).click()
await p.waitForTimeout(300)
await sacar('3-saque')
console.log(await motor())

// Se acomoda la blanca un poco más abajo, y Listo.
const blanca = await p.evaluate(() => window.__juegoPool.enPantalla(220, 300))
await p.mouse.move(blanca.x, blanca.y)
await p.mouse.down()
await p.mouse.move(blanca.x + 4, blanca.y - 30, { steps: 5 })
await p.mouse.up()
await p.getByRole('button', { name: /Listo/ }).click()

// Arrastrar desde la blanca hacia atrás: aparece el taco, la guía y la barra.
const desde = await p.evaluate(() => {
  const b = window.__juegoPool.motor.blanca
  return window.__juegoPool.enPantalla(b.x, b.y)
})
await p.mouse.move(desde.x, desde.y)
await p.mouse.down()
await p.mouse.move(desde.x - 120, desde.y + 6, { steps: 10 })
await p.waitForTimeout(200)
await sacar('4-apuntando')
await p.mouse.move(desde.x - 190, desde.y + 9, { steps: 6 })
await p.mouse.up()
await p.waitForTimeout(250)
await sacar('5-saque-rodando')
await p.waitForFunction(() => ['pensando', 'apuntar', 'colocar', 'fin'].includes(window.__juegoPool.motor.fase), null, { timeout: 30_000 })
console.log('después del saque', await motor())
await p.waitForTimeout(1200)
await sacar('6-despues')

// Si le toca a la compu, se la mira apuntar.
if ((await motor()).fase === 'pensando') {
  await p.waitForTimeout(1300)
  await sacar('7-compu-apunta')
}

// Medir cuadros del juego: el estudio está pausado.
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

await p.keyboard.press('Escape')
await p.waitForTimeout(1500)
await sacar('8-de-vuelta')
console.log('jugando después de Esc', await p.evaluate(() => Boolean(window.__juegoPool)))

// Celular parado, con el dedo.
const cel = await nav.newContext({ ...devices['Pixel 7'], locale: 'es-AR', reducedMotion: 'no-preference' })
const q = await cel.newPage()
vigilar(q)
await q.goto(URL, { waitUntil: 'domcontentloaded' })
await irAPool(q, true)
await q.locator('.pool-oferta-fija').tap()
await q.waitForFunction(() => window.__juegoPool, null, { timeout: 10_000 })
await q.getByRole('button', { name: '2 jugadores' }).tap()
await q.getByRole('button', { name: /Listo/ }).tap()
await q.waitForTimeout(300)
const b2 = await q.evaluate(() => {
  const b = window.__juegoPool.motor.blanca
  return window.__juegoPool.enPantalla(b.x, b.y)
})
// Un arrastre con el dedo, por CDP: Playwright no tiene `touchscreen.move`.
const cdp = await cel.newCDPSession(q)
const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
await toque('touchStart', b2.x, b2.y)
for (let i = 1; i <= 8; i++) await toque('touchMove', b2.x + 2 * i, b2.y + 14 * i)
await q.waitForTimeout(200)
await sacar('9-celular-apuntando', q)
await toque('touchEnd', 0, 0)
await q.waitForTimeout(400)
await sacar('10-celular-rodando', q)
console.log('celular', await motor(q))

console.log(errores.length ? `errores:\n${errores.join('\n')}` : 'sin errores en consola')
await nav.close()
