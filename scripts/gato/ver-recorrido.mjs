/**
 * Dibuja el recorrido del gato sobre el plano del estudio publicado.
 *
 *   node scripts/gato/ver-recorrido.mjs [salida.png]
 *
 * Gris, el piso que se pisa; rojo, lo que hay a la altura del gato; azul, la
 * gente (y la cocina de Fabricio); verde, el camino; amarillo, las paradas.
 * Lo que choca, en magenta. Una grilla cada metro. Ver specs/gato.md.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'node:fs'
import { alcanzable, chocaCirculo, cuerpo, rasterizar, triangulosDe } from '../../src/scene/gato/piso.ts'
import { armarHorario, COCINA, enLaCurva, estadoDelGato, GENTE, PARADAS, sDeParada } from '../../src/scene/gato/recorrido.ts'

const salida = process.argv[2] ?? 'blender/salida/gato/recorrido.png'
const pub = JSON.parse(fs.readFileSync('src/scene/cuarto-publicado.json', 'utf8'))
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read('public' + pub.archivo)
await doc.transform(dequantize())
const puestos = Object.fromEntries(doc.getRoot().listNodes().filter((n) => n.getName().startsWith('puesto_'))
  .map((n) => { const m = n.getWorldMatrix(); return [n.getName(), { x: m[12], z: m[14] }] }))
const g = rasterizar(triangulosDe(doc))
const h = armarHorario()
const libres = alcanzable(g, enLaCurva(h.curva, 0))
const E = 4
const W = g.ancho * E, H = g.alto * E
const img = Buffer.alloc(W * H * 3)
const pintar = (cx, cz, [r, gg, b]) => {
  for (let y = 0; y < E; y++) for (let x = 0; x < E; x++) { const i = ((cz * E + y) * W + cx * E + x) * 3; img[i] = r; img[i + 1] = gg; img[i + 2] = b }
}
const celda = (p) => [Math.floor((p.x - g.x0) / g.paso), Math.floor((p.z - g.z0) / g.paso)]
for (let cz = 0; cz < g.alto; cz++) for (let cx = 0; cx < g.ancho; cx++) {
  const c = cz * g.ancho + cx
  const x = g.x0 + (cx + 0.5) * g.paso, z = g.z0 + (cz + 0.5) * g.paso
  let col = [25, 25, 25]
  if (libres[c]) col = [150, 150, 150]
  else if (g.ocupado[c]) col = [200, 60, 40]
  else if (g.piso[c]) col = [70, 70, 70]
  const gente = GENTE.some(({ puesto, radio }) => Math.hypot(x - puestos[puesto].x, z - puestos[puesto].z) < radio)
  if (gente || (x > COCINA.x0 && x < COCINA.x1 && z > COCINA.z0 && z < COCINA.z1)) col = col.map((v, i) => Math.round(v * 0.5 + [40, 90, 220][i] * 0.5))
  if (Math.abs(x - Math.round(x)) < g.paso / 2 || Math.abs(z - Math.round(z)) < g.paso / 2) col = col.map((v) => Math.min(255, v + 25))
  pintar(cx, cz, col)
}
let choques = 0
for (let s = 0; s < h.curva.largo; s += 0.02) {
  const l = enLaCurva(h.curva, s)
  const malo = cuerpo(l).some((k) => chocaCirculo(g, libres, k.centro, k.radio) > 0)
  if (malo) choques++
  const [cx, cz] = celda(l)
  pintar(cx, cz, malo ? [255, 0, 255] : [60, 220, 90])
}
for (const p of PARADAS) {
  const l = enLaCurva(h.curva, sDeParada(h.curva, p))
  const [cx, cz] = celda(l)
  for (let d = -2; d <= 2; d++) { pintar(cx + d, cz, [255, 220, 0]); pintar(cx, cz + d, [255, 220, 0]) }
  // hacia dónde mira
  for (let k = 3; k < 9; k++) pintar(cx + Math.round(Math.sin(l.rumbo) * k), cz + Math.round(Math.cos(l.rumbo) * k), [255, 220, 0])
}
await sharp(img, { raw: { width: W, height: H, channels: 3 } }).png().toFile(salida)
const quieto = h.tramos.filter((t) => t.s0 === undefined).reduce((a, t) => a + t.t1 - t.t0, 0)
console.log(`[gato] camino de ${h.curva.largo.toFixed(1)} m, vuelta de ${h.periodo.toFixed(0)} s (${(quieto / h.periodo * 100).toFixed(0)}% parado); ${choques} puntos que chocan → ${salida}`)
console.log('puestos', JSON.stringify(puestos))
void estadoDelGato
