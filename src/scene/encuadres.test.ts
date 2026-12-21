import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { PropertyBinding } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { altoDelControl, duracionDelViaje, fovDeLugar, fovVertical, hayCorte, MOVIMIENTO, posicionDe, puntoDelViaje, TECHO_DEL_ARCO } from './encuadres'
import { lugarEstante, lugaresCuarto } from './estudio'
import type { Lugar } from './lugares'
import publicado from './cuarto-publicado.json'

it('conserva los dos extremos de la biblioteca en ventanas casi cuadradas', () => {
  for (const aspecto of [1, 1.1, 4 / 3, 16 / 9]) {
    const fov = fovDeLugar(lugarEstante, aspecto)
    const ancho = 2 * lugarEstante.distancia * Math.tan(fov * Math.PI / 360) * aspecto
    expect(ancho).toBeGreaterThan(5.6)
  }
  expect(fovDeLugar(lugarEstante, 16 / 9)).toBe(46)
})

/**
 * Los lugares del estudio, contra el `cuarto.glb` que haya: que ninguna cámara
 * quede pegada a una malla ni fuera del cuarto, que el viaje no atraviese un
 * mueble ni a nadie, y que la persona se vea del tamaño que pide
 * `specs/camaras.md`.
 *
 * Corre contra el modelo y no contra números escritos porque los puestos se
 * corren al rehornear, y los encuadres cuelgan de ellos.
 */
const MODELO = `public${publicado.archivo}`

/** Lo más cerca de una malla que puede quedar una cámara quieta, en metros. */
const AIRE = 0.3
/** Y en viaje: el plano cercano de la cámara, que corta a 0,1, más el paralaje. */
const AIRE_EN_VIAJE = 0.17
/** Cada cuánto se mira el viaje, en metros: menos que el espesor de una tapa de mesa no hace falta. */
const PASO = 0.1
/** Lo que pide el criterio sobre la persona, a 900 px de alto. */
const PX_POR_METRO = 330
/** Una persona, como un cilindro parado en su puesto: radio y alto. */
const CUERPO = { radio: 0.4, alto: 1.75 }
/** Adentro del cuarto: el piso mide 16 × 10 y el techo está a 3,9. */
const CUARTO = { x: 8, z: 5, techo: 3.9 }
/** Quién es la persona principal de cada plano cercano. */
const PRINCIPAL: Record<string, string> = { servicios: 'puesto_sillon', equipo: 'puesto_isla', gamer: 'puesto_gamer' }

type P = [number, number, number]

let triangulos: Float32Array
let esferas: Float32Array
const nodos = new Map<string, P>()

beforeAll(async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(MODELO)
  // Sin esto las posiciones son enteros: ver AGENTS.md.
  await doc.transform(dequantize())

  const tris: number[] = []
  for (const nodo of doc.getRoot().listNodes()) {
    nodos.set(PropertyBinding.sanitizeNodeName(nodo.getName()), nodo.getWorldTranslation() as P)
    const malla = nodo.getMesh()
    if (!malla) continue
    const m = nodo.getWorldMatrix()
    for (const prim of malla.listPrimitives()) {
      if (prim.getMode() !== 4) continue
      const pos = prim.getAttribute('POSITION')
      if (!pos) continue
      const indices = prim.getIndices()
      const cuenta = indices ? indices.getCount() : pos.getCount()
      const v: number[] = []
      for (let i = 0; i < cuenta; i++) {
        pos.getElement(indices ? indices.getScalar(i) : i, v)
        tris.push(
          m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
          m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
          m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
        )
      }
    }
  }
  triangulos = new Float32Array(tris)
  // Una esfera por triángulo, para descartar los lejanos sin hacer la cuenta larga.
  esferas = new Float32Array((tris.length / 9) * 4)
  for (let t = 0; t < tris.length / 9; t++) {
    const o = t * 9
    const c = [0, 1, 2].map((k) => (triangulos[o + k] + triangulos[o + 3 + k] + triangulos[o + 6 + k]) / 3)
    let r = 0
    for (let j = 0; j < 3; j++) r = Math.max(r, Math.hypot(triangulos[o + j * 3] - c[0], triangulos[o + j * 3 + 1] - c[1], triangulos[o + j * 3 + 2] - c[2]))
    esferas.set([c[0], c[1], c[2], r], t * 4)
  }
}, 120_000)

