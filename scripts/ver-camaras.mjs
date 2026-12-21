/**
 * Los lugares del estudio contra los de antes (`?camaras=antes`), para decidir
 * mirando. Ver `specs/camaras.md`.
 *
 *   pnpm build && pnpm preview --port 4182   (en otra terminal)
 *   URL=http://localhost:4182/ node scripts/ver-camaras.mjs
 *
 * Saca cada vista, antes y ahora, a 1600 × 900 y a 390 × 844, mide a la
 * gente con `?medir` y arma una lámina por vista en `blender/salida/camaras/`,
 * con la tabla de píxeles por metro en `medidas.json` y `medidas.md`.
 *
 * Para calibrar un encuadre sin recompilar, en coordenadas del mundo:
 *
 *   node scripts/ver-camaras.mjs plano nombre=puesto_sillon:4.2,1.1,-1.0:7.0,0.9,-2.3:40[:28]
 *
 * (objeto : cámara x,y,z : mira x,y,z : fov [: grados de costado, parado [: fija]]). Deja la
 * captura en `camaras/planos/` e imprime el encuadre listo para `encuadres.ts`.
 * Con `--parado` la saca también a 390 × 844.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SALIDA = 'blender/salida/camaras'
const PANTALLAS = { apaisado: { width: 1600, height: 900 }, parado: { width: 390, height: 844 } }
/** A quién se mide en cada vista. */
const PRINCIPAL = { inicio: null, servicios: 'puesto_sillon', equipo: 'puesto_isla', gamer: 'puesto_gamer', pool: null, cocina: 'puesto_cafe' }
const MODELO = `public${JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8')).archivo}`

mkdirSync(`${SALIDA}/planos`, { recursive: true })

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })

async function abrir(url, pantalla) {
  const ctx = await nav.newContext({ viewport: pantalla, reducedMotion: 'no-preference' })
  const p = await ctx.newPage()
  await p.goto(url, { waitUntil: 'domcontentloaded' })
  // Hasta que estén los cuatro y la entrada haya cerrado.
  await p.waitForFunction(() => JSON.parse(document.getElementById('medir-camara')?.textContent || '{}').gente?.length === 4, null, { timeout: 60_000 })
  await p.waitForTimeout(6_000)
  // El cursor lejos de todo, como en `ver-lugares.mjs`.
  await p.mouse.move(30, pantalla.height - 30)
  return { ctx, p }
}

const medida = (p) => p.evaluate(() => JSON.parse(document.getElementById('medir-camara').textContent))

/**
 * Espera a que la cámara llegue y a que se vaya el cartel del lugar. No se
 * espera a `quieta`: con el balanceo la cámara nunca lo está del todo, y el
 * viaje más largo dura 1,35 s.
 */
async function quieta(p) {
  await p.waitForTimeout(3_400)
  return medida(p)
}

const resumen = (m, quien) =>
  m.gente
    .filter((g) => g.pctAlto > 0)
    .map((g) => `${g.puesto === quien ? '*' : ' '}${g.puesto.replace('puesto_', '')} ${g.pxPorMetro} px/m ${g.pctAlto}%${g.entera ? '' : ' (cortada)'}`)
    .join(' · ')

