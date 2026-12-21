import { beforeAll, describe, expect, it } from 'vitest'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { cloneDocument } from '@gltf-transform/functions'
// @ts-expect-error draco3d no trae tipos
import draco3d from 'draco3d'
import { MeshoptDecoder } from 'meshoptimizer'
import {
  AnimationClip,
  AnimationMixer,
  AnimationUtils,
  InterpolateDiscrete,
  InterpolateLinear,
  Object3D,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three'
import type { KeyframeTrack } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import ajustesDePose from '../data/ajustes-de-pose.json'
import { todasLasVersiones } from '../data/team'
import { clipNameFromPath } from './clips'
import { avanzarPose, clipDePose, clipPropio, iniciarPose, sinHuesosDeMas } from './clipsDePose'
import { arrancaDe, bucleDe, esperaDelCafe, repetirDesdeBucle, volverAlBucle } from './bucleDeClip'
import { TOPE as PASO_MAXIMO } from './vida'
import { esDeCosa } from './cosasDeClip'
import { copiarPose, copiarPosePropia } from './poseParaBlender'
import { CUADROS_POR_SEGUNDO, RECORTES } from './poses'
import type { AjusteDePose, AjustesDePose, Recorte, Recortes } from './poses'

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

/**
 * Como lo arma el sitio: `armarClips` y `sinHuesosDeMas`, en CharacterModel.tsx.
 * Sin `recortes`, con los del sitio, como él.
 */
function enElSitio(clip: AnimationClip, cuerpo: Document, ajuste?: AjusteDePose, recortes?: Recortes): Pistas {
  // El sitio le pasa una copia: `clipDePose` escribe sobre el clip que recibe.
  const listo = clipDePose(clip.clone(), ajuste, recortes)
  // El mixer da la vuelta donde el clip dice que termina: tiene que ser su última clave.
  const fin = Math.max(0, ...listo.tracks.map((p) => p.times[p.times.length - 1]))
  if (Math.abs(listo.duration - fin) > 1e-6) throw new Error(`${clip.name}: el clip dice durar ${listo.duration} s y su última clave está en ${fin}`)
  const huesos = new Set(cuerpo.getRoot().listNodes().map((n) => deThree(n.getName())))
  listo.tracks = listo.tracks.filter((pista) => huesos.has(pista.name.split('.')[0]))
  return pistasDeClip(listo)
}

/** Como lo arma `preparar-cuarto.mjs`. La animación se saca del cuerpo después de leerla. */
function enBlender(
  pose: Document,
  cuerpo: Document,
  nombre: string,
  ajuste?: AjusteDePose,
  cruda = false,
  recortes?: Recortes,
): Pistas {
  return loQueCopia(cuerpo, nombre, () => copiarPose(pose, cuerpo, nombre, ajuste, cruda, recortes))
}

/** Lo mismo con un clip propio: `copiarPosePropia`. */
const propioEnBlender = (pose: Document, cuerpo: Document, nombre: string) =>
  loQueCopia(cuerpo, nombre, () => copiarPosePropia(pose, cuerpo, nombre))

/** Como lo arma el sitio con un clip propio: `armarClips` con `propio`, y `sinHuesosDeMas`. */
function propioEnElSitio(clip: AnimationClip, cuerpo: Document): Pistas {
  const raiz = new Object3D()
  for (const nodo of cuerpo.getRoot().listNodes()) {
    const hueso = new Object3D()
    hueso.name = deThree(nodo.getName())
    raiz.add(hueso)
  }
  const [listo] = sinHuesosDeMas([clipPropio(clip.clone())], raiz)
  const fin = Math.max(0, ...listo.tracks.map((p) => p.times[p.times.length - 1]))
  if (Math.abs(listo.duration - fin) > 1e-6) throw new Error(`${clip.name}: el clip dice durar ${listo.duration} s y su última clave está en ${fin}`)
  return pistasDeClip(listo)
}

/** Las pistas de los huesos, sin las de las cosas (`prop_*`), que a Blender no viajan. */
const sinCosas = (pistas: Pistas): Pistas => new Map([...pistas].filter(([nombre]) => !esDeCosa(nombre.split('.')[0])))
const deCosas = (pistas: Pistas) => [...pistas.keys()].filter((nombre) => esDeCosa(nombre.split('.')[0])).sort()

/** Las animaciones que `copiar` le suma al cuerpo; se sacan después de leerlas. */
function loQueCopia(cuerpo: Document, nombre: string, copiar: () => void): Pistas {
  const antes = new Set(cuerpo.getRoot().listAnimations())
  copiar()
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

// La tabla de juguete. El sitio hoy no recorta nada (`RECORTES` está vacío): la
// tijera y el empalme se prueban con ésta, que entra por el mismo parámetro.
// El recorte es el que tenía el café de Mixamo; el otro, el mismo con empalme.
const CON_RECORTE = 'recortada'
const CON_EMPALME = 'empalmada'
const SIN_RECORTE = 'entera'
const CORTE: Recorte = { desde: 120, hasta: 239 }
const EMPALME = 15
const TABLA: Recortes = { [CON_RECORTE]: CORTE, [CON_EMPALME]: { ...CORTE, empalme: EMPALME } }
const CUADROS = CORTE.hasta + 10

/** Los dos armados, con la tabla de juguete. */
const sitioDeJuguete = (clip: AnimationClip, cuerpo: Document, ajuste?: AjusteDePose) => enElSitio(clip, cuerpo, ajuste, TABLA)
const blenderDeJuguete = (pose: Document, cuerpo: Document, nombre: string, ajuste?: AjusteDePose, cruda = false) =>
  enBlender(pose, cuerpo, nombre, ajuste, cruda, TABLA)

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
    const sitio = sitioDeJuguete(clip, cuerpo, ajuste)
    expect(diferencias(sitio, blenderDeJuguete(pose, cuerpo, CON_RECORTE, ajuste))).toEqual([])
    return sitio
  }

  it('el sitio y Blender arman lo mismo, con ajuste y sin él', () => {
    armar()
    armar(AJUSTE)
    armar({ giros: AJUSTE.giros })
    armar({ cadera: AJUSTE.cadera })
  })

  it('sin pasarles tabla usan la del sitio: la de juguete no se cuela', () => {
    expect(RECORTES[CON_RECORTE]).toBeUndefined()
    const entero = enElSitio(clip, cuerpo)
    expect(pista(entero, `${ARM}.quaternion`).tiempos.length).toBe(CUADROS)
    expect(diferencias(entero, enBlender(pose, cuerpo, CON_RECORTE))).toEqual([])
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
    const cruda = blenderDeJuguete(pose, cuerpo, CON_RECORTE, AJUSTE, true)
    // Las de la pose de juguete, menos las del dedo que este cuerpo no tiene.
    const todas = [`${HIPS}.scale`, `${SPINE}.position`, `${SPINE}.scale`, `${ARM}.position`, ...armar().keys()]
    expect([...cruda.keys()].sort()).toEqual(todas.sort())
    // El ajuste no entró: es igual a la que se arma sin pasarle ninguno.
    expect(diferencias(cruda, blenderDeJuguete(pose, cuerpo, CON_RECORTE, undefined, true))).toEqual([])
    // Lo que no es lugar ni escala es lo mismo que ve el sitio sin ajuste.
    const sitio = armar()
    for (const [nombre, p] of sitio) expect(diferencias(new Map([[nombre, p]]), new Map([[nombre, pista(cruda, nombre)]]))).toEqual([])
    // Y lo quieto que el sitio descarta está, con su valor.
    expect(pista(cruda, `${SPINE}.position`)).toEqual({ tiempos: [0], valores: LUGAR_QUIETO, salto: false })
    expect(pista(cruda, `${SPINE}.scale`)).toEqual({ tiempos: [0], valores: [1, 1, 1], salto: true })
    expect(pista(cruda, `${ARM}.position`).tiempos.length).toBe(largo)
  })
})

