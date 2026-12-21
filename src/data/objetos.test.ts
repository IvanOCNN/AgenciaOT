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
/** Lo que dejan los scripts de la sesión de texturas junto a cada .glb; los que dicen dónde van traen `posicion`. */
const jsonDeSueltos = import.meta.glob<{ id: string; posicion?: number[]; rotacionY?: number; caja: number[] }>(
  '/public/models/objetos/*.json',
  { eager: true, import: 'default' },
)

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
    const pisos = [1.077, 2.038]
    for (const o of objetos.filter((x) => x.donde === lugarEstante.id)) {
      expect(nodos.has(o.ancla), o.id).toBe(true)
      expect(nodos.has(`suelto_${o.id}`), o.id).toBe(true)
      expect(o.lugar[0], o.id).toBeGreaterThan(-8)
      expect(o.lugar[0], o.id).toBeLessThan(-7.58)
      expect(Math.abs(o.lugar[2] - 2), o.id).toBeLessThan(2.6)
      expect(pisos.some((p) => Math.abs(p - o.lugar[1]) < 0.002), o.id).toBe(true)
    }
  })

  it('la base de cada pieza coincide con la madera y la caja cubre su altura de exhibición', async () => {
    const doc = await io().read(`public${publicado.archivo}`)
    await doc.transform(dequantize())
    const piezas = doc.getRoot().listNodes()
    for (const o of objetos.filter((x) => x.donde === lugarEstante.id)) {
      const pieza = piezas.find((n) => n.getName() === `suelto_${o.id}`)!
      const { min, max } = getBounds(pieza)
      expect(Math.abs(min[1] - o.lugar[1]), o.id).toBeLessThan(0.002)
      expect(Math.abs(max[1] - min[1] - o.caja[1] * o.aumento!), o.id).toBeLessThan(0.012)
      expect(min[0], o.id).toBeGreaterThan(-7.982)
      expect(max[0], o.id).toBeLessThan(-7.575)
    }
  })

  it('la cocina y el mate conservan las mallas que se ocultan durante el vuelo', () => {
    for (const id of ['espresso', 'cafetera_filtro', 'mate_equipo', 'taza_barra', 'portafiltro_0', 'portafiltro_1', 'portafiltro_2']) {
      expect(nodos.has(`suelto_${id}`), id).toBe(true)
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
    const delMenu = objetos.filter((o) => !o.donde).map((o) => o.id)
    expect(delMenu).toContain('espresso')
    expect(delMenu.filter((id) => id.startsWith('poster-'))).toHaveLength(8)
    expect(delMenu).toEqual(expect.arrayContaining(['cafetera-filtro', 'mate-equipo', 'taza-latte']))
    for (const l of lugaresCuarto) expect(objetos.filter((o) => disponible(o, l)).map((o) => o.id)).toEqual(delMenu)
  })

  it('cada suelto está donde dice su .json, si lo dice', () => {
    let conLugar = 0
    for (const o of objetos) {
      const json = jsonDeSueltos[`/public${o.modelo.replace(/\.glb$/, '.json')}`]
      if (!json?.posicion) continue
      conLugar++
      expect(json.id, o.id).toBe(o.id)
      o.lugar.forEach((v, i) => expect(v, `${o.id} lugar ${i}`).toBeCloseTo(json.posicion![i], 3))
      expect(o.giro, o.id).toBeCloseTo(json.rotacionY!, 3)
      o.caja.forEach((v, i) => expect(v, `${o.id} caja ${i}`).toBeCloseTo(json.caja[i], 2))
    }
    // Los ocho pósters, la cafetera, el mate y la taza.
    expect(conLugar).toBe(11)
  })

  it('los pósters van de frente y giran poco: atrás no tienen nada', () => {
    for (const o of objetos.filter((x) => x.id.startsWith('poster-'))) {
      expect(o.presentacion, o.id).toEqual({ x: 0, y: 0 })
      expect(o.topeGiro, o.id).toBeLessThan(Math.PI / 2)
    }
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
