import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import type { Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import publicado from '../cuarto-publicado.json'
import { alcanzable, chocaCirculo, cuerpo, rasterizar, triangulosDe } from './piso'
import type { Grilla } from './piso'
import { ALFOMBRAS, ALTO_ALFOMBRA, armarHorario, COCINA, enLaCurva, GENTE, PARADAS, sDeParada } from './recorrido'
import type { Punto } from './recorrido'

/**
 * El recorrido del gato contra el estudio publicado: si un mueble se corre o
 * se agrega, esto se entera. Ver `specs/gato.md`.
 */
let doc: Document
let g: Grilla
let libres: Uint8Array
let puestos: Record<string, Punto>
const h = armarHorario()

beforeAll(async () => {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  doc = await io.read(`public${publicado.archivo}`)
  await doc.transform(dequantize())
  g = rasterizar(triangulosDe(doc))
  libres = alcanzable(g, enLaCurva(h.curva, 0))
  puestos = Object.fromEntries(
    doc
      .getRoot()
      .listNodes()
      .filter((n) => n.getName().startsWith('puesto_'))
      .map((n) => {
        const m = n.getWorldMatrix()
        return [n.getName(), { x: m[12], z: m[14] }]
      }),
  )
}, 120_000)

/** Cada 2 cm de la curva, el cuerpo entero del gato con su rumbo. */
const muestras = () => {
  const out = []
  for (let s = 0; s < h.curva.largo; s += 0.02) out.push(enLaCurva(h.curva, s))
  return out
}

describe('el gato en el estudio publicado', () => {
  it('no atraviesa ningún mueble en toda la vuelta', () => {
    const malos = muestras().filter((l) => cuerpo(l).some((k) => chocaCirculo(g, libres, k.centro, k.radio) > 0))
    expect(malos.map((l) => `${l.x.toFixed(2)},${l.z.toFixed(2)}`)).toEqual([])
  })

  it('no camina por el aire: todo el camino tiene piso', () => {
    const sinPiso = muestras().filter((l) => !g.piso[Math.floor((l.z - g.z0) / g.paso) * g.ancho + Math.floor((l.x - g.x0) / g.paso)])
    expect(sinPiso.length).toBe(0)
  })

  it('no pasa por encima de nadie ni entra a la cocina de Fabricio', () => {
    for (const { puesto } of GENTE) expect(puestos[puesto], puesto).toBeDefined()
    for (const l of muestras())
      for (const k of cuerpo(l)) {
        for (const { puesto, radio } of GENTE) {
          const p = puestos[puesto]
          expect(Math.hypot(k.centro.x - p.x, k.centro.z - p.z), puesto).toBeGreaterThan(radio + k.radio)
        }
        const enCocina = k.centro.x > COCINA.x0 && k.centro.x < COCINA.x1 && k.centro.z > COCINA.z0 && k.centro.z < COCINA.z1
        expect(enCocina).toBe(false)
      }
  })

  it('cada parada tiene lugar para sentarse, echarse y estirarse', () => {
    for (const p of PARADAS) {
      const l = enLaCurva(h.curva, sDeParada(h.curva, p))
      // Estirado se alarga unos 10 cm para cada lado.
      const largo = cuerpo(l, 0.52, 0.38, 0.1)
      expect(largo.every((k) => chocaCirculo(g, libres, k.centro, k.radio) === 0), p.id).toBe(true)
    }
  })

  it('las alfombras de `recorrido.ts` son las del estudio', () => {
    const nodo = doc.getRoot().listNodes().find((n) => n.getName() === 'cuarto_sup_alfombra')
    expect(nodo).toBeDefined()
    const m = nodo!.getWorldMatrix()
    const pos = nodo!.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!
    const arriba: Punto[] = []
    const p: number[] = []
    let maxY = 0
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p)
      const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]
      maxY = Math.max(maxY, y)
      if (y > 0.005) arriba.push({ x: m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], z: m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] })
    }
    expect(maxY).toBeCloseTo(ALTO_ALFOMBRA, 2)
    // Cada esquina de arriba cae en el borde de una de las alfombras.
    for (const q of arriba) {
      const en = ALFOMBRAS.some(
        (a) => (Math.abs(q.x - a.x0) < 0.02 || Math.abs(q.x - a.x1) < 0.02) && (Math.abs(q.z - a.z0) < 0.02 || Math.abs(q.z - a.z1) < 0.02 || (q.z > a.z0 && q.z < a.z1)),
      )
      expect(en, `${q.x.toFixed(2)},${q.z.toFixed(2)}`).toBe(true)
    }
  })
})
