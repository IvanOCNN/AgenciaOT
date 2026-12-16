/**
 * Dibuja la silueta de un pedazo de un .obj, para poder mirarlo sin abrir nada.
 *
 * Existe para contestar dudas sobre la geometría —"¿esta mano tiene un dedo de
 * más?"— que a ojo, y sobre todo en una vista de perfil, no se contestan: los
 * dedos se tapan entre sí y cualquier bulto parece uno más.
 *
 *   node scripts/ver-malla.mjs <modelo.obj> <salida> [cm-desde-la-punta]
 *
 * Recorta los últimos N centímetros del eje más largo —en un personaje en pose
 * A eso es la mano— y lo proyecta desde tres lados. Cuenta además, por franjas,
 * cuántos trozos separados hay: en una mano abierta el máximo es el número de
 * dedos que se ven desde ese lado.
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const sharp = createRequire(new URL('../package.json', import.meta.url))('sharp')

const [, , archivo, salida = 'malla', cmArg = '11'] = process.argv
if (!archivo) {
  console.error('uso: node scripts/ver-malla.mjs <modelo.obj> <salida> [cm-desde-la-punta]')
  process.exit(1)
}
const CM = Number(cmArg)
const W = 900
const H = 700

const vs = []
const fs = []
for (const l of readFileSync(archivo, 'utf8').split('\n')) {
  if (l.startsWith('v ')) {
    const p = l.split(/\s+/)
    vs.push([+p[1], +p[2], +p[3]])
  } else if (l.startsWith('f ')) {
    const p = l.split(/\s+/).slice(1).map((t) => +t.split('/')[0] - 1)
    for (let i = 1; i + 1 < p.length; i++) fs.push([p[0], p[i], p[i + 1]])
  }
}

const maxX = Math.max(...vs.map((v) => v[0]))
const dentro = (i) => vs[i][0] > maxX - CM
const caras = fs.filter((f) => f.every(dentro))
console.log(`${archivo}\n  ${caras.length} triángulos en los últimos ${CM} cm`)

/** Cuántos trozos separados hay en cada franja. El máximo es lo que interesa. */
function contarTrozos(buf) {
  let mayor = 0
  for (let y = 0; y < H; y += 6) {
    const anchos = []
    let ancho = 0
    for (let x = 0; x < W; x++) {
      if (buf[y * W + x]) ancho++
      else if (ancho) { anchos.push(ancho); ancho = 0 }
    }
    if (ancho) anchos.push(ancho)
    const gruesos = anchos.filter((a) => a > 10).length
    if (gruesos > mayor) mayor = gruesos
  }
  return mayor
}

for (const [nombre, ejeA, ejeB] of [['frente', 0, 1], ['arriba', 0, 2], ['punta', 2, 1]]) {
  const pts = [...new Set(caras.flat())].map((i) => vs[i])
  if (!pts.length) break
  const a = pts.map((p) => p[ejeA])
  const b = pts.map((p) => p[ejeB])
  const [a0, a1, b0, b1] = [Math.min(...a), Math.max(...a), Math.min(...b), Math.max(...b)]
  const esc = Math.min((W - 40) / (a1 - a0 || 1), (H - 40) / (b1 - b0 || 1))
  const px = (v) => Math.round((v[ejeA] - a0) * esc) + 20
  const py = (v) => H - 20 - Math.round((v[ejeB] - b0) * esc)

  const buf = Buffer.alloc(W * H, 0)
  for (const f of caras) {
    const p = f.map((i) => [px(vs[i]), py(vs[i])])
    const xs = p.map((q) => q[0])
    const ys = p.map((q) => q[1])
    for (let y = Math.max(0, Math.min(...ys)); y <= Math.min(H - 1, Math.max(...ys)); y++) {
      for (let x = Math.max(0, Math.min(...xs)); x <= Math.min(W - 1, Math.max(...xs)); x++) {
        const d = (m, n) => (x - p[m][0]) * (p[n][1] - p[m][1]) - (y - p[m][1]) * (p[n][0] - p[m][0])
        const [d1, d2, d3] = [d(0, 1), d(1, 2), d(2, 0)]
        if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) buf[y * W + x] = 255
      }
    }
  }
  await sharp(buf, { raw: { width: W, height: H, channels: 1 } }).png().toFile(`${salida}-${nombre}.png`)
  console.log(`  ${nombre.padEnd(7)} máximo ${contarTrozos(buf)} trozos separados → ${salida}-${nombre}.png`)
}
