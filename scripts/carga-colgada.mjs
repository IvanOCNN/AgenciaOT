/**
 * Mira qué hace la portada cuando el estudio no llega: cada 5 segundos dice si
 * hay lienzo o portada en plano, y al final saca una captura.
 *
 *   node scripts/con-preview.mjs dist -- node scripts/carga-colgada.mjs
 *
 * Por omisión el .glb del estudio cuelga sin responder nunca. Con `MBPS=1` no
 * cuelga: baja a ese ritmo, y la portada no tiene que rendirse.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const MBPS = Number(process.env.MBPS ?? 0)
const SEGUNDOS = Number(process.env.SEGUNDOS ?? (MBPS ? 120 : 60))
const SALIDA = process.env.SALIDA ?? 'blender/salida/colgada'
mkdirSync(SALIDA, { recursive: true })

const navegador = await chromium.launch({ headless: false, args: ['--use-angle=d3d11'] })
const p = await navegador.newPage({ viewport: { width: 1600, height: 900 } })
if (MBPS) {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 60,
    downloadThroughput: (MBPS * 1_000_000) / 8,
    uploadThroughput: 200_000,
  })
} else {
  await p.route(/\/models\/escena\/cuarto\.[0-9a-f]+\.glb$/, () => {})
}

const inicio = Date.now()
await p.goto(URL, { waitUntil: 'domcontentloaded' })
let plana = null
for (let s = 5; s <= SEGUNDOS; s += 5) {
  await p.waitForTimeout(inicio + s * 1000 - Date.now())
  const estado = await p.evaluate(() => ({
    plana: !!document.querySelector('section[aria-label="Portada"]')?.textContent?.includes('Seguí bajando'),
    lienzo: !!document.querySelector('canvas'),
  }))
  if (estado.plana && plana === null) plana = s
  console.log(`${String(s).padStart(3)} s  ${estado.plana ? 'portada en plano' : estado.lienzo ? 'lienzo' : 'nada'}`)
}
await p.screenshot({ path: `${SALIDA}/${MBPS ? `${MBPS}mbps` : 'colgada'}.png` })
console.log(plana === null ? 'nunca pasó a plano' : `pasó a plano entre ${plana - 5} y ${plana} s`)
const llego = await p.evaluate(() =>
  performance.getEntriesByType('resource').find((e) => /\/cuarto\.[0-9a-f]+\.glb$/.test(e.name))?.responseEnd,
)
console.log(llego ? `el estudio terminó de bajar a los ${(llego / 1000).toFixed(1)} s` : 'el estudio no terminó de bajar')
await navegador.close()
