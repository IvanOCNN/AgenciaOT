// node scripts/apoyo-mouse.mjs <prop-mouse recién comprimido> <destino>
import { lector } from './pies.ts'
import { Vector3 } from 'three'
import { resolve } from 'node:path'

const [, , origen, salida] = process.argv
if (!salida || resolve(origen) === resolve(salida)) throw Error('Se necesita un destino distinto')
const io = await lector()
const doc = await io.read(origen)
const nodo = doc.getRoot().listNodes().find(n => n.getName() === 'mouse')
const escala = nodo.getScale()[0] * 1000
const [malla] = nodo.getMesh().listPrimitives()
const puntos = malla.getAttribute('POSITION')
const normales = malla.getAttribute('NORMAL')
const colores = malla.getAttribute('COLOR_0')
if (Math.abs(puntos.getMaxNormalized([])[1] * escala - 19) > 0.3) throw Error('Se espera el mouse original')

// Ajuste en mm en el marco animado. La suela sigue en el pad, la cola
// crece bajo la palma y la rueda conserva su altura respecto a los botones.
for (let i = 0; i < puntos.getCount(); i++) {
  const p = new Vector3(...puntos.getElement(i, [])).multiplyScalar(escala)
  const n = new Vector3(...normales.getElement(i, []))
  const f = 16.5 * Math.exp(-(((p.z + 31) / 31) ** 2))
  const t = (p.y + 19) / 38
  p.y += f * t
  // Dejar margen en los costados de los botones al bajar el índice.
  const ancho = 1 - .035 * Math.exp(-(((p.z - 24) / 26) ** 2))
  n.x /= ancho
  n.z -= n.x * p.x * (1 - ancho) * 2 * (p.z - 24) / (26 * 26)
  p.x *= ancho
  puntos.setElement(i, p.divideScalar(escala).toArray())
  // Inversa transpuesta de la deformación vertical.
  n.y /= 1 + f / 38
  n.z += n.y * t * f * 2 * (p.z * escala + 31) / (31 * 31)
  normales.setElement(i, n.normalize().toArray())
  const color = colores.getElement(i, [])
  if (Math.max(...color) < .12) {
    colores.setElement(i, color.map((x, j) => x + [.035, .05, .075][j]))
  }
}
await io.write(salida, doc)
