import { beforeAll, describe, expect, it } from 'vitest'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { cloneDocument } from '@gltf-transform/functions'
// @ts-expect-error draco3d no trae tipos
import draco3d from 'draco3d'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  AnimationClip,
  AnimationUtils,
  InterpolateDiscrete,
  InterpolateLinear,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three'
import type { KeyframeTrack } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import ajustesDePose from '../data/ajustes-de-pose.json'
import { team, todasLasVersiones } from '../data/team'
import { clipNameFromPath } from './clips'
import { clipDePose } from './clipsDePose'
import { copiarPose } from './poseParaBlender'
import { CUADROS_POR_SEGUNDO, RECORTES } from './poses'
import type { AjusteDePose, AjustesDePose } from './poses'

/**
 * Que el sitio (`clipDePose`) y Blender (`copiarPose`) armen la misma pose.
 *
 * Si se separan nada falla: el chequeo de traspasos mira una pose que el sitio
 * no muestra, y el ajuste se calcula para un cuerpo que no es el que se ve.
 */

/* ── Las dos formas de una pose, en una sola ────────────────────────────── */

/** Una pista, venga de three o de glTF. */
interface Pista {
  tiempos: number[]
  valores: number[]
  /** Sin interpolar: STEP en glTF, InterpolateDiscrete en three. */
  salto: boolean
}

/** Por `hueso.propiedad`, con los nombres de three: `mixamorigHips.position`. */
type Pistas = Map<string, Pista>

const PROPIEDAD: Record<string, string> = { translation: 'position', rotation: 'quaternion', scale: 'scale' }
const TOPE = new Map<unknown, number>([
  [Int8Array, 127],
  [Uint8Array, 255],
  [Int16Array, 32767],
  [Uint16Array, 65535],
])

const deThree = (nombre: string) => PropertyBinding.sanitizeNodeName(nombre)

/** El clip que el GLTFLoader arma con las animaciones de un documento. */
function clipDeThree(pose: Document, nombre: string): AnimationClip {
  const pistas: KeyframeTrack[] = []
  for (const canal of pose.getRoot().listAnimations().flatMap((a) => a.listChannels())) {
    const nodo = canal.getTargetNode()
    const ruta = canal.getTargetPath()
    const sampler = canal.getSampler()
    const entrada = sampler?.getInput()?.getArray()
    const salida = sampler?.getOutput()
    const crudos = salida?.getArray()
    if (!nodo || !ruta || !sampler || !entrada || !salida || !crudos) throw new Error(`${nombre}: un canal vino incompleto`)
    // Los cuaterniones de meshopt son enteros normalizados: el loader los pasa a float.
    const tope = salida.getNormalized() ? TOPE.get(crudos.constructor) : undefined
    const valores = new Float32Array(crudos.length)
    for (let i = 0; i < crudos.length; i++) valores[i] = tope ? crudos[i] / tope : crudos[i]
    const Clase = ruta === 'rotation' ? QuaternionKeyframeTrack : VectorKeyframeTrack
    const interpolacion = sampler.getInterpolation() === 'STEP' ? InterpolateDiscrete : InterpolateLinear
    pistas.push(new Clase(`${deThree(nodo.getName())}.${PROPIEDAD[ruta]}`, Float32Array.from(entrada), valores, interpolacion))
  }
  return new AnimationClip(nombre, -1, pistas)
}

function pistasDeClip(clip: AnimationClip): Pistas {
  const pistas: Pistas = new Map()
  for (const pista of clip.tracks) {
    if (pistas.has(pista.name)) throw new Error(`${clip.name}: ${pista.name} está dos veces`)
    pistas.set(pista.name, {
      tiempos: Array.from(pista.times),
      valores: Array.from(pista.values),
      salto: pista.getInterpolation() === InterpolateDiscrete,
    })
  }
  return pistas
}

/** Como lo arma el sitio: `armarClips` y `sinHuesosDeMas`, en CharacterModel.tsx. */
function enElSitio(clip: AnimationClip, cuerpo: Document, ajuste?: AjusteDePose): Pistas {
  // El sitio le pasa una copia: `clipDePose` escribe sobre el clip que recibe.
  const listo = clipDePose(clip.clone(), ajuste)
  // El mixer da la vuelta donde el clip dice que termina: tiene que ser su última clave.
  const fin = Math.max(0, ...listo.tracks.map((p) => p.times[p.times.length - 1]))
  if (Math.abs(listo.duration - fin) > 1e-6) throw new Error(`${clip.name}: el clip dice durar ${listo.duration} s y su última clave está en ${fin}`)
  const huesos = new Set(cuerpo.getRoot().listNodes().map((n) => deThree(n.getName())))
  listo.tracks = listo.tracks.filter((pista) => huesos.has(pista.name.split('.')[0]))
  return pistasDeClip(listo)
}