describe('una pose de juguete, con recorte y empalme', () => {
  const pose = poseDeJuguete()
  const cuerpo = cuerpoDeJuguete()
  const clip = clipDeThree(pose, CON_EMPALME)
  const largo = CORTE.hasta - CORTE.desde

  /** Los dos armados, después de comprobar que son el mismo. */
  const armar = (ajuste?: AjusteDePose) => {
    const sitio = sitioDeJuguete(clip, cuerpo, ajuste)
    expect(diferencias(sitio, blenderDeJuguete(pose, cuerpo, CON_EMPALME, ajuste))).toEqual([])
    return sitio
  }
  /** La misma pose con el mismo recorte, sin fundir el final. */
  const sinEmpalme = (ajuste?: AjusteDePose) => sitioDeJuguete(clipDeThree(pose, CON_RECORTE), cuerpo, ajuste)

  it('el sitio y Blender arman lo mismo, con ajuste y sin él', () => {
    armar()
    armar(AJUSTE)
    armar({ giros: AJUSTE.giros })
    armar({ cadera: AJUSTE.cadera })
  })

  it('el bucle cierra: la última clave es la primera, y no porque esté quieto', () => {
    // El mixer salta de la última a la primera: si no son la misma pose, se ve un tirón.
    for (const pistas of [armar(), armar(AJUSTE)]) {
      let mueve = 0
      let largas = 0
      for (const [nombre, p] of pistas) {
        if (p.tiempos.length < 2) continue
        largas++
        const n = p.valores.length / p.tiempos.length
        const primera = clave(p, 0, n)
        const ultima = clave(p, p.tiempos.length - 1, n)
        const coseno = Math.abs(primera.reduce((s, v, i) => s + v * ultima[i], 0)) / Math.hypot(...primera) / Math.hypot(...ultima)
        if (n === 4) expect(coseno, nombre).toBeGreaterThan(1 - 1e-6)
        else cerca(ultima, primera, nombre)
        mueve = Math.max(mueve, apartan(clave(p, Math.floor(p.tiempos.length / 2), n), primera))
      }
      // La cadera (lugar y giro) y el brazo.
      expect(largas).toBe(3)
      expect(mueve).toBeGreaterThan(1e-2)
    }
  })

  it('sin el empalme no cerraba', () => {
    const brazo = pista(sinEmpalme(), `${ARM}.quaternion`)
    expect(apartan(clave(brazo, largo - 1, 4), clave(brazo, 0, 4))).toBeGreaterThan(1e-2)
    const cadera = pista(sinEmpalme(), `${HIPS}.position`)
    expect(apartan(clave(cadera, largo - 1, 3), clave(cadera, 0, 3))).toBeGreaterThan(0.5)
  })

  it('funde sólo los últimos cuadros: lo de antes, los tiempos y lo quieto quedan como sin empalme', () => {
    for (const ajuste of [undefined, AJUSTE]) {
      const con = armar(ajuste)
      const sin = sinEmpalme(ajuste)
      expect([...con.keys()].sort()).toEqual([...sin.keys()].sort())
      for (const [nombre, p] of con) {
        const q = pista(sin, nombre)
        expect(p.tiempos, nombre).toEqual(q.tiempos)
        expect(p.salto, nombre).toBe(q.salto)
        const n = p.valores.length / p.tiempos.length
        // Con una sola clave no hay nada que fundir.
        const intactas = p.tiempos.length < 2 ? 1 : p.tiempos.length - EMPALME
        expect(intactas, nombre).toBeGreaterThan(0)
        cerca(p.valores.slice(0, intactas * n), q.valores.slice(0, intactas * n), nombre)
      }
      // Y adentro del empalme sí cambia, desde su primer cuadro.
      const brazo = pista(con, `${ARM}.quaternion`)
      const antes = pista(sin, `${ARM}.quaternion`)
      for (const k of [largo - EMPALME, largo - 1]) expect(apartan(clave(brazo, k, 4), clave(antes, k, 4)), `clave ${k}`).toBeGreaterThan(1e-5)
    }
  })

  it('dura lo mismo que sin empalme', () => {
    const duracion = (nombre: string) => clipDePose(clipDeThree(pose, nombre), undefined, TABLA).duration
    expect(duracion(CON_EMPALME)).toBe(duracion(CON_RECORTE))
    expect(duracion(CON_EMPALME)).toBeCloseTo((largo - 1) / CUADROS_POR_SEGUNDO, 5)
  })
})

