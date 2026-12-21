/**
 * node scripts/ver-stickers-termo.mjs blender/salida/rev14-5
 * Agregar --generar para volver a publicar el WebP lossless desde origen/texturas.
 * Comprueba la impresión y las UV de los dos GLB reales sin navegador.
 * Deja la textura y las mallas para poder juzgar la impresión en Blender.
 */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import {
  BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  altoImpresoTermo, aplicarStickersTermo, azulTermo, estamparEnMesa,
  ladoTexturaTermo, inicioFranjaNeutraTermo, impresionTermo,
} from '../src/scene/stickersTermo.ts'

const azulRgba = [25, 48, 89, 255]
const blancoRgba = [255, 255, 255, 255]

// La costura de la mano está bajo el asa (x=0); la mesa gira esa referencia
// 135°. Se dejan libres ambos apoyos en la zona alta. Boca y Messi quedan
// cerca de la cara que mira a Servicios y de la presentación de la ficha.
const stickersTermo = [
  { nombre: 'CABJ', recorte: [106, 315, 171, 389], x: 134, y: 37, ancho: 43, giro: 4 },
  { nombre: 'Cerati', recorte: [278, 27, 335, 95], x: 40, y: 36, ancho: 43, giro: -7 },
  { nombre: 'Fernet', recorte: [22, 340, 46, 430], x: 194, y: 80, ancho: 17, giro: -5 },
  {
    nombre: 'Diego Maradona', recorte: [180, 180, 249, 249], x: 48, y: 105, ancho: 54, giro: 5,
    blancos: [[182, 247], [185, 236], [195, 228], [207, 225], [222, 225], [234, 232], [246, 238], [246, 247]],
  },
  {
    nombre: 'Messi', recorte: [114, 29, 176, 116], x: 130, y: 109, ancho: 49, giro: -5,
    limite: [[119, 29], [176, 29], [176, 116], [114, 116], [114, 88], [119, 79]],
    blancos: [[116, 91], [121, 83], [132, 77], [151, 77], [165, 83], [174, 91], [169, 94], [117, 94]],
  },
  { nombre: 'Love Mate', recorte: [282, 95, 335, 154], x: 85, y: 48, ancho: 34, giro: 7 },
  { nombre: 'AC/DC', recorte: [23, 256, 113, 299], x: 220, y: 28, ancho: 64, giro: -5 },
  { nombre: 'Gardel', recorte: [288, 255, 336, 316], x: 235, y: 78, ancho: 36, giro: 7 },
  { nombre: 'Back to the Future', recorte: [24, 300, 103, 336], x: 48, y: 163, ancho: 65, giro: -6 },
  { nombre: 'AFA', recorte: [180, 305, 236, 379], x: 105, y: 191, ancho: 42, giro: 5 },
  {
    nombre: 'Copa Libertadores', recorte: [183, 380, 216, 466], x: 160, y: 177, ancho: 22, giro: 6,
    limite: [[183, 380], [213, 380], [213, 419], [216, 430], [216, 466], [183, 466]],
  },
  {
    nombre: 'Deadpool', recorte: [109, 396, 175, 466], x: 214, y: 191, ancho: 52, giro: 7,
    limite: [[124, 396], [175, 396], [175, 466], [109, 466], [109, 431], [122, 418]],
  },
  { nombre: 'The Beatles', recorte: [200, 141, 273, 180], x: 217, y: 130, ancho: 64, giro: -6 },
  { nombre: 'Playadito', recorte: [281, 159, 333, 193], x: 43, y: 221, ancho: 48, giro: 5 },
]

function dentro(x, y, poligono) {
  let interior = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [a, b] = poligono[i]
    const [c, d] = poligono[j]
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) interior = !interior
  }
  return interior
}

function limpiarPuntos(figura, ancho) {
  const visitados = new Uint8Array(figura.length)
  for (let p = 0; p < figura.length; p++) {
    if (!figura[p] || visitados[p]) continue
    const grupo = [p]
    visitados[p] = 1
    for (let i = 0; i < grupo.length; i++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          // El recorte siempre tiene un margen transparente de dos píxeles.
          const q = grupo[i] + dy * ancho + dx
          if (!figura[q] || visitados[q]) continue
          visitados[q] = 1
          grupo.push(q)
        }
      }
    }
    // Quitar sólo el ruido aislado de la lámina, lejos de las siluetas.
    if (grupo.length < 5) for (const q of grupo) figura[q] = 0
  }
}