/** Como lo arma `preparar-cuarto.mjs`. La animación se saca del cuerpo después de leerla. */
function enBlender(pose: Document, cuerpo: Document, nombre: string, ajuste?: AjusteDePose, cruda = false): Pistas {
  const antes = new Set(cuerpo.getRoot().listAnimations())
  copiarPose(pose, cuerpo, nombre, ajuste, cruda)
  const nuevas = cuerpo.getRoot().listAnimations().filter((a) => !antes.has(a))
  const pistas: Pistas = new Map()
  for (const animacion of nuevas) {
    if (animacion.getName() !== nombre) throw new Error(`la pose ${nombre} quedó con el nombre ${animacion.getName()}`)
    for (const canal of animacion.listChannels()) {
      const sampler = canal.getSampler()
      const entrada = sampler?.getInput()
      const salida = sampler?.getOutput()
      const clave = `${deThree(canal.getTargetNode()?.getName() ?? '')}.${PROPIEDAD[canal.getTargetPath() ?? '']}`
      if (!sampler || !entrada || !salida) throw new Error(`${nombre}: ${clave} quedó sin datos`)
      if (pistas.has(clave)) throw new Error(`${nombre}: ${clave} está dos veces`)
      pistas.set(clave, {
        tiempos: Array.from(entrada.getArray() ?? []),
        valores: Array.from(salida.getArray() ?? []),
        salto: sampler.getInterpolation() === 'STEP',
      })
      canal.dispose()
    }
    for (const sampler of animacion.listSamplers()) {
      sampler.getInput()?.dispose()
      sampler.getOutput()?.dispose()
      sampler.dispose()
    }
    animacion.dispose()
  }
  return pistas
}

const TOLERANCIA = 1e-5

const apartan = (a: number[], b: number[]) => a.reduce((peor, v, i) => Math.max(peor, Math.abs(v - b[i])), 0)

/** En qué no coinciden dos armados de la misma pose. Vacío si son el mismo. */
function diferencias(sitio: Pistas, blender: Pistas): string[] {
  const mal: string[] = []
  for (const [nombre, a] of sitio) {
    const b = blender.get(nombre)
    if (!b) {
      mal.push(`${nombre}: está en el sitio y no en Blender`)
      continue
    }
    if (a.tiempos.length !== b.tiempos.length || a.valores.length !== b.valores.length) {
      mal.push(`${nombre}: ${a.tiempos.length} claves en el sitio y ${b.tiempos.length} en Blender`)
      continue
    }
    if (a.salto !== b.salto) mal.push(`${nombre}: no interpola igual`)
    const tiempo = apartan(a.tiempos, b.tiempos)
    if (!(tiempo <= TOLERANCIA)) mal.push(`${nombre}: los tiempos se apartan ${tiempo.toFixed(6)} s`)
    const valor = apartan(a.valores, b.valores)
    if (!(valor <= TOLERANCIA)) mal.push(`${nombre}: los valores se apartan ${valor.toFixed(6)}`)
  }
  for (const nombre of blender.keys()) if (!sitio.has(nombre)) mal.push(`${nombre}: está en Blender y no en el sitio`)
  return mal
}

/** El tiempo de la primera clave de un armado. */
const arranque = (pistas: Pistas) => Math.min(...[...pistas.values()].flatMap((p) => p.tiempos))

const pista = (pistas: Pistas, nombre: string): Pista => {
  const p = pistas.get(nombre)
  if (!p) throw new Error(`falta la pista ${nombre}; hay ${[...pistas.keys()].join(', ')}`)
  return p
}

const deLugar = (pistas: Pistas) => [...pistas.keys()].filter((n) => n.endsWith('.position')).sort()
const deEscala = (pistas: Pistas) => [...pistas.keys()].filter((n) => n.endsWith('.scale')).sort()

/** La clave `i` de una pista, de `n` en `n`. */
const clave = (p: Pista, i: number, n: number) => p.valores.slice(i * n, (i + 1) * n)

/** clave ⊗ giro, con three. */
const girada = (q: number[], giro: number[]) => new Quaternion(...q).multiply(new Quaternion(...giro)).toArray()

const cerca = (valores: number[], esperados: number[], donde = '') => {
  expect(valores.length, donde).toBe(esperados.length)
  expect(apartan(valores, esperados), donde).toBeLessThanOrEqual(TOLERANCIA)
}

describe('el comparador de los dos armados', () => {
  const una = (): Pistas =>
    new Map([
      ['mixamorigHips.position', { tiempos: [0, 0.5], valores: [0, 0, -54, 0, 0, -53], salto: false }],
      ['mixamorigSpine.quaternion', { tiempos: [0], valores: [0, 0, 0, 1], salto: true }],
    ])

  it('no encuentra nada entre dos iguales', () => {
    expect(diferencias(una(), una())).toEqual([])
  })

  it('nota un valor, un tiempo, una clave, una pista y una interpolación', () => {
    const cambios: [(p: Pistas) => void, RegExp][] = [
      [(p) => (pista(p, 'mixamorigHips.position').valores[5] += 0.0001), /Hips\.position: los valores se apartan/],
      [(p) => (pista(p, 'mixamorigHips.position').tiempos[1] += 0.0001), /Hips\.position: los tiempos se apartan/],
      [(p) => (pista(p, 'mixamorigSpine.quaternion').valores[0] = Number.NaN), /Spine\.quaternion: los valores se apartan/],
      [(p) => pista(p, 'mixamorigSpine.quaternion').tiempos.push(1), /Spine\.quaternion: 2 claves en el sitio y 1 en Blender/],
      [(p) => p.delete('mixamorigSpine.quaternion'), /Spine\.quaternion: está en Blender y no en el sitio/],
      [(p) => p.set('mixamorigHips.scale', { tiempos: [0], valores: [1, 1, 1], salto: false }), /Hips\.scale: está en el sitio y no en Blender/],
      [(p) => (pista(p, 'mixamorigSpine.quaternion').salto = false), /Spine\.quaternion: no interpola igual/],
    ]
    for (const [cambiar, aviso] of cambios) {
      const otra = una()
      cambiar(otra)
      expect(diferencias(otra, una())).toEqual([expect.stringMatching(aviso)])
    }
  })
})