if (process.argv[2] === 'plano') {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(MODELO)
  const donde = Object.fromEntries(doc.getRoot().listNodes().map((n) => [n.getName(), n.getWorldTranslation()]))
  const planos = process.argv.slice(3).filter((a) => a.includes('=')).map((a) => {
    const [nombre, resto] = a.split('=')
    const [objeto, cam, mira, fov, ancho, fija] = resto.split(':')
    const c = cam.split(',').map(Number)
    const m = mira.split(',').map(Number)
    const o = donde[objeto]
    if (!o) throw new Error(`no hay ${objeto} en ${MODELO}`)
    const d = [c[0] - m[0], c[1] - m[1], c[2] - m[2]]
    const e = {
      objeto,
      offset: m.map((v, i) => +(v - o[i]).toFixed(3)),
      distancia: +Math.hypot(d[0], d[2]).toFixed(3),
      altura: +d[1].toFixed(3),
      giro: +Math.atan2(d[0], d[2]).toFixed(4),
      fov: +fov,
      ancho: ancho ? +ancho : undefined,
      fija: fija === 'fija',
    }
    return { nombre, e, hash: `#plano=${[e.objeto, ...e.offset, e.distancia, e.altura, e.giro, e.fov, ...(e.ancho || e.fija ? [e.ancho ?? 0] : []), ...(e.fija ? ['fija'] : [])].join(',')}` }
  })
  const cuales = process.argv.includes('--parado') ? ['apaisado', 'parado'] : ['apaisado']
  for (const cual of cuales) {
    const { ctx, p } = await abrir(`${URL}?medir${planos[0].hash}`, PANTALLAS[cual])
    for (const { nombre, e, hash } of planos) {
      await p.evaluate((h) => (window.location.hash = h), hash)
      const m = await quieta(p)
      await p.screenshot({ path: `${SALIDA}/planos/${nombre}-${cual}.png` })
      console.log(`${nombre} [${cual}] fov ${m.fov}  ${resumen(m)}`)
      if (cual === 'apaisado') {
        console.log(`  ancla: { objeto: '${e.objeto}', offset: [${e.offset.join(', ')}] }, distancia: ${e.distancia}, altura: ${e.altura}, giro: ${e.giro}, fov: ${e.fov}${e.ancho ? `, parado: { fov: ${e.ancho} }` : ''}${e.fija ? ', fija: true' : ''}`)
      }
    }
    await ctx.close()
  }
  await nav.close()
  process.exit(0)
}

/* ── Las láminas ─────────────────────────────────────────────────────────── */

const JUEGOS = ['antes', 'ahora']
const medidas = []

for (const [cual, pantalla] of Object.entries(PANTALLAS)) {
  for (const juego of JUEGOS) {
    const { ctx, p } = await abrir(`${URL}?medir${juego === 'antes' ? '&camaras=antes' : ''}`, pantalla)
    // El menú de arriba mueve la cámara; las pestañas del contenido, no.
    const movil = pantalla.width < 900
    const dialogo = p.locator('dialog#menu-movil[open]')
    const abrirMenu = async () => {
      if (movil && !await dialogo.isVisible()) {
        await p.locator('button[aria-label="Abrir menú"]').click()
        await dialogo.waitFor({ state: 'visible' })
      }
    }
    const menu = movil ? dialogo : p.locator('nav[aria-label="Secciones"]:visible')
    const botones = menu.locator('button[data-lugar]')
    await abrirMenu()
    await botones.first().waitFor({ state: 'visible' })
    const ids = await botones.evaluateAll(bs => bs.map(b => b.dataset.lugar))
    for (const id of ids) {
      await abrirMenu()
      await menu.locator(`button[data-lugar="${id}"]`).click()
      if (movil) await dialogo.waitFor({ state: 'hidden' })
      await p.mouse.move(30, pantalla.height - 30)
      const m = await quieta(p)
      await p.screenshot({ path: `${SALIDA}/${id}-${juego}-${cual}.png` })
      // En la vista general no hay una persona principal: se anota la que más ocupa.
      const quien = PRINCIPAL[id] ?? [...m.gente].sort((x, y) => y.pctAlto - x.pctAlto)[0]?.puesto
      const g = m.gente.find((x) => x.puesto === quien)
      medidas.push({ vista: id, juego, pantalla: cual, fov: m.fov, camara: m.camara, principal: quien, pxPorMetro: g?.pxPorMetro, pctAlto: g?.pctAlto, entera: g?.entera, gente: m.gente })
      console.log(`${id} ${juego} [${cual}] fov ${m.fov}  ${resumen(m, quien)}`)
    }
    await ctx.close()
  }
}
await nav.close()

writeFileSync(`${SALIDA}/medidas.json`, JSON.stringify(medidas, null, 1))

