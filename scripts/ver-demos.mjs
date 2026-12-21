/**
 * Prueba las demos dentro de la landing, con la política de seguridad del sitio.
 * node scripts/servir-con-csp.mjs dist 4190
 * node scripts/ver-demos.mjs http://127.0.0.1:4190/ [carpeta-de-capturas]
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = process.argv[2] ?? process.env.URL ?? 'http://127.0.0.1:4190/'
const salida = process.argv[3] ?? 'blender/salida/demos'
await mkdir(salida, { recursive: true })

for (const [nombre, width, height, sinGL] of [
  ['escritorio', 1440, 960, false],
  ['tablet', 1024, 768, true],
  ['celular', 375, 812, true],
]) {
  if (process.env.VISTA_DEMOS && nombre !== process.env.VISTA_DEMOS) continue
  const movil = width < 768
  const nav = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: sinGL ? ['--disable-webgl'] : ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
  const p = await nav.newPage({
    viewport: { width, height }, hasTouch: sinGL, isMobile: sinGL,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(10000)
  const errores = []
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })
  const foto = (paso) => p.screenshot({ path: `${salida}/${nombre}-${paso}.png` })
  const boton = (name) => p.getByRole('button', { name, exact: true })
  const tocar = (el) => sinGL ? el.tap() : el.click()
  const ficha = p.locator('#proyectos article')
  const link = ficha.getByRole('link', { name: 'Ver el sitio' })
  const pista = movil ? ficha.locator('[role="region"][aria-label^="Demo interactiva"] p[aria-live]') : ficha.locator('aside[aria-label="Sobre el proyecto"] [aria-live]')
  const demo = ficha.getByRole('region', { name: /Demo interactiva/ })
  const mostrar = async (nombre) => {
    await ficha.getByRole('heading', { name: nombre, exact: true, level: 3 }).waitFor()
    await demo.locator('img').evaluate(img => img.decode())
    await ficha.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, nombre)
    assert.equal(await p.locator('main').count(), 1)
    await foto(nombre.split(' ')[0])
  }

  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.locator('#proyectos').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
    if (sinGL) {
      await tocar(p.getByRole('button', { name: 'Ver Repuestos Requena' }))
    } else {
      const lienzo = p.locator('canvas[aria-roledescription="carrusel"]')
      await p.waitForFunction(() => document.querySelector('canvas[aria-roledescription="carrusel"]')?.width > 300)
      await lienzo.focus()
      await lienzo.press('ArrowRight')
      await lienzo.press('Enter')
      await ficha.getByRole('heading', { name: 'mobot', exact: true, level: 3 }).waitFor()
      await lienzo.press('Home')
      await lienzo.press('Enter')
    }
    assert.equal(await ficha.evaluate((el) => document.activeElement === el), true)
    await mostrar('Repuestos Requena')
    assert.equal(await link.count(), 0)
    const ampliar = boton('Ampliar demo')
    for (const nombre of ['Repuestos Requena', 'mobot', 'CADAMA']) {
      if (nombre !== 'Repuestos Requena') {
        await tocar(boton('Proyecto siguiente'))
        await mostrar(nombre)
        assert.match(await link.getAttribute('href'), /^https:\/\//)
      }
      const img = demo.locator('img')
      const inicial = await img.getAttribute('src')
      if (movil) {
        assert.ok(await img.evaluate(el => el.clientWidth > innerWidth), 'El detalle móvil arranca ampliado')
        const visor = demo.getByRole('region', { name: /^Captura ampliada/ })
        await visor.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        const rect = await visor.boundingBox()
        const antes = await visor.evaluate(el => el.scrollLeft)
        const cdp = await p.context().newCDPSession(p)
        const x = rect.x + rect.width * 0.72
        const y = rect.y + rect.height * 0.3
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        const sentido = antes > 40 ? 1 : -1
        for (let i = 1; i <= 8; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + sentido * i * 8, y }] })
          await p.waitForTimeout(45)
        }
        await p.waitForTimeout(110)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await cdp.detach()
        await p.waitForFunction((x0) => Math.abs(document.querySelector('[aria-label^="Captura ampliada"]').scrollLeft - x0) > 20, antes)
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      }
      const acceso = demo.locator('button[aria-label^="Abrir "]').first()
      if (sinGL) {
        await acceso.scrollIntoViewIfNeeded()
        await p.waitForTimeout(350)
        await tocar(acceso)
        await p.waitForFunction((src) => document.querySelector('[aria-label^="Demo interactiva"] img')?.getAttribute('src') !== src, inicial)
      }
      else {
        await acceso.press('Enter')
        assert.ok(await demo.locator('[data-vista]:focus').count())
      }
      await img.evaluate(img => img.decode())
      const elegida = await img.getAttribute('src')
      assert.notEqual(elegida, inicial)
      assert.ok(await pista.innerText())
      await tocar(ampliar)
      const ventana = p.locator('dialog[open]')
      assert.equal(await ventana.locator('img').getAttribute('src'), elegida)
      const ancho = await ventana.locator('img').evaluate(el => el.clientWidth)
      await tocar(boton('Zoom +'))
      assert.ok(await ventana.locator('img').evaluate(el => el.clientWidth) > ancho)
      if (movil) {
        await tocar(boton('Completa'))
        assert.equal(await boton('Completa').getAttribute('aria-pressed'), 'true')
        assert.ok(await ventana.locator('img').evaluate(el => el.clientWidth <= innerWidth))
        await tocar(boton('Detalle'))
        assert.equal(await boton('Detalle').getAttribute('aria-pressed'), 'true')
        assert.ok(await ventana.locator('img').evaluate(el => el.clientWidth > innerWidth))
      } else await tocar(boton('Ajustar'))
      await foto(nombre.split(' ')[0] + '-ampliada')
      await p.keyboard.press('Escape')
      await ventana.waitFor({ state: 'hidden' })
      assert.equal(await ampliar.evaluate(el => document.activeElement === el), true)
      for (const opcion of await demo.getByRole('group', { name: 'Pantallas' }).locator('button').all()) {
        await tocar(opcion)
        await img.evaluate(img => img.decode())
        assert.equal(await img.getAttribute('alt'), await opcion.textContent())
      }
    }
    await tocar(ampliar)
    await tocar(p.locator('dialog[open]').getByRole('button', { name: 'Proyecto siguiente' }))
    await p.getByRole('dialog', { name: 'Demo de Repuestos Requena' }).waitFor()
    await tocar(boton('Cerrar demo'))
    await demo.locator('img').waitFor()
    await p.locator('#contacto').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
    await p.locator('#contacto a[href^="https://wa.me/"]').waitFor()
    const correo = new URL(await p.locator('#contacto a[href^="https://mail.google.com/"]').getAttribute('href'))
    assert.equal(correo.searchParams.get('to'), 'otempresa@otempresa.com')
    await foto('contacto')
    assert.deepEqual(errores, [])
    console.log(nombre, 'OK · capturas, navegación, zoom, ampliación, enlaces y contacto')
  } catch (error) {
    await foto('error')
    console.error(nombre, errores)
    throw error
  } finally {
    await nav.close()
  }
}
