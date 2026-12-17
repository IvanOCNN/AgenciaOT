import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import type { Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
// @ts-expect-error draco3d no trae tipos
import draco3d from 'draco3d'
import { MeshoptDecoder } from 'meshoptimizer'
import prepararCuarto from '../../scripts/preparar-cuarto.mjs?raw'
import { clipNameFromPath } from '../scene/clips'
import { huesoDeMixamo, pistaDePose } from '../scene/poses'
import ajustes from './ajustes-de-pose.json'
import { team, todasLasVersiones } from './team'

/**
 * La forma de `ajustes-de-pose.json`, que escribe `scripts/ajustar-poses.py`.
 *
 * Un ajuste mal escrito no tira error: el brazo queda torcido, o el giro no
 * encuentra su hueso, no se aplica y nadie se entera. Vale para la tabla vacía
 * y para la que venga.
 */

/** De un integrante, lo que acá importa: su cuerpo, sus poses y los huesos que tiene. */
interface Cuerpo {
  modelPath: string
  clipPaths?: string[]
  /** Los nodos de su .glb, con el nombre del archivo: `mixamorig:LeftArm`. */
  huesos: ReadonlySet<string>
}

/** De cada pose, por su nombre: los nodos que gira y el que mueve de lugar, que es la cadera. */
type Poses = Record<string, { giran: ReadonlySet<string>; cadera: string | null }>

const LADOS = ['Left', 'Right']
const MIEMBROS = ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']
/** Lo que `POSTURA`, en `ajustar-poses.py`, puede girar además de brazos y piernas. */
const POSTURA = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder']
const HUESOS = [...LADOS.flatMap((lado) => MIEMBROS.map((h) => lado + h)), ...POSTURA]
/** Más que esto no es un ajuste: es un error del cálculo. */
const GIRO_MAXIMO = 90
/** En las unidades de la pista de la cadera, que son casi centímetros. */
const CADERA_MAXIMA = 25

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const sonNumeros = (v: unknown, cuantos: number): v is number[] =>
  Array.isArray(v) && v.length === cuantos && v.every((n) => typeof n === 'number' && Number.isFinite(n))

const conMasDecimales = (v: number[], decimales: number) => v.some((n) => Number(n.toFixed(decimales)) !== n)

/** Lo que un giro (x, y, z, w) tiene mal. */
function problemasDelGiro(giro: unknown): string[] {
  if (!sonNumeros(giro, 4)) return ['no son 4 números finitos']
  const [x, y, z, w] = giro
  const mal: string[] = []
  const norma = Math.hypot(x, y, z, w)
  if (Math.abs(norma - 1) > 1e-4) mal.push(`no está normalizado (norma ${norma.toFixed(5)})`)
  if (w < 0) mal.push('w es negativo')
  // `ajustar-poses.py` redondea a 5: más que eso es otra mano.
  if (conMasDecimales(giro, 5)) mal.push('tiene más de 5 decimales')
  // Con |w|: q y -q son el mismo giro, y de eso ya avisa la regla de arriba.
  const grados = (2 * Math.atan2(Math.hypot(x, y, z), Math.abs(w)) * 180) / Math.PI
  if (grados >= GIRO_MAXIMO) mal.push(`gira ${grados.toFixed(1)}°, y el tope es ${GIRO_MAXIMO}`)
  return mal
}

/** Lo que un corrimiento de cadera (x, y, z) tiene mal. */
function problemasDeLaCadera(cadera: unknown): string[] {
  if (!sonNumeros(cadera, 3)) return ['no son 3 números finitos']
  const mal: string[] = []
  if (conMasDecimales(cadera, 3)) mal.push('tiene más de 3 decimales')
  const lejos = Math.max(...cadera.map(Math.abs))
  if (lejos > CADERA_MAXIMA) mal.push(`se corre ${lejos}, y el tope es ${CADERA_MAXIMA}`)
  return mal
}

/** Lo que una tabla de ajustes tiene mal, en palabras. Vacío si está bien. */
function problemas(tabla: unknown, equipo: Cuerpo[], poses: Poses): string[] {
  if (!esObjeto(tabla)) return ['la tabla no es un objeto']
  const mal: string[] = []
  for (const [modelo, susPoses] of Object.entries(tabla)) {
    // Un cuerpo rehecho cambia de ruta: el ajuste del anterior no le sirve.
    const cuerpo = equipo.find((m) => m.modelPath === modelo)
    if (!cuerpo) mal.push(`${modelo}: no es el modelo de nadie del equipo`)
    if (!esObjeto(susPoses) || Object.keys(susPoses).length === 0) {
      mal.push(`${modelo}: no trae ninguna pose`)
      continue
    }
    const suyas = (cuerpo?.clipPaths ?? []).map(clipNameFromPath)
    for (const [pose, ajuste] of Object.entries(susPoses)) {
      const donde = `${modelo} ${pose}`
      // El sitio busca el ajuste por el nombre del clip: con otro nombre no lo encuentra.
      const esSuya = suyas.includes(pose)
      if (cuerpo && !esSuya) mal.push(`${donde}: no es una pose de sus clipPaths`)
      if (!esObjeto(ajuste) || Object.keys(ajuste).length === 0) {
        mal.push(`${donde}: no trae giros ni cadera`)
        continue
      }
      for (const campo of Object.keys(ajuste)) {
        if (campo !== 'giros' && campo !== 'cadera') mal.push(`${donde} ${campo}: no es giros ni cadera, y nadie lo lee`)
      }
      // Contra los .glb, sólo si el cuerpo y la pose son de verdad: de lo otro ya se avisó.
      const laPose = cuerpo && esSuya ? poses[pose] : undefined
      if (cuerpo && esSuya && !laPose) mal.push(`${donde}: la pose no se leyó`)
      /** Blender busca el hueso por el nombre del nodo, tal cual: tiene que estar con ése. */
      const leFalta = (nodo: string) => (cuerpo?.huesos.has(nodo) ? [] : [`ese cuerpo no tiene el hueso ${nodo}`])

      if ('giros' in ajuste) {
        const giros = ajuste.giros
        if (!esObjeto(giros) || Object.keys(giros).length === 0) mal.push(`${donde} giros: no trae ningún hueso`)
        else {
          for (const [hueso, giro] of Object.entries(giros)) {
            const aca = `${donde} ${hueso}`
            if (!HUESOS.includes(hueso)) mal.push(`${aca}: no es un hueso de brazo, de pierna ni de la postura`)
            for (const problema of problemasDelGiro(giro)) mal.push(`${aca}: ${problema}`)
            if (!laPose) continue
            // Las dos cosas que dejan el giro sin aplicar, sin un error.
            const nodo = [...laPose.giran].find((n) => huesoDeMixamo(n) === hueso)
            if (!nodo) mal.push(`${aca}: la pose no gira ese hueso`)
            else for (const problema of leFalta(nodo)) mal.push(`${aca}: ${problema}`)
          }
        }
      }
      if ('cadera' in ajuste) {
        const aca = `${donde} cadera`
        for (const problema of problemasDeLaCadera(ajuste.cadera)) mal.push(`${aca}: ${problema}`)
        if (!laPose) continue
        if (!laPose.cadera) mal.push(`${aca}: la pose no mueve la cadera`)
        else for (const problema of leFalta(laPose.cadera)) mal.push(`${aca}: ${problema}`)
      }
    }
  }
  return mal
}

/* ── La tabla de verdad, contra los .glb ────────────────────────────────── */

describe('ajustes-de-pose.json', () => {
  const integrantes = todasLasVersiones().filter((m) => m.modelPath && !m.modelPending)
  const equipo: Cuerpo[] = []
  const poses: Poses = {}

  const nodos = (doc: Document) => new Set(doc.getRoot().listNodes().map((n) => n.getName()))

  beforeAll(async () => {
    // La receta de `preparar-cuarto.mjs`: las poses van con meshopt y los cuerpos con Draco.
    await MeshoptDecoder.ready
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'draco3d.decoder': await draco3d.createDecoderModule(),
    })
    for (const m of integrantes) {
      equipo.push({ modelPath: m.modelPath, clipPaths: m.clipPaths, huesos: nodos(await io.read(`public${m.modelPath}`)) })
    }
    for (const ruta of new Set(integrantes.flatMap((m) => m.clipPaths ?? []))) {
      const pose = clipNameFromPath(ruta)
      if (!pose) continue
      const doc = await io.read(`public${ruta}`)
      // Las pistas que deja `pistaDePose`: las únicas a las que les llega un ajuste.
      const giran = new Set<string>()
      let cadera: string | null = null
      for (const canal of doc.getRoot().listAnimations().flatMap((a) => a.listChannels())) {
        const nodo = canal.getTargetNode()?.getName()
        const propiedad = canal.getTargetPath()
        if (!nodo || !propiedad || !pistaDePose(nodo, propiedad)) continue
        if (propiedad === 'rotation') giran.add(nodo)
        if (propiedad === 'translation') cadera = nodo
      }
      poses[pose] = { giran, cadera }
    }
  }, 60_000)

  it('los cuerpos y las poses se leen', () => {
    expect(equipo.length).toBeGreaterThan(0)
    expect(Object.keys(poses).length).toBeGreaterThan(0)
    for (const cuerpo of equipo) expect(cuerpo.huesos.size, cuerpo.modelPath).toBeGreaterThan(20)
    for (const [pose, { giran, cadera }] of Object.entries(poses)) {
      expect(giran.size, pose).toBeGreaterThan(20)
      expect(cadera && huesoDeMixamo(cadera), pose).toBe('Hips')
    }
  })

  it('está bien formada, y cada ajuste tiene su hueso en el cuerpo y su pista en la pose', () => {
    expect(problemas(ajustes, equipo, poses)).toEqual([])
  })

  it('vacía también vale', () => {
    expect(problemas({}, equipo, poses)).toEqual([])
  })

  it('y contra estos cuerpos y estas poses, un ajuste sin dueño se nota', () => {
    // La pata de verdad de las reglas de abajo: si los .glb se leyeran mal, esto no avisaría.
    const { modelPath, clipPaths = [] } = equipo[0]
    const pose = clipNameFromPath(clipPaths[0]) ?? ''
    const giro = [0, 0, 0, 1]
    expect(problemas({ [modelPath]: { [pose]: { giros: { LeftArm: giro }, cadera: [0, 1, 0] } } }, equipo, poses)).toEqual([])
    const sinPista: Poses = { ...poses, [pose]: { giran: new Set(), cadera: null } }
    expect(problemas({ [modelPath]: { [pose]: { giros: { LeftArm: giro }, cadera: [0, 1, 0] } } }, equipo, sinPista)).toEqual([
      expect.stringContaining('LeftArm: la pose no gira ese hueso'),
      expect.stringContaining('cadera: la pose no mueve la cadera'),
    ])
    const sinHuesos = equipo.map((m) => ({ ...m, huesos: new Set<string>() }))
    expect(problemas({ [modelPath]: { [pose]: { giros: { LeftArm: giro }, cadera: [0, 1, 0] } } }, sinHuesos, poses)).toEqual([
      expect.stringContaining('LeftArm: ese cuerpo no tiene el hueso mixamorig:LeftArm'),
      expect.stringContaining('cadera: ese cuerpo no tiene el hueso mixamorig:Hips'),
    ])
  })
})