/** Una lámina: las capturas de una vista lado a lado, con su rótulo arriba. */
async function lamina(vista, cual) {
  const { width, height } = PANTALLAS[cual]
  const filas = 1
  const cols = JUEGOS.length / filas
  const rotulo = 44
  const piezas = []
  JUEGOS.forEach((juego, i) => {
    const m = medidas.find((x) => x.vista === vista && x.juego === juego && x.pantalla === cual)
    if (!m) return
    const x = (i % cols) * width
    const y = Math.floor(i / cols) * (height + rotulo)
    const dato = ` — ${(m.principal ?? '—').replace('puesto_', '')} ${m.pxPorMetro} px/m, ${m.pctAlto}% del alto${m.entera ? '' : ' (cortada)'}`
    const texto = `${juego.toUpperCase()} · fov ${Math.round(m.fov)}${dato}`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${rotulo}"><rect width="100%" height="100%" fill="#111"/><text x="12" y="${rotulo - 14}" font-family="Consolas, monospace" font-size="${cual === 'apaisado' ? 24 : 15}" fill="#e8e2d0">${texto}</text></svg>`
    piezas.push({ input: Buffer.from(svg), left: x, top: y })
    piezas.push({ input: `${SALIDA}/${vista}-${juego}-${cual}.png`, left: x, top: y + rotulo })
  })
  if (!piezas.length) return
  await sharp({ create: { width: cols * width, height: filas * (height + rotulo), channels: 3, background: '#000' } })
    .composite(piezas)
    .jpeg({ quality: 88 })
    .toFile(`${SALIDA}/lamina-${vista}-${cual}.jpg`)
  console.log(`  lamina-${vista}-${cual}.jpg`)
}

for (const vista of Object.keys(PRINCIPAL)) for (const cual of Object.keys(PANTALLAS)) await lamina(vista, cual)

/**
 * La cara, el borde del sillón y el piso del plano más cercano con la cara de
 * frente, al tamaño de pantalla y al triple: para ver cuánto se notan la
 * textura de la gente y el téxel del atlas de luz.
 */
async function recortes() {
  const m = medidas.find((x) => x.vista === 'servicios' && x.juego === 'ahora' && x.pantalla === 'apaisado')
  const g = m?.gente.find((x) => x.puesto === m.principal)
  if (!g) return
  const origen = `${SALIDA}/servicios-ahora-apaisado.png`
  const [x0, y0, x1, y1] = g.caja
  const lado = Math.round((y1 - y0) * 0.32)
  const zonas = [
    { left: Math.max(0, Math.round((x0 + x1) / 2 - lado / 2)), top: Math.max(0, Math.round(y0 - lado * 0.1)), width: lado, height: lado },
    { left: 1040, top: 700, width: lado, height: lado },
    { left: 1380, top: 690, width: lado, height: lado },
  ].map((z) => ({ ...z, left: Math.min(z.left, 1600 - lado), top: Math.min(z.top, 900 - lado) }))
  const piezas = []
  for (const [i, z] of zonas.entries()) {
    const chico = await sharp(origen).extract(z).toBuffer()
    const grande = await sharp(chico).resize(lado * 3, lado * 3, { kernel: 'nearest' }).toBuffer()
    piezas.push({ input: chico, left: i * (lado * 4 + 20), top: 0 }, { input: grande, left: i * (lado * 4 + 20) + lado + 10, top: 0 })
  }
  await sharp({ create: { width: 3 * (lado * 4 + 20), height: lado * 3, channels: 3, background: '#000' } })
    .composite(piezas)
    .png()
    .toFile(`${SALIDA}/recortes-servicios-ahora.png`)
  console.log(`  recortes-servicios-ahora.png (cara, borde del sillón y piso; ${g.pxPorMetro} px/m)`)
}

const tabla = ['| vista | juego | pantalla | fov | persona | px por metro | % del alto | entera |', '|---|---|---|---|---|---|---|---|']
for (const m of medidas) tabla.push(`| ${m.vista} | ${m.juego} | ${m.pantalla} | ${Math.round(m.fov)} | ${(m.principal ?? '—').replace('puesto_', '')} | ${m.pxPorMetro} | ${m.pctAlto} | ${m.entera ? 'sí' : 'no'} |`)
writeFileSync(`${SALIDA}/medidas.md`, tabla.join('\n') + '\n')
console.log(tabla.join('\n'))

await recortes()
