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
    // Guardar también las terminadas para detectar cualquier reinicio.
    window.caricias = []
    fuente.start = function (...args) {
      if (this.buffer?.duration >= 1.25 && this.buffer.duration <= 1.4) {
        const registro = { fuente: this, fin: false, corte: false }
        window.caricias.push(registro)
        const detener = this.stop.bind(this)
        this.stop = (...params) => {
          registro.corte = true
          detener(...params)
        }
        this.addEventListener('ended', () => { registro.fin = true })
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
  const sonido = () => p.evaluate(() => window.caricias.map(({ fuente, fin, corte }) => {
    if (fuente.loop) return 'bucle'
    return fin ? (corte ? 'corte' : 'fin') : fuente.context.state
  }))
  const esperarFin = (n, timeout) => p.waitForFunction(
    i => window.caricias[i]?.fin, n - 1, { timeout })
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
    await p.waitForFunction(() => window.caricias.length === 1)
    const quieto = (await medir()).paseo
    assert.deepEqual(await sonido(), ['running'])
    await esperarFin(1, 3000)
    await p.waitForFunction(() => JSON.parse(document.querySelector('#medir-camara').textContent)
      .paseo.gesto === 'lamerse', null, { timeout: 4000 })
    for (let i = 0; i < 3; i++) {
      const { paseo } = await medir()
      assert.deepEqual(paseo.lugar, quieto.lugar)
      assert.equal(paseo.rumbo, quieto.rumbo)
      assert.equal(paseo.gesto, 'lamerse')
      assert.deepEqual(await sonido(), ['fin'])
      await foto('gato-lamiendose-' + i)
      await p.waitForTimeout(2200)
    }
    await tocar(true)
    await tocar(false)
    await p.waitForFunction(() => window.caricias.length === 2)
    assert.deepEqual(await sonido(), ['fin', 'running'])
    // Simular el cambio en la misma pestaña sin congelar el reloj del test.
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await esperarFin(2, 1000)
    await p.waitForTimeout(500)
    assert.deepEqual(await sonido(), ['fin', 'corte'])
    assert.equal((await medir()).paseo.acariciado, true)

    await tocar(false)
    await tocar(true)
    await p.waitForFunction(() => window.caricias.length === 3)
    assert.deepEqual(await sonido(), ['fin', 'corte', 'running'])
    const menu = p.getByRole('navigation', { name: 'Secciones', exact: true })
    for (const lugar of ['cocina', 'inicio']) {
      await menu.locator(`button[data-lugar="${lugar}"]`).click()
      await p.waitForFunction(id =>
        document.querySelector(`button[data-lugar="${id}"]`)?.getAttribute('aria-current') === 'true', lugar)
      await esperarFin(3, 1000)
      // El menú marca el destino al salir. Esperar también el viaje y
      // la actualización de las medidas de pantalla antes de volver a tocar.
      await p.waitForTimeout(2000)
      assert.deepEqual(await sonido(), ['fin', 'corte', 'corte'])
      assert.equal((await medir()).paseo.acariciado, true)
    }
    await tocar(true)
    await p.waitForTimeout(2400)
    assert.equal((await medir()).paseo.acariciado, false)
    assert.deepEqual(await sonido(), ['fin', 'corte', 'corte'])
    await foto('gato-sigue')
    assert.deepEqual(errores, [])
    console.log('Miau único, fin natural, lamido, cortes sin reinicio y reanudación correctos')
  } catch (e) {
    await foto('fallo-gato')
    console.log(await medir().then(d => d.paseo), await sonido(), errores)
    throw e
  }
} finally {
  await navegador.close()
}