/* ── El validador, contra tablas de ejemplo: la de verdad puede estar vacía ── */

const ANA = '/models/ana-v2/ana-idle.glb'
const BETO = '/models/beto-v1/beto-idle.glb'
const CARO = '/models/caro-v1/caro-idle.glb'

const deMixamo = (huesos: string[]) => new Set(huesos.map((h) => `mixamorig:${h}`))
const ESQUELETO = ['Hips', 'Spine', 'LeftShoulder', ...HUESOS]

const EQUIPO: Cuerpo[] = [
  {
    modelPath: ANA,
    clipPaths: ['/models/poses/pose-tipeando.glb', '/models/poses/pose-viendo.glb', '/models/poses/pose-quieta.glb'],
    huesos: deMixamo(ESQUELETO),
  },
  // A Beto el rig no le dio pies.
  { modelPath: BETO, clipPaths: ['/models/poses/pose-viendo.glb'], huesos: deMixamo(ESQUELETO.filter((h) => !h.endsWith('Foot'))) },
  // Y los huesos de Caro se llaman sin el prefijo: three los encuentra igual, Blender no.
  { modelPath: CARO, clipPaths: ['/models/poses/pose-viendo.glb'], huesos: new Set(ESQUELETO) },
]

const POSES: Poses = {
  tipeando: { giran: deMixamo(ESQUELETO), cadera: 'mixamorig:Hips' },
  // `viendo` no trae pista de giro de la mano derecha.
  viendo: { giran: deMixamo(ESQUELETO.filter((h) => h !== 'RightHand')), cadera: 'mixamorig:Hips' },
  // Y `quieta` no mueve la cadera.
  quieta: { giran: deMixamo(ESQUELETO), cadera: null },
}

