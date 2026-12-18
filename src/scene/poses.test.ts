import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { AnimationClip, AnimationUtils, NumberKeyframeTrack, PropertyBinding, Quaternion, Vector3 } from 'three'
import { clipNameFromPath } from './clips'
import {
  CUADROS_POR_SEGUNDO,
  RECORTES,
  claveAntesDelRecorte,
  clavesDelRecorte,
  correrCadera,
  ejeVertical,
  empalmar,
  girar,
  huesoDeMixamo,
  pistaDePose,
  tramoDelClip,
} from './poses'
import type { Recorte } from './poses'

/**
 * Las reglas de una pose compartida, de a una. Rotas no tiran error: el cuerpo
 * queda estirado, el recorte pierde pistas o el ajuste gira para otro lado.
 */

/** Los tres nombres con que llega un hueso: de three, de glTF y pelado. */
const comoLlega = (hueso: string) => [`mixamorig${hueso}`, `mixamorig:${hueso}`, hueso]

const HUESOS = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightForeArm', 'LeftHandIndex4', 'RightUpLeg', 'LeftToe_End']

describe('huesoDeMixamo', () => {
  it('saca el prefijo, con y sin los dos puntos', () => {
    expect(huesoDeMixamo('mixamorig:Hips')).toBe('Hips')
    expect(huesoDeMixamo('mixamorigHips')).toBe('Hips')
    expect(huesoDeMixamo('Hips')).toBe('Hips')
    expect(huesoDeMixamo('mixamorig:LeftToe_End')).toBe('LeftToe_End')
  })

  it('sólo al principio, y una sola vez', () => {
    expect(huesoDeMixamo('Armature_mixamorigHips')).toBe('Armature_mixamorigHips')
    expect(huesoDeMixamo('mixamorig:mixamorig:Hips')).toBe('mixamorig:Hips')
  })

  it('da lo mismo con el nombre de glTF que con el que le deja three', () => {
    for (const hueso of HUESOS) {
      const deGltf = `mixamorig:${hueso}`
      const deThree = PropertyBinding.sanitizeNodeName(deGltf)
      expect(deThree).not.toBe(deGltf)
      expect(huesoDeMixamo(deThree)).toBe(hueso)
      expect(huesoDeMixamo(deGltf)).toBe(hueso)
    }
  })
})

describe('pistaDePose', () => {
  it('el giro pasa para cualquier hueso, con los dos nombres de la propiedad', () => {
    for (const nombre of HUESOS.flatMap(comoLlega)) {
      expect(pistaDePose(nombre, 'quaternion'), nombre).toBe(true)
      expect(pistaDePose(nombre, 'rotation'), nombre).toBe(true)
    }
  })

  it('el lugar pasa sólo para la cadera, la nombren como la nombren', () => {
    for (const nombre of comoLlega('Hips')) {
      expect(pistaDePose(nombre, 'position'), nombre).toBe(true)
      expect(pistaDePose(nombre, 'translation'), nombre).toBe(true)
    }
  })

  it('el lugar de los demás huesos no pasa: es el esqueleto de otro cuerpo', () => {
    const otros = HUESOS.filter((h) => h !== 'Hips')
    for (const nombre of otros.flatMap(comoLlega)) {
      expect(pistaDePose(nombre, 'position'), nombre).toBe(false)
      expect(pistaDePose(nombre, 'translation'), nombre).toBe(false)
    }
  })

  it('un hueso que sólo se parece a la cadera tampoco', () => {
    for (const nombre of ['mixamorigHipsTwist', 'mixamorig:LeftHips', 'Armature', 'xHips']) {
      expect(pistaDePose(nombre, 'position'), nombre).toBe(false)
      expect(pistaDePose(nombre, 'translation'), nombre).toBe(false)
    }
  })

  it('la escala no pasa nunca, ni la de la cadera', () => {
    for (const nombre of HUESOS.flatMap(comoLlega)) expect(pistaDePose(nombre, 'scale'), nombre).toBe(false)
  })

  it('y lo que no es giro ni lugar, tampoco', () => {
    for (const propiedad of ['weights', 'morphTargetInfluences', '', 'Quaternion']) {
      expect(pistaDePose('mixamorigHips', propiedad), propiedad).toBe(false)
    }
  })
})

