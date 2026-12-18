import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import chequeo from '../../scripts/chequear-traspaso.py?raw'
import { team } from '../data/team'
import { CLIP_ALIASES, clipNameFromPath } from './clips'
import deMano from './DeMano.tsx?raw'
import * as enLaMano from './enLaMano'
import { COSAS_DE_MANO, HUESO_DE_MANO } from './enLaMano'
import type { CosaDeMano } from './enLaMano'
import { puestosCuarto } from './estudio'
import integrante from './Integrante.tsx?raw'

/**
 * Que el sitio y `scripts/chequear-traspaso.py` digan lo mismo de lo que se
 * lleva en la mano, objeto por objeto. Si se separan nada falla: Blender prueba
 * una taza que no es la que se ve.
 */

/** Algo colgado de una mano en una pose: de qué hueso, el centro y las medidas de su caja, y su giro. */
interface Colgado {
  pose: string
  nombre: string
  hueso: string
  centro: number[]
  medidas: number[]
  /** (x, y, z, w); sin giro, el de identidad. */
  giro: number[]
}

/* ── Lo que cuelga el sitio ─────────────────────────────────────────────── */

/** Un objeto de `enLaMano.ts`, con los nombres que le tocan en cada lado. */
interface Cosa {
  /** Como se exporta: `TAZA`. */
  constante: string
  /** Como lo llama el .py: `taza`. */
  nombre: string
  /** Su componente de `DeMano.tsx`: `Taza`. */
  componente: string
  cosa: CosaDeMano
}

const esTerna = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number')
const esCuaterna = (v: unknown) => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number')

/** El giro de quien no lo dice. */
const SIN_GIRO = [0, 0, 0, 1]

const esCosa = (v: unknown): v is CosaDeMano => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const c = v as Partial<CosaDeMano>
  return typeof c.pose === 'string' && typeof c.mano === 'string' && typeof c.modelo === 'string' && esTerna(c.centro) && esTerna(c.medidas)
}

/** Todo lo que `enLaMano.ts` exporta con forma de objeto de mano: no hay que anotarlo acá. */
const COSAS: Cosa[] = (Object.entries(enLaMano) as [string, unknown][])
  .filter((par): par is [string, CosaDeMano] => esCosa(par[1]))
  .map(([constante, cosa]) => ({
    constante,
    nombre: constante.toLowerCase(),
    componente: constante[0] + constante.slice(1).toLowerCase(),
    cosa,
  }))

/** El objeto como lo dice el sitio, para pasarlo a Python y cambiarle una cosa por vez. */
const colgado = ({ nombre, cosa }: Cosa): Colgado => ({
  nombre,
  pose: cosa.pose,
  hueso: HUESO_DE_MANO[cosa.mano],
  centro: [...cosa.centro],
  medidas: [...cosa.medidas],
  giro: [...(cosa.giro ?? SIN_GIRO)],
})

/** Todos, en copias nuevas. */
const todos = () => COSAS.map(colgado)

describe('lo que enLaMano.ts cuelga', () => {
  it('trae objetos, y `COSAS_DE_MANO` los lista a todos', () => {
    expect(COSAS.length).toBeGreaterThan(0)
    // Con uno afuera, `precarga.ts` no lo baja y aparece tarde.
    expect([...COSAS_DE_MANO].sort((a, b) => a.modelo.localeCompare(b.modelo))).toEqual(
      COSAS.map((c) => c.cosa).sort((a, b) => a.modelo.localeCompare(b.modelo)),
    )
  })

  it('uno por pose, y cada uno con su modelo', () => {
    // Las dos tablas —la del .py y la de Integrante.tsx— van por pose: dos objetos en una se pisan.
    for (const campo of ['pose', 'modelo'] as const) {
      const valores = COSAS.map((c) => c.cosa[campo])
      expect(new Set(valores).size, campo).toBe(valores.length)
    }
    for (const { constante, cosa } of COSAS) expect(Object.keys(HUESO_DE_MANO), constante).toContain(cosa.mano)
  })
})

/* ── Leer el .py ────────────────────────────────────────────────────────── */

const CIERRE: Record<string, string> = { '{': '}', '(': ')', '[': ']' }

/**
 * El literal de Python que arranca en `desde`: diccionarios, tuplas y listas
 * (las dos salen como listas), textos y números. Con otra cosa, tira.
 */
