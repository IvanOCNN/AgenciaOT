import { describe, expect, it } from 'vitest'
import chequeo from '../../scripts/chequear-traspaso.py?raw'
import { team } from '../data/team'
import type { CharacterAction } from './CharacterModel'
import { CLIP_ALIASES, clipNameFromPath } from './clips'
import deMano from './DeMano.tsx?raw'
import { HUESO_DE_MANO, TABLETA } from './enLaMano'
import integrante from './Integrante.tsx?raw'

/**
 * Que el sitio y `scripts/chequear-traspaso.py` digan lo mismo de lo que se
 * lleva en la mano. Si se separan nada falla: Blender prueba una tableta que
 * no es la que se ve.
 */

/** Algo colgado de una mano en una pose: de qué hueso, y el centro y las medidas de su caja. */
interface Colgado {
  pose: string
  nombre: string
  hueso: string
  centro: number[]
  medidas: number[]
}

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

const esTerna = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number')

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
      Array.isArray(v) && v.length === 4 && typeof v[0] === 'string' && typeof v[1] === 'string' && esTerna(v[2]) && esTerna(v[3])
    if (!bien) throw new Error(`EN_LA_MANO['${pose}'] ya no es (nombre, hueso, centro, medidas)`)
    return { pose, nombre: v[0], hueso: v[1], centro: v[2], medidas: v[3] }
  })
}

/* ── Comparar con el sitio ──────────────────────────────────────────────── */

