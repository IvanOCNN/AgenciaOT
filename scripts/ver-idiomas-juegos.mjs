/**
 * Prueba los dos juegos en los tres idiomas, con la escena y el menú reales.
 * node scripts/con-preview.mjs dist -- node scripts/ver-idiomas-juegos.mjs
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const salida = 'blender/salida/idiomas-juegos'
mkdirSync(salida, { recursive: true })
const navegador = await chromium.launch()
const errores = []
try {
  for (const [locale, modo, saque, pausa, freno] of [
    ['pt-BR', '2 jogadores', 'Saída', 'Pausa', 'FREIO'],
    ['en-US', '2 players', 'Break', 'Paused', 'BRAKE'],
    ['es-AR', '2 jugadores', 'Saca', 'Pausa', 'FRENO'],
  ]) {
    const movil = locale !== 'en-US'
    const p = await navegador.newPage({
      locale, hasTouch: movil, isMobile: movil, deviceScaleFactor: movil ? 3 : 1, reducedMotion: 'reduce',
      viewport: movil ? { width: 390, height: 790 } : { width: 1100, height: 700 },
    })
    p.setDefaultTimeout(60_000)
    p.on('pageerror', e => errores.push(e.message))
    await p.goto(process.env.URL ?? 'http://localhost:4173/', { waitUntil: 'domcontentloaded' })
    const juego = p.locator('body > [role=dialog]')
    const foto = nombre => p.screenshot({ scale: 'css', path: salida + '/' + locale + '-' + nombre + '.png' })
    const tocar = elemento => movil ? elemento.tap() : elemento.click()
    async function abrir(lugar, tipo) {
      if (movil) await tocar(p.locator('[aria-controls=menu-movil]'))
      await tocar(p.locator('[data-lugar=' + lugar + ']:visible'))
      await tocar(p.locator('.' + tipo + '-oferta-fija'))
      await juego.locator('h2').waitFor()
      await p.evaluate(() => document.fonts.ready)
      const salir = await juego.locator('button').first().boundingBox()
      const titulo = await juego.locator('h2').boundingBox()
      assert.ok(salir.y + salir.height <= titulo.y, 'Salir se superpone al título')
      assert.equal(await p.locator('html').getAttribute('lang'), locale.slice(0, 2))
      console.log(locale, await juego.getAttribute('aria-label'))
      await foto(tipo)
    }
    await abrir('pool', 'pool')
    await tocar(juego.getByRole('button', { name: modo }))
    const aviso = await juego.locator('[aria-live]').textContent()
    assert.ok(aviso.startsWith(saque), aviso)
    await foto('saque')
    await p.keyboard.press('Escape')
    await juego.waitFor({ state: 'detached' })
    await abrir('gamer', 'ruta')
    await tocar(juego.locator('[data-primero]'))
    if (movil) await juego.getByText(freno, { exact: true }).waitFor()
    await p.waitForTimeout(450)
    await foto('carrera')
    await p.keyboard.press('p')
    await juego.getByRole('heading', { name: pausa }).waitFor()
    await foto('pausa')
    await p.keyboard.press('Escape')
    await juego.waitFor({ state: 'detached' })
    await p.close()
  }
  assert.deepEqual(errores, [])
} finally {
  await navegador.close()
}