const resta = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const punto = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Distancia de un punto a un triángulo (Ericson, "Real-Time Collision Detection", 5.1.5). */
function aTriangulo(p: P, a: P, b: P, c: P) {
  const ab = resta(b, a)
  const ac = resta(c, a)
  const ap = resta(p, a)
  const d1 = punto(ab, ap)
  const d2 = punto(ac, ap)
  let cerca: P
  const en = (u: number, v: number): P => [a[0] + ab[0] * u + ac[0] * v, a[1] + ab[1] * u + ac[1] * v, a[2] + ab[2] * u + ac[2] * v]
  const bp = resta(p, b)
  const d3 = punto(ab, bp)
  const d4 = punto(ac, bp)
  const cp = resta(p, c)
  const d5 = punto(ab, cp)
  const d6 = punto(ac, cp)
  const vc = d1 * d4 - d3 * d2
  const vb = d5 * d2 - d1 * d6
  const va = d3 * d6 - d5 * d4
  if (d1 <= 0 && d2 <= 0) cerca = a
  else if (d3 >= 0 && d4 <= d3) cerca = b
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) cerca = en(d1 / (d1 - d3), 0)
  else if (d6 >= 0 && d5 <= d6) cerca = c
  else if (vb <= 0 && d2 >= 0 && d6 <= 0) cerca = en(0, d2 / (d2 - d6))
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    cerca = [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]
  } else {
    const den = 1 / (va + vb + vc)
    cerca = en(vb * den, vc * den)
  }
  return Math.hypot(p[0] - cerca[0], p[1] - cerca[1], p[2] - cerca[2])
}

/** Cuánto aire hay de `p` a la malla más cercana, mirando sólo hasta `tope`. */
function aire(p: P, tope: number) {
  let menor = tope
  for (let t = 0; t < esferas.length / 4; t++) {
    const e = t * 4
    const dx = p[0] - esferas[e]
    const dy = p[1] - esferas[e + 1]
    const dz = p[2] - esferas[e + 2]
    const alcance = menor + esferas[e + 3]
    if (dx * dx + dy * dy + dz * dz >= alcance * alcance) continue
    const o = t * 9
    const tri = (j: number): P => [triangulos[o + j * 3], triangulos[o + j * 3 + 1], triangulos[o + j * 3 + 2]]
    // Así y no con `Math.min`: un triángulo sin área da NaN, y un NaN acá apaga la poda y el test.
    const d = aTriangulo(p, tri(0), tri(1), tri(2))
    if (d < menor) menor = d
  }
  return menor
}

/** Cuánto aire hay de `p` a la persona más cercana: su cilindro, del piso a la cabeza. */
function aLaGente(p: P) {
  let menor = Infinity
  for (const [nombre, en] of nodos) {
    if (!nombre.startsWith('puesto_')) continue
    const y = Math.min(Math.max(p[1], en[1]), en[1] + CUERPO.alto)
    menor = Math.min(menor, Math.hypot(p[0] - en[0], p[1] - y, p[2] - en[2]) - CUERPO.radio)
  }
  return menor
}

function mira(l: Pick<Lugar, 'ancla'>): P {
  const en = nodos.get(l.ancla.objeto)
  if (!en) throw new Error(`no hay ${l.ancla.objeto} en ${MODELO}`)
  const [x, y, z] = l.ancla.offset ?? [0, 0, 0]
  return [en[0] + x, en[1] + y, en[2] + z]
}

const camara = (l: Lugar) => posicionDe(l, mira(l))
const parado = (l: Lugar): Lugar => ({ ...l, ...l.parado })
/** Apaisado y parado: son dos recorridos distintos. */
const recorridos = [
  { nombre: 'apaisado', lugares: [...lugaresCuarto, lugarEstante] },
  { nombre: 'parado', lugares: [...lugaresCuarto, lugarEstante].map(parado) },
]

describe('el FOV de un lugar', () => {
  it('con 75 da lo de siempre: 75 apaisado y el tope de 100 en un teléfono parado', () => {
    expect(fovVertical(75, 1600 / 900)).toBe(75)
    expect(fovVertical(75, 1)).toBeCloseTo(75)
    expect(fovVertical(75, 390 / 844)).toBe(100)
  })

  it('parado se abre hasta que entren esos grados de costado', () => {
    // 26° de costado en 390 × 844 son 53° verticales.
    expect(fovVertical(26, 390 / 844)).toBeCloseTo(53.1, 1)
    expect(fovVertical(40, 1600 / 900)).toBe(40)
  })
})

describe('el viaje', () => {
  it('dura según lo que recorre, entre lo corto y lo largo', () => {
    expect(duracionDelViaje(0, MOVIMIENTO)).toBe(MOVIMIENTO.viajeCorto)
    expect(duracionDelViaje(30, MOVIMIENTO)).toBe(MOVIMIENTO.viajeLargo)
    expect(duracionDelViaje(3, MOVIMIENTO)).toBeLessThan(duracionDelViaje(8, MOVIMIENTO))
  })

  it('el arco no sube más que las vigas ni baja de la recta', () => {
    // De Pool a la cocina son 11 m: sin tope, el arco pasaba por la viga de 3,48.
    expect(altoDelControl(1.9, 3.1, 11)).toBe(TECHO_DEL_ARCO)
    expect(altoDelControl(1, 1, 3)).toBeCloseTo(1 + 3 * 0.18)
    expect(altoDelControl(3.4, 3.6, 2)).toBe(3.5)
    for (let t = 0; t <= 1; t += 0.05) expect(puntoDelViaje([7, 1.9, 0.8], [-3.6, 3.1, -2.5], t)[1]).toBeLessThanOrEqual(TECHO_DEL_ARCO)
  })

  it('a una cámara fija se entra y se sale cortando', () => {
    expect(hayCorte({ fija: true }, {})).toBe(true)
    expect(hayCorte({}, { fija: true })).toBe(true)
    expect(hayCorte({}, {})).toBe(false)
    expect(hayCorte(undefined, {})).toBe(false)
  })
})

