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

// A 1024 px el chat pasa de una a dos columnas al ampliar la demo.
for (const [nombre, width, height, sinGL] of [
  ['escritorio', 1440, 960, false],
  ['tablet', 1024, 768, true],
  ['celular', 375, 812, true],
]) {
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
  const pista = ficha.locator('aside[aria-label="Sobre el proyecto"] [aria-live]')
  const demo = ficha.getByRole('region', { name: /Demo interactiva/ })
  const mostrar = async (nombre) => {
    await ficha.getByRole('heading', { name: nombre, exact: true, level: 3 }).waitFor()
    await demo.getByText('Demo · datos ficticios', { exact: true }).waitFor()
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
    if (!await demo.getByPlaceholder(/Escribí un mensaje/).isVisible()) await tocar(demo.locator('[data-chat]').first())
    const mensaje = p.getByPlaceholder(/Escribí un mensaje/)
    await mensaje.fill('¿Tenés este repuesto?')
    const ampliar = boton('Ampliar demo')
    await tocar(ampliar)
    const ventana = p.getByRole('dialog', { name: 'Demo de Repuestos Requena' })
    await ventana.waitFor()
    assert.equal(await ventana.getByPlaceholder(/Escribí un mensaje/).inputValue(), '¿Tenés este repuesto?')
    await foto('ampliada')
    await p.keyboard.press('Escape')
    await ventana.waitFor({ state: 'hidden' })
    assert.equal(await ampliar.evaluate((el) => document.activeElement === el), true)
    assert.equal(await mensaje.inputValue(), '¿Tenés este repuesto?')
    await tocar(boton('Enviar'))
    await demo.getByText('¿Tenés este repuesto?').first().waitFor()
    await tocar(demo.getByTitle('Auditoría'))
    await pista.getByText('Auditoría', { exact: true }).waitFor()

    await tocar(boton('Proyecto siguiente'))
    await mostrar('mobot')
    assert.match(await link.getAttribute('href'), /^https:\/\//)
    await tocar(demo.locator('[data-unidad][aria-label*="disponible"]').first())
    await tocar(boton('Reservar por 72 h'))
    await boton('Marcar vendida').waitFor()
    await p.keyboard.press('Escape')
    await boton('Marcar vendida').waitFor({ state: 'hidden' })
    await tocar(demo.getByTitle('Pipeline'))
    await pista.getByText('Seguimiento', { exact: true }).waitFor()
    await tocar(demo.getByTitle('Leads'))
    const respuesta = p.getByPlaceholder(/Escribí por WhatsApp/)
    if (!await respuesta.isVisible()) await tocar(demo.locator('[data-lead]').first())
    await respuesta.fill('¿Coordinamos una visita?')
    await tocar(ampliar)
    await p.locator('dialog[open]').getByPlaceholder(/Escribí por WhatsApp/).waitFor()
    await tocar(boton('Cerrar demo'))
    await demo.getByPlaceholder(/Escribí por WhatsApp/).waitFor()
    assert.equal(await respuesta.inputValue(), '¿Coordinamos una visita?')

    await tocar(boton('Proyecto siguiente'))
    await mostrar('CADAMA')
    assert.match(await link.getAttribute('href'), /^https:\/\//)
    await tocar(boton('Ver colección'))
    await tocar(demo.getByRole('button', { name: /^Elegir talle de/ }).first())
    await tocar(demo.locator('button[aria-label^="Talle "]:enabled').first())
    await tocar(boton('Agregar al carrito'))
    await pista.getByText('Carrito', { exact: true }).waitFor()
    await tocar(demo.getByRole('button', { name: /FINALIZAR COMPRA/i }))
    await pista.getByText('Pago y entrega', { exact: true }).waitFor()
    await tocar(demo.getByRole('radio', { name: /Transferencia o efectivo/ }))
    await tocar(boton('Confirmar la compra'))
    await pista.getByText('Confirmación', { exact: true }).waitFor()

    await tocar(ampliar)
    await tocar(p.locator('dialog[open]').getByRole('button', { name: 'Proyecto siguiente' }))
    await p.getByRole('dialog', { name: 'Demo de Repuestos Requena' }).waitFor()
    await tocar(boton('Cerrar demo'))
    await demo.getByTitle('Conversaciones').waitFor()
    assert.equal(await demo.locator('.overscroll-contain').first().evaluate((el) => getComputedStyle(el).overscrollBehaviorY), 'auto')
    await p.locator('#contacto').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }))
    await p.locator('#contacto a[href^="https://wa.me/"]').waitFor()
    const correo = new URL(await p.locator('#contacto a[href^="https://mail.google.com/"]').getAttribute('href'))
    assert.equal(correo.searchParams.get('to'), 'otempresa@otempresa.com')
    await foto('contacto')
    assert.deepEqual(errores, [])
    console.log(nombre, 'OK · conversación, reserva, compra, ampliación, enlaces y contacto')
  } catch (error) {
    await foto('error')
    console.error(nombre, errores)
    throw error
  } finally {
    await nav.close()
  }
}
