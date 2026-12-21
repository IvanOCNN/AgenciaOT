// URL=http://127.0.0.1:4291/ node scripts/ver-menu-juegos.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await nav.newPage({ reducedMotion: 'reduce', viewport: {width:1440,height:900} })
  const errores = []
  p.on('pageerror', e => errores.push(e.message))
  await p.goto(process.env.URL ?? 'http://localhost:4173/')
  const movil = () => p.viewportSize().width < 900
  const disparador = p.locator('button[aria-label="Abrir menú"]')
  const dialogo = p.locator('dialog#menu-movil[open]')
  const menu = () => movil() ? dialogo : p.locator('nav[aria-label="Secciones"]:visible')
  const abrir = async () => {
    if (movil() && !await dialogo.isVisible()) {
      await disparador.click({ timeout: 60_000 })
      await dialogo.waitFor({ state: 'visible' })
    }
  }
  const cerrar = async () => {
    if (movil() && await dialogo.isVisible()) {
      await p.keyboard.press('Escape')
      await dialogo.waitFor({ state: 'hidden' })
    }
  }
  const boton = id => menu().locator(`button[data-lugar="${id}"]`)
  const ver = async id => {
    await abrir()
    await boton(id).click({ timeout: 60000 })
    if (movil()) {
      await dialogo.waitFor({ state: 'hidden' })
      await p.waitForFunction(() => window.scrollY < 2)
      // El botón activo se comprueba reabriendo el diálogo, nunca a través del menú cerrado.
      await abrir()
    }
    await menu().locator(`button[data-lugar="${id}"][aria-current="true"]`).waitFor({ state: 'visible' })
    assert.equal(await boton(id).getAttribute('aria-current'), 'true')
    await cerrar()
    await p.waitForTimeout(400)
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
  for (const width of [320,375,390,640,768,899,900,1024,1440]) {
    await p.setViewportSize({width, height:840})
    await p.waitForTimeout(400)
    await abrir()
    const botones = menu().locator('button[data-lugar]')
    await botones.first().waitFor({ state: 'visible' })
    assert.equal(await botones.count(), 7)
    assert.ok(await botones.evaluateAll(bs => bs.every(b => {
      const r = b.getBoundingClientRect()
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
        b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))
    })), 'Menú a ' + width)
    await cerrar()
    await ver('estante')
    await ver('inicio')
    console.log(width, 'OK')
  }

  // En el teléfono, la barra sigue dando acceso a los proyectos y al contacto
  // desde el estudio y desde cualquier posición de la página.
  await p.setViewportSize({ width: 390, height: 840 })
  await abrir()
  await p.keyboard.press('Escape')
  await dialogo.waitFor({ state: 'hidden' })
  await p.waitForFunction(() => document.activeElement === document.querySelector('button[aria-label="Abrir menú"]'))

  for (const destino of ['proyectos', 'contacto']) {
    await abrir()
    await dialogo.locator(`a[href="#${destino}"]`).click()
    await dialogo.waitFor({ state: 'hidden' })
    await p.waitForFunction(id => {
      const elemento = document.getElementById(id)
      if (!elemento) return false
      const r = elemento.getBoundingClientRect()
      const margen = parseFloat(getComputedStyle(elemento).scrollMarginTop) || 0
      const maximo = document.documentElement.scrollHeight - innerHeight
      const esperado = Math.min(maximo, window.scrollY + r.top - margen)
      return window.scrollY > 0 && Math.abs(window.scrollY - esperado) < 3 && r.bottom > 0 && r.top < innerHeight
    }, destino)
    await ver('inicio')
    assert.ok(await p.evaluate(() => window.scrollY < 2), `Vuelta arriba desde ${destino}`)
  }
  console.log('Móvil: Escape devuelve el foco, Proyectos y Contacto bajan, Inicio vuelve arriba')
  assert.deepEqual(errores, [])
} finally {
  await nav.close()
}
