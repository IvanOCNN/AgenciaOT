import { ALTO, AZ, PAL, rect, texto, type Lienzo } from './pincel'

/**
 * La terminal de la MacBook de la isla: el build del sitio, los tests y la
 * subida, en bucle. Los comandos se tipean; las salidas caen de a renglones y
 * la barra de la subida se llena.
 */

type Paso =
  | { cmd: string }
  | { sale: string; color?: string; espera?: number }
  | { barra: string; dura: number }
  | { pausa: number }

const PASOS: Paso[] = [
  { cmd: 'pnpm run build' },
  { sale: 'tsc -b', color: PAL.suave, espera: 1.2 },
  { sale: 'transformando 1.204 módulos…', color: PAL.suave, espera: 2.4 },
  { sale: 'dist/index.html          3,1 kB', espera: 0.3 },
  { sale: 'dist/assets/cuarto.glb  4,4 MB', espera: 0.2 },
  { sale: 'dist/assets/index.js  412,7 kB', espera: 0.2 },
  { sale: '✓ listo en 9,4 s', color: PAL.verde, espera: 0.4 },
  { pausa: 2 },
  { cmd: 'pnpm test' },
  { sale: '✓ 31 archivos', color: PAL.verde, espera: 2.6 },
  { sale: '✓ 454 tests  (6,8 s)', color: PAL.verde, espera: 0.3 },
  { pausa: 2 },
  { cmd: 'ot deploy --prod' },
  { barra: 'subiendo', dura: 5 },
  { sale: '✓ publicado → otweb.com.ar', color: PAL.verde, espera: 0.6 },
  { pausa: 7 },
]

/** Pulsaciones por segundo al tipear un comando: alguien que lo sabe de memoria. */
const TIPEO = 11
const dura = (p: Paso) => ('cmd' in p ? p.cmd.length / TIPEO + 0.5 : 'sale' in p ? (p.espera ?? 0.4) : 'barra' in p ? p.dura : p.pausa)
const CICLO = PASOS.reduce((s, p) => s + dura(p), 0)

const PROMPT = [
  ['~/ot-web', PAL.celeste],
  [' fabri', PAL.violeta],
  [' $ ', PAL.suave],
] as const

interface Renglon {
  partes: [string, string][]
  /** Para la barra de subida: cuánto va, de 0 a 1. */
  barra?: number
}

/** Lo que muestra la terminal a los `t` segundos. */
export function renglonesTerminal(t: number) {
  const renglones: Renglon[] = []
  let resto = t % CICLO
  for (const p of PASOS) {
    const d = dura(p)
    const parcial = Math.min(1, resto / d)
    if ('cmd' in p) {
      const n = Math.floor(Math.min(p.cmd.length, resto * TIPEO))
      renglones.push({ partes: [...PROMPT.map(([s, c]) => [s, c] as [string, string]), [p.cmd.slice(0, n), PAL.crema]] })
    } else if ('sale' in p && resto >= d) renglones.push({ partes: [[p.sale, p.color ?? PAL.texto]] })
    else if ('barra' in p) renglones.push({ partes: [[p.barra, PAL.texto]], barra: parcial })
    // En las pausas, el prompt esperando el comando que sigue.
    else if ('pausa' in p && resto < d) renglones.push({ partes: PROMPT.map(([s, c]) => [s, c] as [string, string]) })
    resto -= d
    if (resto < 0) break
  }
  return renglones
}

const RENGLON = 10
const ARRIBA = 12
const VISIBLES = Math.floor((ALTO - ARRIBA - 2) / RENGLON)

export function dibujarTerminal(g: Lienzo, t: number) {
  rect(g, 0, 0, AZ, ALTO, '#05070b')
  rect(g, 0, 0, AZ, ARRIBA - 2, PAL.superficie)
  for (let k = 0; k < 3; k++) rect(g, 5 + k * 7, 3, 4, 4, ['#3a4a5c', '#3a4a5c', '#3a4a5c'][k])
  texto(g, 'terminal — ~/ot-web', AZ / 2, 8, PAL.tenue, 1, 'centro')

  const renglones = renglonesTerminal(t)
  const desde = Math.max(0, renglones.length - VISIBLES)
  renglones.slice(desde).forEach((r, k) => {
    const base = ARRIBA + 8 + k * RENGLON
    let x = 5
    for (const [s, c] of r.partes) x += texto(g, s, x, base, c)
    if (r.barra !== undefined) {
      // La barra de la subida: veinte casilleros.
      const llenos = Math.floor(r.barra * 20)
      for (let i = 0; i < 20; i++) rect(g, x + 6 + i * 5, base - 6, 4, 6, i < llenos ? PAL.verde : '#1a2430')
      texto(g, `${Math.floor(r.barra * 100)}%`, x + 110, base, PAL.texto)
    }
    // El cursor, en el último renglón si es el prompt.
    if (desde + k === renglones.length - 1 && r.partes[0][0] === PROMPT[0][0] && Math.floor(t * 2) % 2 === 0) rect(g, x + 1, base - 7, 5, 8, PAL.crema)
  })
}
