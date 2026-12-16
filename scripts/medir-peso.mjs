/**
 * Cuánto baja la portada en frío: los bytes que cruzan la red, sin caché.
 *
 *   pnpm build && pnpm preview --port 4181   (en otra terminal)
 *   URL=http://localhost:4181/ node scripts/medir-peso.mjs [--json]
 *
 * Cuenta lo que llega hasta que la escena lleva un rato andando, sin tocar
 * nada: lo que paga quien abre el sitio y lo mira. Son bytes ya comprimidos por
 * el servidor de `preview`; en producción los .js viajan con brotli y pesan algo
 * menos.
 */
import { chromium } from 'playwright'
import { extname } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:4173/'
/** La carga entera y un resto: la gente y las texturas llegan después del color. */
const ESPERA = 20_000

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })
const p = await ctx.newPage()
const cdp = await ctx.newCDPSession(p)
await cdp.send('Network.enable')
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })

const pedidos = new Map()
cdp.on('Network.requestWillBeSent', (e) => pedidos.set(e.requestId, { url: e.request.url, bytes: 0 }))
cdp.on('Network.loadingFinished', (e) => {
  const pedido = pedidos.get(e.requestId)
  if (pedido) pedido.bytes = e.encodedDataLength
})

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(ESPERA)
await nav.close()

const tipoDe = (url) => {
  const ext = extname(new globalThis.URL(url).pathname).slice(1).toLowerCase()
  if (['glb', 'gltf', 'bin', 'fbx'].includes(ext)) return 'modelos'
  if (['ktx2', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'svg', 'ico'].includes(ext)) return 'imágenes'
  if (['js', 'mjs', 'wasm'].includes(ext)) return 'código'
  if (['woff', 'woff2', 'ttf', 'otf'].includes(ext)) return 'fuentes'
  if (ext === 'css') return 'estilos'
  return ext === '' || ext === 'html' ? 'documento' : 'otros'
}

const lista = [...pedidos.values()].filter((x) => x.bytes > 0).sort((a, b) => b.bytes - a.bytes)
const porTipo = {}
for (const x of lista) porTipo[tipoDe(x.url)] = (porTipo[tipoDe(x.url)] ?? 0) + x.bytes
const total = lista.reduce((s, x) => s + x.bytes, 0)
const mb = (b) => (b / 1e6).toFixed(2)

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ total, pedidos: lista.length, porTipo, lista }, null, 1))
} else {
  console.log(`  total      ${mb(total)} MB en ${lista.length} pedidos`)
  for (const [tipo, bytes] of Object.entries(porTipo).sort((a, b) => b[1] - a[1])) console.log(`  ${tipo.padEnd(10)} ${mb(bytes)} MB`)
  console.log('  los más pesados:')
  for (const x of lista.slice(0, 10)) console.log(`    ${mb(x.bytes).padStart(6)} MB  ${new globalThis.URL(x.url).pathname}`)
}