describe('ejeVertical', () => {
  it('es la componente más grande de la primera clave, con el signo que tenga', () => {
    expect(ejeVertical([100, 2, -3])).toBe(0)
    expect(ejeVertical([0.5, 93, 1])).toBe(1)
    // La cadera de `tipeando`, como viene en el .glb: la altura es la Z.
    expect(ejeVertical([-0.03125, -0.6875, -54])).toBe(2)
    expect(ejeVertical(new Float32Array([-0.25, -113.25, -3.125]))).toBe(1)
  })

  it('no mira más que la primera clave', () => {
    expect(ejeVertical([0, 0, -54, 500, 0, 0, 0, 500, 0])).toBe(2)
  })
})

/* ── El recorte ─────────────────────────────────────────────────────────── */

// A 30 por segundo, del cuadro 15 al 45: medio segundo y un segundo y medio, exactos en binario.
const CORTE: Recorte = { desde: 15, hasta: 45 }
/** Segundos de unos cuadros que la cuenta no redondea. */
const enSegundos = (...cuadros: number[]) => {
  const tiempos = cuadros.map((c) => c / CUADROS_POR_SEGUNDO)
  tiempos.forEach((t, i) => expect(t * CUADROS_POR_SEGUNDO).toBe(cuadros[i]))
  return tiempos
}

describe('clavesDelRecorte', () => {
  it('da los índices [de, a) de las claves de adentro', () => {
    expect(clavesDelRecorte(enSegundos(0, 7.5, 16, 30, 37.5, 44, 60), CORTE)).toEqual([2, 6])
  })

  it('la clave justo en `desde` entra', () => {
    expect(clavesDelRecorte(enSegundos(0, 15, 30, 60), CORTE)).toEqual([1, 3])
    expect(clavesDelRecorte(enSegundos(15), CORTE)).toEqual([0, 1])
  })

  it('la clave justo en `hasta` no entra', () => {
    expect(clavesDelRecorte(enSegundos(0, 30, 45, 60), CORTE)).toEqual([1, 2])
    expect(clavesDelRecorte(enSegundos(45), CORTE)).toEqual([0, 0])
  })

  it('una pista con una clave en cada punta no tiene ninguna adentro', () => {
    const [de, a] = clavesDelRecorte(enSegundos(0, 60), CORTE)
    expect(a - de).toBe(0)
  })

  it('una pista de una sola clave: adentro la tiene, afuera no', () => {
    expect(clavesDelRecorte(enSegundos(30), CORTE)).toEqual([0, 1])
    expect(clavesDelRecorte(enSegundos(0), CORTE)).toEqual([0, 0])
    expect(clavesDelRecorte(enSegundos(60), CORTE)).toEqual([0, 0])
  })

  it('todas adentro, todas antes, todas después y ninguna', () => {
    expect(clavesDelRecorte(enSegundos(15, 20, 30, 44), CORTE)).toEqual([0, 4])
    expect(clavesDelRecorte(enSegundos(0, 7.5, 14), CORTE)).toEqual([0, 0])
    expect(clavesDelRecorte(enSegundos(45, 50, 60), CORTE)).toEqual([0, 0])
    expect(clavesDelRecorte([], CORTE)).toEqual([0, 0])
  })

  it('lee los tiempos como vienen del .glb, en Float32Array', () => {
    expect(clavesDelRecorte(new Float32Array(enSegundos(0, 15, 30, 45, 60)), CORTE)).toEqual([1, 3])
  })

  it('se queda con las mismas claves que AnimationUtils.subclip', () => {
    // Claves a 60 por segundo, como las de Mixamo, y otras salteadas.
    for (const paso of [0.5, 1, 3.5, 7]) {
      const cuadros = Array.from({ length: Math.floor(80 / paso) }, (_, i) => i * paso)
      const tiempos = new Float32Array(cuadros.map((c) => c / CUADROS_POR_SEGUNDO))
      const pista = new NumberKeyframeTrack('x.y', tiempos, new Float32Array(cuadros))
      const [de, a] = clavesDelRecorte(tiempos, CORTE)
      const deThree = AnimationUtils.subclip(new AnimationClip('c', -1, [pista]), 'c', CORTE.desde, CORTE.hasta).tracks[0]
      expect(Array.from(deThree.values), `de a ${paso} cuadros`).toEqual(cuadros.slice(de, a))
    }
  })
})

