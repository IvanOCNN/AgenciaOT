// Flexión/extensión y desviación de las dos muñecas en todo un clip, contra el reposo.
// node scripts/medir-munecas.mjs public/models/poses/<quien>/<pose>.glb [paso] [Left|Right, para ver cada cuadro]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const [archivo, paso = '0.05', detalle = ''] = process.argv.slice(2)
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(archivo)
const root = doc.getRoot()
const nombre = n => n.getName().replace(/^mixamorig:?/, '')
const N = Object.fromEntries(root.listNodes().map(n => [nombre(n), n]))
const padre = {}
for (const n of root.listNodes()) for (const h of n.listChildren()) padre[nombre(h)] = nombre(n)
const qm = (a, b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
const qi = a => [-a[0], -a[1], -a[2], a[3]]
const qv = (q, v) => { const p = qm(qm(q, [...v, 0]), qi(q)); return p.slice(0, 3) }
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const norm = a => { const l = Math.hypot(...a); return a.map(x => x / l) }
// reposo en el mundo
function mundo(n) {
  if (!N[n]) return { q: [0, 0, 0, 1], p: [0, 0, 0] }
  const pa = padre[n] ? mundo(padre[n]) : { q: [0, 0, 0, 1], p: [0, 0, 0] }
  const s = N[n].getScale()
  return { q: qm(pa.q, N[n].getRotation()), p: pa.p.map((x, i) => x + qv(pa.q, N[n].getTranslation().map((y, j) => y * s[j]))[i]) }
}
const pista = {}
const anim = root.listAnimations()[0]
for (const c of anim.listChannels()) if (c.getTargetPath() === 'rotation') pista[nombre(c.getTargetNode())] = c.getSampler()
let fin = 0
for (const s of Object.values(pista)) fin = Math.max(fin, s.getInput().getArray().at(-1))
// Los cuaterniones del clip vienen en int16 (meshopt): `getArray()` no los normaliza, y `rot()` sí.
function rot(n, t) {
  const s = pista[n]
  if (!s) return N[n].getRotation()
  const ts = s.getInput().getArray(), vs = s.getOutput().getArray()
  let i = 0
  while (i < ts.length - 2 && ts[i + 1] < t) i++
  const k = Math.min(1, Math.max(0, (t - ts[i]) / (ts[i + 1] - ts[i])))
  const a = Array.from(vs.slice(i * 4, i * 4 + 4)), b = Array.from(vs.slice(i * 4 + 4, i * 4 + 8))
  const sg = dot(a, b) + a[3]*b[3] < 0 ? -1 : 1
  return norm(a.map((x, j) => x * (1 - k) + sg * b[j] * k))
}
const g = x => x * 180 / Math.PI
const out = {}
for (const lado of ['Left', 'Right']) {
  const H = lado + 'Hand'
  const wm = mundo(H), i1 = mundo(lado + 'HandIndex1').p, p1 = mundo(lado + 'HandPinky1').p, m1 = mundo(lado + 'HandMiddle1').p
  const dW = norm(sub(m1, wm.p))
  let nW = norm(cross(sub(i1, wm.p), sub(p1, wm.p)))
  // la palma mira abajo/adentro en el reposo: la normal hacia la palma
  const pulgar = mundo(lado + 'HandThumb2').p
  if (dot(nW, sub(pulgar, wm.p)) < 0) nW = nW.map(x => -x)
  const aW = norm(cross(dW, nW))         // eje de flexión, a lo ancho de la palma
  const radW = norm(sub(i1, p1))           // hacia el pulgar
  const inv = qi(wm.q)
  const d = qv(inv, dW), n = qv(inv, nW), rad = qv(inv, radW)
  let peor = { flex: [0, 0], ext: [0, 0], rad: [0, 0], cub: [0, 0] }
  const filas = []
  for (let t = 0; t <= fin + 1e-6; t += Number(paso)) {
    const delta = qm(qi(N[H].getRotation()), rot(H, t))  // en el marco del hueso
    const d2 = qv(delta, d)
    // cuánto se va la dirección de los dedos, repartido entre hacia la palma y hacia el pulgar
    const th = g(Math.acos(Math.max(-1, Math.min(1, dot(d2, d))))), cn = dot(d2, n), cr = dot(d2, rad), h = Math.hypot(cn, cr) || 1
    const flex = th * cn / h, dev = th * cr / h
    if (flex > peor.flex[0]) peor.flex = [flex, t]
    if (-flex > peor.ext[0]) peor.ext = [-flex, t]
    if (dev > peor.rad[0]) peor.rad = [dev, t]
    if (-dev > peor.cub[0]) peor.cub = [-dev, t]
    filas.push([t, flex, dev])
  }
  out[lado] = peor
  console.log(`${lado}: flexión ${peor.flex[0].toFixed(0)}° (${peor.flex[1].toFixed(1)} s), extensión ${peor.ext[0].toFixed(0)}° (${peor.ext[1].toFixed(1)} s), radial ${peor.rad[0].toFixed(0)}° (${peor.rad[1].toFixed(1)} s), cubital ${peor.cub[0].toFixed(0)}° (${peor.cub[1].toFixed(1)} s)`)
  if (detalle === lado) for (const [t, f, v] of filas) console.log(`  ${t.toFixed(2)} flex ${f.toFixed(0)} dev ${v.toFixed(0)}`)
}
console.log(`(${fin.toFixed(1)} s)`)
