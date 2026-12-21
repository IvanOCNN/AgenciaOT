/**
 * Copia de Simple Icons (CC0) los logos del stack a un sprite, `src/data/stack.svg`,
 * y sus nombres a `src/data/stack.ts`, para que el sitio no cargue el paquete entero. Para sumar o sacar uno, se toca la
 * lista y se corre de nuevo:
 *
 *   node scripts/logos-stack.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import * as si from 'simple-icons'

// En el orden de la tira; el nombre es el que se lee, si difiere del de la marca.
const STACK = [
  ['siOpenjdk', 'Java'],
  ['siSpringboot'],
  ['siReact'],
  ['siTypescript'],
  ['siNodedotjs'],
  ['siNextdotjs'],
  ['siVite'],
  ['siTailwindcss'],
  ['siThreedotjs'],
  ['siPostgresql'],
  ['siPrisma'],
  ['siRedis'],
  ['siDocker'],
  ['siGithubactions'],
  ['siRailway'],
  ['siCloudflare'],
]

const version = JSON.parse(readFileSync('node_modules/simple-icons/package.json', 'utf8')).version
const logos = STACK.map(([clave, nombre]) => {
  const icono = si[clave]
  if (!icono) throw new Error(`Simple Icons no tiene ${clave}`)
  return { id: icono.slug, nombre: nombre ?? icono.title, path: icono.path }
})

// Los caminos van en un sprite aparte y no en el JS: son 9 kB que el bundle no necesita.
const simbolos = logos.map((l) => `<symbol id="${l.id}" viewBox="0 0 24 24"><path d="${l.path}"/></symbol>`).join('\n')
writeFileSync(
  'src/data/stack.svg',
  `<svg xmlns="http://www.w3.org/2000/svg">\n<!-- Generado por scripts/logos-stack.mjs desde simple-icons ${version} (CC0); las marcas son de sus dueños. -->\n${simbolos}\n</svg>\n`,
)

const cuerpo = logos.map((l) => `  { id: '${l.id}', nombre: '${l.nombre}' },`).join('\n')
writeFileSync(
  'src/data/stack.ts',
  `// Generado por scripts/logos-stack.mjs desde simple-icons ${version}: no se toca a mano.

/** Las herramientas con que trabajamos, en el orden de la tira; el logo es el símbolo \`id\` de stack.svg. */
export const stack: Array<{ id: string; nombre: string }> = [
${cuerpo}
]
`,
)
console.log(`${logos.length} logos en src/data/stack.svg y stack.ts`)