/* ── Una pose de juguete ────────────────────────────────────────────────── */

// Un recorte cualquiera de los de verdad, y un nombre que no tiene.
const [CON_RECORTE, CORTE] = Object.entries(RECORTES)[0]
const SIN_RECORTE = 'entera'
const CUADROS = CORTE.hasta + 10

const normal = (q: number[]) => q.map((v) => v / Math.hypot(...q))
const QUIETO = normal([0.1, 0.2, 0.3, 0.9])
const LUGAR_QUIETO = [0, 12, 0.5]
// El cuello cambia tres cuadros antes del recorte, y al final vuelve.
const CUELLO_AL_PRINCIPIO = normal([0.4, 0, 0, 0.9])
const CUELLO_DESPUES = normal([0, 0.4, 0.1, 0.9])

/** Lo que vale cada pista de la pose de juguete en el cuadro `i`. */
const JUGUETE = {
  // Camina en x, deriva en y, y la altura (z, como en los .glb) rebota.
  cadera: (i: number) => [0.5 + 0.25 * i, -1 + 0.125 * i, -90 + (i % 7)],
  giroDeCadera: (i: number) => normal([Math.sin(i * 0.1) * 0.2, 0.1, Math.cos(i * 0.07) * 0.3, 0.9]),
  brazo: (i: number) => normal([0.3, Math.sin(i * 0.05) * 0.5, 0.1, 0.8]),
}

/**
 * Una pose chica con la forma de las de Mixamo: lo que se mueve, con una clave
 * por cuadro; lo que no, con una en cada punta. Las claves van a mitad de
 * cuadro para que ninguna caiga en el borde del recorte.
 */
function poseDeJuguete(): Document {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const acc = (tipo: 'SCALAR' | 'VEC3' | 'VEC4', valores: number[]) =>
    doc.createAccessor().setType(tipo).setArray(new Float32Array(valores)).setBuffer(buffer)
  const cuadros = Array.from({ length: CUADROS }, (_, i) => i)
  const densa = acc('SCALAR', cuadros.map((i) => (i + 0.5) / CUADROS_POR_SEGUNDO))
  const puntas = acc('SCALAR', [0.5 / CUADROS_POR_SEGUNDO, (CUADROS - 0.5) / CUADROS_POR_SEGUNDO])
  const animacion = doc.createAnimation('mixamo.com')

  type Ruta = 'translation' | 'rotation' | 'scale'
  const conClaves = (hueso: string, ruta: Ruta, tiempos: typeof densa, valores: number[], salto = false) => {
    const nodo = doc.getRoot().listNodes().find((n) => n.getName() === hueso) ?? doc.createNode(hueso)
    const sampler = doc
      .createAnimationSampler()
      .setInput(tiempos)
      .setOutput(acc(ruta === 'rotation' ? 'VEC4' : 'VEC3', valores))
      .setInterpolation(salto ? 'STEP' : 'LINEAR')
    animacion.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodo).setTargetPath(ruta).setSampler(sampler))
  }
  /** Con una función, una clave por cuadro; con un valor, ese valor en las dos puntas. */
  const canal = (hueso: string, ruta: Ruta, valor: number[] | ((i: number) => number[]), salto = false) => {
    if (typeof valor === 'function') conClaves(hueso, ruta, densa, cuadros.flatMap(valor), salto)
    else conClaves(hueso, ruta, puntas, [...valor, ...valor], salto)
  }

  canal('mixamorig:Hips', 'translation', JUGUETE.cadera)
  canal('mixamorig:Hips', 'rotation', JUGUETE.giroDeCadera)
  canal('mixamorig:Hips', 'scale', [1, 1, 1])
  canal('mixamorig:Spine', 'translation', LUGAR_QUIETO)
  canal('mixamorig:Spine', 'rotation', QUIETO)
  canal('mixamorig:Spine', 'scale', [1, 1, 1], true)
  canal('mixamorig:LeftArm', 'translation', (i) => [20 + i, 0, 0])
  canal('mixamorig:LeftArm', 'rotation', JUGUETE.brazo)
  const rala = acc('SCALAR', [0.5, CORTE.desde - 2.5, CUADROS - 0.5].map((c) => c / CUADROS_POR_SEGUNDO))
  conClaves('mixamorig:Neck', 'rotation', rala, [...CUELLO_AL_PRINCIPIO, ...CUELLO_DESPUES, ...CUELLO_AL_PRINCIPIO])
  // Un dedo: el cuerpo de juguete, como Joaquín y Nilo, no tiene.
  canal('mixamorig:LeftHandIndex1', 'rotation', JUGUETE.brazo)
  canal('mixamorig:LeftHandIndex1', 'translation', LUGAR_QUIETO, true)
  return doc
}

function cuerpoDeJuguete(): Document {
  const doc = new Document()
  doc.createBuffer()
  for (const nombre of ['Armature', 'mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Neck', 'mixamorig:LeftArm']) doc.createNode(nombre)
  return doc
}

const AJUSTE: AjusteDePose = {
  giros: { LeftArm: normal([0.2, -0.1, 0.05, 0.97]), Spine: normal([0, 0.3, 0, 0.95]) },
  cadera: [1.5, -2.25, 4],
}

const HIPS = 'mixamorigHips'
const SPINE = 'mixamorigSpine'
const NECK = 'mixamorigNeck'
const ARM = 'mixamorigLeftArm'