/** Lo que cuelga el sitio, por el nombre que le da el .py. */
const DEL_SITIO: Record<string, Omit<Colgado, 'nombre'>> = {
  tableta: {
    pose: TABLETA.pose,
    hueso: HUESO_DE_MANO[TABLETA.mano],
    centro: TABLETA.centro,
    medidas: TABLETA.medidas,
  },
}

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
    for (const campo of ['centro', 'medidas'] as const) {
      for (const i of [0, 1, 2]) {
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

/** La tableta como la dice el sitio, para pasarla a Python y cambiarle una cosa por vez. */
const tableta = (): Colgado => ({
  nombre: 'tableta',
  pose: TABLETA.pose,
  hueso: HUESO_DE_MANO[TABLETA.mano],
  centro: [...TABLETA.centro],
  medidas: [...TABLETA.medidas],
})

const enPython = (entradas: Colgado[]) =>
  `EN_LA_MANO = {${entradas
    .map((e) => `'${e.pose}': ('${e.nombre}', '${e.hueso}', (${e.centro.join(', ')}), (${e.medidas.join(', ')}))`)
    .join(', ')}}\n`

/** Las diferencias con el sitio de un .py que cuelga eso. */
const comparar = (...entradas: Colgado[]) => diferencias(leerEnLaMano(enPython(entradas)))

describe('lo que se lleva en la mano, en el sitio y en chequear-traspaso.py', () => {
  it('el .py dice lo mismo que enLaMano.ts', () => {
    expect(diferencias(leerEnLaMano(chequeo))).toEqual([])
  })

  it('un número cambiado se nota, sea el que sea', () => {
    expect(comparar(tableta())).toEqual([])
    for (const campo of ['centro', 'medidas'] as const) {
      for (const i of [0, 1, 2]) {
        const otra = tableta()
        otra[campo][i] += 0.001
        expect(comparar(otra)).toEqual([expect.stringContaining(`${campo}[${i}]`)])
      }
    }
  })

  it('otro hueso u otra pose se notan', () => {
    const laOtraMano = HUESO_DE_MANO[TABLETA.mano === 'izquierda' ? 'derecha' : 'izquierda']
    expect(comparar({ ...tableta(), hueso: laOtraMano })).toEqual([expect.stringContaining('el hueso es')])
    expect(comparar({ ...tableta(), pose: 'otra' })).toEqual([expect.stringContaining('la pose es')])
  })

  it('algo que el sitio no conoce se nota', () => {
    const taza = { nombre: 'taza', pose: 'cafe', hueso: 'RightHand', centro: [0, 0.035, 0.01], medidas: [0.082, 0.095, 0.082] }
    expect(comparar(tableta(), taza)).toEqual([expect.stringMatching(/"taza".*el sitio no lo conoce/)])
  })

  it('si falta la tableta se nota', () => {
    expect(comparar()).toEqual([expect.stringMatching(/le falta "tableta"/)])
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
      `    'telefono': (`,
      `        'tableta', "LeftHand",  # el hueso`,
      `        (0.0, .04, 1.2e-2),`,
      `        (0.178,0.247 ,  0.007,),`,
      `    ),`,
      `    'cafe': ('taza', 'RightHand', (0, -0.035, 0.01), [0.082, 0.095, 0.082]),`,
      `}`,
      ``,
      `def despues(pose):`,
      `    return pose in EN_LA_MANO`,
    ].join('\n')
    expect(leerEnLaMano(fuente)).toEqual([
      { pose: 'telefono', nombre: 'tableta', hueso: 'LeftHand', centro: [0, 0.04, 0.012], medidas: [0.178, 0.247, 0.007] },
      { pose: 'cafe', nombre: 'taza', hueso: 'RightHand', centro: [0, -0.035, 0.01], medidas: [0.082, 0.095, 0.082] },
    ])
  })

  it.each([
    { caso: 'se arma con una llamada', fuente: `EN_LA_MANO = dict(telefono=TABLETA)`, aviso: /ya no es un literal/ },
    {
      caso: 'usa un nombre en vez de un número',
      fuente: `EN_LA_MANO = {'telefono': ('tableta', 'LeftHand', (0.0, 0.04, 0.012), (ANCHO, 0.247, 0.007))}`,
      aviso: /ya no es un literal/,
    },
    {
      caso: 'hace una cuenta',
      fuente: `EN_LA_MANO = {'telefono': ('tableta', 'LeftHand', (0.0, 0.04, 0.012), (0.356 / 2, 0.247, 0.007))}`,
      aviso: /ya no es un literal/,
    },
    {
      caso: 'cambia de forma',
      fuente: `EN_LA_MANO = {'telefono': ('tableta', 'LeftHand', (0.178, 0.247, 0.007))}`,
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

/** Los números escritos en el código, por su valor: `.178` y `0.1780` son el mismo. */
const numerosEn = (codigo: string) =>
  [...codigo.matchAll(/(?<![\w.])(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?![\w.])/gi)].map((m) => Number(m[0]))

// El ancho y el largo: el espesor es un número que puede repetirse en otra cosa.
const [ANCHO, LARGO] = TABLETA.medidas

/** Lo que a DeMano.tsx le falta para sacar la tableta de `enLaMano.ts`. */
function faltasDeMano(fuente: string): string[] {
  const codigo = sinComentarios(fuente)
  const mal: string[] = []
  if (!/\bposition=\{\s*TABLETA\.centro\s*\}/.test(codigo)) mal.push('el centro no sale de TABLETA.centro')
  if (!/<boxGeometry\s+args=\{\s*TABLETA\.medidas\s*\}/.test(codigo)) mal.push('la caja no sale de TABLETA.medidas')
  for (const n of numerosEn(codigo)) if (n === ANCHO || n === LARGO) mal.push(`${n} está escrito a mano`)
  return mal
}

/** Lo que a Integrante.tsx le falta para sacar de `enLaMano.ts` la pose y la mano de la tableta. */
function faltasDeIntegrante(fuente: string): string[] {
  const codigo = sinComentarios(fuente)
  const entrada = /\[TABLETA\.pose\]\s*:\s*\{([^{}]*)\}/.exec(codigo)?.[1]
  const mal: string[] = []
  if (entrada === undefined) mal.push('la pose no sale de TABLETA.pose')
  else {
    if (!/\bmano:\s*TABLETA\.mano\b/.test(entrada)) mal.push('la mano no sale de TABLETA.mano')
    if (!/<Telefono\b/.test(entrada)) mal.push('lo que cuelga en esa pose no es <Telefono />')
  }
  if (new RegExp(`\\b${TABLETA.pose}\\b`).test(codigo)) mal.push(`"${TABLETA.pose}" está escrito a mano`)
  return mal
}

describe('los componentes sacan la tableta de enLaMano.ts', () => {
  it('DeMano.tsx usa su centro y sus medidas, y no los repite a mano', () => {
    expect(faltasDeMano(deMano)).toEqual([])
  })

  it('una tableta escrita a mano en DeMano.tsx se nota', () => {
    const aMano = [
      `// Antes: position={TABLETA.centro}`,
      `<group ref={grupo} position={[${TABLETA.centro.join(', ')}]}>`,
      `  {/* <boxGeometry args={TABLETA.medidas} /> */}`,
      `  <boxGeometry args={[${String(ANCHO).replace(/^0/, '')}, ${LARGO}0, 0.007]} />`,
    ].join('\n')
    expect(faltasDeMano(aMano)).toEqual([
      'el centro no sale de TABLETA.centro',
      'la caja no sale de TABLETA.medidas',
      `${ANCHO} está escrito a mano`,
      `${LARGO} está escrito a mano`,
    ])
  })

  it('y un número parecido o en un comentario, no', () => {
    const limpio = [
      `// La tableta mide ${ANCHO} x ${LARGO}.`,
      `<group position={TABLETA.centro}>`,
      `  <boxGeometry args={TABLETA.medidas} />`,
      `  <planeGeometry args={[${ANCHO}5, 1${LARGO}]} />`,
      `  <meshStandardMaterial color="#15181c" />`,
    ].join('\n')
    expect(faltasDeMano(limpio)).toEqual([])
  })

  it('Integrante.tsx usa su pose y su mano', () => {
    expect(faltasDeIntegrante(integrante)).toEqual([])
  })

  it('una pose o una mano escritas a mano en Integrante.tsx se notan', () => {
    const poseAMano = `const EN_LA_MANO = { ${TABLETA.pose}: { mano: TABLETA.mano, nodo: <Telefono /> } }`
    expect(faltasDeIntegrante(poseAMano)).toEqual([
      'la pose no sale de TABLETA.pose',
      `"${TABLETA.pose}" está escrito a mano`,
    ])
    const manoAMano = `const EN_LA_MANO = { [TABLETA.pose]: { mano: '${TABLETA.mano}', nodo: <Taza /> } }`
    expect(faltasDeIntegrante(manoAMano)).toEqual([
      'la mano no sale de TABLETA.mano',
      'lo que cuelga en esa pose no es <Telefono />',
    ])
  })
})

/* ── La pose ────────────────────────────────────────────────────────────── */

/** Los clips que responden a una acción del sitio y no se llaman como ella. */
const conOtroNombre = (accion: CharacterAction, clips: (string | null)[]) =>
  clips.filter((clip) => clip && clip !== accion && CLIP_ALIASES[accion].some((alias) => clip.includes(alias)))

describe('la pose de la tableta', () => {
  it('se llama igual como acción del sitio y como pose de Blender', () => {
    // El sitio elige el clip por acción (`CLIP_ALIASES`); el .py, por el nombre del clip.
    const clips = team.flatMap((m) => (m.clipPaths ?? []).map(clipNameFromPath))
    expect(conOtroNombre(TABLETA.pose, clips)).toEqual([])
  })

  it('y con una acción cuyo clip se llama distinto, se nota', () => {
    expect(conOtroNombre('trabajar', ['tipeando', 'viendo'])).toEqual(['tipeando'])
  })
})
