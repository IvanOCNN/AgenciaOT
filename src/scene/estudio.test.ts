import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { Object3D, PropertyBinding, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { resolverAncla } from './anclas'
import { lugarEstante, lugaresCuarto, puestosCuarto } from './estudio'
import publicado from './cuarto-publicado.json'
import { lugares } from './lugares'
import { LUGARES_ANTES } from './encuadres'

/**
 * Que cada `puesto_N` que lee el código siga estando en el .glb. Un Empty
 * renombrado en Blender deja a una persona sin lugar, sin un solo error.
 */
const MODELO = `public${publicado.archivo}`
let nombres: Set<string>

beforeAll(async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(MODELO)
  nombres = new Set(doc.getRoot().listNodes().map((n) => PropertyBinding.sanitizeNodeName(n.getName())))
}, 60_000)

describe('el estudio', () => {
  it('cada puesto existe en el modelo', () => {
    expect(puestosCuarto.map((p) => p.ancla.objeto).filter((n) => !nombres.has(n))).toEqual([])
  })

  it('cada vista apunta a algo del modelo', () => {
    const todas = [...lugaresCuarto, lugarEstante, ...lugaresCuarto.flatMap((l) => (l.parado?.ancla ? [l.parado] : [])), ...LUGARES_ANTES]
    expect(todas.map((l) => l.ancla!.objeto).filter((n) => !nombres.has(n))).toEqual([])
  })

  it('index.html precarga el publicado, con su hash', () => {
    // La marca la completa `vite.config.ts`; si alguien vuelve a escribir la ruta a mano, se cachea el viejo.
    const html = Object.values(import.meta.glob<string>('/index.html', { query: '?raw', import: 'default', eager: true }))[0]
    expect(html).toContain('href="%CUARTO_GLB%"')
    expect(publicado.archivo).toMatch(/^\/models\/escena\/cuarto\.[0-9a-f]{10}\.glb$/)
  })

  it('el estante figura una vez en el menú y puede volver a Inicio', () => {
    expect(lugares.filter(l => l.id === lugarEstante.id)).toHaveLength(1)
    expect(lugaresCuarto.map((l) => l.id)).toContain(lugarEstante.volverA)
  })

  it('sin `?camaras=antes`, sus vistas son las del sitio', () => {
    expect(lugares).toEqual([...lugaresCuarto, lugarEstante])
  })

  it('trae una vista por sección, para que el menú y las secciones anden, y después los rincones', () => {
    expect(lugaresCuarto.slice(0, 3).map((l) => l.id)).toEqual(['inicio', 'servicios', 'equipo'])
    expect(LUGARES_ANTES.map((l) => l.id)).toEqual(['inicio', 'servicios', 'equipo'])
  })
})

describe('un Empty como ancla', () => {
  it('se resuelve en su punto, con el offset sumado', () => {
    const raiz = new Object3D()
    const vacio = new Object3D()
    vacio.name = 'puesto_1'
    vacio.position.set(1, 0, -2)
    raiz.add(vacio)
    raiz.updateMatrixWorld(true)
    expect(resolverAncla(raiz, { objeto: 'puesto_1', offset: [0, 0.5, 0] })).toEqual(new Vector3(1, 0.5, -2))
  })
})
