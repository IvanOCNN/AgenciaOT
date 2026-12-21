/** Mismos datos de Blender para el horneado completo y la actualización puntual. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { objetoPorId } from '../src/data/objetos.ts'

export async function leerPeluche(ruta = 'blender/salida/kaneki/kaneki.json') {
  const ficha = objetoPorId('kaneki')
  assert(ficha?.donde === 'estante')
  const malla = JSON.parse(await readFile(ruta, 'utf8'))
  const mapa = await sharp(join(dirname(ruta), 'bordado.png')).resize(192).png({ palette: true, dither: 0 }).toBuffer()
  const base = {
    translation: ficha.lugar,
    rotation: [0, Math.sin(ficha.giro / 2), 0, Math.cos(ficha.giro / 2)],
  }
  return { ...malla, ficha, mapa, base }
}

export async function agregarPeluche(doc, escena) {
  const { vertices, normales, luz, uv, indices, ficha, mapa, base } = await leerPeluche()
  const buffer = doc.getRoot().listBuffers()[0]
  const atributo = (tipo, valores) =>
    doc.createAccessor().setBuffer(buffer).setType(tipo).setArray(Float32Array.from(valores.flat()))
  const textura = doc.createTexture('bordado').setMimeType('image/png').setImage(mapa)
  const material = doc.createMaterial('suelto_bordado').setMetallicFactor(0).setBaseColorTexture(textura)
  const pieza = doc.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', atributo('VEC3', vertices))
    .setAttribute('NORMAL', atributo('VEC3', normales))
    .setAttribute('COLOR_0', atributo('VEC3', luz))
    .setAttribute('TEXCOORD_0', atributo('VEC2', uv))
    .setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(Uint16Array.from(indices)))
  const nodo = nombre => doc.createNode(nombre).setTranslation(base.translation).setRotation(base.rotation)
  const nombre = 'suelto_' + ficha.id
  escena.addChild(nodo(ficha.ancla))
  escena.addChild(nodo(nombre).setScale(Array(3).fill(ficha.aumento)).setExtras({ ot_suelto_mano: false })
    .setMesh(doc.createMesh(nombre).addPrimitive(pieza)))
}
