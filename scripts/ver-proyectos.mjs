/**
 * «Lo que hicimos»: las tarjetas que se apilan y la página de cada proyecto, en
 * capturas y con comprobaciones, en escritorio, celular y una ventana baja.
 *
 *   node scripts/con-preview.mjs dist -- node scripts/ver-proyectos.mjs [carpeta]
 *   URL=http://localhost:5173/ node scripts/ver-proyectos.mjs   (en dev, con StrictMode)
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = process.env.URL ?? 'http://127.0.0.1:4173/'
const salida = process.argv[2] ?? 'blender/salida/proyectos'
await mkdir(salida, { recursive: true })

async function recorrer([nombre, width, height, clavadas]) {
  // Sin WebGL: acá no se mira la escena y carga al toque.
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--disable-webgl'] })
  const tactil = width < 900
  const ctx = await nav.newContext({ viewport: { width, height }, hasTouch: tactil, isMobile: tactil, reducedMotion: 'reduce', locale: 'es-AR' })
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  const errores = []
  p.on('pageerror', (e) => errores.push(e.message))
  const foto = (paso) => p.screenshot({ path: `${salida}/${nombre}-${paso}.png` })
  const ir = async (y) => { await p.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await p.waitForTimeout(350) }
  const abierta = p.locator('dialog[aria-labelledby="ficha-proyecto"]')
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(1200)
    const { inicio, altos, tope } = await p.evaluate(() => {
      const li = [...document.querySelectorAll('#proyectos > ol > li')]
      return {
        inicio: document.querySelector('#proyectos > ol').getBoundingClientRect().top + scrollY,
        altos: li.map((e) => e.offsetHeight),
        tope: parseFloat(getComputedStyle(li[0]).top),
      }
    })
    console.log(nombre, { inicio, altos, tope })
    const base = inicio - (Number.isNaN(tope) ? 0 : tope)
    const arriba = () => p.locator('#proyectos > ol > li').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)))
    if (clavadas) assert.ok(tope + Math.max(...altos) <= height + 1, 'una tarjeta no entra bajo el título')
    await ir(base)
    await foto('1-primera')
    await ir(base + altos[0] * 0.55)
    await foto('2-tapando')
    const [una, dos] = await arriba()
    if (clavadas) assert.ok(Math.abs(una - tope) <= 1 && dos < tope + altos[0], 'la primera no quedó clavada')
    await ir(base + altos[0] + altos[1])
    await foto('3-ultima')
    if (clavadas) assert.ok((await arriba()).every((y) => Math.abs(y - tope) <= 1), 'no quedaron apiladas')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'desborda de costado')

    // La página del último: se abre, pasa a otro y Atrás vuelve a la lista en el mismo lugar.
    const tarjeta = p.locator('#proyectos > ol > li a').last()
    await tarjeta.scrollIntoViewIfNeeded()
    const y = await p.evaluate(() => scrollY)
    await (tactil ? tarjeta.tap() : tarjeta.click())
    await abierta.waitFor()
    await abierta.locator('img').first().evaluate((i) => i.decode())
    await p.waitForTimeout(300)
    await foto('4-ficha')
    assert.ok(await abierta.evaluate((d) => d.scrollWidth <= d.clientWidth), 'la ficha desborda')
    await abierta.evaluate((d) => d.scrollTo({ top: d.scrollHeight, behavior: 'instant' }))
    await p.waitForTimeout(500)
    await foto('5-ficha-fin')
    await abierta.locator('nav a:visible').first().click()
    await p.waitForFunction(() => /requena/.test(location.hash))
    await p.waitForTimeout(300)
    assert.equal(await abierta.evaluate((d) => d.scrollTop), 0)
    await foto('6-otra')
    await p.goBack()
    await abierta.waitFor({ state: 'detached' })
    await p.waitForTimeout(300)
    assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 4, 'no volvió al mismo lugar')

    // Escape y el botón también cierran, y se vuelve a poder scrollear.
    await (tactil ? tarjeta.tap() : tarjeta.click())
    await abierta.waitFor()
    await p.keyboard.press('Escape')
    await abierta.waitFor({ state: 'detached' })
    assert.equal(await p.evaluate(() => document.documentElement.style.overflow + location.hash), '')

    // Con Tab, la tarjeta enfocada no queda tapada por la siguiente.
    await p.locator('#proyectos > ol > li a').nth(1).focus()
    await p.keyboard.press('Shift+Tab')
    await p.waitForTimeout(300)
    const tapada = await p.locator('#proyectos > ol > li').evaluateAll((l) => l[1].getBoundingClientRect().top < l[0].getBoundingClientRect().bottom - 1)
    assert.equal(tapada, false, 'la enfocada quedó tapada')

    // Con el enlace directo se abre sola, y cerrar deja la portada.
    const suelta = await ctx.newPage()
    await suelta.goto(url + '#proyecto-mobot', { waitUntil: 'domcontentloaded' })
    await suelta.locator('#ficha-proyecto', { hasText: 'mobot' }).waitFor()
    await suelta.getByRole('button', { name: 'Todos los proyectos' }).click()
    await suelta.locator('#ficha-proyecto').waitFor({ state: 'detached' })
    assert.equal(await suelta.evaluate(() => location.hash), '')
    assert.deepEqual(errores, [])
    console.log(nombre, 'bien')
  } catch (e) {
    await foto('error')
    console.log(nombre, 'FALLA', e.message)
    process.exitCode = 1
  } finally {
    await nav.close()
  }
}

/** Con el mouse encima cambia al toque y después cada 3 s; al salir vuelve la primera. */
async function rotar() {
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--disable-webgl'] })
  const p = await nav.newPage({ viewport: { width: 1440, height: 900 }, locale: 'es-AR' })
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(1200)
    const tarjeta = p.locator('#proyectos > ol > li a').first()
    const cual = () => tarjeta.locator('img').evaluateAll((l) => l.findIndex((i) => i.dataset.vista))
    await tarjeta.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' }))
    assert.equal(await tarjeta.locator('img').count(), 2, 'pidió las demás sin el mouse encima')
    await tarjeta.hover()
    const vistas = []
    for (let i = 0; i < 3; i++) {
      await p.waitForTimeout(i ? 3000 : 1000)
      vistas.push(await cual())
      await p.screenshot({ path: `${salida}/rota-${i}.png` })
    }
    assert.deepEqual(vistas, [1, 2, 3])
    await p.mouse.move(2, 2)
    await p.waitForTimeout(3500)
    assert.equal(await cual(), 0, 'al salir no volvió la primera')
    console.log('rotar bien')
  } catch (e) {
    console.log('rotar FALLA', e.message)
    process.exitCode = 1
  } finally {
    await nav.close()
  }
}

await Promise.all([rotar(), ...[
  ['escritorio', 1440, 900, true],
  ['grande', 1864, 986, true],
  ['celular', 390, 844, true],
  ['chico', 360, 640, true],
  ['acostado', 844, 390, false],
].map(recorrer)])