describe('una pose de juguete, sin recorte', () => {
  const pose = poseDeJuguete()
  const cuerpo = cuerpoDeJuguete()
  const clip = clipDeThree(pose, SIN_RECORTE)

  it('sale con todas sus claves, y la primera en cero', () => {
    expect(TABLA[SIN_RECORTE]).toBeUndefined()
    // En el archivo la primera clave no está en cero, como en los de Mixamo.
    expect(arranque(pistasDeClip(clip))).toBeGreaterThan(0)
    const sitio = sitioDeJuguete(clip, cuerpo)
    const blender = blenderDeJuguete(pose, cuerpo, SIN_RECORTE)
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
    expect(clipDePose(clip.clone(), undefined, TABLA).duration).toBeCloseTo((CUADROS - 1) / CUADROS_POR_SEGUNDO, 5)
    expect(clip.duration).toBeCloseTo((CUADROS - 0.5) / CUADROS_POR_SEGUNDO, 5)
  })

  it('el sitio y Blender arman lo mismo, con ajuste y sin él', () => {
    expect(diferencias(sitioDeJuguete(clip, cuerpo), blenderDeJuguete(pose, cuerpo, SIN_RECORTE))).toEqual([])
    expect(diferencias(sitioDeJuguete(clip, cuerpo, AJUSTE), blenderDeJuguete(pose, cuerpo, SIN_RECORTE, AJUSTE))).toEqual([])
  })

  it('la cadera tampoco se corre, y el ajuste se le suma', () => {
    const [x, y] = JUGUETE.cadera(0)
    const cadera = pista(sitioDeJuguete(clip, cuerpo), `${HIPS}.position`)
    for (const i of [0, 1, CUADROS - 1]) cerca(clave(cadera, i, 3), [x, y, JUGUETE.cadera(i)[2]], `clave ${i}`)
    const corrida = AJUSTE.cadera ?? []
    const con = pista(sitioDeJuguete(clip, cuerpo, AJUSTE), `${HIPS}.position`)
    cerca(con.valores, cadera.valores.map((v, i) => v + corrida[i % 3]))
  })
})

