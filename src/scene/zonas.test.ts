import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Group, Object3D, Vector3 } from 'three'
import type { Intersection } from 'three'
import { lugarEstante, lugaresCuarto } from './estudio'
import { CON_ACCION, cede, zonasDeLugar, zonasDesde } from './zonas'
import type { ZonaDeLugar } from './zonas'
import { MESA_EN_EL_ESTUDIO } from '../juegos/pool/abierto'
import { MONITOR_GAMER } from '../juegos/ruta/abierto'
import publicado from './cuarto-publicado.json'

/** Dónde está cada puesto en el estudio publicado, en metros de three. */
let puestos: Map<string, number[]>

beforeAll(async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(`public${publicado.archivo}`)
  puestos = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n.getTranslation()]))
}, 60_000)

const adentro = (z: ZonaDeLugar, p: number[]) => z.centro.every((c, i) => Math.abs(p[i] - c) <= z.tam[i] / 2)
const zona = (lugar: string) => zonasDeLugar.find((z) => z.lugar === lugar)!

describe('las zonas señalables', () => {
  it('cada una lleva a un lugar del menú, y ninguna al estante', () => {
    const menu = lugaresCuarto.map((l) => l.id)
    expect(zonasDeLugar.map((z) => z.lugar).filter((id) => !menu.includes(id))).toEqual([])
    expect(zonasDeLugar.map((z) => z.lugar)).not.toContain(lugarEstante.id)
  })

  it('cada caja envuelve a quien está en ese lugar', () => {
    const quien = { servicios: 'puesto_sillon', equipo: 'puesto_isla', gamer: 'puesto_gamer', cocina: 'puesto_cafe' }
    for (const [lugar, puesto] of Object.entries(quien)) {
      expect(puestos.has(puesto), puesto).toBe(true)
      // El puesto está al ras del piso: se mira a la altura del medio de la caja.
      const [x, , z] = puestos.get(puesto)!
      expect(adentro(zona(lugar), [x, zona(lugar).centro[1], z]), lugar).toBe(true)
    }
  })

  it('la del pool envuelve la mesa, y la de la gamer el monitor', () => {
    expect(adentro(zona('pool'), MESA_EN_EL_ESTUDIO.lugar)).toBe(true)
    expect(adentro(zona('gamer'), MONITOR_GAMER.lugar)).toBe(true)
  })

  it('desde un lugar no está la suya, y desde el estante no hay ninguna', () => {
    expect(zonasDesde({ id: 'pool' }).map((z) => z.lugar)).not.toContain('pool')
    expect(zonasDesde({ id: 'inicio' })).toHaveLength(zonasDeLugar.length)
    expect(zonasDesde(lugarEstante)).toEqual([])
  })

  it('cede ante algo con acción propia delante o adentro, no detrás', () => {
    const mesa = zona('pool')
    const cruce = (accion: boolean, distance: number, punto: number[]) => {
      const o = new Object3D()
      if (accion) o.userData[CON_ACCION] = true
      return { object: o, distance, point: new Vector3(...punto) } as Intersection
    }
    const lejos = [20, 0, 20]
    // La caja de la mesa de jugar está adentro de la zona, más lejos que su cara.
    expect(cede([cruce(false, 5, lejos), cruce(true, 6, MESA_EN_EL_ESTUDIO.lugar)], mesa, 5)).toBe(true)
    // Algo delante de la cara, como una taza.
    expect(cede([cruce(true, 3, lejos)], mesa, 5)).toBe(true)
    // Un póster en la pared del fondo no le saca el toque.
    expect(cede([cruce(true, 9, lejos)], mesa, 5)).toBe(false)
    expect(cede([cruce(false, 5, lejos)], mesa, 5)).toBe(false)
  })

  it('encuentra la acción propia en un padre del objeto intersectado', () => {
    const mesa = zona('pool')
    const grupo = new Group()
    grupo.userData[CON_ACCION] = true
    const hijo = new Object3D()
    grupo.add(hijo)

    expect(cede([{ object: hijo, distance: 3, point: new Vector3(20, 0, 20) } as Intersection], mesa, 5)).toBe(true)
  })
})
