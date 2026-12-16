/**
 * Estudia la entrada de basement.studio, que es la referencia del proyecto.
 *
 *   node scripts/mirar-referencia.mjs [url] [segundos]
 *
 * **Para qué.** `AGENTS.md` fija basement.studio como vara de calidad, y hasta
 * ahora la comparación se hacía contra capturas sueltas que alguien pasaba a
 * mano. Con esto se puede mirar la entrada cuadro a cuadro y, sobre todo, ver
 * **qué descarga**: cuántos modelos, de qué tamaño, en qué formato y en qué
 * orden. Eso último es lo que no se puede deducir de una captura y es lo que
 * más dice sobre cómo está armado.
 *
 * Es lectura, nada más: se abre el sitio como lo abre cualquiera y se anota lo
 * que el navegador pide. No baja ni redistribuye sus assets.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const URL = process.argv[2] ?? 'https://basement.studio/'
const SEGUNDOS = Number(process.argv[3] ?? 14)
const SALIDA = 'blender/salida/referencia'

/** A qué milisegundos del arranque se saca cada captura. */
const MOMENTOS = (process.env.MOMENTOS ?? '400,900,1500,2200,3000,4000,5200,6500,8000,10000').split(',').map(Number)

mkdirSync(SALIDA, { recursive: true })

const navegador = await chromium.launch({
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
})

const contexto = await navegador.newContext({
  viewport: { width: 1600, height: 900 },
  reducedMotion: 'no-preference',
})

const pagina = await contexto.newPage()

/** Todo lo que pide el navegador, para entender cómo está construido. */
const pedidos = []
pagina.on('response', (r) => {
  const url = r.url()
  const tipo = r.request().resourceType()
  const largo = Number(r.headers()['content-length'] ?? 0)
  pedidos.push({ url, tipo, largo, ms: Date.now() - t0 })
})

const t0 = Date.now()
await pagina.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60_000 })

for (const ms of MOMENTOS) {
  const espera = ms - (Date.now() - t0)
  if (espera > 0) await pagina.waitForTimeout(espera)
  await pagina.screenshot({ path: join(SALIDA, `ref-${String(ms).padStart(5, '0')}ms.png`) })
  console.log(`  captura a ${ms} ms`)
}

const resto = SEGUNDOS * 1000 - (Date.now() - t0)
if (resto > 0) await pagina.waitForTimeout(resto)

// Qué tecnología usa, preguntándoselo a la página.
const stack = await pagina.evaluate(() => {
  const canvas = document.querySelector('canvas')
  const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl')
  return {
    canvas: canvas ? `${canvas.width}x${canvas.height}` : '(sin canvas)',
    cssCanvas: canvas ? `${canvas.clientWidth}x${canvas.clientHeight}` : '',
    // El dpr real al que dibujan: la relación entre el búfer y su tamaño en CSS.
    dpr: canvas ? +(canvas.width / Math.max(canvas.clientWidth, 1)).toFixed(2) : 0,
    imageRendering: canvas ? getComputedStyle(canvas).imageRendering : '',
    next: Boolean(document.querySelector('#__next, [id^="__NEXT"]')),
    three: typeof window.THREE !== 'undefined',
  }
})

await contexto.close()
await navegador.close()

console.log('')
console.log('=== cómo dibujan ===')
console.log('  búfer del canvas ', stack.canvas)
console.log('  tamaño en CSS    ', stack.cssCanvas)
console.log('  dpr efectivo     ', stack.dpr, stack.dpr < 1 ? '(dibujan más chico y estiran)' : '')
console.log('  image-rendering  ', stack.imageRendering)
console.log('  Next.js          ', stack.next)

const modelos = pedidos.filter((p) => /\.(glb|gltf|ktx2|basis|bin|hdr|exr)(\?|$)/i.test(p.url))
console.log('')
console.log(`=== assets 3D que bajan (${modelos.length}) ===`)
for (const m of modelos.slice(0, 30)) {
  const nombre = m.url.split('/').pop().split('?')[0]
  const kb = m.largo ? `${(m.largo / 1024).toFixed(0)} KB` : '—'
  console.log(`  ${String(m.ms).padStart(6)} ms  ${kb.padStart(9)}  ${nombre.slice(0, 60)}`)
}

const porTipo = {}
for (const p of pedidos) porTipo[p.tipo] = (porTipo[p.tipo] ?? 0) + 1
console.log('')
console.log('=== pedidos por tipo ===')
for (const [t, n] of Object.entries(porTipo).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${t.padEnd(12)} ${n}`)
}

const total = pedidos.reduce((s, p) => s + p.largo, 0)
console.log('')
console.log(`total declarado por content-length: ${(total / 1048576).toFixed(2)} MB en ${pedidos.length} pedidos`)