describe('una pose de juguete, con recorte', () => {
  const pose = poseDeJuguete()
  const cuerpo = cuerpoDeJuguete()
  const clip = clipDeThree(pose, CON_RECORTE)
  const largo = CORTE.hasta - CORTE.desde

  /** Los dos armados, después de comprobar que son el mismo. */
  const armar = (ajuste?: AjusteDePose) => {
    const sitio = enElSitio(clip, cuerpo, ajuste)
    expect(diferencias(sitio, enBlender(pose, cuerpo, CON_RECORTE, ajuste))).toEqual([])
    return sitio
  }

  it('el sitio y Blender arman lo mismo, con ajuste y sin él', () => {
    armar()
    armar(AJUSTE)
    armar({ giros: AJUSTE.giros })
    armar({ cadera: AJUSTE.cadera })
  })

  it('quedan los giros y el lugar de la cadera: ni otro lugar ni escala', () => {
    for (const pistas of [armar(), armar(AJUSTE)]) {
      const quedan = [`${HIPS}.position`, ...[HIPS, SPINE, NECK, ARM].map((h) => `${h}.quaternion`)]
      expect([...pistas.keys()].sort()).toEqual(quedan.sort())
    }
  })

  it('el recorte se queda con sus cuadros y arranca en cero', () => {
    const brazo = pista(armar(), `${ARM}.quaternion`)
    expect(brazo.tiempos.length).toBe(largo)
    cerca(brazo.tiempos, Array.from({ length: largo }, (_, i) => i / CUADROS_POR_SEGUNDO))
    cerca(clave(brazo, 0, 4), JUGUETE.brazo(CORTE.desde))
    cerca(clave(brazo, largo - 1, 4), JUGUETE.brazo(CORTE.hasta - 1))
  })

  it('la pista quieta, con una clave en cada punta, no se pierde', () => {
    // Es la trampa: el recorte de three la tira, y con ella el giro del hueso.
    const conSubclip = AnimationUtils.subclip(clip, CON_RECORTE, CORTE.desde, CORTE.hasta)
    expect(conSubclip.tracks.map((t) => t.name)).not.toContain(`${SPINE}.quaternion`)
    expect(conSubclip.tracks.map((t) => t.name)).toContain(`${ARM}.quaternion`)

    const columna = pista(armar(), `${SPINE}.quaternion`)
    expect(columna.tiempos).toEqual([0])
    cerca(columna.valores, QUIETO)
  })

  it('la que cambió antes del recorte se queda con su última clave de antes, no con la primera', () => {
    expect(CORTE.desde).toBeGreaterThan(3)
    const cuello = pista(armar(), `${NECK}.quaternion`)
    expect(cuello.tiempos).toEqual([0])
    cerca(cuello.valores, CUELLO_DESPUES)
    expect(apartan(CUELLO_DESPUES, CUELLO_AL_PRINCIPIO)).toBeGreaterThan(0.1)
  })

  it('y recibe su ajuste como las demás', () => {
    const giros = AJUSTE.giros ?? {}
    const pistas = armar(AJUSTE)
    const columna = pista(pistas, `${SPINE}.quaternion`)
    expect(columna.tiempos).toEqual([0])
    cerca(columna.valores, girada(QUIETO, giros.Spine))
    const brazo = pista(pistas, `${ARM}.quaternion`)
    for (const i of [0, 7, largo - 1]) cerca(clave(brazo, i, 4), girada(JUGUETE.brazo(CORTE.desde + i), giros.LeftArm), `clave ${i}`)
    // Al que no tiene ajuste no le llega el de otro.
    cerca(clave(pista(pistas, `${HIPS}.quaternion`), 0, 4), JUGUETE.giroDeCadera(CORTE.desde))
  })

  it('un giro para la cadera le gira el giro, no el lugar', () => {
    // La tabla no trae ninguno, pero nada lo impide: los dos caminos tienen que hacer lo mismo.
    const giro = normal([0.1, 0, -0.2, 0.97])
    const pistas = armar({ giros: { Hips: giro } })
    cerca(clave(pista(pistas, `${HIPS}.quaternion`), 0, 4), girada(JUGUETE.giroDeCadera(CORTE.desde), giro))
    expect(pista(pistas, `${HIPS}.position`)).toEqual(pista(armar(), `${HIPS}.position`))
  })

  it('la cadera sube y baja, pero no se va de donde arranca el clip entero', () => {
    const cadera = pista(armar(), `${HIPS}.position`)
    const [x, y] = JUGUETE.cadera(0)
    expect(cadera.tiempos.length).toBe(largo)
    for (let i = 0; i < largo; i++) cerca(clave(cadera, i, 3), [x, y, JUGUETE.cadera(CORTE.desde + i)[2]], `clave ${i}`)
    // Si se quedara donde arranca el recorte, x sería otra.
    expect(JUGUETE.cadera(CORTE.desde)[0]).not.toBeCloseTo(x)
  })

  it('el corrimiento de cadera se suma tal cual, en los tres ejes', () => {
    const sin = pista(armar(), `${HIPS}.position`)
    const con = pista(armar(AJUSTE), `${HIPS}.position`)
    const corrida = AJUSTE.cadera ?? []
    cerca(con.valores, sin.valores.map((v, i) => v + corrida[i % 3]))
    expect(con.tiempos).toEqual(sin.tiempos)
  })

  it('cruda, a Blender le llegan todas las pistas de sus huesos, y sin ajuste', () => {
    const cruda = enBlender(pose, cuerpo, CON_RECORTE, AJUSTE, true)
    // Las de la pose de juguete, menos las del dedo que este cuerpo no tiene.
    const todas = [`${HIPS}.scale`, `${SPINE}.position`, `${SPINE}.scale`, `${ARM}.position`, ...armar().keys()]
    expect([...cruda.keys()].sort()).toEqual(todas.sort())
    // El ajuste no entró: es igual a la que se arma sin pasarle ninguno.
    expect(diferencias(cruda, enBlender(pose, cuerpo, CON_RECORTE, undefined, true))).toEqual([])
    // Lo que no es lugar ni escala es lo mismo que ve el sitio sin ajuste.
    const sitio = armar()
    for (const [nombre, p] of sitio) expect(diferencias(new Map([[nombre, p]]), new Map([[nombre, pista(cruda, nombre)]]))).toEqual([])
    // Y lo quieto que el sitio descarta está, con su valor.
    expect(pista(cruda, `${SPINE}.position`)).toEqual({ tiempos: [0], valores: LUGAR_QUIETO, salto: false })
    expect(pista(cruda, `${SPINE}.scale`)).toEqual({ tiempos: [0], valores: [1, 1, 1], salto: true })
    expect(pista(cruda, `${ARM}.position`).tiempos.length).toBe(largo)
  })
})

