import reparto from '../reparto.ts?raw'
import vida from '../vida.ts?raw'
import lugares from '../lugares.ts?raw'

/**
 * El código que se escribe en el editor: archivos de verdad del
 * sitio, coloreados con un resaltador chico de TypeScript. Cambia el archivo y
 * cambia lo que se ve, sin tocar nada acá.
 */
export const ARCHIVOS = [
  { nombre: 'reparto.ts', fuente: reparto },
  { nombre: 'vida.ts', fuente: vida },
  { nombre: 'lugares.ts', fuente: lugares },
]

export type Tinta = 'clave' | 'cadena' | 'comentario' | 'numero' | 'funcion' | 'tipo' | 'texto' | 'signo'
export interface Trozo {
  texto: string
  tinta: Tinta
}

const CLAVES = new Set(
  'import export from const let var function return if else for while of in new typeof type interface as default async await null undefined true false class extends this break continue switch case throw try catch'.split(
    ' ',
  ),
)

/** Lo que Taragüí no tiene se cambia por algo que sí: si no, el lienzo usa otra letra, borrosa. */
const TIENE = /[ -~áéíóúüñÁÉÍÓÚÜÑàâêôãõçÀÂÊÔÃÕÇ¡¿«»°ºª²·×©–—−‘’“”…€←→↑↓↗✕▶◀■█▓]/
export const enLaFuente = (s: string) => [...s].map((c) => (TIENE.test(c) ? c : '?')).join('')

const FICHA = /(\/\*[\s\S]*?(?:\*\/|$))|(\/\/[^\n]*)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|(\d[\d_.]*(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*)|(\n)|([ \t]+)|([\s\S])/y

/** Una lista de renglones, cada uno partido en trozos de un color. */
export function resaltar(crudo: string): Trozo[][] {
  // En Windows los archivos llegan con CRLF.
  const fuente = crudo.replace(/\r/g, '')
  const renglones: Trozo[][] = [[]]
  const poner = (texto: string, tinta: Tinta) => {
    // Un comentario de bloque o una plantilla pueden ocupar varios renglones.
    texto.split('\n').forEach((parte, i) => {
      if (i > 0) renglones.push([])
      if (parte) renglones[renglones.length - 1].push({ texto: enLaFuente(parte), tinta })
    })
  }
  FICHA.lastIndex = 0
  let m: RegExpExecArray | null
  while (FICHA.lastIndex < fuente.length && (m = FICHA.exec(fuente))) {
    const [todo, bloque, linea, cadena, numero, nombre, salto, blanco] = m
    if (bloque || linea) poner(todo, 'comentario')
    else if (cadena) poner(todo, 'cadena')
    else if (numero) poner(todo, 'numero')
    else if (nombre) {
      const resto = fuente.slice(FICHA.lastIndex)
      const tinta = CLAVES.has(nombre) ? 'clave' : /^\s*\(/.test(resto) ? 'funcion' : /^[A-Z]/.test(nombre) ? 'tipo' : 'texto'
      poner(todo, tinta)
    } else if (salto) renglones.push([])
    else poner(todo, blanco ? 'texto' : 'signo')
  }
  if (renglones.length > 1 && renglones[renglones.length - 1].length === 0) renglones.pop()
  return renglones
}

/**
 * Lo que cuesta escribir cada renglón: los caracteres después de la sangría y
 * el Enter. La sangría la pone el editor, como en cualquiera.
 */
export function costos(renglones: Trozo[][]) {
  return renglones.map((r) => {
    const largo = r.reduce((s, t) => s + t.texto.length, 0)
    const sangria = largo - r.map((t) => t.texto).join('').trimStart().length
    return { largo, sangria, cuesta: largo - sangria + 1 }
  })
}

/** Renglón y columna del cursor después de `tecleado` pulsaciones desde el renglón `desde`. */
export function cursor(medidas: ReturnType<typeof costos>, desde: number, tecleado: number) {
  let resto = tecleado
  for (let r = desde; r < medidas.length; r++) {
    if (resto < medidas[r].cuesta) return { renglon: r, columna: medidas[r].sangria + Math.floor(resto), fin: false }
    resto -= medidas[r].cuesta
  }
  const ultimo = medidas.length - 1
  return { renglon: ultimo, columna: medidas[ultimo]?.largo ?? 0, fin: true }
}