function literalDePython(texto: string, desde: number): unknown {
  let i = desde
  const tomar = (patron: RegExp) => {
    patron.lastIndex = i
    const m = patron.exec(texto)
    if (m) i += m[0].length
    return m
  }
  // Espacios, saltos de línea y comentarios.
  const saltar = () => tomar(/(?:\s|#.*)*/y)
  const error = () =>
    new Error(`EN_LA_MANO ya no es un literal que este test sepa leer, cerca de: ${texto.slice(i, i + 40)}`)

  function valor(): unknown {
    saltar()
    const abre = texto[i]
    const cierra = CIERRE[abre]
    if (!cierra) {
      const cadena = tomar(/'([^'\\\n]*)'|"([^"\\\n]*)"/y)
      if (cadena) return cadena[1] ?? cadena[2]
      const numero = tomar(/[-+]?(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:e[-+]?\d+)?(?![\w.])/iy)
      if (!numero) throw error()
      return Number(numero[0].replaceAll('_', ''))
    }
    i++
    const items: unknown[] = []
    const pares: [string, unknown][] = []
    let comas = 0
    for (saltar(); texto[i] !== cierra; saltar()) {
      const item = valor()
      if (abre === '{') {
        saltar()
        if (texto[i++] !== ':') throw error()
        pares.push([String(item), valor()])
      } else {
        items.push(item)
      }
      saltar()
      if (texto[i] === ',') {
        i++
        comas++
      } else if (texto[i] !== cierra) {
        throw error()
      }
    }
    i++
    if (abre === '{') return Object.fromEntries(pares)
    // Como Python: `(x)` es x, y `(x,)` una tupla de uno.
    return abre === '(' && items.length === 1 && comas === 0 ? items[0] : items
  }
  return valor()
}


/** `EN_LA_MANO` del .py, entrada por entrada. Si no está o cambió de forma, tira. */
function leerEnLaMano(fuente: string): Colgado[] {
  // A principio de renglón: la asignación del módulo, no una lectura.
  const asignaciones = [...fuente.matchAll(/^EN_LA_MANO[ \t]*(?::[^=\n]*)?=(?!=)/gm)]
  if (asignaciones.length !== 1) {
    throw new Error(`EN_LA_MANO se asigna ${asignaciones.length} veces en el .py, y tiene que ser una`)
  }
  const tabla = literalDePython(fuente, asignaciones[0].index + asignaciones[0][0].length)
  if (typeof tabla !== 'object' || tabla === null || Array.isArray(tabla)) {
    throw new Error('EN_LA_MANO ya no es un diccionario')
  }
  return Object.entries(tabla).map(([pose, v]) => {
    const bien =
      Array.isArray(v) &&
      (v.length === 4 || (v.length === 5 && esCuaterna(v[4]))) &&
      typeof v[0] === 'string' &&
      typeof v[1] === 'string' &&
      esTerna(v[2]) &&
      esTerna(v[3])
    if (!bien) throw new Error(`EN_LA_MANO['${pose}'] ya no es (nombre, hueso, centro, medidas)`)
    return { pose, nombre: v[0], hueso: v[1], centro: v[2], medidas: v[3], giro: v[4] ?? [...SIN_GIRO] }
  })
}

/* ── Comparar con el sitio ──────────────────────────────────────────────── */

/** Lo que cuelga el sitio, por el nombre que le da el .py. */
const DEL_SITIO: Record<string, Omit<Colgado, 'nombre'>> = Object.fromEntries(COSAS.map((c) => [c.nombre, colgado(c)]))

/** En qué no coinciden lo que cuelga el .py y lo que cuelga el sitio. Vacío si dicen lo mismo. */
function diferencias(delPy: Colgado[], delSitio = DEL_SITIO): string[] {
  const mal: string[] = []
  for (const py of delPy) {
    if (!Object.hasOwn(delSitio, py.nombre)) {
      mal.push(`el .py cuelga "${py.nombre}" en la pose ${py.pose} y el sitio no lo conoce: falta en enLaMano.ts`)
      continue
    }
    const sitio = delSitio[py.nombre]
    if (py.pose !== sitio.pose) mal.push(`${py.nombre}: la pose es ${sitio.pose} en el sitio y ${py.pose} en el .py`)
    if (py.hueso !== sitio.hueso) mal.push(`${py.nombre}: el hueso es ${sitio.hueso} en el sitio y ${py.hueso} en el .py`)
    for (const campo of ['centro', 'medidas', 'giro'] as const) {
      for (const i of campo === 'giro' ? [0, 1, 2, 3] : [0, 1, 2]) {
        if (py[campo][i] === sitio[campo][i]) continue
        mal.push(`${py.nombre}: ${campo}[${i}] es ${sitio[campo][i]} en el sitio y ${py[campo][i]} en el .py`)
      }
    }
  }
  for (const nombre of Object.keys(delSitio)) {
    if (!delPy.some((py) => py.nombre === nombre)) mal.push(`al .py le falta "${nombre}", que el sitio sí cuelga`)
  }
  return mal
}

const enPython = (entradas: Colgado[]) =>
  `EN_LA_MANO = {${entradas
    .map((e) => {
      const giro = e.giro.every((n, i) => n === SIN_GIRO[i]) ? '' : `, (${e.giro.join(', ')})`
      return `'${e.pose}': ('${e.nombre}', '${e.hueso}', (${e.centro.join(', ')}), (${e.medidas.join(', ')})${giro})`
    })
    .join(', ')}}\n`

/** Las diferencias con el sitio de un .py que cuelga eso. */
const comparar = (entradas: Colgado[]) => diferencias(leerEnLaMano(enPython(entradas)))

/** Todos como los dice el sitio, con `cambiar` aplicado sólo al de `nombre`. */
const conUnoCambiado = (nombre: string, cambiar: (c: Colgado) => Colgado | null) =>
  todos().flatMap((c) => (c.nombre === nombre ? (cambiar(c) ?? []) : c))

describe('lo que se lleva en la mano, en el sitio y en chequear-traspaso.py', () => {
  it('el .py dice lo mismo que enLaMano.ts', () => {
    expect(diferencias(leerEnLaMano(chequeo))).toEqual([])
  })

  it('pasados a Python tal cual, no hay diferencias', () => {
    expect(comparar(todos())).toEqual([])
  })

  it.each(COSAS)('$nombre: un número cambiado se nota, sea el que sea', ({ nombre }) => {
    for (const campo of ['centro', 'medidas', 'giro'] as const) {
      for (const i of campo === 'giro' ? [0, 1, 2, 3] : [0, 1, 2]) {
        const cambiado = conUnoCambiado(nombre, (c) => {
          c[campo][i] += 0.0001
          return c
        })
        expect(comparar(cambiado)).toEqual([expect.stringContaining(`${nombre}: ${campo}[${i}]`)])
      }
    }
  })

  it.each(COSAS)('$nombre: otro hueso u otra pose se notan', ({ nombre, cosa }) => {
    const laOtraMano = HUESO_DE_MANO[cosa.mano === 'izquierda' ? 'derecha' : 'izquierda']
    expect(comparar(conUnoCambiado(nombre, (c) => ({ ...c, hueso: laOtraMano })))).toEqual([
      expect.stringContaining(`${nombre}: el hueso es`),
    ])
    expect(comparar(conUnoCambiado(nombre, (c) => ({ ...c, pose: 'otra' })))).toEqual([
      expect.stringContaining(`${nombre}: la pose es`),
    ])
  })

  it.each(COSAS)('$nombre: si falta en el .py se nota', ({ nombre }) => {
    expect(comparar(conUnoCambiado(nombre, () => null))).toEqual([expect.stringContaining(`le falta "${nombre}"`)])
  })

  it('algo que el sitio no conoce se nota', () => {
    const termo = { nombre: 'termo', pose: 'durmiendo', hueso: 'RightHand', centro: [0, 0.035, 0.01], medidas: [0.082, 0.3, 0.082], giro: [0, 0, 0, 1] }
    expect(comparar([...todos(), termo])).toEqual([expect.stringMatching(/"termo".*el sitio no lo conoce/)])
  })
})

describe('el lector de EN_LA_MANO', () => {
  it('entiende varios renglones, comentarios y más de una entrada', () => {
    const fuente = [
      `def antes(pose):`,
      `    return EN_LA_MANO[pose]  # leerla no es asignarla`,
      ``,
      `#: Con comentarios (y paréntesis) en el medio.`,
      `EN_LA_MANO = {`,
      `    'cafe': (`,
      `        'taza', "LeftHand",  # el hueso`,
      `        (0.0, .04, 1.2e-2),`,
      `        (0.178,0.247 ,  0.007,),`,
      `    ),`,
      `    'viendo': ('mate', 'RightHand', (0, -0.035, 0.01), [0.082, 0.095, 0.082]),`,
      `}`,
      ``,
      `def despues(pose):`,
      `    return pose in EN_LA_MANO`,
    ].join('\n')
    expect(leerEnLaMano(fuente)).toEqual([
      { pose: 'cafe', nombre: 'taza', hueso: 'LeftHand', centro: [0, 0.04, 0.012], medidas: [0.178, 0.247, 0.007], giro: [0, 0, 0, 1] },
      { pose: 'viendo', nombre: 'mate', hueso: 'RightHand', centro: [0, -0.035, 0.01], medidas: [0.082, 0.095, 0.082], giro: [0, 0, 0, 1] },
    ])
  })

  it.each([
    { caso: 'se arma con una llamada', fuente: `EN_LA_MANO = dict(cafe=TAZA)`, aviso: /ya no es un literal/ },
    {
      caso: 'usa un nombre en vez de un número',
      fuente: `EN_LA_MANO = {'cafe': ('taza', 'LeftHand', (0.0, 0.04, 0.012), (ANCHO, 0.247, 0.007))}`,
      aviso: /ya no es un literal/,
    },
    {
      caso: 'hace una cuenta',
      fuente: `EN_LA_MANO = {'cafe': ('taza', 'LeftHand', (0.0, 0.04, 0.012), (0.356 / 2, 0.247, 0.007))}`,
      aviso: /ya no es un literal/,
    },
    {
      caso: 'cambia de forma',
      fuente: `EN_LA_MANO = {'cafe': ('taza', 'LeftHand', (0.178, 0.247, 0.007))}`,
      aviso: /ya no es \(nombre, hueso, centro, medidas\)/,
    },
    { caso: 'no está', fuente: `OTRA_COSA = {}`, aviso: /se asigna 0 veces/ },
    { caso: 'está dos veces', fuente: `EN_LA_MANO = {}\nEN_LA_MANO = {}`, aviso: /se asigna 2 veces/ },
  ])('si EN_LA_MANO $caso, avisa en vez de pasar', ({ fuente, aviso }) => {
    expect(() => leerEnLaMano(fuente)).toThrow(aviso)
  })
})

/* ── Los componentes ────────────────────────────────────────────────────── */

/** El código sin comentarios: lo que se busca tiene que estar en uso, no nombrado. */
const sinComentarios = (fuente: string) => fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')

/** Los números escritos en el código, por su valor y sin signo: `.178` y `0.1780` son el mismo. */
const numerosEn = (codigo: string) =>
  [...codigo.matchAll(/(?<![\w.])(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?![\w.])/gi)].map((m) => Number(m[0]))

/** Los números de un objeto, sin signo. Los enteros no: un 0 o un 1 pueden ser de otra cosa. */
const numerosDe = ({ cosa }: Cosa) => [...cosa.centro, ...cosa.medidas].map(Math.abs).filter((n) => !Number.isInteger(n))

/** El cuerpo de un componente de nivel de módulo, hasta la llave que lo cierra. */
const cuerpoDe = (codigo: string, componente: string) =>
  new RegExp(`^export function ${componente}\\b[\\s\\S]*?^\\}`, 'm').exec(codigo.replace(/\r\n/g, '\n'))?.[0]

/** Lo que a DeMano.tsx le falta para sacar un objeto de `enLaMano.ts`. */
function faltasDeMano(fuente: string, esta: Cosa): string[] {
  const { constante, componente, cosa } = esta
  const codigo = sinComentarios(fuente)
  const mal: string[] = []
  const cuerpo = cuerpoDe(codigo, componente)
  if (cuerpo === undefined) mal.push(`no está el componente <${componente} />`)
  else {
    if (!new RegExp(`\\bposition=\\{\\s*${constante}\\.centro\\s*\\}`).test(cuerpo)) mal.push(`el centro no sale de ${constante}.centro`)
    if (!new RegExp(`\\b${constante}\\.modelo\\b`).test(cuerpo)) mal.push(`el modelo no sale de ${constante}.modelo`)
    if (cosa.giro && !new RegExp(`\\bquaternion=\\{\\s*${constante}\\.giro\\s*\\}`).test(cuerpo)) {
      mal.push(`el giro no sale de ${constante}.giro`)
    }
    for (const otra of COSAS) {
      if (otra !== esta && new RegExp(`\\b${otra.constante}\\b`).test(cuerpo)) mal.push(`<${componente} /> usa ${otra.constante}`)
    }
  }
  if (codigo.includes(cosa.modelo)) mal.push(`${cosa.modelo} está escrito a mano`)
  const suyos = numerosDe(esta)
  for (const n of numerosEn(codigo)) if (suyos.includes(n)) mal.push(`${n} está escrito a mano`)
  return mal
}

/** Lo que a Integrante.tsx le falta para sacar de `enLaMano.ts` la pose y la mano de un objeto. */
function faltasDeIntegrante(fuente: string, { constante, componente, cosa }: Cosa): string[] {
  const codigo = sinComentarios(fuente)
  const entrada = new RegExp(`\\[${constante}\\.pose\\]\\s*:\\s*\\{([^{}]*)\\}`).exec(codigo)?.[1]
  const mal: string[] = []
  if (entrada === undefined) mal.push(`la pose no sale de ${constante}.pose`)
  else {
    if (!new RegExp(`\\bmano:\\s*${constante}\\.mano\\b`).test(entrada)) mal.push(`la mano no sale de ${constante}.mano`)
    if (!new RegExp(`\\bCosa:\\s*${componente}\\b`).test(entrada)) mal.push(`lo que cuelga en esa pose no es ${componente}`)
  }
  if (new RegExp(`\\b${cosa.pose}\\b`).test(codigo)) mal.push(`"${cosa.pose}" está escrito a mano`)
  return mal
}

/** Un número como lo escribiría alguien a mano: sin el cero de adelante y con uno de más atrás. */
const aMano = (n: number) => `${n < 0 ? '-' : ''}${String(Math.abs(n)).replace(/^0/, '')}0`

describe.each(COSAS)('los componentes sacan $nombre de enLaMano.ts', (esta) => {
  const { constante, componente, cosa } = esta
  const otra = COSAS.find((c) => c !== esta)

  it('DeMano.tsx usa su centro y su modelo, y no los repite a mano', () => {
    expect(faltasDeMano(deMano, esta)).toEqual([])
  })

  it('escrito a mano en DeMano.tsx se nota', () => {
    const fuente = [
      `export function ${componente}({ ps1 }: Props) {`,
      `  // Antes: useModelo(${constante}.modelo, ps1) y position={${constante}.centro}`,
      `  const modelo = useModelo('${cosa.modelo}', ps1)`,
      `  return (`,
      `    <group position={[${cosa.centro.map(aMano).join(', ')}]}>`,
      `      {/* <group position={${constante}.centro}> */}`,
      `      <primitive object={modelo} />`,
      `    </group>`,
      `  )`,
      `}`,
    ].join('\n')
    expect(faltasDeMano(fuente, esta)).toEqual([
      `el centro no sale de ${constante}.centro`,
      `el modelo no sale de ${constante}.modelo`,
      ...(cosa.giro ? [`el giro no sale de ${constante}.giro`] : []),
      `${cosa.modelo} está escrito a mano`,
      ...cosa.centro.map((n) => `${Math.abs(n)} está escrito a mano`),
    ])
  })

  it('y un número parecido o en un comentario, no', () => {
    const [ancho, largo] = cosa.medidas
    const limpio = [
      `// Mide ${ancho} x ${largo}, en ${cosa.modelo}.`,
      `export function ${componente}({ ps1 }: Props) {`,
      `  const modelo = useModelo(${constante}.modelo, ps1)`,
      `  return (`,
      `    <group position={${constante}.centro}${cosa.giro ? ` quaternion={${constante}.giro}` : ''} scale={[${ancho}5, 1${largo}, 1]}>`,
      `      <primitive object={modelo} />`,
      `    </group>`,
      `  )`,
      `}`,
    ].join('\n')
    expect(faltasDeMano(limpio, esta)).toEqual([])
  })

  it('sin su componente, o con el de otro objeto adentro, se nota', () => {
    expect(faltasDeMano(`export function Otro() {\n  return null\n}`, esta)).toEqual([`no está el componente <${componente} />`])
    if (!otra) return
    const cruzado = [
      `export function ${componente}({ ps1 }: Props) {`,
      `  const modelo = useModelo(${constante}.modelo, ps1)`,
      `  return <group position={${otra.constante}.centro} />`,
      `}`,
    ].join('\n')
    expect(faltasDeMano(cruzado, esta)).toEqual([
      `el centro no sale de ${constante}.centro`,
      ...(cosa.giro ? [`el giro no sale de ${constante}.giro`] : []),
      `<${componente} /> usa ${otra.constante}`,
    ])
  })

  it('Integrante.tsx usa su pose y su mano', () => {
    expect(faltasDeIntegrante(integrante, esta)).toEqual([])
  })

  it('una pose, una mano u otro componente escritos a mano en Integrante.tsx se notan', () => {
    const poseAMano = `const EN_LA_MANO = { ${cosa.pose}: { mano: ${constante}.mano, Cosa: ${componente} } }`
    expect(faltasDeIntegrante(poseAMano, esta)).toEqual([
      `la pose no sale de ${constante}.pose`,
      `"${cosa.pose}" está escrito a mano`,
    ])
    const manoAMano = `const EN_LA_MANO = { [${constante}.pose]: { mano: '${cosa.mano}', Cosa: Otra${componente} } }`
    expect(faltasDeIntegrante(manoAMano, esta)).toEqual([
      `la mano no sale de ${constante}.mano`,
      `lo que cuelga en esa pose no es ${componente}`,
    ])
  })
})

/* ── El modelo ──────────────────────────────────────────────────────────── */

/** Los números de `enLaMano.ts` vienen con cuatro decimales, y el `.glb`, cuantizado. */
const HOLGURA = 2e-4

describe('el .glb de cada objeto', () => {
  const cajas = new Map<string, { min: number[]; max: number[] }>()

  beforeAll(async () => {
    await MeshoptDecoder.ready
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    for (const { nombre, cosa } of COSAS) {
      const doc = await io.read(`public${cosa.modelo}`)
      const escena = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
      cajas.set(nombre, getBounds(escena))
    }
  }, 60_000)

  // Antes la caja se dibujaba con `medidas`; ahora la forma es del archivo, y
  // Blender sigue chequeando la caja: tienen que ser la misma.
  it.each(COSAS)('$nombre: mide lo que dicen sus medidas', ({ nombre, cosa }) => {
    const { min, max } = cajas.get(nombre)!
    for (const i of [0, 1, 2]) {
      expect(Math.abs(max[i] - min[i] - cosa.medidas[i]), `eje ${i}: mide ${max[i] - min[i]}`).toBeLessThanOrEqual(HOLGURA)
    }
  })

  it.each(COSAS)('$nombre: nace con el origen en el centro de su caja', ({ nombre }) => {
    // Es lo que deja ponerlo en `centro` sin más.
    const { min, max } = cajas.get(nombre)!
    for (const i of [0, 1, 2]) expect(Math.abs((max[i] + min[i]) / 2), `eje ${i}`).toBeLessThanOrEqual(HOLGURA)
  })
})

/* ── La pose ────────────────────────────────────────────────────────────── */

const esAccion = (pose: string): pose is keyof typeof CLIP_ALIASES => Object.hasOwn(CLIP_ALIASES, pose)

/** Los clips que responden a una acción del sitio y no se llaman como ella. */
const conOtroNombre = (accion: keyof typeof CLIP_ALIASES, clips: (string | null)[]) =>
  clips.filter((clip) => clip && clip !== accion && CLIP_ALIASES[accion].some((alias) => clip.includes(alias)))

describe.each(COSAS)('la pose de $nombre', ({ cosa }) => {
  it('se llama igual como acción del sitio y como pose de Blender', () => {
    // El sitio elige el clip por acción (`CLIP_ALIASES`); el .py, por el nombre del clip.
    const { pose } = cosa
    if (!esAccion(pose)) throw new Error(`"${pose}" no es una acción del sitio`)
    for (const m of team.filter((m) => m.modelPath && !m.modelPending)) {
      const clips = (m.clipPaths ?? []).map(clipNameFromPath)
      expect(clips, m.id).toContain(pose)
      expect(conOtroNombre(pose, clips), m.id).toEqual([])
    }
  })

  it('la hace algún puesto', () => {
    // Si no, el objeto se baja y no lo lleva nadie.
    expect(puestosCuarto.map((p) => p.accion)).toContain(cosa.pose)
  })
})

it('una acción cuyo clip se llama distinto se nota', () => {
  expect(conOtroNombre('trabajar', ['tipeando', 'viendo'])).toEqual(['tipeando'])
})