describe('una pose de juguete, sin recorte', () => {
  const pose = poseDeJuguete()
  const cuerpo = cuerpoDeJuguete()
  const clip = clipDeThree(pose, SIN_RECORTE)

  it('sale con todas sus claves, y la primera en cero', () => {
    expect(RECORTES[SIN_RECORTE]).toBeUndefined()
    // En el archivo la primera clave no está en cero, como en los de Mixamo.
    expect(arranque(pistasDeClip(clip))).toBeGreaterThan(0)
    const sitio = enElSitio(clip, cuerpo)
    const blender = enBlender(pose, cuerpo, SIN_RECORTE)
    for (const pistas of [sitio, blender]) {
      const brazo = pista(pistas, `${ARM}.quaternion`)
      cerca(brazo.tiempos, Array.from({ length: CUADROS }, (_, i) => i / CUADROS_POR_SEGUNDO))
      cerca(brazo.valores, Array.from({ length: CUADROS }, (_, i) => JUGUETE.brazo(i)).flat())
      // La quieta sigue con sus dos claves, una en cada punta.
      cerca(pista(pistas, `${SPINE}.quaternion`).tiempos, [0, (CUADROS - 1) / CUADROS_POR_SEGUNDO])
      expect(pista(pistas, `${HIPS}.position`).tiempos.length).toBe(CUADROS)
    }
  })

  it('el clip del sitio dura hasta su última clave, no lo que duraba el archivo', () => {
    expect(clipDePose(clip.clone()).duration).toBeCloseTo((CUADROS - 1) / CUADROS_POR_SEGUNDO, 5)
    expect(clip.duration).toBeCloseTo((CUADROS - 0.5) / CUADROS_POR_SEGUNDO, 5)
  })

  it('el sitio y Blender arman lo mismo, con ajuste y sin él', () => {
    expect(diferencias(enElSitio(clip, cuerpo), enBlender(pose, cuerpo, SIN_RECORTE))).toEqual([])
    expect(diferencias(enElSitio(clip, cuerpo, AJUSTE), enBlender(pose, cuerpo, SIN_RECORTE, AJUSTE))).toEqual([])
  })

  it('la cadera tampoco se corre, y el ajuste se le suma', () => {
    const [x, y] = JUGUETE.cadera(0)
    const cadera = pista(enElSitio(clip, cuerpo), `${HIPS}.position`)
    for (const i of [0, 1, CUADROS - 1]) cerca(clave(cadera, i, 3), [x, y, JUGUETE.cadera(i)[2]], `clave ${i}`)
    const corrida = AJUSTE.cadera ?? []
    const con = pista(enElSitio(clip, cuerpo, AJUSTE), `${HIPS}.position`)
    cerca(con.valores, cadera.valores.map((v, i) => v + corrida[i % 3]))
  })
})

it('clipDePose escribe sobre el clip que recibe: por eso el sitio le pasa una copia', () => {
  const clip = clipDeThree(poseDeJuguete(), SIN_RECORTE)
  const antes = pistasDeClip(clip)
  enElSitio(clip, cuerpoDeJuguete(), AJUSTE)
  expect(diferencias(pistasDeClip(clip), antes)).toEqual([])
})

/**
 * Dónde arranca un clip cuando no todas las pistas tienen su primera clave en
 * el mismo cuadro: en la primera entre TODAS las de la pose, también las que
 * después no se usan. Con las poses de hoy no pasa —las pistas con claves
 * comparten los tiempos—, y si cada camino la buscara entre pistas distintas
 * el sitio y Blender quedarían corridos sin que nada avise.
 */