// Recorta el fondo blanco de la lámina. Un píxel extra sigue el contorno
// de los originales y los blancos encerrados siguen siendo parte del dibujo.
function recortarSticker(lamina, anchoLamina, sticker) {
  const [x0, y0, x1, y1] = sticker.recorte
  const ancho = x1 - x0 + 4, alto = y1 - y0 + 4
  const figura = new Uint8Array(ancho * alto)
  for (let y = 2; y < alto - 2; y++) {
    for (let x = 2; x < ancho - 2; x++) {
      const sx = x0 + x - 2, sy = y0 + y - 2
      if (sticker.limite && !dentro(sx + .5, sy + .5, sticker.limite)) continue
      const p = 4 * (sy * anchoLamina + sx)
      if (Math.min(lamina[p], lamina[p + 1], lamina[p + 2]) < 239 ||
          (sticker.blancos && dentro(sx + .5, sy + .5, sticker.blancos))) figura[y * ancho + x] = 1
    }
  }

  limpiarPuntos(figura, ancho)
  const borde = figura.slice()
  for (let y = 2; y < alto - 2; y++) {
    for (let x = 2; x < ancho - 2; x++) {
      if (!figura[y * ancho + x]) continue
      for (let dy = -1; dy <= 1; dy++) {
        borde.fill(1, (y + dy) * ancho + x - 1, (y + dy) * ancho + x + 2)
      }
    }
  }

  // Inundar desde fuera permite conservar blancos internos (caras, letras).
  const fuera = new Uint8Array(borde.length)
  const cola = [0]
  fuera[0] = 1
  for (let i = 0; i < cola.length; i++) {
    const p = cola[i], x = p % ancho, y = Math.floor(p / ancho)
    for (const q of [x ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1,
      y ? p - ancho : -1, y < alto - 1 ? p + ancho : -1]) {
      if (q < 0 || fuera[q] || borde[q]) continue
      fuera[q] = 1
      cola.push(q)
    }
  }

  const rgba = new Uint8Array(ancho * alto * 4)
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const p = y * ancho + x
      if (fuera[p]) continue
      const color = figura[p] || !borde[p]
      const origen = 4 * ((y0 + y - 2) * anchoLamina + x0 + x - 2)
      rgba.set(color ? lamina.subarray(origen, origen + 3) : [255, 249, 232], 4 * p)
      const vecino = figura[p - 1] || figura[p + 1] || figura[p - ancho] || figura[p + ancho]
      rgba[4 * p + 3] = color || vecino ? 255 : 128
    }
  }
  return { rgba, ancho, alto }
}

function fondo() {
  const rgba = new Uint8Array(ladoTexturaTermo ** 2 * 4)
  for (let i = 0; i < rgba.length; i += 4) {
    const blanco = Math.floor(i / 4 / ladoTexturaTermo) >= Math.ceil(inicioFranjaNeutraTermo * ladoTexturaTermo)
    rgba.set(blanco ? blancoRgba : azulRgba, i)
  }
  return rgba
}

// Composición fuera de línea. El muestreo bilineal
// mezcla los cuatro píxeles premultiplicados por alfa sobre el azul.
function construirTexturaTermo(lamina, anchoLamina) {
  const tinta = fondo()
  const escala = ladoTexturaTermo / 270
  const escalaY = escala * altoImpresoTermo
  for (const sticker of stickersTermo) {
    const { rgba, ancho, alto } = recortarSticker(lamina, anchoLamina, sticker)
    const factor = sticker.ancho / ancho
    const giro = sticker.giro * Math.PI / 180
    const c = Math.cos(giro), s = Math.sin(giro)
    const radio = Math.hypot(ancho, alto) * factor / 2
    for (let y = Math.max(0, Math.floor((sticker.y - radio) * escalaY)); y < Math.min(ladoTexturaTermo, (sticker.y + radio) * escalaY); y++) {
      for (let x = Math.max(0, Math.floor((sticker.x - radio) * escala)); x < Math.min(ladoTexturaTermo, (sticker.x + radio) * escala); x++) {
        const dx = (x + .5) / escala - sticker.x, dy = (y + .5) / escalaY - sticker.y
        const u = (dx * c + dy * s) / factor + ancho / 2 - .5
        const v = (-dx * s + dy * c) / factor + alto / 2 - .5
        const ix = Math.floor(u), iy = Math.floor(v)
        if (ix < 0 || iy < 0 || ix >= ancho - 1 || iy >= alto - 1) continue
        const tx = u - ix, ty = v - iy
        const muestras = [iy * ancho + ix, iy * ancho + ix + 1, (iy + 1) * ancho + ix, (iy + 1) * ancho + ix + 1]
        const pesos = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]
        const p = 4 * (y * ladoTexturaTermo + x)
        const alfas = muestras.map((m, i) => pesos[i] * rgba[4 * m + 3] / 255)
        const alfa = alfas.reduce((a, b) => a + b, 0)
        for (let k = 0; k < 3; k++) {
          const color = muestras.reduce((a, m, i) => a + alfas[i] * rgba[4 * m + k], 0)
          tinta[p + k] = Math.round(color + (1 - alfa) * tinta[p + k])
        }
      }
    }
  }
  return tinta
}

