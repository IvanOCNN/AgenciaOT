/**
 * Lo que cuesta la vista de inspección: peso en frío, llamadas y fps con la
 * vista cerrada y abierta.
 *
 *   pnpm exec vite build --outDir blender/salida/inspeccion/dist
 *   pnpm exec vite preview --outDir blender/salida/inspeccion/dist --port 4184
 *   URL=http://localhost:4184/ node scripts/medir-inspeccion.mjs [segundos] [objeto]
 *
 * Sin objeto, la espresso desde Equipo. Con uno del estante (`pato`,
 * `rubik`…), entra al estante por la señal de Pool y mide ahí. Con otro
 * (`poster-king-of-pop`, `taza-latte`), desde LUGAR (Pool por omisión); PUNTO=x,y pisa
 * dónde se lo toca, porque de costado el paralaje lo corre.
 *
 * Los fps valen sólo con la placa libre: nada de Blender horneando al lado.
 * La memoria de video la da `medir-vram.mjs`.
 */
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SEGUNDOS = Number(process.argv[2] ?? 6)
const OBJETO = process.argv[3] ?? 'espresso'
const EN_ESTANTE = ['tocadiscos', 'pato', 'consola', 'camara', 'suzanne', 'rubik', 'kaneki'].includes(OBJETO)
/** Los demás —pósters, cafetera, mate, taza— se llaman como su .glb y se tocan desde LUGAR. */
const POSTER = OBJETO !== 'espresso' && !EN_ESTANTE
const LUGAR = process.env.LUGAR ?? 'Pool'
/** El archivo de su modelo, para contar lo que baja. */
const MODELO = POSTER ? OBJETO : EN_ESTANTE ? `estante-${OBJETO}` : 'espresso-ot'

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 } })
const p = await ctx.newPage()

const bajado = new Map()
p.on('response', async (r) => {
  try {
    const largo = Number(r.headers()['content-length']) || (await r.body()).length
    bajado.set(r.url(), largo)
  } catch {
    /* redirecciones y abortos no tienen cuerpo */
  }
})
const total = () => [...bajado.values()].reduce((a, b) => a + b, 0)
const delModelo = () => [...bajado].filter(([u]) => u.includes(MODELO)).reduce((a, [, b]) => a + b, 0)

/** fps y llamadas, contando cuadros de verdad durante `s` segundos. */
const medir = (s) =>
  p.evaluate(
    (ms) =>
      new Promise((listo) => {
        const llamadas = []
        const render = []
        let cuadros = 0
        const t0 = performance.now()
        const paso = () => {
          cuadros++
          llamadas.push(window.__costoEscena.llamadas)
          render.push(window.__costoEscena.ms)
          if (performance.now() - t0 < ms) requestAnimationFrame(paso)
          else {
            const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
            listo({ fps: (cuadros * 1000) / (performance.now() - t0), llamadas: med(llamadas), msRender: med(render) })
          }
        }
        requestAnimationFrame(paso)
      }),
    s * 1000,
  )

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await p.waitForFunction(() => window.__inspeccion, null, { timeout: 40_000 })
const menu = p.getByRole('navigation', { name: 'Secciones', exact: true })
if (EN_ESTANTE) {
  await menu.locator('button[data-lugar="pool"]').click()
  await p.waitForTimeout(4000)
  // Se mueve con el paralaje: Playwright nunca la ve quieta.
  await p.getByRole('button', { name: /Ir al estante/ }).click({ force: true })
} else await menu.getByRole('button', { name: POSTER ? LUGAR : 'Equipo', exact: true }).click()
await p.mouse.move(40, 860)
await p.waitForTimeout(4000)

const enFrio = total()
const modeloEnFrio = delModelo()
const cerrada = await medir(SEGUNDOS)

const punto = process.env.PUNTO
  ? Object.fromEntries(process.env.PUNTO.split(',').map((v, i) => [i ? 'y' : 'x', Number(v)]))
  : await p.evaluate((id) => window.__inspeccion.enPantalla(id), OBJETO)
await p.mouse.move(punto.x, punto.y, { steps: 3 })
const t0 = Date.now()
await p.waitForFunction((id) => document.querySelector('canvas') && window.__inspeccion.estado.pedidos.has(id), OBJETO)
await p.mouse.click(punto.x, punto.y)
await p.waitForFunction(() => window.__inspeccion.estado.progreso > 0.999, null, { timeout: 30_000 })
const hastaAbrir = Date.now() - t0
await p.waitForTimeout(500)
const abierta = await medir(SEGUNDOS)
await p.keyboard.press('Escape')
await p.waitForFunction(() => window.__inspeccion.estado.progreso === 0)
await p.waitForTimeout(500)
const despues = await medir(SEGUNDOS)
await nav.close()

const kb = (b) => `${(b / 1024).toFixed(0)} KB`
const f = (m) => `${m.fps.toFixed(1)} fps, ${m.llamadas} llamadas, ${m.msRender.toFixed(2)} ms de render`
console.log(`en frío: ${kb(enFrio)} bajados, de ${OBJETO} ${kb(modeloEnFrio)}`)
console.log(`el modelo: ${kb(delModelo())}; del hover a abierta, ${hastaAbrir} ms`)
console.log(`cerrada:          ${f(cerrada)}`)
console.log(`abierta:          ${f(abierta)}`)
console.log(`cerrada de nuevo: ${f(despues)}`)