describe('una pose cuyas pistas no arrancan juntas', () => {
  /** Giros quietos de la cadera desde diez cuadros adentro del recorte, y otra pista desde el principio. */
  function armar(otra: { hueso: string; ruta: 'rotation' | 'scale' }, nombre = CON_RECORTE) {
    const pose = new Document()
    const buffer = pose.createBuffer()
    const animacion = pose.createAnimation('mixamo.com')
    const canales = [{ hueso: 'mixamorig:Hips', ruta: 'rotation' as const, desde: CORTE.desde + 10 }, { ...otra, desde: 2 }]
    for (const { hueso, ruta, desde } of canales) {
      const cuadros = Array.from({ length: CUADROS - desde }, (_, i) => desde + i)
      const tiempos = new Float32Array(cuadros.map((c) => (c + 0.5) / CUADROS_POR_SEGUNDO))
      const valores = new Float32Array(cuadros.flatMap(() => (ruta === 'rotation' ? [0, 0, 0, 1] : [1, 1, 1])))
      const sampler = pose
        .createAnimationSampler()
        .setInput(pose.createAccessor().setType('SCALAR').setArray(tiempos).setBuffer(buffer))
        .setOutput(pose.createAccessor().setType(ruta === 'rotation' ? 'VEC4' : 'VEC3').setArray(valores).setBuffer(buffer))
      const nodo = pose.getRoot().listNodes().find((n) => n.getName() === hueso) ?? pose.createNode(hueso)
      animacion.addSampler(sampler).addChannel(pose.createAnimationChannel().setTargetNode(nodo).setTargetPath(ruta).setSampler(sampler))
    }
    const cuerpo = cuerpoDeJuguete()
    const sitio = enElSitio(clipDeThree(pose, nombre), cuerpo)
    expect(diferencias(sitio, enBlender(pose, cuerpo, nombre))).toEqual([])
    // Cuándo arranca lo que quedó: los giros de la cadera, que es lo único que este cuerpo usa de las tres.
    return pista(sitio, `${HIPS}.quaternion`).tiempos[0]
  }
  const OTRAS = [
    { caso: 'una escala, que no se le aplica a nadie', hueso: 'mixamorig:Hips', ruta: 'scale' as const },
    { caso: 'el giro de un dedo que este cuerpo no tiene', hueso: 'mixamorig:LeftHandIndex1', ruta: 'rotation' as const },
    { caso: 'un giro que sí queda', hueso: 'mixamorig:Spine', ruta: 'rotation' as const },
  ]

  it.each(OTRAS)('con recorte, $caso que arranca antes corre a los dos por igual', (otra) => {
    // La otra pista entra al recorte desde su primer cuadro; la cadera, diez después.
    expect(armar(otra)).toBeCloseTo(10 / CUADROS_POR_SEGUNDO, 5)
  })

  it.each(OTRAS)('sin recorte, $caso que arranca antes corre a los dos por igual', (otra) => {
    // La otra pista arranca en el cuadro 2 del archivo.
    expect(armar(otra, SIN_RECORTE)).toBeCloseTo((CORTE.desde + 10 - 2) / CUADROS_POR_SEGUNDO, 5)
  })
})

/* ── Las poses de verdad ────────────────────────────────────────────────── */