const carpeta = process.argv[2]
assert(carpeta, 'Indicar carpeta de salida')
await mkdir(carpeta, { recursive: true })

const { data: lamina, info } = await sharp('origen/texturas/lamina-stickers-termo.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
assert.equal(info.width, 358)
assert.equal(info.height, 500)
assert.equal(stickersTermo.length, 14)
assert.equal(new Set(stickersTermo.map(s => s.nombre)).size, 14)
for (const sticker of stickersTermo) {
  const { rgba, ancho, alto } = recortarSticker(lamina, info.width, sticker)
  assert.equal(rgba[3], 0, sticker.nombre)
  const pintados = rgba.filter((a, i) => i % 4 === 3 && a === 255).length
  assert(pintados > ancho * alto / 5, sticker.nombre)
}
const rgba = construirTexturaTermo(lamina, info.width)
const lado = ladoTexturaTermo
const rutaImpresion = 'public' + impresionTermo
if (process.argv.includes('--generar')) {
  await sharp(rgba, { raw: { width: lado, height: lado, channels: 4 } })
    .removeAlpha().webp({ lossless: true, effort: 6 }).toFile(rutaImpresion)
}
// La verificación normal lee lo publicado y detecta cualquier lámina desactualizada.
const impresa = await sharp(rutaImpresion).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
assert.equal(impresa.info.width, lado)
assert.equal(impresa.info.height, lado)
assert.deepEqual(new Uint8Array(impresa.data), rgba, 'La impresión debe conservar cada píxel de la composición')
await sharp(impresa.data, { raw: { width: lado, height: lado, channels: 4 } }).png().toFile(join(carpeta, 'lamina.png'))
const mapa = new DataTexture(impresa.data, lado, lado)

// En ambos termos el asa queda fuera de los dibujos, incluso con la otra costura.
const pixel = (x, y) => [...rgba.subarray(4 * (y * lado + x), 4 * (y * lado + x) + 4)]
for (let y = 0; y < 110 * altoImpresoTermo * lado / 270; y++) {
  for (let x = 0; x < lado; x++) {
    const mm = x * 270 / lado
    if (mm < 13 || mm > 257 || Math.abs(mm - 168.75) < 11) assert.deepEqual(pixel(x, y), [25, 48, 89, 255])
  }
}
assert.deepEqual(pixel(0, Math.floor(.96 * lado)), [255, 255, 255, 255])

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
const copia = copiarProp()
const cuerpo = copia.getObjectByName('termo')
const original = cuerpo.geometry
const colores = original.attributes.color.array.slice()
aplicarStickersTermo(copia, mapa)
assert.equal(cuerpo.material.map, mapa)
const g = cuerpo.geometry
assert.notEqual(g, original)
assert.deepEqual(g.index.array, original.index.array)
for (const k of ['position', 'normal']) assert.deepEqual(g.attributes[k].array, original.attributes[k].array)
assert.deepEqual(original.attributes.color.array, colores)
assert.equal(original.getAttribute('uv'), undefined)
assert.equal(copia.getObjectByName('termo_1').geometry, scene.getObjectByName('termo_1').geometry)

const otra = copiarProp()
const segundo = otra.getObjectByName('termo')
aplicarStickersTermo(otra, mapa)
assert.equal(segundo.geometry, g)
assert.equal(segundo.material.map, mapa)
assert.notEqual(segundo.material, cuerpo.material)

const ficha = copiarProp()
aplicarStickersTermo(ficha, mapa, true)
const cuerpoFicha = ficha.getObjectByName('termo')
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
    assert(Math.abs(p.y - (266.1 - 270 * uv.getY(j) / altoImpresoTermo)) < .01)
    assert(Math.abs(cuerpoFicha.geometry.attributes.uv.getX(j) - uv.getX(j) + 135 / 360) < .00001)
  }
  caras++
}
assert.equal(caras, 72)

