import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import type { Document, Primitive, Skin } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
// @ts-expect-error draco3d no trae tipos
import draco3d from 'draco3d'
import { MeshoptDecoder } from 'meshoptimizer'
import { PropertyBinding } from 'three'
import { todasLasVersiones } from './team'

const archivos = Object.keys(import.meta.glob('/public/**/*.glb')).map((ruta) => ruta.slice('/public'.length))
const modelos = todasLasVersiones()
const docs = new Map<string, Document>()

beforeAll(async () => {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'draco3d.decoder': await draco3d.createDecoderModule(),
  })
  for (const ruta of archivos) docs.set(ruta, await io.read(`public${ruta}`))
}, 60_000)

/** Todos los vértices, incluida la ropa que viaja en la misma malla que el cuerpo. */
function huesosConPeso(p: Primitive, skin: Skin) {
  const huesos = skin.listJoints()
  const indices = p.getAttribute('JOINTS_0')!
  const pesos = p.getAttribute('WEIGHTS_0')!
  const usados = new Set<string>()
  const j: number[] = []
  const w: number[] = []
  expect(skin.getInverseBindMatrices()?.getCount()).toBe(huesos.length)
  for (let i = 0; i < p.getAttribute('POSITION')!.getCount(); i++) {
    indices.getElement(i, j)
    pesos.getElement(i, w)
    let suma = 0
    for (let k = 0; k < 4; k++) {
      if (!huesos[j[k]] || w[k] < 0 || w[k] > 1) throw new Error(`Influencia inválida en el vértice ${i}`)
      suma += w[k]
      if (w[k] > 0) usados.add(PropertyBinding.sanitizeNodeName(huesos[j[k]].getName()))
    }
    // Draco cuantiza los pesos. El mayor error medido en los publicados es 0,000181.
    if (Math.abs(suma - 1) > 0.001) throw new Error(`Pesos del vértice ${i} suman ${suma}`)
  }
  return usados
}

describe('integridad de los GLB publicados', () => {
  it.each(archivos)('%s', (ruta) => {
    const raiz = docs.get(ruta)!.getRoot()
    expect(raiz.listMeshes().length + raiz.listAnimations().length).toBeGreaterThan(0)
    for (const a of raiz.listAccessors()) expect(a.getArray()?.every(Number.isFinite)).toBe(true)
    for (const nodo of raiz.listNodes()) {
      for (const p of nodo.getMesh()?.listPrimitives() ?? []) {
        const cantidad = p.getAttribute('POSITION')!.getCount()
        expect(cantidad).toBeGreaterThan(0)
        for (const atributo of p.listAttributes()) expect(atributo.getCount()).toBe(cantidad)
        const indices = p.getIndices()
        if (indices) expect(indices.getArray()?.every((i: number) => i >= 0 && i < cantidad)).toBe(true)
        const skin = nodo.getSkin()
        if (skin && !modelos.some((m) => m.modelPath === ruta)) huesosConPeso(p, skin)
      }
    }
    for (const clip of raiz.listAnimations()) {
      const destinos = new Set<string>()
      for (const canal of clip.listChannels()) {
        const destino = canal.getTargetNode()!.getName() + '.' + canal.getTargetPath()
        const sampler = canal.getSampler()!
        const tiempos = sampler.getInput()!.getArray()!
        const valores = sampler.getOutput()!
        expect(destinos.has(destino), destino).toBe(false)
        destinos.add(destino)
        expect(tiempos.length, destino).toBeGreaterThan(0)
        expect(tiempos.every((t: number, i: number) => t >= 0 && (!i || t > tiempos[i - 1])), destino).toBe(true)
        expect(valores.getCount(), destino).toBe(tiempos.length)
        if (canal.getTargetPath() !== 'rotation') continue
        const q: number[] = []
        for (let i = 0; i < tiempos.length; i++) {
          const largo = Math.hypot(...valores.getElement(i, q))
          if (Math.abs(largo - 1) > 0.001) throw new Error(`${destino} sin normalizar en la clave ${i}`)
        }
      }
    }
  })
})

it.each(modelos)('$modelPath conserva el rig, los dedos y los pies en sus clips', (m) => {
  const raiz = docs.get(m.modelPath)!.getRoot()
  const nodos = raiz.listNodes().filter((n) => n.getMesh())
  expect(nodos).toHaveLength(1)
  const piezas = nodos[0].getMesh()!.listPrimitives()
  expect(piezas).toHaveLength(1)
  const p = piezas[0]
  expect(p.getAttribute('TEXCOORD_0')).toBeTruthy()
  expect(p.getAttribute('NORMAL')).toBeTruthy()
  const skin = nodos[0].getSkin()!
  const usados = huesosConPeso(p, skin)
  const articulaciones = new Set(skin.listJoints().map(n => PropertyBinding.sanitizeNodeName(n.getName())))
  const ps1 = m.ps1?.modelPath === m.modelPath
  const reducido = !ps1 && (m.id === 'joaquin' || m.id === 'nilo')
  const dedos = reducido ? ['Index'] : ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
  const requeridos = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
  for (const lado of ['Left', 'Right']) {
    for (const parte of ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']) {
      requeridos.push(lado + parte)
    }
    for (const dedo of dedos) for (const n of [1, 2, 3]) requeridos.push(`${lado}Hand${dedo}${n}`)
  }
  // La suela rígida de Fabricio sigue a Foot entero. Los huesos de la
  // punta permanecen en el rig y en los clips, sin deformar la zapatilla.
  const animados = new Set(usados)
  for (const hueso of requeridos) {
    const id = 'mixamorig' + hueso
    const puntaRigida = ps1 && m.id === 'fabricio' && hueso.endsWith('ToeBase')
    expect(articulaciones.has(id), hueso).toBe(true)
    expect(usados.has(id), hueso).toBe(!puntaRigida)
    animados.add(id)
  }

  for (const ruta of [...(m.clipPaths ?? []), ...Object.values(m.clips ?? {})]) {
    const canales = docs.get(ruta)!.getRoot().listAnimations()[0].listChannels()
    const pistas = new Set(canales.map((c) =>
      PropertyBinding.sanitizeNodeName(c.getTargetNode()!.getName()) + '.' + c.getTargetPath(),
    ))
    expect(pistas.has('mixamorigHips.translation'), ruta).toBe(true)
    for (const hueso of animados) expect(pistas.has(hueso + '.rotation'), `${ruta} · ${hueso}`).toBe(true)
  }
})