const AJUSTES = ajustesDePose as AjustesDePose
const EQUIPO = todasLasVersiones(team).filter((m) => m.modelPath && !m.modelPending)
const RUTAS = [...new Set(EQUIPO.flatMap((m) => m.clipPaths ?? []))]
/** Como `preparar-cuarto.mjs`: con ese nombre le llega la pose a Blender. */
const nombreEnBlender = (ruta: string) => ruta.replace(/^.*\//, '').replace(/\.glb$/, '').replace(/^pose-/, '')

/** Cada integrante con cada una de sus poses. */
const CASOS = EQUIPO.flatMap((m) =>
  (m.clipPaths ?? []).map((ruta) => ({ id: m.id, modelo: m.modelPath, ruta, pose: nombreEnBlender(ruta) })),
)
type Caso = (typeof CASOS)[number]

describe('las poses de public/models, en cada cuerpo', () => {
  const cuerpos = new Map<string, Document>()
  const poses = new Map<string, Document>()
  const clips = new Map<string, AnimationClip>()
  /** Cada pose como viene en el archivo, sin tocar. */
  const enteras = new Map<string, Pistas>()
  /** Los huesos de cada cuerpo, con el nombre de three. */
  const esqueletos = new Map<string, Set<string>>()
  let io: NodeIO

  beforeAll(async () => {
    // La receta de `preparar-cuarto.mjs`: las poses van con meshopt y los cuerpos con Draco.
    await MeshoptDecoder.ready
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'draco3d.decoder': await draco3d.createDecoderModule(),
    })
    for (const m of EQUIPO) {
      const doc = await io.read(`public${m.modelPath}`)
      cuerpos.set(m.modelPath, doc)
      esqueletos.set(m.modelPath, new Set(doc.getRoot().listNodes().map((n) => deThree(n.getName()))))
    }
    for (const ruta of RUTAS) {
      const doc = await io.read(`public${ruta}`)
      poses.set(ruta, doc)
      // El sitio le pone al clip el nombre que sale del archivo.
      const clip = clipDeThree(doc, clipNameFromPath(ruta) ?? '')
      clips.set(ruta, clip)
      enteras.set(ruta, pistasDeClip(clip))
    }
  }, 60_000)

  const cuerpoDe = (c: Caso) => cuerpos.get(c.modelo)!
  const sitio = (c: Caso, ajuste?: AjusteDePose) => enElSitio(clips.get(c.ruta)!, cuerpoDe(c), ajuste)
  const blender = (c: Caso, ajuste?: AjusteDePose, cruda = false) => enBlender(poses.get(c.ruta)!, cuerpoDe(c), c.pose, ajuste, cruda)
  const original = (c: Caso) => enteras.get(c.ruta)!
  const huesosDe = (c: Caso) => esqueletos.get(c.modelo)!

  it('hay cuerpos y poses que comparar', () => {
    expect(CASOS.length).toBeGreaterThan(0)
    // Una animación por archivo: con dos, el sitio y Blender arman dos clips con el mismo nombre.
    for (const [ruta, doc] of poses) expect(doc.getRoot().listAnimations().length, ruta).toBe(1)
    for (const [modelo, doc] of cuerpos) expect(doc.getRoot().listBuffers().length, modelo).toBeGreaterThan(0)
    // Hoy `tipeando` y `telefono` van recortadas: sin ninguna, los tests del recorte no prueban nada.
    expect(CASOS.some((c) => RECORTES[c.pose])).toBe(true)
  })

  it('el clip que arma este test es el que arma el GLTFLoader', async () => {
    for (const [ruta, doc] of poses) {
      // Una copia sin meshopt, que el loader pediría decodificar: los datos son los mismos.
      const copia = cloneDocument(doc)
      for (const extension of copia.getRoot().listExtensionsUsed()) extension.dispose()
      const bytes = await io.writeBinary(copia)
      const gltf = await new GLTFLoader().parseAsync(bytes.slice().buffer, '')
      expect(gltf.animations.length, ruta).toBe(1)
      expect(diferencias(pistasDeClip(gltf.animations[0]), enteras.get(ruta)!), ruta).toEqual([])
    }
  })

  /** Clave por clave. */
  const comparar = (c: Caso, ajuste?: AjusteDePose) => diferencias(sitio(c, ajuste), blender(c, ajuste))

  it.each(CASOS)('$id $pose: el sitio y Blender arman lo mismo, sin ajuste', (c) => {
    expect(comparar(c)).toEqual([])
  })

  it.each(CASOS)('$id $pose: el sitio y Blender arman lo mismo, con su ajuste', (c) => {
    expect(comparar(c, AJUSTES[c.modelo]?.[c.pose])).toEqual([])
  })

  it.each(CASOS)('$id $pose: y con un ajuste en todos los huesos y en la cadera', (c) => {
    // El de verdad puede no traer piernas o cadera: éste los ejercita igual.
    const giro = normal([0.05, -0.1, 0.15, 0.98])
    const lados = ['Left', 'Right']
    const cadena = ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']
    const ajuste: AjusteDePose = {
      giros: Object.fromEntries(lados.flatMap((lado) => cadena.map((h) => [lado + h, giro]))),
      cadera: [3.5, -1.25, 6.75],
    }
    expect(comparar(c, ajuste)).toEqual([])
  })

  it.each(CASOS)('$id $pose: sólo la cadera trae lugar, y nadie escala', (c) => {
    for (const pistas of [sitio(c), blender(c)]) {
      expect(deLugar(pistas)).toEqual([`${HIPS}.position`])
      expect(deEscala(pistas)).toEqual([])
      // Y están los giros de todos los huesos que el cuerpo tiene.
      const giros = [...original(c).keys()].filter((n) => n.endsWith('.quaternion') && huesosDe(c).has(n.split('.')[0]))
      expect(giros.length).toBeGreaterThan(20)
      expect([...pistas.keys()].filter((n) => n.endsWith('.quaternion')).sort()).toEqual(giros.sort())
    }
  })

  it.each(CASOS)('$id $pose: el ajuste gira sus huesos, y sólo ésos', (c) => {
    const ajuste = AJUSTES[c.modelo]?.[c.pose]
    const giros = ajuste?.giros ?? {}
    const sin = sitio(c)
    const con = sitio(c, ajuste)
    for (const [nombre, p] of sin) {
      if (!nombre.endsWith('.quaternion')) continue
      const giro = giros[nombre.split('.')[0].replace(/^mixamorig/, '')]
      const esperados = giro ? p.valores.flatMap((_, i) => (i % 4 === 0 ? girada(p.valores.slice(i, i + 4), giro) : [])) : p.valores
      cerca(pista(con, nombre).valores, esperados, nombre)
    }
    // Ningún giro de la tabla se quedó sin pista a la que aplicarse.
    for (const hueso of Object.keys(giros)) expect(con.has(`mixamorig${hueso}.quaternion`), hueso).toBe(true)
  })

  it.each(CASOS)('$id $pose: la cadera no se corre en horizontal, y su ajuste se le suma tal cual', (c) => {
    const entera = pista(original(c), `${HIPS}.position`)
    // La altura es la componente grande del primer cuadro: en estos .glb, la Z.
    const primero = clave(entera, 0, 3)
    const alto = primero.indexOf(primero.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)))
    const corrida = AJUSTES[c.modelo]?.[c.pose]?.cadera ?? [2, -3, 5]
    for (const armar of [sitio, blender]) {
      const sin = pista(armar(c), `${HIPS}.position`)
      let sube = 0
      for (let i = 0; i < sin.valores.length; i += 3) {
        for (const eje of [0, 1, 2]) {
          if (eje !== alto) expect(sin.valores[i + eje]).toBe(Math.fround(primero[eje]))
        }
        sube = Math.max(sube, Math.abs(sin.valores[i + alto] - sin.valores[alto]))
      }
      // La altura sí queda: el rebote no se aplasta.
      expect(sube).toBeGreaterThan(0)
      const con = pista(armar(c, { cadera: corrida }), `${HIPS}.position`)
      cerca(con.valores, sin.valores.map((v, i) => v + corrida[i % 3]))
    }
  })

  it.each(CASOS.filter((c) => RECORTES[c.pose]))('$id $pose: lo quieto sobrevive al recorte', (c) => {
    const corte = RECORTES[c.pose]
    const entera = original(c)
    const huesos = huesosDe(c)
    const adentro = (t: number) => t * CUADROS_POR_SEGUNDO >= corte.desde && t * CUADROS_POR_SEGUNDO < corte.hasta
    // Las pistas de este cuerpo sin ninguna clave adentro del recorte.
    const quietas = [...entera].filter(([nombre, p]) => huesos.has(nombre.split('.')[0]) && !p.tiempos.some(adentro))
    const giros = quietas.filter(([nombre]) => nombre.endsWith('.quaternion'))
    expect(giros.length).toBeGreaterThan(0)

    const delSitio = sitio(c)
    const deBlender = blender(c)
    const cruda = blender(c, undefined, true)
    for (const [nombre, p] of quietas) {
      const n = p.valores.length / p.tiempos.length
      // La última clave de antes del recorte.
      const antes = p.tiempos.filter((t) => t * CUADROS_POR_SEGUNDO < corte.desde).length - 1
      expect(antes, nombre).toBeGreaterThanOrEqual(0)
      const esperada = { tiempos: [0], valores: clave(p, antes, n), salto: p.salto }
      expect(pista(cruda, nombre), nombre).toEqual(esperada)
      if (!nombre.endsWith('.quaternion')) continue
      expect(pista(delSitio, nombre), nombre).toEqual(esperada)
      expect(pista(deBlender, nombre), nombre).toEqual(esperada)
    }
  })

  it.each(CASOS.filter((c) => RECORTES[c.pose]))('$id $pose: el recorte arranca en cero y dura lo que pide', (c) => {
    const corte = RECORTES[c.pose]
    const largo = (corte.hasta - corte.desde) / CUADROS_POR_SEGUNDO
    for (const pistas of [sitio(c), blender(c)]) {
      const todos = [...pistas.values()].flatMap((p) => p.tiempos)
      expect(Math.min(...todos)).toBe(0)
      const fin = Math.max(...todos)
      expect(fin).toBeLessThan(largo + 1 / CUADROS_POR_SEGUNDO)
      expect(fin).toBeGreaterThan(largo - 1 / CUADROS_POR_SEGUNDO)
    }
  })

  it.each(CASOS.filter((c) => RECORTES[c.pose]?.empalme))('$id $pose: el bucle cierra: la última clave es la primera', (c) => {
    // El mixer salta de la última a la primera: si no son la misma pose, se ve un tirón.
    for (const pistas of [sitio(c), blender(c)]) {
      let mueve = 0
      for (const [nombre, p] of pistas) {
        const n = p.valores.length / p.tiempos.length
        if (p.tiempos.length < 2) continue
        const primera = clave(p, 0, n)
        const ultima = clave(p, p.tiempos.length - 1, n)
        // Los giros del archivo vienen en enteros, y no miden justo uno: se comparan normalizados.
        const coseno = Math.abs(primera.reduce((s, v, i) => s + v * ultima[i], 0)) / Math.hypot(...primera) / Math.hypot(...ultima)
        if (n === 4) expect(coseno, nombre).toBeGreaterThan(1 - 1e-6)
        else cerca(ultima, primera, nombre)
        mueve = Math.max(mueve, apartan(clave(p, 1, n), primera))
      }
      // Y no porque el clip esté quieto.
      expect(mueve).toBeGreaterThan(1e-3)
    }
  })

  it.each(CASOS.filter((c) => !RECORTES[c.pose]))('$id $pose: sin recorte, sale con todas sus claves y la primera en cero', (c) => {
    const entera = original(c)
    // Las de Mixamo arrancan en 1/60 s: eso es lo que se le saca a cada clave.
    const antes = arranque(entera)
    expect(antes).toBeGreaterThan(0)
    for (const pistas of [sitio(c), blender(c)]) {
      expect(arranque(pistas)).toBe(0)
      for (const [nombre, p] of pistas) cerca(p.tiempos, pista(entera, nombre).tiempos.map((t) => t - antes), nombre)
    }
    expect(clipDePose(clips.get(c.ruta)!.clone()).duration).toBeCloseTo(clips.get(c.ruta)!.duration - antes, 5)
  })

  it.each(CASOS)('$id $pose: cruda, a Blender le llega todo lo del archivo, y sin ajuste', (c) => {
    const huesos = huesosDe(c)
    const delArchivo = [...original(c).keys()].filter((n) => huesos.has(n.split('.')[0]))
    // El suyo, y lo que no traiga, inventado: que haya giros y cadera que no aplicar.
    const suyo = AJUSTES[c.modelo]?.[c.pose]
    const ajuste = { giros: suyo?.giros ?? { LeftArm: normal([0.2, 0, 0, 0.9]) }, cadera: suyo?.cadera ?? [1, 2, 3] }
    const cruda = blender(c, ajuste, true)
    expect([...cruda.keys()].sort()).toEqual(delArchivo.sort())
    expect(deLugar(cruda).length).toBeGreaterThan(1)
    expect(deEscala(cruda).length).toBeGreaterThan(1)
    expect(diferencias(cruda, blender(c, undefined, true))).toEqual([])
    // Los giros, y la cadera, son los del armado sin ajuste.
    const sin = blender(c)
    for (const [nombre, p] of sin) expect(diferencias(new Map([[nombre, p]]), new Map([[nombre, pista(cruda, nombre)]])), nombre).toEqual([])
  })
})
