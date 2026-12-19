/**
 * Mueve el cursor sobre el estudio desde que abre la página y saca una captura
 * por segundo: si la entrada se queda en el plano de líneas, se ve acá.
 *
 *   URL=… LENTO=1 node scripts/mouse-en-carga.mjs
 *
 * `LENTO=1` emula una red de 4 Mbps; `QUIETO=1` no mueve el cursor. El progreso
 * de la entrada (`window.__entrada`) sólo se ve contra `pnpm run dev`.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SALIDA = process.env.SALIDA ?? 'blender/salida/mouse/carga'
const SEGUNDOS = Number(process.env.SEGUNDOS ?? 25)
mkdirSync(SALIDA, { recursive: true })

async function casiNegro(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let n = 0
  for (let i = 0; i < data.length; i += info.channels) if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] < 12) n++
  return n / (info.width * info.height)
}

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })
const p = await ctx.newPage()
const errores = []
p.on('pageerror', (e) => errores.push(e.message))
p.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
if (process.env.LENTO) {
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 500_000, uploadThroughput: 200_000 })
}
await p.goto(URL + (process.env.QUERY ?? ''), { waitUntil: 'domcontentloaded' })
const t0 = Date.now()
let paso = 0
while (Date.now() - t0 < SEGUNDOS * 1000) {
  if (!process.env.QUIETO) {
    for (let k = 0; k < 10; k++) {
      const a = (paso * 10 + k) / 7
      await p.mouse.move(800 + Math.cos(a) * 600, 450 + Math.sin(a * 1.3) * 300)
      await p.waitForTimeout(60)
    }
  } else await p.waitForTimeout(600)
  const png = await p.screenshot()
  const s = ((Date.now() - t0) / 1000).toFixed(1)
  const estado = await p.evaluate(() => (window.__entrada ? JSON.stringify(window.__entrada.estado.progreso) : ''))
  console.log(`${s}s negro ${(100 * (await casiNegro(png))).toFixed(1)}% ${estado}`)
  await sharp(png).toFile(`${SALIDA}/${String(paso).padStart(2, '0')}.png`)
  paso++
}
if (errores.length) console.log('errores:\n  ' + [...new Set(errores)].join('\n  '))
await nav.close()
