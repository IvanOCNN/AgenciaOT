/**
 * El recorrido del estante, en capturas: Pool con su señal, el viaje, el
 * estante con sus marcas, un objeto abierto, y la vuelta con Esc.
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
/** El nombre de la ficha de cada objeto del estante: es el de su marca. */
const NOMBRES = { pato: 'Pato de goma', suzanne: 'Suzanne', rubik: 'Cubo de Rubik', consola: 'Consola portátil', tocadiscos: 'Tocadiscos', camara: 'Cámara de rollo' }

mkdirSync(salida, { recursive: true })
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: PANTALLA, ...(video ? { recordVideo: { dir: salida, size: PANTALLA } } : {}) })
const p = await ctx.newPage()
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

// La señal y las marcas se mueven con el paralaje: Playwright nunca las ve quietas, de ahí el `force`.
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

const boton = p.getByRole('button', { name: `Mirar de cerca: ${NOMBRES[objeto] ?? objeto}`, exact: true })
await boton.hover({ force: true })
await p.waitForTimeout(1_500)
await foto('4-marca-encima')
await boton.click({ force: true })
await p.waitForTimeout(2_500)
await foto('5-abierto')
await p.keyboard.press('Escape')
await p.waitForTimeout(1_800)
await foto('6-cerrado')
await p.keyboard.press('Escape')
await p.waitForTimeout(VIAJE)
await foto('7-de-vuelta')

await ctx.close()
await nav.close()
if (video) {
  const webm = readdirSync(salida).find((a) => a.endsWith('.webm'))
  if (webm) renameSync(`${salida}/${webm}`, `${salida}/estante.webm`)
}
