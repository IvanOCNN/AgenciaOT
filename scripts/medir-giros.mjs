// Giro de la cabeza contra el pecho (total y torsión) y de la muñeca izquierda, cuadro a cuadro.
// node scripts/medir-giros.mjs public/models/poses/<quien>/<pose>.glb desde hasta [paso]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const [archivo, desde, hasta, paso = '0.0333'] = process.argv.slice(2)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(archivo)
const root = doc.getRoot()
const q = { mul: (a, b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],
  inv: a => [-a[0], -a[1], -a[2], a[3]] }
const nodos = Object.fromEntries(root.listNodes().map(n => [n.getName().replace(/^mixamorig:?/, ''), n]))
const anim = root.listAnimations()[0]
const pista = {}
for (const c of anim.listChannels()) if (c.getTargetPath() === 'rotation') pista[c.getTargetNode().getName().replace(/^mixamorig:?/, '')] = c.getSampler()
// Los cuaterniones del clip vienen en int16 (meshopt): `getArray()` no los normaliza, y `rot()` sí.
function rot(nombre, t) {
  const s = pista[nombre]
  if (!s) return nodos[nombre].getRotation()
  const ts = s.getInput().getArray(), vs = s.getOutput().getArray()
  let i = 0
  while (i < ts.length - 2 && ts[i + 1] < t) i++
  const k = Math.min(1, Math.max(0, (t - ts[i]) / (ts[i + 1] - ts[i])))
  const a = Array.from(vs.slice(i * 4, i * 4 + 4)), b = Array.from(vs.slice(i * 4 + 4, i * 4 + 8))
  const d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3], sg = d < 0 ? -1 : 1
  const r = a.map((x, j) => x * (1 - k) + sg * b[j] * k), n = Math.hypot(...r)
  return r.map(x => x / n)
}
const reposo = n => nodos[n].getRotation()
// giro relativo al reposo de una cadena de huesos: (reposo)^-1 * (actual)
function rel(cadena, t) {
  let a = [0, 0, 0, 1], r = [0, 0, 0, 1]
  for (const n of cadena) { a = q.mul(a, rot(n, t)); r = q.mul(r, reposo(n)) }
  return q.mul(q.inv(r), a)
}
const grados = x => x * 180 / Math.PI
// torsión sobre Y (el eje del hueso) y el resto, en X y Z
function partes(d) {
  const [x, y, z, w] = d
  const n = Math.hypot(y, w) || 1
  const tw = [0, y / n, 0, w / n]
  const sw = q.mul(d, q.inv(tw))
  return { total: grados(2 * Math.acos(Math.min(1, Math.abs(w)))), torsion: grados(2 * Math.atan2(tw[1], tw[3])), x: grados(2 * Math.asin(Math.max(-1, Math.min(1, sw[0])))), z: grados(2 * Math.asin(Math.max(-1, Math.min(1, sw[2])))) }
}
const lineas = []
let antes = null
for (let t = Number(desde); t <= Number(hasta) + 1e-6; t += Number(paso)) {
  const c = partes(rel(['Neck', 'Head'], t))
  const m = partes(rel(['LeftHand'], t))
  const v = antes ? (c.torsion - antes.torsion) / Number(paso) : 0
  lineas.push(`${t.toFixed(2)}  cabeza ${c.total.toFixed(0)}° (gira ${c.torsion.toFixed(0)}°, ${v.toFixed(0)}°/s; x ${c.x.toFixed(0)} z ${c.z.toFixed(0)})  muñeca izq ${m.total.toFixed(0)}° (x ${m.x.toFixed(0)} z ${m.z.toFixed(0)} torsión ${m.torsion.toFixed(0)})`)
  antes = c
}
console.log(lineas.join('\n'))