// El cuarto lleva KTX2. NodeIO permite leer la geometría sin decodificar
// los atlas; pasamos la malla real a Three conservando sus dos canales UV.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const publicado = JSON.parse(await readFile('src/scene/cuarto-publicado.json', 'utf8'))
const doc = await io.read('public' + publicado.archivo)
const nodo = doc.getRoot().listNodes().find(n => n.getName() === 'suelto_termo_equipo')
assert(nodo, 'El cuarto publicado debe contener suelto_termo_equipo')
const primitiva = nodo.getMesh().listPrimitives()[0]
const geometria = new BufferGeometry()
for (const [semantica, atributo] of [
  ['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv'], ['TEXCOORD_1', 'uv1'], ['_TERMO_PARED', '_termo_pared'],
]) {
  const a = primitiva.getAttribute(semantica)
  assert(a, semantica)
  const valores = Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])).flat()
  geometria.setAttribute(atributo, new Float32BufferAttribute(valores, a.getElementSize()))
}
geometria.setIndex(Array.from(primitiva.getIndices().getArray()))
const mesa = new Mesh(geometria, new MeshBasicMaterial())
mesa.userData = nodo.getExtras()
mesa.applyMatrix4(new Matrix4().fromArray(nodo.getWorldMatrix()))
mesa.updateMatrixWorld(true)
const uv0 = geometria.attributes.uv.array.slice()
const uv1 = geometria.attributes.uv1.clone()
estamparEnMesa(mesa, mesa.material, mapa)
assert.equal(mesa.material.map.source, mapa.source)
assert.equal(mesa.material.map.channel, 1)
assert.deepEqual(geometria.attributes.uv.array, uv0)
const pared = geometria.attributes._termo_pared
const uvMesa = geometria.attributes.uv1
let carasMesa = 0
for (let i = 0; i < geometria.index.count; i += 3) {
  const ids = [0, 1, 2].map(j => geometria.index.getX(i + j))
  if (ids.every(j => pared.getX(j))) {
    assert(Math.max(...ids.map(j => uvMesa.getX(j))) - Math.min(...ids.map(j => uvMesa.getX(j))) < .05)
    carasMesa++
  }
  for (const j of ids) {
    assert.equal(uvMesa.getX(j), uv1.getX(j))
    const esperado = pared.getX(j) ? uv1.getY(j) * altoImpresoTermo : uv1.getY(j)
    assert(Math.abs(uvMesa.getY(j) - esperado) < .000001)
  }
}
assert.equal(carasMesa, 48)