interface Ajuste {
  giros?: Record<string, unknown>
  cadera?: unknown
  [otro: string]: unknown
}
type Tabla = Record<string, Record<string, Ajuste>>

/** Los giros de una pose de la tabla, que en estos ejemplos siempre están. */
const girosDe = (t: Tabla, modelo: string, pose: string) => {
  const giros = t[modelo][pose].giros
  if (!giros) throw new Error(`${modelo} ${pose} no trae giros`)
  return giros
}

/** Una tabla bien formada: sólo giros, giros y cadera, sólo cadera, y un hueso quieto entre dos que giran. */
const buena = (): Tabla => ({
  [ANA]: {
    viendo: {
      giros: {
        LeftArm: [-0.01552, -0.00378, -0.02382, 0.99959],
        LeftForeArm: [0, 0, 0, 1],
        LeftHand: [0.01847, -0.00882, -0.01415, 0.99969],
      },
    },
    tipeando: {
      giros: {
        LeftArm: [-0.01363, -0.04383, 0.02146, 0.99872],
        LeftForeArm: [-0.08419, 0, -0.07846, 0.99336],
        LeftHand: [0.13004, 0.01191, -0.00522, 0.99142],
        RightArm: [-0.19179, -0.07495, -0.17961, 0.96195],
        RightForeArm: [0.08391, -0, 0.12855, 0.98815],
        RightHand: [-0.11912, 0.25067, -0.02859, 0.96029],
        LeftUpLeg: [-0.00584, -0.03934, 0.03676, 0.99853],
        LeftLeg: [0.25955, 0, -0.00101, 0.96573],
        // El más grande que se vio: 74 grados entran.
        LeftFoot: [0, 0, 0.6, 0.8],
      },
      cadera: [0, 14.676, -0],
    },
    quieta: { giros: { RightLeg: [6e-5, -0.00012, 7e-5, 1] } },
  },
  [BETO]: {
    viendo: { cadera: [0, -0, -7.219] },
  },
})