describe('claveAntesDelRecorte', () => {
  it('con una clave en cada punta, es la del principio', () => {
    expect(claveAntesDelRecorte(enSegundos(0, 60), CORTE)).toBe(0)
  })

  it('es la última de antes, no la primera', () => {
    expect(claveAntesDelRecorte(enSegundos(0, 7.5, 14, 60), CORTE)).toBe(2)
    expect(claveAntesDelRecorte(enSegundos(0, 7.5, 14), CORTE)).toBe(2)
  })

  it('la clave justo en `desde` no es de antes', () => {
    expect(claveAntesDelRecorte(enSegundos(0, 15, 60), CORTE)).toBe(0)
  })

  it('una pista de una sola clave se queda con ésa, esté donde esté', () => {
    expect(claveAntesDelRecorte(enSegundos(0), CORTE)).toBe(0)
    expect(claveAntesDelRecorte(enSegundos(60), CORTE)).toBe(0)
  })

  it('si no hay ninguna antes, es la primera que haya', () => {
    expect(claveAntesDelRecorte(enSegundos(45, 60), CORTE)).toBe(0)
  })

  it('lee los tiempos en Float32Array', () => {
    expect(claveAntesDelRecorte(new Float32Array(enSegundos(0, 7.5, 60)), CORTE)).toBe(1)
  })

  it('siempre da una clave que existe cuando el recorte quedó vacío', () => {
    for (const cuadros of [[0, 60], [0], [60], [0, 7.5, 60], [45, 50], [0, 14]]) {
      const tiempos = enSegundos(...cuadros)
      const [de, a] = clavesDelRecorte(tiempos, CORTE)
      expect(a - de, cuadros.join()).toBe(0)
      const k = claveAntesDelRecorte(tiempos, CORTE)
      expect(k, cuadros.join()).toBeGreaterThanOrEqual(0)
      expect(k, cuadros.join()).toBeLessThan(cuadros.length)
      // Ninguna otra está más cerca del recorte por detrás.
      const antes = cuadros.filter((c) => c < CORTE.desde)
      if (antes.length > 0) expect(cuadros[k], cuadros.join()).toBe(Math.max(...antes))
    }
  })
})

/* ── El bucle ───────────────────────────────────────────────────────────── */

describe('tramoDelClip', () => {
  it('va de la primera a la última clave de adentro, entre todas las pistas', () => {
    const pistas = [enSegundos(0, 16, 20, 40, 60), enSegundos(18, 44, 50), enSegundos(0, 60)]
    const [inicio, fin] = tramoDelClip(pistas, CORTE)
    expect(inicio * CUADROS_POR_SEGUNDO).toBeCloseTo(16)
    expect(fin * CUADROS_POR_SEGUNDO).toBeCloseTo(44)
  })

  it('sin recorte, de la primera a la última que haya; sin claves, de cero a cero', () => {
    const [inicio, fin] = tramoDelClip([enSegundos(2, 30), enSegundos(1, 50)])
    expect(inicio * CUADROS_POR_SEGUNDO).toBeCloseTo(1)
    expect(fin * CUADROS_POR_SEGUNDO).toBeCloseTo(50)
    expect(tramoDelClip([enSegundos(0, 60)], CORTE)).toEqual([0, 0])
  })
})

