/**
 * El recorrido del estante, en capturas: Pool con su señal, el viaje, el
 * estante sin cruces, cada pieza abierta, el giro de Kaneki y la vuelta a Inicio.
 *
 *   URL=http://localhost:4184/ node scripts/ver-estante.mjs [carpeta] [objeto] [--video]
 *
 * Deja 0-pool.png … 7-de-vuelta.png en la carpeta (por omisión
 * `blender/salida/estante`). Ver `specs/inspeccion.md`.
 */
import { mkdirSync, readdirSync, renameSync } from 'node:fs'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const video = args.includes('--video')
const [salida = 'blender/salida/estante', objeto = 'pato'] = args.filter((a) => !a.startsWith('--'))
const URL = process.env.URL ?? 'http://localhost:4173/'
const PANTALLA = { width: 1600, height: 900 }
/** La entrada entera, con margen. */
const CARGA = 22_000
/** Un viaje de cámara entre dos lugares, con margen. */
const VIAJE = 4_000
/** El nombre de la ficha de cada objeto del estante: es el de su botón. */
const NOMBRES = { pato: 'Pato de goma', rubik: 'Cubo de Rubik', consola: 'Consola portátil', tocadiscos: 'Tocadiscos', camara: 'Cámara de rollo', kaneki: 'Peluche de Kaneki' }

mkdirSync(salida, { recursive: true })
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: PANTALLA, ...(video ? { recordVideo: { dir: salida, size: PANTALLA } } : {}) })
const p = await ctx.newPage()
const errores = []
p.on('pageerror', (e) => errores.push(e.message))
p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })
const foto = async (nombre) => {
  await p.screenshot({ path: `${salida}/${nombre}.png` })
  console.log(`  ${nombre}`)
}

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(CARGA)
const menu = p.getByRole('navigation', { name: 'Secciones', exact: true })
await menu.locator('button[data-lugar="pool"]').click()
await p.mouse.move(40, PANTALLA.height - 40)
await p.waitForTimeout(VIAJE)
await foto('0-pool')

// La señal se mueve con el paralaje.
const senal = p.getByRole('button', { name: /Ir al estante/ })
await senal.hover({ force: true })
await p.waitForTimeout(400)
await foto('1-senal-encima')
await senal.click({ force: true })
await p.waitForTimeout(1_200)
await foto('2-viajando')
await p.mouse.move(40, PANTALLA.height - 40)
await p.waitForTimeout(VIAJE)
await foto('3-estante')
// En un escritorio angosto las piezas de las puntas tienen que seguir
// visibles y alcanzables por teclado, aun sin volver a entrar al estante.
await p.setViewportSize({ width: 1100, height: 1000 })
await p.waitForTimeout(1200)
for (const id of Object.keys(NOMBRES)) {
  const { x, y, delante } = await p.evaluate(id => window.__inspeccion.enPantalla(id), id)
  if (!delante || x < 20 || x > 1080 || y < 20 || y > 980) throw Error(id + ' fuera de pantalla')
  await p.getByRole('button', { name: 'Mirar de cerca: ' + NOMBRES[id], exact: true }).waitFor({ state: 'visible' })
}
await foto('3-estante-angosto')
await p.setViewportSize(PANTALLA)
await p.waitForTimeout(800)

const boton = p.getByRole('button', { name: `Mirar de cerca: ${NOMBRES[objeto] ?? objeto}`, exact: true })
// Tras el viaje, el foco puede estar en «Volver al inicio», después de las
// seis piezas. Partir de la primera para no saltar al contenido de la web.
await p.getByRole('list', { name: 'Objetos del estante' }).getByRole('button').first().focus()
for (let i = 0; i < Object.keys(NOMBRES).length; i++) {
  if (await boton.evaluate(el => el === document.activeElement)) break
  await p.keyboard.press('Tab')
}
if (!await boton.evaluate(el => el === document.activeElement)) throw Error('No se llegó a ' + objeto + ' con Tab')
await p.waitForTimeout(1_500)
await foto('4-foco')
await p.keyboard.press('Enter')
await p.waitForFunction((id) => window.__inspeccion.estado.abierto === id && window.__inspeccion.estado.progreso > 0.99, objeto)
await p.waitForTimeout(2_500)
await foto('5-abierto')
await p.keyboard.press('Escape')
await p.waitForTimeout(1_800)
await foto('6-cerrado')
// El puntero llega por la caja 3D, incluso para las piezas más chicas.
for (const id of Object.keys(NOMBRES)) {
  const punto = () => p.evaluate((id) => window.__inspeccion.enPantalla(id), id)
  const antes = await punto()
  await p.mouse.move(antes.x, antes.y)
  await p.waitForTimeout(450)
  const { x, y } = await punto()
  if (id === 'kaneki' && !await p.evaluate(({ x, y }) => document.elementFromPoint(x, y) instanceof HTMLCanvasElement, { x, y })) {
    throw Error('El punto del peluche está tapado y no recibe el clic en el canvas')
  }
  await p.mouse.click(x, y)
  await p.waitForFunction((id) => window.__inspeccion.estado.abierto === id && window.__inspeccion.estado.progreso > 0.99, id)
  if (id === 'kaneki') {
    const ficha = p.getByRole('dialog', { name: NOMBRES.kaneki, exact: true })
    await ficha.waitFor({ state: 'visible' })
    const panel = await ficha.boundingBox()
    const centro = { x: Math.round(panel.x / 2), y: Math.round(PANTALLA.height / 2) }
    // El cursor «grab» confirma que el rayo toca la malla cargada.
    await p.mouse.move(centro.x, centro.y)
    await p.waitForFunction(({ x, y }) => document.elementFromPoint(x, y)?.style.cursor === 'grab', centro)
    await foto('pieza-kaneki-frente')
    const giroInicial = await p.evaluate(() => window.__inspeccion.estado.giro.y)
    await p.mouse.down()
    await p.mouse.move(centro.x + 390, centro.y, { steps: 30 })
    await p.mouse.up()
    await p.waitForFunction(inicial => {
      const { abierto, giro } = window.__inspeccion.estado
      return abierto === 'kaneki' && Math.abs(giro.y - inicial - Math.PI) < 0.2
    }, giroInicial)
    // El modelo alcanza el ángulo del puntero mediante un resorte.
    await p.waitForTimeout(800)
    await foto('pieza-kaneki-trasera')
    await ficha.getByRole('button', { name: 'Cerrar', exact: true }).click()
    await ficha.waitFor({ state: 'hidden' })
  } else {
    await foto(`pieza-${id}`)
    await p.keyboard.press('Escape')
  }
  await p.waitForFunction(() => window.__inspeccion.estado.progreso === 0)
}
await p.keyboard.press('Escape')
await p.waitForFunction(() => window.__inspeccion.enDestino('inicio'))
await foto('7-de-vuelta')
await menu.locator('button[data-lugar="estante"]').click()
await p.waitForFunction(() => window.__inspeccion.enDestino('estante'))

await ctx.close()
await nav.close()
if (errores.length) throw new Error(errores.join('\n'))
if (video) {
  const webm = readdirSync(salida).find((a) => a.endsWith('.webm'))
  if (webm) renameSync(`${salida}/${webm}`, `${salida}/estante.webm`)
}
