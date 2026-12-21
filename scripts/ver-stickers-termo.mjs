/**
 * node scripts/ver-stickers-termo.mjs <salida> [--generar]
 * Los dos archivos se validan contra la lámina y la presentación sobre
 * el modelo publicado, incluida la carga asíncrona al cambiar de lugar.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { Box3, Group, Mesh, MeshBasicMaterial, Raycaster, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  altoImpresoTermo, aplicarStickersTermo, impresiones, inicioFranjaNeutraTermo,
  ladoTexturaTermo as lado, montarTermoMesa,
} from '../src/scene/stickersTermo.ts'

const carpeta = process.argv[2]
assert(carpeta, 'Indicar carpeta de salida')
await mkdir(carpeta, { recursive: true })
execFileSync(process.execPath, ['scripts/imprimir-termos.mjs', ...process.argv.slice(3)], { stdio: 'inherit' })
for (const [puesto, ruta] of Object.entries(impresiones)) {
  await sharp('public' + ruta).png().toFile(join(carpeta, puesto + '.png'))
}

const bytes = await readFile('public/models/objetos/prop-termo.glb')
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
function copiarProp() {
  const copia = scene.clone(true)
  copia.traverse(o => {
    if (o instanceof Mesh) o.material = new MeshBasicMaterial({ name: 'suelto', vertexColors: true })
  })
  return copia
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const publicado = JSON.parse(await readFile('src/scene/cuarto-publicado.json', 'utf8'))
const doc = await io.read('public' + publicado.archivo)
const nodo = doc.getRoot().listNodes().find(n => n.getName() === 'suelto_termo_equipo')
const original = new Group()
original.name = nodo.getName()
original.userData = nodo.getExtras()
const cuarto = new Group().add(original)
assert.equal(montarTermoMesa(cuarto, new Group()), undefined)
assert.equal(cuarto.getObjectByName(original.name), original)

const imagenes = [], fondos = []
globalThis.Image = class {
  naturalWidth = lado
  naturalHeight = lado
  constructor() { imagenes.push(this) }
  decode() { return new Promise((resolve, reject) => { this.ok = resolve; this.fallo = reject }) }
}
globalThis.document = { createElement: () => ({ getContext: () => ({
  fillRect(...rect) { fondos.push([this.fillStyle, ...rect]) },
}) }) }

const referencia = scene.getObjectByName('termo').geometry
const colores = referencia.attributes.color.array.slice()
const mano = copiarProp()
// La inspección ya puede estar en vuelo cuando llega el modelo.
original.visible = false
const mesa = montarTermoMesa(cuarto, copiarProp())
assert.equal(mesa.visible, false)
mesa.visible = true
assert.equal(cuarto.children.length, 1)
assert.equal(cuarto.getObjectByName(original.name), mesa)
assert(Math.abs(new Box3().setFromObject(mesa).min.y - .74) < .0001)
assert.equal(mesa.rotation.y, original.userData.ot_termo_equipo.giro)

function imprimir(modelo, esMesa) {
  aplicarStickersTermo(modelo, undefined, esMesa)
  for (const nombre of ['termo', 'termo_1']) {
    const antes = scene.getObjectByName(nombre).geometry
    const despues = modelo.getObjectByName(nombre).geometry
    assert.notEqual(despues, antes)
    assert.deepEqual(despues.index.array, antes.index.array)
    for (const k of ['position', 'normal']) assert.deepEqual(despues.attributes[k].array, antes.attributes[k].array)
  }
  const acero = modelo.getObjectByName('termo_1').geometry
  assert(Math.max(...acero.attributes.color.array) < .012, 'La tapa o el pie siguen plateados')
  return modelo.getObjectByName('termo').material.map
}
const mapas = [imprimir(mano, false), imprimir(mesa, true), imprimir(copiarProp(), true), imprimir(copiarProp(), false)]
assert.deepEqual(referencia.attributes.color.array, colores)
assert.equal(referencia.getAttribute('uv'), undefined)
assert.equal(mapas[0].source, mapas[3].source)
assert.equal(mapas[1].source, mapas[2].source)
assert.notEqual(mapas[0].source, mapas[1].source)
assert.equal(new Set(mapas).size, 4)
assert.equal(imagenes.length, 2)
assert.deepEqual(imagenes.map(i => i.src), [impresiones.mano, impresiones.mesa])
const blanco = Math.ceil(inicioFranjaNeutraTermo * lado)
assert.deepEqual(fondos.slice(0, 2), [['#212127', 0, 0, lado, blanco], ['white', 0, blanco, lado, lado - blanco]])
assert.deepEqual(fondos.slice(2), fondos.slice(0, 2))
const versiones = mapas.map(t => t.version)
for (const imagen of imagenes.reverse()) imagen.ok()
await Promise.resolve()
for (const [i, t] of mapas.entries()) {
  assert(t.version > versiones[i])
  assert.equal(t.image.src, i === 0 || i === 3 ? impresiones.mano : impresiones.mesa)
  assert.equal(t.colorSpace, SRGBColorSpace)
  assert.equal(t.wrapS, RepeatWrapping)
  assert.equal(t.flipY, false)
  assert.equal(t.generateMipmaps, true)
  t.dispose()
}
assert.equal(imprimir(copiarProp(), true).image, mapas[1].image)
assert.equal(imagenes.length, 2)

// Ambos cuerpos comparten la sección y el punto de apoyo. Sólo se desplaza
// la referencia angular de las UV para dar el frente correcto en Equipo.
const cuerpo = mano.getObjectByName('termo')
const g = cuerpo.geometry
const cuerpoFicha = mesa.getObjectByName('termo')
const uv = g.attributes.uv
const puntos = Array.from({ length: uv.count }, (_, i) =>
  new Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(cuerpo.matrixWorld).multiplyScalar(1000))
let caras = 0
for (let i = 0; i < g.index.count; i += 3) {
  const ids = [0, 1, 2].map(j => g.index.getX(i + j))
  const altura = ids.map(j => puntos[j].y)
  if (Math.max(...altura) - Math.min(...altura) < 230) continue
  const us = ids.map(j => uv.getX(j))
  assert(Math.max(...us) - Math.min(...us) < .043, 'Costura abierta')
  for (const j of ids) {
    const a = 2 * Math.PI * uv.getX(j)
    const p = puntos[j]
    assert(Math.hypot(p.x - 43 * Math.sin(a), p.z - 43 * Math.cos(a)) < .2)
    const borde = p.y < 27 ? altoImpresoTermo : 0
    assert(Math.abs(uv.getY(j) - borde) < .00001, 'La pared recorta la impresión')
    assert(Math.abs(cuerpoFicha.geometry.attributes.uv.getY(j) - borde) < .00001)
    assert(Math.abs(cuerpoFicha.geometry.attributes.uv.getX(j) - uv.getX(j) + 135 / 360) < .00001)
  }
  caras++
}

assert.equal(caras, 96)
// El labio es rojo y el canal tiene sombra propia. El chorro de Joaquín
// nace en el centro del rebaje delantero, en milímetros de espacio local.
const salida = new Vector3(32.052419, 356.306750, .190616)
const labio = puntos.filter((p, i) => {
  if (p.y < 354) return false
  assert(g.attributes.color.getX(i) > 4 * g.attributes.color.getY(i), 'Labio sin color rojo')
  return true
})
assert(labio.some(p => p.distanceTo(salida) < .001), 'Cambió la salida del chorro')
const cajaPico = new Box3().setFromPoints(labio)
assert(cajaPico.max.z - cajaPico.min.z > 30, 'Boquilla angosta')
assert(Math.abs(cajaPico.max.y - 357.1641) < .001)
// La primera superficie bajo la abertura es su fondo, a 22 mm del borde.
const rayo = new Raycaster(new Vector3(.012, .38, 0), new Vector3(0, -1, 0))
const [fondo] = rayo.intersectObject(cuerpo)
assert(fondo && Math.abs(fondo.point.y - .335) < .00001, 'Canal abierto o sin profundidad')
const conFallo = await import('../src/scene/stickersTermo.ts?fallo')
const fallida = copiarProp()
conFallo.aplicarStickersTermo(fallida)
const mapaFallido = fallida.getObjectByName('termo').material.map
const respaldo = mapaFallido.image
imagenes.at(-1).fallo()
await Promise.resolve()
assert.equal(mapaFallido.image, respaldo)
console.log('Dos termos, dos fichas,', caras, 'caras impresas, pico rojo, canal, tapa negra y carga verificados.')