/** La tabla buena con una sola cosa rota, y el aviso que tiene que dar. */
const MALAS: { caso: string; romper: (t: Tabla) => void; aviso: RegExp }[] = [
  {
    caso: 'el modelo anterior de alguien',
    romper: (t) => {
      t['/models/ana-v1/ana-idle.glb'] = t[ANA]
      delete t[ANA]
    },
    aviso: /ana-v1.*no es el modelo de nadie/,
  },
  {
    caso: 'una pose que ese cuerpo no tiene',
    romper: (t) => {
      t[BETO].tipeando = t[ANA].tipeando
    },
    aviso: /beto-v1.* tipeando: no es una pose/,
  },
  {
    caso: 'el formato de antes, con los huesos sueltos en la pose',
    romper: (t) => {
      t[ANA].viendo = { LeftArm: [-0.01552, -0.00378, -0.02382, 0.99959] }
    },
    aviso: /viendo LeftArm: no es giros ni cadera/,
  },
  {
    caso: 'un hueso que no es de brazo, de pierna ni de la postura',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').Hips = [0.01847, -0.00882, -0.01415, 0.99969]
    },
    aviso: /viendo Hips: no es un hueso de brazo, de pierna ni de la postura/,
  },
  {
    caso: 'un giro para un hueso que la pose no gira',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').RightHand = [-0.11912, 0.25067, -0.02859, 0.96029]
    },
    aviso: /viendo RightHand: la pose no gira ese hueso/,
  },
  {
    caso: 'un giro para un hueso que ese cuerpo no tiene',
    romper: (t) => {
      t[BETO].viendo.giros = { LeftFoot: [-0.0011, 0.00033, -1e-5, 1] }
    },
    aviso: /beto-v1.* LeftFoot: ese cuerpo no tiene el hueso mixamorig:LeftFoot/,
  },
  {
    caso: 'un giro para un cuerpo cuyos huesos se llaman distinto que en la pose',
    romper: (t) => {
      t[CARO] = { viendo: { giros: { LeftArm: [-0.01552, -0.00378, -0.02382, 0.99959] } } }
    },
    aviso: /caro-v1.* LeftArm: ese cuerpo no tiene el hueso mixamorig:LeftArm/,
  },
  {
    caso: 'tres números en vez de cuatro',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').LeftArm = [-0.01552, -0.00378, 0.99959]
    },
    aviso: /LeftArm: no son 4 números finitos/,
  },
  {
    caso: 'un número que no es finito',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').LeftArm = [-0.01552, Number.NaN, -0.02382, 0.99959]
    },
    aviso: /LeftArm: no son 4 números finitos/,
  },
  {
    caso: 'un giro sin normalizar',
    romper: (t) => {
      // El de la tabla buena, redondeado a 3 decimales: la norma da 0,9994.
      girosDe(t, ANA, 'viendo').LeftArm = [-0.016, -0.004, -0.024, 0.999]
    },
    aviso: /LeftArm: no está normalizado/,
  },
  {
    caso: 'el mismo giro con w negativo',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').LeftArm = [0.01552, 0.00378, 0.02382, -0.99959]
    },
    aviso: /LeftArm: w es negativo/,
  },
  {
    caso: 'un número con seis decimales',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').LeftArm = [-0.015521, -0.00378, -0.02382, 0.99959]
    },
    aviso: /LeftArm: tiene más de 5 decimales/,
  },
  {
    caso: 'un giro de 106 grados',
    romper: (t) => {
      girosDe(t, ANA, 'viendo').LeftArm = [0, 0, 0.8, 0.6]
    },
    aviso: /LeftArm: gira 106\.3°/,
  },
  {
    caso: 'unos giros vacíos',
    romper: (t) => {
      t[ANA].viendo.giros = {}
    },
    aviso: /ana-v2.* viendo giros: no trae ningún hueso/,
  },
  {
    caso: 'una pose vacía',
    romper: (t) => {
      t[ANA].viendo = {}
    },
    aviso: /ana-v2.* viendo: no trae giros ni cadera/,
  },
  {
    caso: 'un modelo vacío',
    romper: (t) => {
      t[BETO] = {}
    },
    aviso: /beto-v1.*: no trae ninguna pose/,
  },
  {
    caso: 'una cadera de dos números',
    romper: (t) => {
      t[BETO].viendo.cadera = [0, -7.219]
    },
    aviso: /viendo cadera: no son 3 números finitos/,
  },
  {
    caso: 'una cadera con un número escrito como texto',
    romper: (t) => {
      t[BETO].viendo.cadera = [0, '4.176', 0]
    },
    aviso: /viendo cadera: no son 3 números finitos/,
  },
  {
    caso: 'una cadera con cuatro decimales',
    romper: (t) => {
      t[BETO].viendo.cadera = [0, 4.1765, 0]
    },
    aviso: /viendo cadera: tiene más de 3 decimales/,
  },
  {
    caso: 'una cadera corrida medio metro',
    romper: (t) => {
      t[BETO].viendo.cadera = [0, 0, -52.5]
    },
    aviso: /viendo cadera: se corre 52\.5/,
  },
  {
    caso: 'una cadera para una pose que no la mueve',
    romper: (t) => {
      t[ANA].quieta.cadera = [0, 1, 0]
    },
    aviso: /quieta cadera: la pose no mueve la cadera/,
  },
  {
    caso: 'una cadera para un cuerpo cuya cadera se llama distinto',
    romper: (t) => {
      t[CARO] = { viendo: { cadera: [0, 1, 0] } }
    },
    aviso: /caro-v1.* cadera: ese cuerpo no tiene el hueso mixamorig:Hips/,
  },
]

