/**
 * Elige las ventanas de la ciudad que se prenden y se apagan: las busca en el
 * panorama de `ciudad.py` y escribe `src/scene/ventanasCiudad.ts`.
 *
 *   node scripts/ventanas-ciudad.mjs [blender/salida/cuarto/ciudad.png]
 *
 * Son ventanas de verdad del render, no cuadrados puestos encima: el vidrio
 * apaga o enciende ese rectángulo del panorama. Se buscan en el tamaño con que
 * viaja la textura en `cuarto.glb`, 2048 × 512. Ver `specs/vida.md`.
 */
import sharp from 'sharp'
import { writeFileSync } from 'node:fs'

const ORIGEN = process.argv[2] ?? 'blender/salida/cuarto/ciudad.png'
const DESTINO = 'src/scene/ventanasCiudad.ts'
const ANCHO = 2048
const ALTO = 512
/** Cuántas: con más, la ciudad parpadea en vez de vivir. */
const CUANTAS = 18
/** La parte del panorama que da a los ventanales: atrás nuestro no hay ciudad. */
const U = [0.02, 0.73]

const { data } = await sharp(ORIGEN).resize(ANCHO, ALTO).removeAlpha().raw().toBuffer({ resolveWithObject: true })

const luma = (i) => (0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2]) / 255
// Una ventana prendida es cálida: el neón (rosa, celeste, blanco) no cuenta.
const prendida = (i) => {
  const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]
  return luma(i) > 0.42 && r > b * 1.35 && g > b * 1.05 && r >= g
}

const visto = new Uint8Array(ANCHO * ALTO)
const manchas = []
for (let y = 0; y < ALTO; y++)
  for (let x = 0; x < ANCHO; x++) {
    const i = y * ANCHO + x
    if (visto[i] || !prendida(i)) continue
    // Relleno por vecinos: una mancha es una ventana si es chica y casi cuadrada.
    const pila = [i]
    visto[i] = 1
    let [x0, y0, x1, y1, n, suma] = [x, y, x, y, 0, 0]
    while (pila.length) {
      const j = pila.pop()
      const [jx, jy] = [j % ANCHO, Math.floor(j / ANCHO)]
      n++
      suma += luma(j)
      ;[x0, y0, x1, y1] = [Math.min(x0, jx), Math.min(y0, jy), Math.max(x1, jx), Math.max(y1, jy)]
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [kx, ky] = [jx + dx, jy + dy]
        if (kx < 0 || ky < 0 || kx >= ANCHO || ky >= ALTO) continue
        const k = ky * ANCHO + kx
        if (!visto[k] && prendida(k)) {
          visto[k] = 1
          pila.push(k)
        }
      }
    }
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
    if (n < 3 || w > 6 || h > 7 || w * h > 30) continue
    // Que alrededor esté oscuro: si no, es parte de un cartel o de un resplandor.
    let borde = 0
    let cuenta = 0
    for (let yy = y0 - 2; yy <= y1 + 2; yy++)
      for (let xx = x0 - 2; xx <= x1 + 2; xx++) {
        if (xx >= x0 && xx <= x1 && yy >= y0 && yy <= y1) continue
        if (xx < 0 || yy < 0 || xx >= ANCHO || yy >= ALTO) continue
        borde += luma(yy * ANCHO + xx)
        cuenta++
      }
    if (borde / cuenta > (suma / n) * 0.45) continue
    manchas.push({ x0, y0, x1, y1, n, brillo: suma / n })
  }

// Repartidas a lo ancho: una por franja, la más grande y clara de cada una.
const elegidas = []
for (let k = 0; k < CUANTAS; k++) {
  const [a, b] = [U[0] + ((U[1] - U[0]) * k) / CUANTAS, U[0] + ((U[1] - U[0]) * (k + 1)) / CUANTAS]
  const franja = manchas.filter((m) => (m.x0 + m.x1) / 2 / ANCHO >= a && (m.x0 + m.x1) / 2 / ANCHO < b)
  franja.sort((p, q) => q.n * q.brillo - p.n * p.brillo)
  if (franja[0]) elegidas.push(franja[0])
}

const r4 = (v) => Number(v.toFixed(5))
// Medio texel de margen: el borde de la ventana viene suavizado.
const filas = elegidas.map((m) => `  [${r4((m.x0 - 0.5) / ANCHO)}, ${r4((m.y0 - 0.5) / ALTO)}, ${r4((m.x1 + 1.5) / ANCHO)}, ${r4((m.y1 + 1.5) / ALTO)}],`)

// Sin ventanas el vidrio se quedaría sin ninguna que cambie: mejor fallar acá.
if (!elegidas.length) throw new Error(`no encontré ventanas prendidas en ${ORIGEN}`)

writeFileSync(
  DESTINO,
  `// Lo escribe scripts/ventanas-ciudad.mjs con el panorama de ciudad.py: no se toca a mano.

/** Ventanas prendidas del panorama que se apagan cada tanto, en uv de la textura: [u0, v0, u1, v1]. */
export const VENTANAS: [number, number, number, number][] = [
${filas.join('\n')}
]
`,
)
console.log(`${manchas.length} ventanas en el panorama; elegidas ${elegidas.length} → ${DESTINO}`)
for (const m of elegidas) console.log(`  u ${((m.x0 + m.x1) / 2 / ANCHO).toFixed(3)} v ${((m.y0 + m.y1) / 2 / ALTO).toFixed(3)}  ${m.x1 - m.x0 + 1}×${m.y1 - m.y0 + 1}  ${m.n} px`)