describe('empalmar', () => {
  // Una clave por cuadro, del 0 al 79; el recorte, del 15 al 44, y se funden los últimos 10.
  const CUADROS = Array.from({ length: 80 }, (_, i) => i)
  const TIEMPOS = new Float32Array(CUADROS.map((c) => c / CUADROS_POR_SEGUNDO))
  const CON_EMPALME: Recorte = { ...CORTE, empalme: 10 }
  const TRAMO = tramoDelClip([TIEMPOS], CON_EMPALME)
  const DE = 15
  const A = 44

  /** Un lugar que camina en x y salta en el medio: el final no coincide con el principio. */
  const lugares = () => Float32Array.from(CUADROS.flatMap((c) => [c + (c > 30 ? 7 : 0), 2 * c, -c]))
  const normal = (q: number[]) => q.map((v) => v / Math.hypot(...q))
  /** Un giro que da vueltas sobre la z, con el signo cambiado antes del recorte: es el mismo giro. */
  const giros = () =>
    Float32Array.from(CUADROS.flatMap((c) => normal([0, 0, Math.sin(c / 20), Math.cos(c / 20)]).map((v) => (c < DE ? -v : v))))
  const clave = (v: ArrayLike<number>, k: number, n: number) => Array.from(v).slice(k * n, (k + 1) * n)
  const mismoGiro = (a: number[], b: number[]) => Math.abs(a.reduce((s, v, i) => s + v * b[i], 0))

  it('sin empalme no toca nada', () => {
    const v = lugares()
    empalmar(TIEMPOS, v, 3, CORTE, TRAMO, false)
    expect(v).toEqual(lugares())
  })

  it('la última clave del recorte llega a la primera, y lo de antes del empalme queda igual', () => {
    const v = lugares()
    empalmar(TIEMPOS, v, 3, CON_EMPALME, TRAMO, false)
    for (let i = 0; i < 3; i++) expect(clave(v, A, 3)[i]).toBeCloseTo(clave(lugares(), DE, 3)[i], 4)
    const igual = (k: number) => expect(clave(v, k, 3)).toEqual(clave(lugares(), k, 3))
    for (let k = 0; k <= A - 10; k++) igual(k)
    for (let k = A + 1; k < CUADROS.length; k++) igual(k)
  })

  it('en el medio, va de lo suyo a lo de antes del principio, sin volver', () => {
    const v = lugares()
    empalmar(TIEMPOS, v, 3, CON_EMPALME, TRAMO, false)
    let antes = 0
    for (let k = A - 9; k <= A; k++) {
      const propio = clave(lugares(), k, 3)[1]
      const otro = clave(lugares(), k - (A - DE), 3)[1]
      const w = (clave(v, k, 3)[1] - propio) / (otro - propio)
      expect(w).toBeGreaterThan(antes)
      expect(w).toBeLessThanOrEqual(1 + 1e-6)
      antes = w
    }
  })

  it('con giros, cierra en el mismo giro, de largo uno y sin dar la vuelta larga', () => {
    const v = giros()
    empalmar(TIEMPOS, v, 4, CON_EMPALME, TRAMO, true)
    expect(mismoGiro(clave(v, A, 4), clave(giros(), DE, 4))).toBeCloseTo(1, 5)
    for (let k = A - 10; k <= A; k++) {
      expect(Math.hypot(...clave(v, k, 4))).toBeCloseTo(1, 5)
      // Del lado de su vecina: un cambio de signo entre dos claves es una vuelta entera en Blender.
      expect(clave(v, k, 4).reduce((s, x, i) => s + x * clave(v, k - 1, 4)[i], 0)).toBeGreaterThan(0.9)
    }
  })

  it('da lo mismo antes o después del giro de un ajuste', () => {
    const giro = normal([0.2, -0.1, 0.05, 0.97])
    const antes = giros()
    empalmar(TIEMPOS, antes, 4, CON_EMPALME, TRAMO, true)
    girar(antes, giro)
    const despues = giros()
    girar(despues, giro)
    empalmar(TIEMPOS, despues, 4, CON_EMPALME, TRAMO, true)
    for (let i = 0; i < antes.length; i++) expect(despues[i]).toBeCloseTo(antes[i], 5)
  })

  it('un empalme que no entra en el recorte no hace nada', () => {
    const v = lugares()
    empalmar(TIEMPOS, v, 3, { ...CORTE, empalme: 20 }, TRAMO, false)
    expect(v).toEqual(lugares())
  })
})

/* ── El ajuste ──────────────────────────────────────────────────────────── */

const R = Math.SQRT1_2
/** Un cuarto de vuelta sobre cada eje, en (x, y, z, w). */
const SOBRE_X = [R, 0, 0, R]
const SOBRE_Z = [0, 0, R, R]

const cerca = (valores: ArrayLike<number>, esperados: number[]) => {
  expect(valores.length).toBe(esperados.length)
  esperados.forEach((e, i) => expect(valores[i], `[${i}]`).toBeCloseTo(e, 6))
}

