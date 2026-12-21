/**
 * node scripts/agarre-cafe.mjs <original.glb> <salida.glb>
 * Aplicar una vez al café de Fabricio después de movimiento-natural.mjs.
 * Verificar con node scripts/auditar-contactos.mjs public fabricio/cafe
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Quaternion, Vector3 } from 'three'
import { lector } from './pies.ts'

const pocillo = { indiceI: [-2.9, 3, 10.2], pulgarI: [1.1, .6, -2.85] }
const abrir = { indiceD: [0, 0, -66], medioD: [0, 0, -62], anularD: [0, 0, -61] }
const pasar = { indiceD: [0, 0, -4], anularD: [0, 0, -2] }
const oponer = { pulgarD: [2.3, 5.4, -2.4, -.5, -2.5, -2.4] }
const acercar = { indiceD: [1, 0, 5.2], medioD: [.5, .5, 2.5] }
const cerrar = { indiceD: [-1.1, 1, -2.5], pulgarD: [0, 0, -1, 1.1, 0, 0] }

// Entrada, sostén y salida en cuadros del original a 30 Hz, desde cero.
// Cada terna es un vector de rotación local en grados, desde el nudillo.
// Se suman los gestos antes de componer con el giro propio de cada falange.
const ajustes = [
  // La izquierda suelta el pocillo y vuelve a tomarlo. Al repetir desde
  // el cuadro 810 conserva exactamente el mismo ajuste que al final.
  [[0, 0, 145, 157], pocillo],
  [[253, 265, 1062, 1062], pocillo],

  // En la base del pulgar hay dos caras de la palma que cruzaban el mango.
  // Al destrabar la mano hace falta separar un poco más el pulgar.
  [[0, 0, 71, 83], {
    pulgarD: [17.8, -11.9, -3.6, -6.3, -.2, -.8],
    meniqueD: [1.4, .1, -2.6],
    anularD: [.7, .3, -1.7],
  }],
  [[61, 68, 70, 75], { pulgarD: [12, -3, 6, -2, -.4, .7] }],

  // Al pulsar el botón, aflojar el puño. Al bajar la mano el pulgar
  // debe pasar por fuera del medio.
  [[82, 96, 158, 171], {
    anularD: [2, 1, -8],
    meniqueD: [-2, .5, -10, 1, 1, -10, 1, 0, -3],
    medioD: [0, 0, 0, 0, 0, 0, 0, -2.5, -1],
  }],
  [[158, 168, 174, 183], { pulgarD: [-1.5, 0, 7.5] }],

  // Lechera. Los nudillos llegan flexionados unos 60–70 grados. Abrirlos
  // antes de pasar al lado del asa y volver a cerrarlos alrededor de ella.
  [[257, 265, 271, 282], { pulgarD: [-3, 1, .3] }],
  [[277, 285, 289, 295], abrir],
  [[288, 291, 292, 294], pasar],
  [[293, 300, 301, 304], oponer],
  [[294, 299, 301, 304], acercar],
  [[299, 302, 303, 304], cerrar],
  [[300, 302, 436, 438], {
    indiceD: [-6.5, 5, -6.5, -2, -1.1, -.8],
    medioD: [0, 0, 0, 0, 0, 0, 0, -2, -1],
    meniqueD: [1.8, 1, -4.4, .5, 1, -1.2, -.9, .5, -1],
    pulgarD: [2.1, 4.6, -.4, .5, .3, -1.4],
  }],
  [[434, 435, 436, 439], cerrar],
  [[434, 437, 439, 444], acercar],
  [[434, 437, 438, 445], oponer],
  [[444, 446, 447, 450], pasar],
  [[443, 449, 453, 461], abrir],
  [[460, 468, 475, 484], { pulgarD: [-3, 1, .3] }],
]

function rampa(i, a, b) {
  if (i >= b) return 1
  if (i <= a) return 0
  const t = (i - a) / (b - a)
  return t * t * (3 - 2 * t)
}
function giros(i) {
  const suma = {}
  for (const [[a, b, c, d], dedos] of ajustes) {
    const k = rampa(i, a, b) * rampa(-i, -d, -c)
    if (!k) continue
    for (const [dedo, angulos] of Object.entries(dedos)) {
      const v = suma[dedo] ??= Array(9).fill(0)
      angulos.forEach((x, j) => { v[j] += k * x })
    }
  }
  return suma
}

const dedos = { indice: 'Index', medio: 'Middle', anular: 'Ring', menique: 'Pinky', pulgar: 'Thumb' }

function pistas(doc) {
  const [clip] = doc.getRoot().listAnimations()
  assert.equal(clip.getExtras().bucle, 27, 'Se esperaba el café de Fabricio')
  return new Map(clip.listChannels().map(c => [
    c.getTargetNode().getName() + '.' + c.getTargetPath(), c.getSampler(),
  ]))
}

function ajustar(doc) {
  const canales = pistas(doc)
  const cambios = new Set()
  for (let i = 0; i <= 1062; i++) {
    for (const [dedo, delta] of Object.entries(giros(i))) {
      const lado = dedo.endsWith('D') ? 'Right' : 'Left'
      const nombre = 'mixamorig:' + lado + 'Hand' + dedos[dedo.slice(0, -1)]
      for (let falange = 1; falange <= 3; falange++) {
        const eje = new Vector3().fromArray(delta, 3 * (falange - 1))
        const angulo = eje.length() * Math.PI / 180
        if (!angulo) continue
        const clave = nombre + falange + '.rotation'
        const canal = canales.get(clave)
        assert.equal(canal.getInput().getCount(), 1063)
        assert(Math.abs(canal.getInput().getScalar(i) - i / 30) < .00001)
        const pista = canal.getOutput()
        const q = new Quaternion().fromArray(pista.getElement(i, []))
        q.multiply(new Quaternion().setFromAxisAngle(eje.normalize(), angulo)).normalize()
        pista.setElement(i, q.toArray())
        cambios.add(clave)
      }
    }
  }
  return cambios
}

// Entre 8,70 y 8,87 s la mano recorría 28 cm para volver al pocillo.
// Darle 18 centésimas más, repartidas entre las dos pausas del alcance.
// Mover los tiempos de todas las pistas a la vez conserva cada contacto.
function tiempoDelAlcance(t) {
  if (t <= 8.2 || t >= 9.3) return t
  const inicio = rampa(t, 8.2, 8.68)
  const alcance = rampa(t, 8.68, 8.88)
  const fin = rampa(t, 8.88, 9.3)
  return Math.fround(t + .09 * (2 * alcance - inicio - fin))
}

const [, , entrada, salida] = process.argv
assert(entrada && salida, 'Uso: node scripts/agarre-cafe.mjs <original.glb> <salida.glb>')
const io = await lector()
const original = await io.read(entrada)
const cambios = ajustar(original)
const relojes = new Set([...pistas(original).values()].map(p => p.getInput()))
for (const reloj of relojes) {
  for (let i = 0; i < reloj.getCount(); i++) {
    const t = tiempoDelAlcance(reloj.getScalar(i))
    assert(!i || t > reloj.getScalar(i - 1), 'El reloj debe avanzar')
    reloj.setScalar(i, t)
  }
}
const bytes = await io.writeBinary(original)
// Decodificar de nuevo para detectar también cualquier cambio que pudiera
// introducir la recompresión en las pistas de la persona o de las cosas.
const antes = pistas(await io.read(entrada))
const despues = pistas(await io.readBinary(bytes))
assert.equal(antes.size, despues.size)
for (const [nombre, canal] of antes) {
  const otro = despues.get(nombre)
  assert.equal(canal.getInterpolation(), otro.getInterpolation())
  assert.deepEqual(canal.getInput().getArray().map(tiempoDelAlcance), otro.getInput().getArray(), nombre)
  if (!cambios.has(nombre)) assert.deepEqual(canal.getOutput().getArray(), otro.getOutput().getArray(), nombre)
}
await mkdir(dirname(salida), { recursive: true })
await writeFile(salida, bytes)
console.log(cambios.size, 'pistas de dedos ajustadas de', antes.size, 'pistas totales')
