// URL=http://127.0.0.1:4291/ node scripts/ver-menu-juegos.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await nav.newPage({ reducedMotion: 'reduce', viewport: {width:1440,height:900} })
  const errores = []
  p.on('pageerror', e => errores.push(e.message))
  await p.goto(process.env.URL ?? 'http://localhost:4173/')
  const menu = p.locator('button[data-lugar]')
  const ver = async id => {
    const b = p.locator('[data-lugar="' + id + '"]')
    await b.click({ timeout: 60000 })
    await p.waitForTimeout(400)
    assert.equal(await b.getAttribute('aria-current'), 'true')
    const juego = { pool: 'pool-oferta', gamer: 'ruta-oferta' }[id]
    assert.deepEqual(await p.locator('[data-oferta]').evaluateAll(bs => bs.map(b => b.dataset.oferta)), juego ? [juego] : [])
    assert.equal(await p.getByRole('button',{ name:/Ir a (Pool|Gamer)/i }).count(),0)
  }
  for (const id of ['inicio','gamer','pool','cocina','estante','equipo','servicios']) await ver(id)
  for (const [id, juego] of [['pool', '__juegoPool'], ['gamer', '__juegoRuta']]) {
    await ver(id)
    await p.locator('[data-oferta]').click()
    await p.waitForFunction(k => Boolean(window[k]), juego)
    await p.keyboard.press('Escape')
    await p.waitForFunction(k => !window[k], juego)
    await p.locator('[data-oferta]:focus').waitFor()
    console.log(id, 'abre, cierra y devuelve el foco')
  }
  for (const width of [320,375,640,768,1024,1440]) {
    await p.setViewportSize({width, height:840})
    await p.waitForTimeout(400)
    assert.equal(await menu.count(), 7)
    assert.ok(await menu.evaluateAll(bs => bs.every(b => {
      const r = b.getBoundingClientRect()
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 &&
        b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))
    })), 'Menú a ' + width)
    await ver('estante')
    await ver('inicio')
    console.log(width, 'OK')
  }
  assert.deepEqual(errores, [])
} finally {
  await nav.close()
}