describe('girar', () => {
  it('multiplica clave ⊗ giro: i por j da k, no menos k', () => {
    const clave = [1, 0, 0, 0]
    girar(clave, [0, 1, 0, 0])
    expect(clave).toEqual([0, 0, 1, 0])
  })

  it('el orden importa: un cuarto sobre X por un cuarto sobre Z, hecho a mano', () => {
    const clave = [...SOBRE_X]
    girar(clave, SOBRE_Z)
    // Al revés, giro ⊗ clave, daría (0.5, 0.5, 0.5, 0.5).
    cerca(clave, [0.5, -0.5, 0.5, 0.5])
  })

  it('el giro va en los ejes del hueso: se aplica antes que el de la clave', () => {
    const clave = [...SOBRE_X]
    girar(clave, SOBRE_Z)
    // X pasa a Y con el giro, y con la clave Y pasa a Z.
    const punta = new Vector3(1, 0, 0).applyQuaternion(new Quaternion(...clave))
    cerca(punta.toArray(), [0, 0, 1])
  })

  it('da lo mismo que Quaternion.multiply de three, clave por clave', () => {
    const claves = [new Quaternion(0.1, -0.2, 0.3, 0.9), new Quaternion(-0.5, 0.5, 0.5, 0.5), new Quaternion(0.7, 0.1, -0.1, 0.2)]
    for (const q of claves) q.normalize()
    // Un giro de la tabla: el del brazo izquierdo de Nilo en `viendo`.
    const giro = new Quaternion(0.19341, 0.04782, 0.02928, 0.97952).normalize()
    const valores = claves.flatMap((q) => q.toArray())
    girar(valores, giro.toArray())
    claves.forEach((q, i) => {
      const girada = valores.slice(i * 4, i * 4 + 4)
      cerca(girada, q.clone().multiply(giro).toArray())
      // Y no es el producto al revés.
      const alReves = q.clone().premultiply(giro).toArray()
      expect(Math.max(...girada.map((v, k) => Math.abs(v - alReves[k])))).toBeGreaterThan(0.01)
    })
  })

  it('el giro nulo deja la pista como estaba', () => {
    const valores = [0.5, -0.5, 0.5, 0.5, R, 0, 0, R]
    girar(valores, [0, 0, 0, 1])
    expect(valores).toEqual([0.5, -0.5, 0.5, 0.5, R, 0, 0, R])
  })

  it('escribe sobre la pista que recibe, también en Float32Array', () => {
    const valores = new Float32Array([1, 0, 0, 0, 0, 0, 0, 1])
    girar(valores, [0, 1, 0, 0])
    expect(Array.from(valores)).toEqual([0, 0, 1, 0, 0, 1, 0, 0])
  })
})

describe('correrCadera', () => {
  it('le suma el corrimiento a cada clave, eje por eje', () => {
    const valores = [0, 0, -54, 1, 2, -50]
    correrCadera(valores, [0.5, 14.676, -7.219])
    cerca(valores, [0.5, 14.676, -61.219, 1.5, 16.676, -57.219])
  })

  it('sin corrimiento no cambia nada', () => {
    const valores = [0.25, -0.5, -54]
    correrCadera(valores, [0, 0, 0])
    expect(valores).toEqual([0.25, -0.5, -54])
  })

  it('escribe sobre la pista que recibe, también en Float32Array', () => {
    const valores = new Float32Array([0, 0, -54, 0, 0, -54])
    correrCadera(valores, [1, 2, 4])
    expect(Array.from(valores)).toEqual([1, 2, -50, 1, 2, -50])
  })
})

/* ── Los recortes, contra los archivos ──────────────────────────────────── */

/** Lo que un recorte tiene mal para una pista con esos tiempos. Vacío si entra. */
function fuera(pose: string, corte: Recorte, tiempos: ArrayLike<number>): string[] {
  const mal: string[] = []
  if (!Number.isInteger(corte.desde) || !Number.isInteger(corte.hasta)) mal.push(`${pose}: el recorte no va de cuadro a cuadro`)
  if (corte.desde < 0 || corte.hasta <= corte.desde) mal.push(`${pose}: el recorte no va de un cuadro a otro posterior`)
  const primero = Math.round(tiempos[0] * CUADROS_POR_SEGUNDO)
  const ultimo = Math.round(tiempos[tiempos.length - 1] * CUADROS_POR_SEGUNDO)
  if (corte.desde < primero) mal.push(`${pose}: pide desde el cuadro ${corte.desde} y el archivo arranca en el ${primero}`)
  // El último cuadro que se usa es `hasta - 1`.
  if (corte.hasta - 1 > ultimo) mal.push(`${pose}: pide hasta el cuadro ${corte.hasta} y el archivo llega al ${ultimo}`)
  const [de, a] = clavesDelRecorte(tiempos, corte)
  if (a - de < 2) mal.push(`${pose}: adentro del recorte quedan ${a - de} claves, y eso no se mueve`)
  // Si no entra, `empalmar` no hace nada y el bucle salta sin avisar. La mitad justa
  // tampoco: `empalmar` mide contra las claves, de 32 bits, y puede dar apenas menos.
  if (corte.empalme && corte.desde - corte.empalme < primero) mal.push(`${pose}: el empalme lee antes del principio del archivo`)
  if (corte.empalme && corte.empalme * 2 >= corte.hasta - corte.desde) mal.push(`${pose}: el empalme es la mitad del recorte o más`)
  return mal
}

