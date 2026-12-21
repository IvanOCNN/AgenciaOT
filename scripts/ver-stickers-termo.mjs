/**
 * node scripts/ver-stickers-termo.mjs blender/salida/termo-stickers
 * Prueba en Node sobre el GLB publicado. Proyección del cilindro sin manos
 * ni posprocesado, para juzgar el tamaño y la orientación de los dibujos.
 */
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { DataTexture, MeshBasicMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { aplicarStickersTermo, azulTermo, stickersTermo } from '../src/scene/stickersTermo.ts'

const carpeta = process.argv[2]
assert(carpeta, 'Indicar carpeta de salida')
await mkdir(carpeta, { recursive: true })

// En Node no hay Canvas. Renderizar los mismos caminos con el lector de SVG.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 270 270" stroke-linecap="round" stroke-linejoin="round">
  <rect width="270" height="270" fill="${azulTermo}"/>
  <rect y="248" width="270" height="22" fill="white"/>
  ${stickersTermo.map(({ x, y, giro, trazos }) => `
    <g transform="translate(${x} ${y}) rotate(${giro})">
    ${trazos.map(([color, d, borde, ancho]) =>
      `<path d="${d}" fill="${color || 'none'}" stroke="${borde || 'none'}" stroke-width="${ancho ?? 0}"/>`).join('')}
    </g>`).join('')}
</svg>`
const imagen = sharp(Buffer.from(svg))
await imagen.clone().png().toFile(join(carpeta, 'lamina.png'))
const rgba = await imagen.ensureAlpha().raw().toBuffer()
const mapa = new DataTexture(rgba, 512, 512)

const bytes = await readFile('public/models/objetos/prop-termo.glb')
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
const copia = scene.clone(true)
const cuerpo = copia.getObjectByName('termo')
const original = cuerpo.geometry
const colores = original.attributes.color.array.slice()
assert.equal(cuerpo.material.name, 'suelto')
cuerpo.material = new MeshBasicMaterial({ name: 'suelto', vertexColors: true })
aplicarStickersTermo(copia, mapa)
assert.equal(cuerpo.material.map, mapa)
const g = cuerpo.geometry
assert.notEqual(g, original)
assert.deepEqual(g.index.array, original.index.array)
for (const k of ['position', 'normal']) assert.deepEqual(g.attributes[k].array, original.attributes[k].array)
assert.deepEqual(original.attributes.color.array, colores)
assert.equal(original.getAttribute('uv'), undefined)
assert.equal(copia.getObjectByName('termo_1').geometry, scene.getObjectByName('termo_1').geometry)

// Otro personaje puede usar el mismo GLB. Compartir la impresión sin
// compartir el material que se altera durante el barrido de entrada.
const otra = scene.clone(true)
const segundo = otra.getObjectByName('termo')
segundo.material = new MeshBasicMaterial({ name: 'suelto', vertexColors: true })
aplicarStickersTermo(otra, mapa)
assert.equal(segundo.geometry, g)
assert.equal(segundo.material.map, mapa)
assert.notEqual(segundo.material, cuerpo.material)

// Las caras largas no deben interpolar de una punta de la lámina a la otra.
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
    assert(Math.abs(p.y - (266.1 - 270 * uv.getY(j))) < .01)
  }
  caras++
}
assert.equal(caras, 72)
console.log(caras, 'caras laterales con UV correctas. Índices, posiciones y normales intactos.')

// Servicios durante la pausa de Joaquín y Fabricio, al cebar y de costado.
// Cada columna corresponde a un ángulo de la superficie orientada al ojo.
const angulos = [-180, -158, -143, -113]
const ancho = 400 * angulos.length
const alto = 1024
const pixeles = Buffer.alloc(3 * ancho * alto)
for (let x = 0; x < ancho; x++) {
  const dx = ((x + .5) % 400 - 200) / (43 * 4)
  if (Math.abs(dx) > 1) continue
  const giro = angulos[Math.floor(x / 400)]
  const u = (1 + giro / 360 + Math.asin(dx) / (2 * Math.PI)) % 1
  for (let y = 0; y < alto; y++) {
    const v = Math.max(0, Math.min(240, (y - 32) / 4)) / 270
    const indice = 4 * (512 * Math.floor(v * 512) + Math.floor(u * 512))
    for (let c = 0; c < 3; c++) {
      const tinta = y < 32 || y >= alto - 32 ? 145 : rgba[indice + c]
      pixeles[3 * (y * ancho + x) + c] = tinta * (.95 - .35 * dx ** 2)
    }
  }
}
const muestra = sharp(pixeles, { raw: { width: ancho, height: alto, channels: 3 } })
await muestra.clone().resize(1000).png().toFile(join(carpeta, 'cilindro.png'))
await muestra.resize(141).png().toFile(join(carpeta, 'servicios.png'))
