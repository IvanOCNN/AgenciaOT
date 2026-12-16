/**
 * Cómo carga la portada: cuándo se ve, cuánto se traba el hilo y cuántos
 * shaders compila.
 *
 *   pnpm build && pnpm preview        (en otra terminal)
 *   node scripts/medir-carga.mjs [url] [mbps] [latencia] [cpu]
 *
 * `mbps` 0 es sin límite; `cpu` es cuántas veces más lenta se emula la CPU.
 * Las tareas largas son las que pasan de 50 ms: mientras duran, la página no
 * responde ni anima. Los hitos se miden mirando los píxeles.
 */
import { chromium } from 'playwright'
import sharp from 'sharp'

const [url = 'http://localhost:4173/', mbps = '9', latencia = '70', cpu = '1'] = process.argv.slice(2)

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 } })
const p = await ctx.newPage()
const cdp = await ctx.newCDPSession(p)
await cdp.send('Network.enable')
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
if (Number(cpu) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) })
if (Number(mbps) > 0)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: Number(latencia),
    downloadThroughput: (Number(mbps) * 1024 * 1024) / 8,
    uploadThroughput: (1.5 * 1024 * 1024) / 8,
  })

await p.addInitScript(() => {
  window.__carga = { largas: [], programas: [] }
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__carga.largas.push([Math.round(e.startTime), Math.round(e.duration)])
  }).observe({ type: 'longtask', buffered: true })
  // Cada `linkProgram` es un shader que three compila.
  const link = WebGL2RenderingContext.prototype.linkProgram
  WebGL2RenderingContext.prototype.linkProgram = function (programa) {
    window.__carga.programas.push(Math.round(performance.now()))
    return link.call(this, programa)
  }
})

const t0 = Date.now()
await p.goto(url, { waitUntil: 'domcontentloaded' })

// Los hitos, mirando los píxeles: algo dibujado, y la escena con color.
let wireframe = null
let color = null
while (Date.now() - t0 < 45_000 && !color) {
  const { data } = await sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let suma = 0
  let saturados = 0
  for (let i = 0; i < data.length; i += 3 * 37) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
    suma += (r + g + b) / 3
    if (Math.max(r, g, b) - Math.min(r, g, b) > 26) saturados++
  }
  const n = Math.ceil(data.length / (3 * 37))
  if (!wireframe && suma / n > 3) wireframe = Date.now() - t0
  if (wireframe && saturados / n > 0.1) color = Date.now() - t0
}
// La entrada cierra poco después del color, y ahí recompilaba todo: se espera a que pase.
await p.waitForTimeout(4000)

const { largas, programas } = await p.evaluate(() => window.__carga)
await nav.close()

const total = largas.reduce((s, [, d]) => s + d, 0)
const peor = largas.reduce((m, [, d]) => Math.max(m, d), 0)
console.log(`red ${Number(mbps) ? `${mbps} Mbps / ${latencia} ms` : 'sin límite'} · cpu ×${cpu}`)
console.log(`  wireframe            ${wireframe ?? '—'} ms`)
console.log(`  escena con color     ${color ?? '(no llegó en 45 s)'} ms`)
console.log(`  tareas largas        ${largas.length}, ${total} ms en total, la peor de ${peor} ms`)
console.log(`  shaders compilados   ${programas.length}`)
console.log(`  las largas           ${largas.filter(([, d]) => d > 200).map(([t, d]) => `${d} ms a los ${t}`).join(' · ') || 'ninguna de más de 200 ms'}`)