// Simular el orden real de carga y cierre, sin acceder al navegador.
let imagen, resolver, rechazar
let cargas = 0
globalThis.Image = class {
  naturalWidth = lado
  naturalHeight = lado
  constructor() { imagen = this; cargas++ }
  decode() { return new Promise((resolve, reject) => { resolver = resolve; rechazar = reject }) }
}
const rectangulos = []
const ctx = {
  fillRect(...rect) { rectangulos.push([this.fillStyle, ...rect]) },
}
globalThis.document = {
  createElement: () => ({ getContext: () => ctx }),
}
const manoAntes = copiarProp()
aplicarStickersTermo(manoAntes)
const materialMano = manoAntes.getObjectByName('termo').material
const mapaMano = materialMano.map
const fichaAntes = copiarProp()
aplicarStickersTermo(fichaAntes, undefined, true)
const materialTemporal = fichaAntes.getObjectByName('termo').material
const materialFicha = new MeshStandardMaterial({ map: materialTemporal.map })
materialTemporal.dispose()
const materialMesa = new MeshBasicMaterial()
estamparEnMesa(mesa, materialMesa)
const mapas = [mapaMano, materialFicha.map, materialMesa.map]
assert.equal(new Set(mapas).size, 3)
assert.equal(cargas, 1)
assert.equal(imagen.src, impresionTermo)
assert.equal(imagen.decoding, 'async')
const respaldo = mapaMano.image
const inicioBlanco = Math.ceil(inicioFranjaNeutraTermo * lado)
assert.equal(respaldo.width, lado)
assert.equal(respaldo.height, lado)
assert.deepEqual(rectangulos, [
  [azulTermo, 0, 0, lado, inicioBlanco],
  ['white', 0, inicioBlanco, lado, lado - inicioBlanco],
])
for (const t of mapas) {
  assert.equal(t.source, mapaMano.source)
  assert.equal(t.image, respaldo)
  assert.equal(t.colorSpace, SRGBColorSpace)
  assert.equal(t.flipY, false)
  assert.equal(t.wrapS, RepeatWrapping)
  assert.equal(t.magFilter, LinearFilter)
  assert.equal(t.minFilter, LinearMipmapLinearFilter)
  assert.equal(t.generateMipmaps, true)
}
assert.equal(materialMano.map.channel, 0)
assert.equal(materialFicha.map.channel, 0)
assert.equal(materialMesa.map.channel, 1)
// Los nombres corresponden a la liberación de Inspeccion y Cuarto.
assert.notEqual(materialFicha.map.name, 'stickers-termo')
assert.equal(materialMesa.map.name, 'stickers-termo')
const versiones = mapas.map(t => t.version)
resolver()
await Promise.resolve()
for (const [i, t] of mapas.entries()) {
  assert(t.version > versiones[i])
  assert.equal(t.image, imagen)
}
const liberados = new Set()
mapas.forEach(t => t.addEventListener('dispose', () => liberados.add(t)))
materialMano.dispose()
materialFicha.map.dispose()
materialFicha.dispose()
materialMesa.map.dispose()
materialMesa.dispose()
assert.equal(liberados.size, 3)
const reabierta = copiarProp()
aplicarStickersTermo(reabierta)
assert.equal(reabierta.getObjectByName('termo').material.map.image, imagen)
assert.equal(cargas, 1)

// Un fallo de descarga o de decodificación conserva el respaldo opaco.
const conFallo = await import('../src/scene/stickersTermo.ts?fallo')
const fallida = copiarProp()
conFallo.aplicarStickersTermo(fallida)
const mapaFallido = fallida.getObjectByName('termo').material.map
const respaldoFallido = mapaFallido.image
const versionFallida = mapaFallido.version
rechazar(new Error('No se pudo decodificar la impresión'))
await Promise.resolve()
assert.equal(mapaFallido.image, respaldoFallido)
assert.equal(mapaFallido.version, versionFallida)
delete globalThis.document
delete globalThis.Image

// Exportar únicamente las mallas de comprobación para una vista fuera de WebGL.
function exportar(modelo, esMesa = false) {
  const partes = []
  modelo.updateMatrixWorld(true)
  modelo.traverse(o => {
    if (!(o instanceof Mesh)) return
    const { position, color } = o.geometry.attributes
    const coordenadas = o.geometry.getAttribute(esMesa ? 'uv1' : 'uv')
    const mascara = o.geometry.getAttribute('_termo_pared')
    const vertices = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).toArray())
    partes.push({
      nombre: o.name, vertices, indices: Array.from(o.geometry.index.array),
      uv: coordenadas ? Array.from({ length: position.count }, (_, i) => [coordenadas.getX(i), coordenadas.getY(i)]) : null,
      color: color ? Array.from({ length: position.count }, (_, i) => [color.getX(i), color.getY(i), color.getZ(i)]) : null,
      pared: mascara ? Array.from({ length: position.count }, (_, i) => mascara.getX(i)) : null,
    })
  })
  return partes
}
await writeFile(join(carpeta, 'geometrias.json'), JSON.stringify({
  mano: exportar(copia), ficha: exportar(ficha), mesa: exportar(mesa, true), referenciaMesa: nodo.getExtras().ot_termo_equipo,
}))
console.log('WebP idéntico a la composición, 14 recortes; 72 caras del prop y 48 de la mesa; carga, fallo, ficha y liberación verificadas.')
