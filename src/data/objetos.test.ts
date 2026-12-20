import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import publicado from '../scene/cuarto-publicado.json'
import { disponible, objetoPorId, objetos } from './objetos'
import { lugarEstante, lugaresCuarto } from '../scene/estudio'

/**
 * Que el lugar de cada objeto en `objetos.ts` sea el del estudio. Hasta que
 * `cuarto.glb` traiga su `ancla_*`, el número está escrito a mano: esto avisa
 * si alguien mueve la espresso en Blender y no acá.
 */
const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const nodos = new Map<string, number[]>()

beforeAll(async () => {
  const doc = await io().read(`public${publicado.archivo}`)
  for (const n of doc.getRoot().listNodes()) nodos.set(n.getName(), n.getTranslation())
})

describe('el lugar de los objetos', () => {
  it('la espresso está en x donde se para el que hace café', () => {
    // `barra_cafe` en armar-cuarto.py pone el puesto en el medio de la máquina.
    const puesto = nodos.get('puesto_cafe')
    const espresso = objetoPorId('espresso')
    expect(puesto).toBeDefined()
    expect(espresso?.lugar[0]).toBeCloseTo(puesto![0], 2)
    // Y la máquina queda entre la persona y la pared del fondo (z -5).
    expect(espresso!.lugar[2]).toBeLessThan(puesto![2])
    expect(espresso!.lugar[2] - espresso!.caja[2] / 2).toBeGreaterThan(-5)
  })

  it('lo del estante está adentro de la biblioteca, apoyado en un piso de nicho', () => {
    // `armar-cuarto.py`: el frente en x −7,58 y el fondo en −8; 5,2 m de ancho alrededor de z 2.
    const pisos = [0.836, 1.558, 2.279]
    for (const o of objetos.filter((x) => x.donde === lugarEstante.id)) {
      expect(o.lugar[0], o.id).toBeGreaterThan(-8)
      expect(o.lugar[0], o.id).toBeLessThan(-7.58)
      expect(Math.abs(o.lugar[2] - 2), o.id).toBeLessThan(2.6)
      expect(pisos.some((p) => Math.abs(p - o.lugar[1]) < 0.002), o.id).toBe(true)
    }
  })

  it('cada `donde` es un lugar fuera del menú', () => {
    const fuera = [lugarEstante.id]
    for (const o of objetos) if (o.donde) expect(fuera, o.id).toContain(o.donde)
  })

  it('en el estante sólo lo del estante; en el menú, el resto', () => {
    const enEstante = objetos.filter((o) => disponible(o, lugarEstante)).map((o) => o.id)
    expect(enEstante).toHaveLength(6)
    expect(enEstante).not.toContain('espresso')
    for (const l of lugaresCuarto) expect(objetos.filter((o) => disponible(o, l)).map((o) => o.id)).toEqual(['espresso'])
  })

  it('si el .glb ya trae el ancla, coincide con el número', () => {
    for (const o of objetos) {
      const ancla = nodos.get(o.ancla)
      if (!ancla) continue
      for (let i = 0; i < 3; i++) expect(ancla[i]).toBeCloseTo(o.lugar[i], 2)
    }
  })
})

describe('el modelo suelto', () => {
  it('existe y mide lo que dice la caja', async () => {
    for (const o of objetos) {
      const ruta = `public${o.modelo}`
      // Si no existe, `read` tira y el test cae.
      const doc = await io().read(ruta)
      await doc.transform(dequantize())
      const { min, max } = getBounds(doc.getRoot().listScenes()[0])
      expect(max[0] - min[0]).toBeCloseTo(o.caja[0], 2)
      expect(max[1] - min[1]).toBeCloseTo(o.caja[1], 2)
      expect(max[2] - min[2]).toBeCloseTo(o.caja[2], 2)
      // Apoyado en su base: `lugar` es el medio de la base.
      expect(min[1]).toBeCloseTo(0, 3)
    }
  })
})