// Recortes de prueba sobre dos archivos de verdad: uno con empalme y uno sin él.
// `RECORTES` está vacío desde que las poses las hace `scripts/poses-mpfb.py`.
const DE_PRUEBA: Record<string, Recorte> = {
  tipeando: { desde: 30, hasta: 120, empalme: 15 },
  cafe: { desde: 20, hasta: 140 },
}

describe('RECORTES', () => {
  const archivos = Object.keys(import.meta.glob('/public/models/poses/pose-*.glb'))
  /** De cada pose de public/, los tiempos de su pista con más claves. */
  const tiempos = new Map<string, Float32Array>()

  beforeAll(async () => {
    await MeshoptDecoder.ready
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    for (const archivo of archivos) {
      const pose = clipNameFromPath(archivo)
      if (!pose) continue
      const doc = await io.read(archivo.slice(1))
      let larga = new Float32Array()
      for (const canal of doc.getRoot().listAnimations().flatMap((a) => a.listChannels())) {
        const t = canal.getSampler()?.getInput()?.getArray()
        if (t && t.length > larga.length) larga = Float32Array.from(t)
      }
      tiempos.set(pose, larga)
    }
  }, 60_000)

  it('las poses de public/ se encuentran', () => {
    expect(archivos.length).toBeGreaterThan(0)
    expect(archivos.map(clipNameFromPath)).not.toContain(null)
  })

  it('cada recorte del sitio es de una pose que está, y cae adentro de lo que dura su archivo', () => {
    // Sin archivo, el recorte no recorta nada y nadie se entera.
    for (const pose of Object.keys(RECORTES)) expect([...tiempos.keys()], pose).toContain(pose)
    const mal = Object.entries(RECORTES).flatMap(([pose, corte]) => fuera(pose, corte, tiempos.get(pose) ?? []))
    expect(mal).toEqual([])
  })

  it('contra los archivos de verdad: uno que entra pasa, y uno de los de Mixamo ya no', () => {
    for (const [pose, corte] of Object.entries(DE_PRUEBA)) {
      const t = tiempos.get(pose)
      if (!t) throw new Error(`falta public/models/poses/pose-${pose}.glb`)
      expect(t.length, pose).toBeGreaterThan(2)
      expect(fuera(pose, corte, t), pose).toEqual([])
      // El que tenía el teléfono de Mixamo, de 11,8 s: estos archivos duran menos.
      expect(fuera(pose, { desde: 35, hasta: 268 }, t), pose).toEqual([expect.stringContaining('y el archivo llega al')])
    }
  })

  it('y uno que se pasa del final, o que no deja nada, se nota', () => {
    const cuadros = Float32Array.from({ length: 100 }, (_, i) => i / CUADROS_POR_SEGUNDO)
    expect(fuera('x', { desde: 10, hasta: 100 }, cuadros)).toEqual([])
    expect(fuera('x', { desde: 10, hasta: 101 }, cuadros)).toEqual([expect.stringContaining('llega al 99')])
    expect(fuera('x', { desde: 120, hasta: 239 }, cuadros)).toEqual([
      expect.stringContaining('llega al 99'),
      expect.stringContaining('quedan 0 claves'),
    ])
    expect(fuera('x', { desde: 50, hasta: 50 }, cuadros)).toEqual([
      expect.stringContaining('a otro posterior'),
      expect.stringContaining('quedan 0 claves'),
    ])
    expect(fuera('x', { desde: 2, hasta: 30 }, cuadros.slice(5))).toEqual([expect.stringContaining('arranca en el 5')])
    expect(fuera('x', { desde: 20, hasta: 50, empalme: 14 }, cuadros)).toEqual([])
    expect(fuera('x', { desde: 10, hasta: 40, empalme: 15 }, cuadros)).toEqual([
      expect.stringContaining('antes del principio'),
      expect.stringContaining('la mitad del recorte o más'),
    ])
  })
})
