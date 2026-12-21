import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import publicado from '../scene/cuarto-publicado.json'
import { disponible, enCelular, objetoPorId, objetos } from './objetos'
import { lugarEstante, lugaresCuarto } from '../scene/estudio'

/**
 * Que el lugar de cada objeto en `objetos.ts` sea el del estudio. Hasta que
 * `cuarto.glb` traiga su `ancla_*`, el número está escrito a mano: esto avisa
 * si alguien mueve la cafetera en Blender y no acá.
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
  it('la espresso es parte de la escena y sólo la cafetera de filtro tiene ficha', () => {
    expect(nodos.has('suelto_espresso')).toBe(true)
    expect(objetoPorId('espresso')).toBeFalsy()
    expect(objetoPorId('cafetera-filtro')).toBeTruthy()
    expect(objetoPorId('poster-funciona')).toBeFalsy()
  })

  it('lo del estante está adentro de la biblioteca, apoyado en un piso de nicho', () => {
    // `armar-cuarto.py`: el frente en x −7,58 y el fondo en −8; 5,2 m de ancho alrededor de z 2.
    const pisos = [0.83625, 1.5575, 2.27875]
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

  it('Kaneki ocupa el nicho superior de la primera columna y es una sola pieza', async () => {
    const kaneki = objetoPorId('kaneki')!
    expect(kaneki.lugar[0]).toBeCloseTo(-7.78, 5)
    expect(kaneki.lugar[1]).toBeCloseTo(2.27875, 5)
    expect(kaneki.lugar[2]).toBeCloseTo(-0.21357143, 5)
    const doc = await io().read(`public${publicado.archivo}`)
    const nombres = doc.getRoot().listNodes().map((n) => n.getName())
    expect(nombres.filter((n) => n === 'ancla_kaneki')).toHaveLength(1)
    expect(nombres.filter((n) => n === 'suelto_kaneki')).toHaveLength(1)
    expect(nombres).not.toContain('ancla_suzanne')
    expect(nombres).not.toContain('suelto_suzanne')
  })

  it('la cocina y el mate conservan las mallas que se ocultan durante el vuelo', () => {
    expect(nodos.has('ancla_mate_equipo')).toBe(true)
    for (const id of ['espresso', 'cafetera_filtro', 'mate_equipo', 'termo_equipo', 'taza_barra', 'portafiltro_0', 'portafiltro_1', 'portafiltro_2']) {
      expect(nodos.has(`suelto_${id}`), id).toBe(true)
    }
  })

  it('el termo de la mesa separa los dibujos del atlas de luz', async () => {
    const doc = await io().read(`public${publicado.archivo}`)
    const termo = doc.getRoot().listNodes().find(n => n.getName() === 'suelto_termo_equipo')!
    expect(nodos.has('ancla_termo_equipo')).toBe(true)
    expect(termo.getExtras()).toHaveProperty('ot_termo_equipo.colorParedLineal')
    const [pared] = termo.getMesh()!.listPrimitives()
    const mascara = pared.getAttribute('_TERMO_PARED')!
    expect(new Set(mascara.getArray())).toEqual(new Set([0, 1]))
    for (const nombre of ['TEXCOORD_0', 'TEXCOORD_1']) {
      expect(pared.getAttribute(nombre)?.getCount()).toBe(mascara.getCount())
    }
  })

  it('cada `donde` es un lugar fuera del menú', () => {
    const fuera = [lugarEstante.id]
    for (const o of objetos) if (o.donde) expect(fuera, o.id).toContain(o.donde)
  })

  it('en el estante sólo lo del estante; en el menú, el resto', () => {
    const enEstante = objetos.filter((o) => disponible(o, lugarEstante)).map((o) => o.id)
    expect(enEstante.sort()).toEqual(['camara', 'consola', 'kaneki', 'pato', 'rubik', 'tocadiscos'])
    expect(objetoPorId('suzanne')).toBeFalsy()
    const delMenu = objetos.filter((o) => !o.donde).map((o) => o.id)
    expect(delMenu).not.toContain('espresso')
    expect(delMenu.filter((id) => id.startsWith('poster-'))).toHaveLength(7)
    expect(delMenu).toEqual(expect.arrayContaining(['cafetera-filtro', 'mate-equipo', 'termo-equipo', 'taza-latte']))
    for (const l of lugaresCuarto) expect(objetos.filter((o) => disponible(o, l)).map((o) => o.id)).toEqual(delMenu)
  })

  it('en el celular, lo del estante y el termo de Servicios; nada más', () => {
    const tocables = (l: { id: string }) => objetos.filter((o) => enCelular(o, l)).map((o) => o.id)
    expect(tocables(lugarEstante)).toEqual(objetos.filter((o) => disponible(o, lugarEstante)).map((o) => o.id))
    for (const l of lugaresCuarto) expect(tocables(l), l.id).toEqual(l.id === 'servicios' ? ['termo-equipo'] : [])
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
    // Los siete pósters, la cafetera, el mate y la taza.
    expect(conLugar).toBe(10)
  })

  it('los pósters se presentan de frente', () => {
    for (const o of objetos.filter((x) => x.id.startsWith('poster-'))) {
      expect(o.presentacion, o.id).toEqual({ x: 0, y: 0 })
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
