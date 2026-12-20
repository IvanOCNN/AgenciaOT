/**
 * Las zonas señalables del estudio (ver `src/scene/zonas.ts`), desde cada lugar.
 *
 *   URL=http://localhost:4184/ node scripts/ver-zonas.mjs [carpeta] [--ver]
 *
 * Con --ver abre `?zonas=ver` y saca una captura por lugar con las cajas en
 * líneas. Sin eso recorre cada zona: pasa el cursor por su medio y dice si
 * apareció la etiqueta (✔), si algo con acción propia la tapa (·) o si queda
 * fuera de cuadro (—). Al final toca el sillón desde Inicio y la mesa de pool
 * desde Gamer, y dice a dónde fue y qué ofreció.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const VER = process.argv.includes('--ver')
const [carpeta = 'blender/salida/zonas'] = args
const URL = process.env.URL ?? 'http://localhost:4173/'
const LUGARES = ['Inicio', 'Servicios', 'Equipo', 'Gamer', 'Pool', 'Cocina']
mkdirSync(carpeta, { recursive: true })

const nav = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu'] })
const p = await nav.newPage({ viewport: { width: 1600, height: 900 } })
await p.goto(`${URL}${VER ? '?zonas=ver' : ''}`, { waitUntil: 'domcontentloaded' })
await p.waitForFunction(() => window.__zonas, null, { timeout: 90_000 })
const menu = p.getByRole('navigation', { name: 'Secciones', exact: true })

for (const lugar of LUGARES) {
  await menu.getByRole('button', { name: lugar, exact: true }).click()
  await p.mouse.move(5, 890)
  await p.waitForTimeout(4000)
  if (VER) {
    await p.screenshot({ path: `${carpeta}/${lugar.toLowerCase()}.png` })
    continue
  }
  const puntos = await p.evaluate(() => window.__zonas.enPantalla())
  const vistas = []
  for (const z of puntos) {
    if (!z.delante || z.x < 0 || z.x > 1600 || z.y < 0 || z.y > 900) {
      vistas.push(`${z.lugar} —`)
      continue
    }
    await p.mouse.move(z.x - 15, z.y, { steps: 2 })
    await p.mouse.move(z.x, z.y, { steps: 3 })
    await p.waitForTimeout(250)
    const etiqueta = await p.evaluate(() => window.__zonas.senalada())
    vistas.push(`${z.lugar}${etiqueta ? ' ✔' : ' ·'}`)
  }
  console.log(`${lugar}: ${vistas.join('  ')}`)
}
if (!VER) {
  const actual = () => p.evaluate(() => document.querySelector('nav [aria-current="true"]')?.textContent?.trim())
  const ir = async (lugar) => {
    await menu.getByRole('button', { name: lugar, exact: true }).click()
    await p.mouse.move(5, 890)
    await p.waitForTimeout(4000)
  }
  await ir('Inicio')
  const sillon = (await p.evaluate(() => window.__zonas.enPantalla())).find((z) => z.lugar === 'servicios')
  await p.mouse.move(sillon.x, sillon.y, { steps: 3 })
  await p.waitForTimeout(250)
  await p.screenshot({ path: `${carpeta}/etiqueta.png` })
  await p.mouse.click(sillon.x, sillon.y)
  await p.waitForTimeout(4000)
  console.log(`tocar el sillón desde Inicio lleva a: ${await actual()}`)
  await p.screenshot({ path: `${carpeta}/sillon.png` })

  await ir('Gamer')
  const mesa = await p.evaluate(() => window.__pool?.enPantalla())
  if (mesa) {
    await p.mouse.move(mesa.x, mesa.y, { steps: 3 })
    await p.waitForTimeout(250)
    await p.mouse.click(mesa.x, mesa.y)
    await p.waitForTimeout(600)
    const botones = await p.evaluate(() => [...document.querySelectorAll('.pool-oferta, .pool-oferta-ir')].map((b) => b.textContent.trim()))
    console.log(`tocar la mesa desde Gamer ofrece: ${botones.join(' | ')}; sigue en ${await actual()}`)
    await p.screenshot({ path: `${carpeta}/mesa.png` })
    // Tocar afuera con la oferta abierta sólo la cierra.
    const sofa = (await p.evaluate(() => window.__zonas.enPantalla())).find((z) => z.lugar === 'servicios')
    await p.mouse.click(sofa.x, sofa.y)
    await p.waitForTimeout(4000)
    console.log(`tocar el sillón con la oferta abierta: sigue en ${await actual()}`)
  }
}
await nav.close()
