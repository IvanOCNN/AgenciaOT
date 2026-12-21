// node scripts/con-preview.mjs dist -- node scripts/gato/ver-caricia.mjs [carpeta]
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const salida = process.argv[2] ?? 'blender/salida/gato-caricia'
mkdirSync(salida, { recursive: true })
const navegador = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await navegador.newPage({ viewport: { width: 1600, height: 900 }, hasTouch: true })
  if (process.argv.includes('--corte')) await p.emulateMedia({ reducedMotion: 'reduce' })
  const errores = []
  p.on('pageerror', e => errores.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errores.push(m.text()) })
  await p.addInitScript(() => {
    const fuente = AudioBufferSourceNode.prototype
    const original = fuente.start
    window.ronroneos = []
    fuente.start = function (...args) {
      if (this.loop && this.buffer?.duration === 4) {
        window.ronroneos.push(this)
        this.addEventListener('ended', () => window.ronroneos.splice(window.ronroneos.indexOf(this), 1))
      }
      return original.apply(this, args)
    }
  })
  const url = new URL(process.env.URL ?? 'http://localhost:4173/')
  url.searchParams.set('medir', '')
  await p.goto(url.href, { waitUntil: 'domcontentloaded' })
  await p.bringToFront()
  await p.waitForFunction(() => {
    const datos = document.querySelector('#medir-camara')?.textContent
    return datos && JSON.parse(datos).gato?.entera && window.__zonas
  }, null, { timeout: 60000 })
  await p.waitForTimeout(3200)
  const medir = () => p.evaluate(() => JSON.parse(document.querySelector('#medir-camara').textContent))
  const foto = nombre => p.screenshot({ path: join(salida, nombre + '.png') })
  const sonido = () => p.evaluate(() => window.ronroneos.map(n => n.context.state))
  async function tocar(dedo) {
    const anterior = (await medir()).paseo.acariciado
    for (const [u, v] of [[.5,.5],[.48,.62],[.55,.36],[.35,.51],[.65,.49]]) {
      const { gato } = await medir()
      const [a, b, c, d] = gato.caja
      const x = a + (c - a) * u, y = b + (d - b) * v
      if (dedo) await p.touchscreen.tap(x, y)
      else await p.mouse.click(x, y)
      await p.waitForTimeout(490)
      if ((await medir()).paseo.acariciado !== anterior) return
    }
    throw Error('El gato no respondió al toque')
  }

  try {
    console.log('Inicio', (await medir()).gato)
    await foto('gato-antes')
    assert.deepEqual(await sonido(), [])
    await tocar(false)
    const quieto = (await medir()).paseo
    await p.waitForTimeout(2500)
    for (let i = 0; i < 3; i++) {
      const { paseo } = await medir()
      assert.deepEqual(paseo.lugar, quieto.lugar)
      assert.equal(paseo.rumbo, quieto.rumbo)
      assert.equal(paseo.gesto, 'lamerse')
      assert.deepEqual(await sonido(), ['running'])
      await foto('gato-lamiendose-' + i)
      await p.waitForTimeout(2200)
    }
    const menu = p.getByRole('navigation', { name: 'Secciones', exact: true })
    for (const lugar of ['cocina', 'inicio']) {
      await menu.locator(`button[data-lugar="${lugar}"]`).click()
      await p.waitForFunction(id =>
        document.querySelector(`button[data-lugar="${id}"]`)?.getAttribute('aria-current') === 'true', lugar)
      await p.waitForFunction(n => window.ronroneos.length === n, lugar === 'inicio' ? 1 : 0, { timeout: 7000 })
      await p.waitForTimeout(500)
      assert.deepEqual(await sonido(), lugar === 'inicio' ? ['running'] : [])
      assert.equal((await medir()).paseo.acariciado, true)
    }
    await tocar(true)
    await p.waitForTimeout(2400)
    assert.equal((await medir()).paseo.acariciado, false)
    assert.deepEqual(await sonido(), [])
    await foto('gato-sigue')
    assert.deepEqual(errores, [])
    console.log('Mouse, lamido en el lugar, ronroneo, toque y reanudación correctos')
  } catch (e) {
    await foto('fallo-gato')
    console.log(await medir().then(d => d.paseo), await sonido(), errores)
    throw e
  }
} finally {
  await navegador.close()
}