describe('los lugares del estudio', () => {
  it('traen las tres secciones primero, en orden; los rincones abren la de Inicio', () => {
    expect(lugaresCuarto.slice(0, 3).map((l) => l.seccion ?? l.id)).toEqual(['inicio', 'servicios', 'equipo'])
    // El sitio esconde todo el contenido si le publican una sección que no conoce.
    for (const l of lugaresCuarto.slice(3)) expect(l.seccion, l.id).toBe('inicio')
  })

  it('cada uno cuelga de un puesto o de una vista del modelo', () => {
    for (const { nombre, lugares } of recorridos) {
      for (const l of lugares) {
        expect(l.ancla.objeto, `${nombre} ${l.id}`).toMatch(/^(puesto|vista)_/)
        expect(nodos.has(l.ancla.objeto), `${nombre} ${l.id}: ${l.ancla.objeto}`).toBe(true)
      }
    }
  })

  it('el modelo se leyó entero', () => {
    // Con cero triángulos los tests de aire pasan solos.
    expect(triangulos.length / 9).toBeGreaterThan(100_000)
  })

  it('el punto horneado del primero cae donde el ancla, a menos de 15 cm', () => {
    // Si el puesto se corrió más que eso al rehornear, la cámara salta al cargar el modelo.
    // Parado también: si cambia el ancla, tiene que traer su propio punto.
    for (const { nombre, lugares } of recorridos) {
      const l = lugares[0]
      expect(l.miraHorneada, nombre).toHaveLength(3)
      expect(Math.hypot(...resta(l.miraHorneada as P, mira(l))), nombre).toBeLessThan(0.15)
    }
  })

  it(`en los planos cercanos la persona se ve a ${PX_POR_METRO} px por metro o más`, () => {
    for (const l of lugaresCuarto.filter((x) => PRINCIPAL[x.id])) {
      const en = nodos.get(PRINCIPAL[l.id]) as P
      const c = camara(l)
      const m = mira(l)
      const haciaDonde = resta(m, c)
      const largo = Math.hypot(...haciaDonde)
      // A cuánto queda el cuerpo —a la altura del pecho—, medido sobre el eje de la cámara.
      const fondo = punto(resta([en[0], en[1] + 0.8, en[2]], c), haciaDonde) / largo
      const visible = 2 * fondo * Math.tan((fovVertical(l.fov ?? 75, 16 / 9) * Math.PI) / 360)
      expect(900 / visible, l.id).toBeGreaterThanOrEqual(PX_POR_METRO)
    }
  })

  it('ninguna cámara queda fuera del cuarto', () => {
    // Una cámara del otro lado de una pared no la toca, así que el aire no la ve.
    for (const { nombre, lugares } of recorridos) {
      for (const l of lugares) {
        const [x, y, z] = camara(l)
        expect(Math.abs(x) < CUARTO.x && Math.abs(z) < CUARTO.z && y > 0 && y < CUARTO.techo, `${nombre} ${l.id}`).toBe(true)
      }
    }
  })

  it(`ninguna cámara queda a menos de ${AIRE} m de una malla ni de una persona`, () => {
    const malas: string[] = []
    for (const { nombre, lugares } of recorridos) {
      for (const l of lugares) {
        const c = camara(l)
        // Con el mouse en cada punta: el paralaje corre la cámara de costado. Una fija no se mueve.
        for (const lado of l.fija ? [0] : [-1, 0, 1]) {
          const d = lado * MOVIMIENTO.paralaje
          const p: P = [c[0] + Math.cos(l.giro) * d, c[1], c[2] - Math.sin(l.giro) * d]
          const libre = Math.min(aire(p, AIRE), aLaGente(p))
          if (libre < AIRE) malas.push(`${nombre} ${l.id} (${lado}): ${libre.toFixed(2)} m`)
        }
      }
    }
    expect(malas).toEqual([])
  })

  it('el viaje entre dos vistas no atraviesa un mueble ni a nadie', () => {
    // Entrando o saliendo de una cámara fija no hay viaje: se corta.
    const malos: string[] = []
    for (const { nombre, lugares } of recorridos) {
      for (const desde of lugares) {
        for (const hasta of lugares) {
          if (desde === hasta || hayCorte(desde, hasta)) continue
          const a = camara(desde)
          const b = camara(hasta)
          let peor = Infinity
          const pasos = Math.max(2, Math.ceil(Math.hypot(...resta(b, a)) / PASO))
          for (let i = 0; i <= pasos; i++) {
            const p = puntoDelViaje(a, b, i / pasos)
            peor = Math.min(peor, aire(p, AIRE_EN_VIAJE), aLaGente(p))
          }
          if (peor < AIRE_EN_VIAJE) malos.push(`${nombre} ${desde.id} → ${hasta.id}: ${peor.toFixed(2)} m`)
        }
      }
    }
    expect(malos).toEqual([])
  }, 60_000)
})