it('clipDePose escribe sobre el clip que recibe: por eso el sitio le pasa una copia', () => {
  const clip = clipDeThree(poseDeJuguete(), SIN_RECORTE)
  const antes = pistasDeClip(clip)
  sitioDeJuguete(clip, cuerpoDeJuguete(), AJUSTE)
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
    const sitio = sitioDeJuguete(clipDeThree(pose, nombre), cuerpo)
    expect(diferencias(sitio, blenderDeJuguete(pose, cuerpo, nombre))).toEqual([])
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
const EQUIPO = todasLasVersiones().filter((m) => m.modelPath && !m.modelPending)
const RUTAS = [...new Set(EQUIPO.flatMap((m) => m.clipPaths ?? []))]
/** Como `preparar-cuarto.mjs`: con ese nombre le llega la pose a Blender. */
const nombreEnBlender = (ruta: string) => ruta.replace(/^.*\//, '').replace(/\.glb$/, '').replace(/^pose-/, '')

/** Cada integrante con cada una de sus poses. */
const CASOS = EQUIPO.flatMap((m) =>
  (m.clipPaths ?? []).map((ruta) => ({ id: m.id, modelo: m.modelPath, ruta, pose: nombreEnBlender(ruta) })),
)
type Caso = (typeof CASOS)[number]

// Recortes de prueba sobre dos archivos de verdad, uno con empalme y uno sin él.
// `RECORTES` está vacío, y sin esto la tijera sólo vería la pose de juguete: en
// `tipeando` la cadera viene con una clave en cada punta, que es la trampa.
const DE_PRUEBA: Recortes = {
  tipeando: { desde: 30, hasta: 120, empalme: 15 },
  cafe: { desde: 20, hasta: 140 },
}

/** Cada caso con cada recorte que le toca: los del sitio, si vuelve a haber, y los de prueba. */
const RECORTADOS = [
  { tabla: RECORTES, de: 'el recorte del sitio' },
  { tabla: DE_PRUEBA, de: 'un recorte de prueba' },
].flatMap(({ tabla, de }) => CASOS.filter((c) => tabla[c.pose]).map((c) => ({ ...c, tabla, de, corte: tabla[c.pose] })))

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
  const sitio = (c: Caso, ajuste?: AjusteDePose, recortes?: Recortes) => enElSitio(clips.get(c.ruta)!, cuerpoDe(c), ajuste, recortes)
  const blender = (c: Caso, ajuste?: AjusteDePose, cruda = false, recortes?: Recortes) =>
    enBlender(poses.get(c.ruta)!, cuerpoDe(c), c.pose, ajuste, cruda, recortes)
  const original = (c: Caso) => enteras.get(c.ruta)!
  const huesosDe = (c: Caso) => esqueletos.get(c.modelo)!

  it('hay cuerpos y poses que comparar', () => {
    expect(CASOS.length).toBeGreaterThan(0)
    // Una animación por archivo: con dos, el sitio y Blender arman dos clips con el mismo nombre.
    for (const [ruta, doc] of poses) expect(doc.getRoot().listAnimations().length, ruta).toBe(1)
    for (const [modelo, doc] of cuerpos) expect(doc.getRoot().listBuffers().length, modelo).toBeGreaterThan(0)
    // Un recorte del sitio para una pose que nadie usa no recorta nada.
    for (const pose of Object.keys(RECORTES)) expect(CASOS.map((c) => c.pose), pose).toContain(pose)
    // Y los de prueba tienen que caer en poses que están: sin ninguna, los tests del recorte no prueban nada.
    for (const [pose, corte] of Object.entries(DE_PRUEBA)) {
      expect(RECORTADOS.some((c) => c.pose === pose && c.corte === corte), pose).toBe(true)
    }
    expect(RECORTADOS.some((c) => c.corte.empalme)).toBe(true)
    expect(RECORTADOS.some((c) => !c.corte.empalme)).toBe(true)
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

  /** Uno en todos los huesos y en la cadera: el de verdad puede no traer piernas o cadera. */
  const AJUSTE_ENTERO: AjusteDePose = {
    giros: Object.fromEntries(
      ['Left', 'Right'].flatMap((lado) =>
        ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'].map((h) => [lado + h, normal([0.05, -0.1, 0.15, 0.98])]),
      ),
    ),
    cadera: [3.5, -1.25, 6.75],
  }

  it.each(CASOS)('$id $pose: y con un ajuste en todos los huesos y en la cadera', (c) => {
    expect(comparar(c, AJUSTE_ENTERO)).toEqual([])
  })

  it.each(RECORTADOS)('$id $pose: con $de, el sitio y Blender arman lo mismo, con ajuste y sin él', (c) => {
    for (const ajuste of [undefined, AJUSTES[c.modelo]?.[c.pose], AJUSTE_ENTERO]) {
      const delSitio = sitio(c, ajuste, c.tabla)
      expect(diferencias(delSitio, blender(c, ajuste, false, c.tabla))).toEqual([])
      // Y recortó: le quedan menos claves que al archivo.
      const giros = `${HIPS}.quaternion`
      expect(pista(delSitio, giros).tiempos.length).toBeLessThan(pista(original(c), giros).tiempos.length)
    }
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
    // La altura es la componente grande del primer cuadro: la Y en las poses de
    // `poses-mpfb.py`, la Z en las de Mixamo que pasaron por Blender.
    const primero = clave(entera, 0, 3)
    const alto = primero.indexOf(primero.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)))
    // Y es la que se mueve, si alguna: una horizontal que se moviera más sería un clip que camina.
    const recorre = [0, 1, 2].map((eje) => Math.max(...entera.valores.filter((_, i) => i % 3 === eje).map((v) => Math.abs(v - primero[eje]))))
    expect(recorre[alto]).toBe(Math.max(...recorre))
    const corrida = AJUSTES[c.modelo]?.[c.pose]?.cadera ?? [2, -3, 5]
    for (const armar of [sitio, blender]) {
      const sin = pista(armar(c), `${HIPS}.position`)
      // Sin recorte están todas las claves: se comparan una por una con las del archivo.
      expect(RECORTES[c.pose]).toBeUndefined()
      expect(sin.valores.length).toBe(entera.valores.length)
      for (let i = 0; i < sin.valores.length; i += 3) {
        for (const eje of [0, 1, 2]) {
          // La altura queda como viene, con su rebote si lo trae (sentados, la cadera no se mueve).
          expect(sin.valores[i + eje]).toBe(Math.fround(eje === alto ? entera.valores[i + eje] : primero[eje]))
        }
      }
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
    // Las de Mixamo arrancan en 1/60 s y las de poses-mpfb.py en cero: lo que
    // haya, se le saca a cada clave. El corrimiento lo prueba la de juguete.
    const antes = arranque(entera)
    expect(antes).toBeGreaterThanOrEqual(0)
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

/* ── Los clips propios ──────────────────────────────────────────────────── */

/** La pose de juguete con dos cosas al lado del esqueleto, como las deja `pistas-de-props.mjs`. */
function propioDeJuguete(): Document {
  const doc = poseDeJuguete()
  const buffer = doc.getRoot().listBuffers()[0]
  const [animacion] = doc.getRoot().listAnimations()
  const escena = doc.createScene()
  const cuadros = Array.from({ length: CUADROS }, (_, i) => i)
  // Las cosas arrancan en cero; los huesos de juguete, medio cuadro después.
  const tiempos = doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(cuadros, (i) => i / CUADROS_POR_SEGUNDO)).setBuffer(buffer)
  const canal = (nombre: string, ruta: 'translation' | 'rotation' | 'scale', valor: (i: number) => number[]) => {
    const nodo = doc.getRoot().listNodes().find((n) => n.getName() === nombre) ?? doc.createNode(nombre)
    if (!escena.listChildren().includes(nodo)) escena.addChild(nodo)
    const salida = doc.createAccessor().setType(ruta === 'rotation' ? 'VEC4' : 'VEC3').setArray(new Float32Array(cuadros.flatMap(valor))).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(tiempos).setOutput(salida).setInterpolation('LINEAR')
    animacion.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(nodo).setTargetPath(ruta).setSampler(sampler))
  }
  canal('prop_mate', 'translation', COSA.lugar)
  canal('prop_mate', 'rotation', JUGUETE.brazo)
  canal('prop_chorro', 'translation', COSA.lugar)
  canal('prop_chorro', 'rotation', JUGUETE.giroDeCadera)
  canal('prop_chorro', 'scale', COSA.escala)
  return doc
}

const COSA = {
  lugar: (i: number) => [0.1 + 0.001 * i, 0.9, 0.3 - 0.002 * i],
  // El chorro se esconde achicándose.
  escala: (i: number) => (i % 20 < 10 ? [1, 1, 0.2 + 0.01 * i] : [0.001, 0.001, 0.001]),
}

describe('un clip propio de juguete', () => {
  const pose = propioDeJuguete()
  const cuerpo = cuerpoDeJuguete()
  // Con el nombre de un recorte de juguete: a un clip propio no le toca ninguno.
  const sitio = propioEnElSitio(clipDeThree(pose, CON_RECORTE), cuerpo)
  const blender = propioEnBlender(pose, cuerpo, CON_RECORTE)

  it('el sitio y Blender arman lo mismo en los huesos', () => {
    expect(diferencias(sinCosas(sitio), blender)).toEqual([])
    expect(deCosas(blender)).toEqual([])
  })

  it('las pistas de las cosas sobreviven enteras: lugar, giro y escala', () => {
    expect(deCosas(sitio)).toEqual(['prop_chorro.position', 'prop_chorro.quaternion', 'prop_chorro.scale', 'prop_mate.position', 'prop_mate.quaternion'])
    const cuadros = Array.from({ length: CUADROS }, (_, i) => i)
    cerca(pista(sitio, 'prop_mate.position').valores, cuadros.flatMap(COSA.lugar))
    cerca(pista(sitio, 'prop_chorro.scale').valores, cuadros.flatMap(COSA.escala))
    cerca(pista(sitio, 'prop_chorro.quaternion').valores, cuadros.flatMap(JUGUETE.giroDeCadera))
  })

  it('de los huesos quedan los giros y el lugar de la cadera, como en una pose compartida', () => {
    expect(deLugar(sinCosas(sitio))).toEqual([`${HIPS}.position`])
    expect(deEscala(sinCosas(sitio))).toEqual([])
    expect([...sinCosas(sitio).keys()].some((n) => n.startsWith('mixamorigLeftHandIndex1'))).toBe(false)
  })

  it('va entero y sin tocar: ni recorte, ni cadera quieta, ni ajuste', () => {
    const cuadros = Array.from({ length: CUADROS }, (_, i) => i)
    // La cadera camina, como en el archivo: acá no se congela.
    cerca(pista(sitio, `${HIPS}.position`).valores, cuadros.flatMap(JUGUETE.cadera))
    cerca(pista(sitio, `${ARM}.quaternion`).valores, cuadros.flatMap(JUGUETE.brazo))
    expect(pista(sitio, `${HIPS}.position`).tiempos.length).toBe(CUADROS)
  })

  it('los huesos y las cosas siguen con el mismo reloj que en el archivo', () => {
    // Las cosas arrancan en cero y los huesos medio cuadro después: nadie se corre.
    expect(pista(sitio, 'prop_mate.position').tiempos[0]).toBe(0)
    expect(pista(sitio, `${HIPS}.position`).tiempos[0]).toBeCloseTo(0.5 / CUADROS_POR_SEGUNDO, 6)
  })
})

/** Cada clip propio que declara `team.ts`, con su cuerpo. */
const PROPIOS = EQUIPO.flatMap((m) =>
  Object.entries(m.clips ?? {}).map(([accion, ruta]) => ({ id: m.id, modelo: m.modelPath, accion, ruta, pose: nombreEnBlender(ruta) })),
)

describe('reproducción de las poses', () => {
  const preparar = () => {
    const raiz = new Object3D()
    const mixer = new AnimationMixer(raiz)
    const accion = (x: number) => mixer.clipAction(new AnimationClip('pose', 5, [
      new VectorKeyframeTrack('.position', [0, 5], [x, 0, 0, x, 5, 0]),
    ]))
    return { raiz, primera: accion(2), segunda: accion(4) }
  }

  it('montar dos veces la misma pose la deja aplicada antes del primer cuadro', () => {
    const { raiz, primera } = preparar()
    iniciarPose(primera, null, 1)
    expect(raiz.position.toArray()).toEqual([2, 1, 0])
    iniciarPose(primera, primera, 3)
    expect(primera.getEffectiveWeight()).toBe(1)
    expect(raiz.position.toArray()).toEqual([2, 3, 0])
  })

  it('al cambiar de acción conserva el fundido de un cuarto de segundo', () => {
    const { raiz, primera, segunda } = preparar()
    iniciarPose(primera, null, 0)
    iniciarPose(segunda, primera, 0)
    expect(raiz.position.x).toBe(2)
    for (let i = 0; i < 5; i++) avanzarPose(segunda, 0.025)
    expect(raiz.position.x).toBeCloseTo(3)
    for (let i = 0; i < 5; i++) avanzarPose(segunda, 0.025)
    expect(raiz.position.x).toBeCloseTo(4)
  })
})

describe.skipIf(PROPIOS.length === 0)('los clips propios de public/models', () => {
  let io: NodeIO

  beforeAll(async () => {
    await MeshoptDecoder.ready
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'draco3d.decoder': await draco3d.createDecoderModule(),
    })
  }, 60_000)

  it('Fabricio respira en espera, camina de vuelta y cierra el circuito sin soltar la taza', async () => {
    const pose = await io.read('public/models/poses/fabricio/pose-cafe.glb')
    for (const extension of pose.getRoot().listExtensionsUsed()) extension.dispose()
    const bytes = await io.writeBinary(pose)
    const { scene, animations } = await new GLTFLoader().parseAsync(bytes.slice().buffer, '')
    const clip = clipPropio(animations[0].clone())
    const mixer = new AnimationMixer(scene)
    const cafe = mixer.clipAction(clip)
    const espera = mixer.clipAction(esperaDelCafe(clip))
    repetirDesdeBucle(cafe)
    const cuadro = () => {
      scene.updateMatrixWorld(true)
      return scene.getObjectsByProperty('isObject3D', true)
        .filter((n) => /Hand|Foot|prop_|Hips/.test(n.name))
        .map((n) => n.matrixWorld.toArray())
    }
    const igual = (a: number[][], b: number[][]) =>
      expect(Math.max(...a.map((m, i) => apartan(m, b[i])))).toBeLessThan(0.0001)

    iniciarPose(cafe, null, 0)
    const inicial = cuadro()
    cafe.stop()
    iniciarPose(espera, null, 0)
    igual(cuadro(), inicial)
    const cabeza = scene.getObjectByName('mixamorigHead')!
    const mirada = cabeza.quaternion.clone()
    const torso = scene.getObjectByName('mixamorigSpine')!
    const base = torso.quaternion.clone()
    mixer.update(1.5)
    expect(torso.quaternion.angleTo(base)).toBeGreaterThan(0.001)
    expect(cabeza.quaternion.angleTo(mirada)).toBeGreaterThan(0.01)
    igual(cuadro(), inicial)
    for (let i = 0; i < 48; i++) {
      mixer.update(0.25)
      igual(cuadro(), inicial)
    }

    iniciarPose(cafe, espera, 0)
    igual(cuadro(), inicial)
    expect(clip.duration).toBeCloseTo(50.4)
    const cadera = scene.getObjectByName('mixamorigHips')!
    const maquina = cadera.position.clone()
    mixer.update(30)
    const banqueta = cadera.position.clone()
    mixer.update(13)
    const pasillo = cadera.position.clone()
    expect(banqueta.distanceTo(maquina)).toBeGreaterThan(180)
    expect(pasillo.distanceTo(maquina)).toBeGreaterThan(100)
    expect(pasillo.distanceTo(banqueta)).toBeGreaterThan(100)
    mixer.update(clip.duration - 43)
    volverAlBucle(cafe)
    expect(cafe.time).toBeCloseTo(0)
    igual(cuadro(), inicial)
    mixer.update(1)
    expect(cafe.time).toBeCloseTo(1)
  })

  it.each(PROPIOS)('$id $pose: respeta el arranque, la pausa y la vuelta con sus objetos', async (c) => {
    const pose = await io.read(`public${c.ruta}`)
    for (const extension of pose.getRoot().listExtensionsUsed()) extension.dispose()
    const bytes = await io.writeBinary(pose)
    const { scene, animations } = await new GLTFLoader().parseAsync(bytes.slice().buffer, '')
    const clip = clipPropio(animations[0].clone())
    const accion = new AnimationMixer(scene).clipAction(clip)
    repetirDesdeBucle(accion)
    const inicio = c.id === 'joaquin' && c.accion === 'viendo' ? 6.4 : 0
    const vuelta = 0
    expect(arrancaDe(accion)).toBe(inicio)
    expect(bucleDe(accion) ?? 0).toBe(vuelta)
    iniciarPose(accion, null, inicio)
    avanzarPose(accion, 10)
    expect(accion.time).toBeCloseTo(inicio + PASO_MAXIMO)
    avanzarPose(accion, 1 / 60)
    expect(accion.time).toBeCloseTo(inicio + PASO_MAXIMO + 1 / 60)

    // Comparar el último cuadro con el punto de vuelta, incluyendo los prop_*.
    const cuadro = (t: number) => {
      accion.time = t
      accion.getMixer().update(0)
      scene.updateMatrixWorld(true)
      return scene.getObjectsByProperty('isObject3D', true).map((n) => n.matrixWorld.toArray())
    }
    const desde = cuadro(vuelta)
    const fin = cuadro(clip.duration)
    expect(Math.max(...fin.map((m, i) => apartan(m, desde[i])))).toBeLessThan(0.001)
    avanzarPose(accion, 1 / 60)
    volverAlBucle(accion)
    expect(accion.time).toBeCloseTo(vuelta, 1)
  })

  it.each(PROPIOS)('$id $pose: el sitio y Blender arman lo mismo, y las cosas quedan en el sitio', async (c) => {
    const pose = await io.read(`public${c.ruta}`)
    const cuerpo = await io.read(`public${c.modelo}`)
    expect(pose.getRoot().listAnimations().length).toBe(1)
    const sitio = propioEnElSitio(clipDeThree(pose, clipNameFromPath(c.ruta) ?? ''), cuerpo)
    expect(diferencias(sinCosas(sitio), propioEnBlender(pose, cuerpo, c.pose))).toEqual([])
    // Cada cosa del archivo llega con su lugar y su giro.
    const cosas = pose.getRoot().listNodes().map((n) => deThree(n.getName())).filter(esDeCosa)
    for (const cosa of cosas) for (const p of ['position', 'quaternion']) expect(deCosas(sitio), cosa).toContain(`${cosa}.${p}`)
  })

  it.each(PROPIOS)('$id $pose: los huesos y las cosas arrancan y terminan juntos', async (c) => {
    // Un cuadro de diferencia entre la mano y el mate se ve: los escriben dos programas.
    const pose = await io.read(`public${c.ruta}`)
    const cuerpo = await io.read(`public${c.modelo}`)
    const sitio = propioEnElSitio(clipDeThree(pose, clipNameFromPath(c.ruta) ?? ''), cuerpo)
    const puntas = (pistas: Pistas) => {
      const densas = [...pistas.values()].filter((p) => p.tiempos.length > 2)
      return [Math.min(...densas.map((p) => p.tiempos[0])), Math.max(...densas.map((p) => p.tiempos[p.tiempos.length - 1]))]
    }
    const [huesos, cosas] = [puntas(sinCosas(sitio)), puntas(new Map([...sitio].filter(([n]) => esDeCosa(n.split('.')[0]))))]
    expect(huesos[0]).toBeCloseTo(0, 4)
    // Tipeando no lleva nada en la mano: no hay cosas con que comparar.
    if (c.accion === 'trabajar') return
    expect(huesos[0]).toBeCloseTo(cosas[0], 4)
    expect(huesos[1]).toBeCloseTo(cosas[1], 4)
  })
})
