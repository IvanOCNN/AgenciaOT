/**
 * Cuándo se ve algo, con la red emulada a 9 Mbps.
 *
 * Los dos hitos que importan de la carga: cuándo aparece el wireframe y cuándo
 * la escena toma color. Se miden mirando los píxeles y no un evento del
 * navegador, que es lo único que no miente sobre lo que ve una persona.
 *
 *   pnpm build && pnpm preview   (en otra terminal)
 *   node scripts/medir-hitos.mjs
 */
import { chromium } from 'playwright'
import sharp from 'sharp'

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })
const p = await ctx.newPage()
const cdp = await ctx.newCDPSession(p)
await cdp.send('Network.enable')
await cdp.send('Network.emulateNetworkConditions', {
  offline: false, latency: 70,
  downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8,
})

const t0 = Date.now()
await p.goto(process.argv[2] ?? 'http://localhost:4173/', { waitUntil: 'domcontentloaded' })

let wireframe = null, color = null
while (Date.now() - t0 < 16000 && !color) {
  const { data, info } = await sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let suma = 0, saturado = 0
  for (let i = 0; i < data.length; i += 3 * 37) {
    const r = data[i], g = data[i+1], b = data[i+2]
    suma += (r + g + b) / 3
    if (Math.max(r,g,b) - Math.min(r,g,b) > 26) saturado++   // pixel con color, no gris
  }
  const n = Math.ceil(data.length / (3 * 37))
  const t = Date.now() - t0
  if (!wireframe && suma / n > 3) wireframe = t
  if (wireframe && saturado / n > 0.10) color = t
}
await ctx.close(); await nav.close()
console.log('  primer píxel dibujado (wireframe) :', wireframe ?? '—', 'ms')
console.log('  escena con color                  :', color ?? '(no llegó en 16 s)', 'ms')
