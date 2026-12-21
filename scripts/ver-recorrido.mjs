// node scripts/con-preview.mjs dist -- node scripts/ver-recorrido.mjs [carpeta]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const salida = process.argv[2] ?? 'blender/salida/recorrido'
mkdirSync(salida, { recursive: true })
const navegador = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 } })
  const errores = []
  pagina.on('pageerror', e => errores.push(e.message))
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()) })
  const foto = async id => {
    await pagina.screenshot({ path: salida + '/' + id + '.png' })
    console.log(id)
  }
  const menu = pagina.getByRole('navigation', { name: 'Secciones', exact: true })
  const ir = async id => {
    await menu.locator('button[data-lugar="' + id + '"]').click()
    await pagina.mouse.move(15, 830)
    await pagina.waitForTimeout(450)
    assert.equal(await menu.locator('p:not(.sr-only),button[title]').count(), 0)
    await pagina.waitForFunction(id => window.__inspeccion.enDestino(id), id)
    await pagina.waitForTimeout(1000)
    await foto(id)
  }
  await pagina.goto(process.env.URL ?? 'http://localhost:4173/', { waitUntil: 'domcontentloaded' })
  await pagina.waitForFunction(() => window.__inspeccion, null, { timeout: 60000 })
  for (const id of ['espresso', 'poster-funciona']) {
    assert.equal(await pagina.evaluate(id => window.__inspeccion.enPantalla(id), id), null)
  }
  await ir('servicios')
  await ir('equipo')
  await pagina.waitForTimeout(7400)
  await foto('equipo-espera')
  await ir('cocina')
  await pagina.waitForTimeout(8500)
  await foto('cocina-lechera')
  await pagina.waitForTimeout(11000)
  await foto('cocina-banqueta')
  await ir('equipo')
  await ir('cocina')
  await foto('cocina-reinicio')
  await ir('gamer')
  const punto = await pagina.evaluate(() => window.__inspeccion.enPantalla('poster-bucle'))
  assert.ok(punto.delante && punto.x > 0 && punto.x < 1600 && punto.y > 0 && punto.y < 900)
  await pagina.mouse.move(punto.x, punto.y)
  await pagina.waitForTimeout(400)
  await pagina.mouse.click(punto.x, punto.y)
  await pagina.waitForFunction(() => window.__inspeccion.estado.progreso === 1)
  await foto('cuadro-frente')
  await pagina.mouse.move(180, 450)
  await pagina.mouse.down()
  await pagina.mouse.move(573, 450, { steps: 16 })
  await pagina.waitForTimeout(900)
  await foto('cuadro-dorso')
  await pagina.mouse.move(970, 450, { steps: 16 })
  await pagina.mouse.up()
  await pagina.waitForTimeout(900)
  assert.ok(await pagina.evaluate(() => window.__inspeccion.estado.giro.y >= Math.PI * 2))
  await foto('cuadro-vuelta')
  await pagina.keyboard.press('Escape')
  await pagina.waitForFunction(() => !window.__inspeccion.estado.dibujar)
  assert.deepEqual(errores, [])
} finally {
  await navegador.close()
}
