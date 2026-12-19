/**
 * Cada pantalla del estudio de cerca, con la escena de verdad.
 *
 *   pnpm exec vite build --outDir blender/salida/pantallas/dist
 *   node scripts/con-preview.mjs blender/salida/pantallas/dist -- node scripts/ver-pantallas.mjs [--salida blender/salida/pantallas/despues] [--solo 0,6] [--consulta sinps1]
 *
 * No lleva tomas escritas a mano: lee del .glb publicado dónde está cada
 * azulejo del material `pantallas` y hacia dónde mira, y pone la cámara de
 * `?ajustar` enfrente, un poco arriba. Si se mueve un monitor, las tomas lo
 * siguen. Deja `pantalla-<azulejo>.png` por pantalla y, con `--lienzo` (contra
 * `pnpm run dev`), el lienzo entero de las pantallas en `lienzo.png`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const arg = (clave, omision) => {
  const i = process.argv.indexOf(clave)
  return i > 0 ? process.argv[i + 1] : omision
}
const SALIDA = arg('--salida', 'blender/salida/pantallas/despues')
const SOLO = (arg('--solo', '') ?? '').split(',').filter(Boolean).map(Number)
const CONSULTA = arg('--consulta', '')
/** Lo que tarda la entrada completa, con margen. */
const CARGA = 12_000
const NOMBRES = ['imac-isla', 'imac-1', 'imac-2', 'imac-3', 'macbook-isla', 'macbook-3', 'gamer', 'tele']

/** Dónde está cada azulejo, en metros de Blender: centro, normal y ancho. */
async function azulejos() {
  const { archivo } = JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8'))
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(`public${archivo}`)
  await doc.transform(dequantize())
  const salida = {}
  for (const nodo of doc.getRoot().listNodes()) {
    const m = nodo.getWorldMatrix()
    for (const prim of nodo.getMesh()?.listPrimitives() ?? []) {
      if (prim.getMaterial()?.getName() !== 'pantallas') continue
      const pos = prim.getAttribute('POSITION')
      const uv = prim.getAttribute('TEXCOORD_0')
      // De glTF (Y arriba) a Blender (Z arriba): (x, -z, y).
      const P = []
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, [])
        const w = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k])
        P.push({ p: [w[0], -w[2], w[1]], uv: uv.getElement(i, []) })
      }
      // Cada pantalla es un pedazo suelto de la malla: se juntan por triángulos.
      const padre = P.map((_, i) => i)
      const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])))
      const idx = prim.getIndices()?.getArray() ?? P.map((_, i) => i)
      const normales = new Map()
      for (let k = 0; k < idx.length; k += 3) {
        const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]].map((i) => P[i].p)
        const e1 = a.map((v, j) => b[j] - v)
        const e2 = a.map((v, j) => c[j] - v)
        const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        padre[raiz(idx[k + 1])] = raiz(idx[k])
        padre[raiz(idx[k + 2])] = raiz(idx[k])
        normales.set(idx[k], n)
      }
      const grupos = new Map()
      P.forEach((v, i) => grupos.set(raiz(i), [...(grupos.get(raiz(i)) ?? []), i]))
      for (const indices of grupos.values()) {
        const vs = indices.map((i) => P[i])
        const media = (f) => vs.reduce((s, v) => s + f(v), 0) / vs.length
        // Con flipY apagado, la fila de arriba del lienzo es la de v chica: ahí van 4 a 7.
        const tile = Math.floor(media((v) => v.uv[0]) * 4) + (media((v) => v.uv[1]) < 0.5 ? 4 : 0)
        let n = [0, 0, 0]
        for (const i of indices) if (normales.has(i)) n = n.map((x, j) => x + normales.get(i)[j])
        const largo = Math.hypot(...n)
        // Un vértice suelto no tiene normal; y si un azulejo quedó partido, gana el pedazo grande.
        if (largo === 0 || (salida[tile]?.vertices ?? 0) > vs.length) continue
        const centro = [0, 1, 2].map((j) => media((v) => v.p[j]))
        const ancho = Math.max(...vs.map((v) => Math.hypot(...v.p.map((x, j) => x - centro[j])))) * 2 * 0.86
        salida[tile] = { centro, normal: n.map((x) => x / largo), ancho, vertices: vs.length }
      }
    }
  }
  return salida
}

const tiles = await azulejos()
mkdirSync(SALIDA, { recursive: true })
writeFileSync(`${SALIDA}/azulejos.json`, JSON.stringify(tiles, null, 1))
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })).newPage()

for (const [tile, { centro, normal, ancho }] of Object.entries(tiles)) {
  if (SOLO.length && !SOLO.includes(Number(tile))) continue
  // Cerca: entre la pantalla y la cara de quien la usa, que está a medio metro.
  const lejos = Math.max(0.3, ancho * 0.85)
  // Un poco arriba y al costado, para no mirarla de frente como un plano.
  const desde = centro.map((c, j) => c + normal[j] * lejos + (j === 2 ? lejos * 0.25 : 0) + (j === 0 ? normal[1] * lejos * 0.14 : 0) - (j === 1 ? normal[0] * lejos * 0.14 : 0))
  const fmt = (v) => v.map((x) => x.toFixed(3)).join(',')
  const extra = CONSULTA ? `&${CONSULTA}` : ''
  await p.goto(`${URL}?ajustar&desde=${fmt(desde)}&hacia=${fmt(centro)}${extra}`, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(CARGA)
  await p.addStyleTag({ content: 'pre.fixed{display:none!important}' })
  await p.mouse.move(30, 870)
  await p.screenshot({ path: `${SALIDA}/pantalla-${tile}-${NOMBRES[tile]}.png` })
  console.log(`  ${tile} ${NOMBRES[tile]}  ${fmt(centro)}  ancho ${ancho.toFixed(2)} m`)
}
if (process.argv.includes('--lienzo')) {
  await p.goto(URL, { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => '__pantallas' in window, null, { timeout: 30_000 })
  await p.waitForTimeout(4000)
  const png = await p.evaluate(() => window.__pantallas.toDataURL('image/png').split(',')[1])
  writeFileSync(`${SALIDA}/lienzo.png`, Buffer.from(png, 'base64'))
}
await nav.close()