describe('el validador de la tabla de ajustes', () => {
  it('acepta la tabla vacía', () => {
    expect(problemas({}, EQUIPO, POSES)).toEqual([])
  })

  it('acepta una bien formada', () => {
    expect(problemas(buena(), EQUIPO, POSES)).toEqual([])
  })

  it.each(MALAS)('rechaza $caso', ({ romper, aviso }) => {
    const tabla = buena()
    romper(tabla)
    // Un solo aviso, y el suyo: cada regla mira lo que le toca.
    expect(problemas(tabla, EQUIPO, POSES)).toEqual([expect.stringMatching(aviso)])
  })

  it('rechaza lo que no es una tabla', () => {
    for (const cosa of [null, [], 'tabla']) expect(problemas(cosa, EQUIPO, POSES)).toEqual(['la tabla no es un objeto'])
  })

  it('rechaza una pose suya que no se pudo leer', () => {
    const sinViendo: Poses = { tipeando: POSES.tipeando, quieta: POSES.quieta }
    expect(problemas({ [BETO]: buena()[BETO] }, EQUIPO, sinViendo)).toEqual([expect.stringMatching(/beto-v1.* viendo: la pose no se leyó/)])
  })
})

/**
 * El sitio busca el ajuste por el nombre del clip y Blender por el del archivo.
 * Si una pose se llamara distinto en cada lado, su ajuste quedaría sin aplicar.
 */
describe('el nombre de cada pose', () => {
  /** Como `preparar-cuarto.mjs`: con ese nombre llega la pose a Blender y vuelve a la tabla. */
  const nombreEnBlender = (ruta: string) => ruta.replace(/^.*\//, '').replace(/\.glb$/, '').replace(/^pose-/, '')

  it('es el mismo para el sitio y para Blender', () => {
    // Si esta línea cambia, `nombreEnBlender` tiene que cambiar con ella.
    expect(prepararCuarto).toContain("basename(ruta, '.glb').replace(/^pose-/, '')")
    const rutas = [...new Set(team.flatMap((m) => m.clipPaths ?? []))]
    expect(rutas.length).toBeGreaterThan(0)
    expect(rutas.filter((ruta) => clipNameFromPath(ruta) !== nombreEnBlender(ruta))).toEqual([])
  })

  it('y un archivo con otro guion daría dos nombres', () => {
    const ruta = '/models/poses/pose-sentado-tv.glb'
    expect(clipNameFromPath(ruta)).toBe('tv')
    expect(nombreEnBlender(ruta)).toBe('sentado-tv')
  })
})
