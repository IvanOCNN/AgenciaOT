/**
 * Cuánto se ve el gato desde Inicio: su alto en píxeles, medido con `?medir`, y
 * la vuelta entera proyectada con la cámara de esa medida. Ver specs/gato.md.
 *
 *   pnpm exec vite build --outDir blender/salida/gato/dist
 *   node scripts/con-preview.mjs blender/salida/gato/dist -- node scripts/gato/medir-gato.mjs [segundo]
 *
 * Mide en el segundo pedido (112 si no) y deja la captura en
 * `blender/salida/gato/inicio-<segundo>.png`. La proyección no sabe de muebles
 * que tapen: dice dónde cae el gato en el cuadro, no si se lo ve.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { armarHorario, estadoDelGato } from '../../src/scene/gato/recorrido.ts'

const URL = process.env.URL ?? 'http://localhost:4187/'
const T = Number(process.argv.find((a, i) => i > 1 && !a.startsWith('--')) ?? 112)
const PANTALLA = { width: 1600, height: 900 }
const SALIDA = 'blender/salida/gato'
mkdirSync(SALIDA, { recursive: true })

// Con --sin-sitio reusa la última medida: para probar paradas sin abrir el navegador.
const MEDIDA = `${SALIDA}/inicio-medida.json`
const sinSitio = process.argv.includes('--sin-sitio') && existsSync(MEDIDA)
const m = sinSitio ? JSON.parse(readFileSync(MEDIDA, 'utf8')) : await medirEnElSitio()
async function medirEnElSitio() {
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await nav.newContext({ viewport: PANTALLA })).newPage()
await p.goto(`${URL}?medir&gato=${T}`, { waitUntil: 'domcontentloaded' })
await p.waitForFunction(() => JSON.parse(document.getElementById('medir-camara')?.textContent || '{}').gente?.length === 4, null, { timeout: 90_000 })
await p.waitForTimeout(7_000)
await p.mouse.move(30, PANTALLA.height - 30)
await p.waitForTimeout(1_000)
const m = await p.evaluate(() => JSON.parse(document.getElementById('medir-camara').textContent))
await p.screenshot({ path: `${SALIDA}/inicio-${T}.png` })
await nav.close()
writeFileSync(MEDIDA, JSON.stringify(m))
return m
}

const fmt = (g) => (g ? `${g.caja[3] - g.caja[1]} px de alto (${g.pctAlto}% de la pantalla), caja ${g.caja.join(',')}, ${g.distancia} m` : 'no está')
if (!sinSitio) console.log(`[gato] a los ${T} s, desde Inicio: ${fmt(m.gato)}`)

// La vuelta entera: una caja del largo, el ancho y el alto del gato sobre su rumbo.
const e = m.vista
const proyectar = (x, y, z) => {
  const w = e[3] * x + e[7] * y + e[11] * z + e[15]
  return [((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * m.ancho, (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * m.alto, w]
}
const h = armarHorario()
const alto = m.gato?.altoMetros ?? 0.3
const porParada = new Map()
let enCuadro = 0, n = 0
for (let t = 0; t < h.periodo; t += 0.5, n++) {
  const g = estadoDelGato(h, t)
  const [s, c] = [Math.sin(g.rumbo), Math.cos(g.rumbo)]
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, detras = false
  for (const a of [-0.42, 0.28]) for (const b of [-0.08, 0.08]) for (const y of [0, alto]) {
    const [px, py, w] = proyectar(g.x + s * a + c * b, y, g.z + c * a - s * b)
    if (w <= 0) detras = true
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
  }
  const dentro = !detras && x0 >= 0 && x1 <= m.ancho && y0 >= 0 && y1 <= m.alto
  if (dentro) enCuadro++
  const clave = g.parada ?? 'caminando'
  const q = porParada.get(clave) ?? { n: 0, dentro: 0, px: [] }
  q.n++
  if (dentro) { q.dentro++; q.px.push(y1 - y0) }
  if (process.argv.includes('--puntos') && dentro && t % 4 === 0) console.log(`  t ${t} (${g.x.toFixed(2)}, ${g.z.toFixed(2)}) ${Math.round(y1 - y0)} px en ${Math.round((x0 + x1) / 2)},${Math.round(y1)}`)
  porParada.set(clave, q)
}
console.log(`[gato] en el cuadro de Inicio el ${Math.round((100 * enCuadro) / n)}% de la vuelta (sin contar lo que lo tapa)`)
for (const [k, q] of porParada) {
  const px = q.px.sort((a, b) => a - b)
  console.log(`  ${k.padEnd(10)} ${Math.round((100 * q.dentro) / q.n)}% en cuadro${px.length ? `, ${Math.round(px[0])}–${Math.round(px[px.length - 1])} px de alto` : ''}`)
}
