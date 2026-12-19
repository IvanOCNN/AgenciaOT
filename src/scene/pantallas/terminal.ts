import { ALTO, AZ, PAL, rect, texto, type Lienzo } from './pincel'

/**
 * La terminal de la MacBook del escritorio vacío: un agente de IA trabajando en el
 * sitio. Alguien le pide algo, y él lee los archivos, busca, propone el cambio
 * con su diff, corre los tests y cuenta qué quedó. Tres pedidos, en bucle.
 *
 * Los archivos que nombra son de este repo; lo que hace con ellos, inventado.
 */

type Cambio = [signo: '+' | '-', renglon: number, texto: string]
type Paso =
  | { pide: string }
  | { piensa: number }
  | { usa: string; con: string; verbo: string; sale: string; dura: number; diff?: Cambio[] }
  | { dice: string[] }
  | { pausa: number }

const TAREAS: Paso[][] = [
  [
    { pide: 'que la radio muestre seis temas' },
    { piensa: 1.4 },
    { usa: 'Leer', con: 'pantallas/musica.ts', verbo: 'Leyendo', sale: '176 renglones', dura: 1.6 },
    { usa: 'Buscar', con: '"FILAS"', verbo: 'Buscando', sale: '2 coincidencias en 1 archivo', dura: 1.8 },
    {
      usa: 'Editar',
      con: 'pantallas/musica.ts',
      verbo: 'Editando',
      sale: 'cambió 1 renglón',
      dura: 2.6,
      diff: [
        ['-', 42, 'const FILAS = 4'],
        ['+', 42, 'const FILAS = 6'],
      ],
    },
    { usa: 'Correr', con: 'pnpm test', verbo: 'Probando', sale: '✓ 505 tests pasan (7,1 s)', dura: 4.2 },
    { dice: ['Listo: la lista muestra seis temas', 'y marca en verde el que suena.'] },
    { pausa: 6 },
  ],
  [
    { pide: 'el equipo no entra en celular' },
    { piensa: 1.8 },
    { usa: 'Leer', con: 'src/sitio/Equipo.tsx', verbo: 'Leyendo', sale: '118 renglones', dura: 1.5 },
    { usa: 'Buscar', con: '"gap"', verbo: 'Buscando', sale: '6 coincidencias en 3 archivos', dura: 2 },
    {
      usa: 'Editar',
      con: 'src/index.css',
      verbo: 'Editando',
      sale: 'cambió 1 renglón',
      dura: 2.8,
      diff: [
        ['-', 398, 'gap: 24px;'],
        ['+', 398, 'gap: clamp(8px, 2vw, 24px);'],
      ],
    },
    { usa: 'Correr', con: 'pnpm run build', verbo: 'Compilando', sale: '✓ listo en 9,4 s', dura: 4.6 },
    { dice: ['Ya entra desde 360 px de ancho.', 'Lo probé a 390 × 844.'] },
    { pausa: 6 },
  ],
  [
    { pide: 'subilo a producción' },
    { piensa: 1.2 },
    { usa: 'Correr', con: 'pnpm run lint', verbo: 'Revisando', sale: '✓ sin errores', dura: 2.4 },
    { usa: 'Correr', con: 'pnpm test', verbo: 'Probando', sale: '✓ 505 tests pasan (7,1 s)', dura: 4.2 },
    { usa: 'Correr', con: 'git push origin fabri', verbo: 'Subiendo', sale: 'a41c9e2 → fabri', dura: 2.2 },
    { usa: 'Correr', con: 'ot deploy --prod', verbo: 'Publicando', sale: '✓ publicado en otweb.com.ar', dura: 5 },
    { dice: ['Publicado: producción ya sirve', 'el commit a41c9e2.'] },
    { pausa: 8 },
  ],
]

/** Pulsaciones por segundo de quien le escribe al agente, y letras por segundo del agente. */
const TIPEO = 9
const DICTADO = 38
const largo = (renglones: string[]) => renglones.reduce((s, r) => s + r.length, 0)
const dura = (p: Paso) =>
  'pide' in p ? p.pide.length / TIPEO + 0.6 : 'piensa' in p ? p.piensa : 'usa' in p ? p.dura : 'dice' in p ? largo(p.dice) / DICTADO + 0.4 : p.pausa
export const CICLO = TAREAS.flat().reduce((s, p) => s + dura(p), 0)

const COLOR = {
  fondo: '#0e0e11',
  barra: '#1c1c20',
  agente: '#d97757',
  pedido: '#1d1d22',
  quita: '#3d1a1f',
  pone: '#12301f',
  rojo: '#ff8f98',
  verde: '#7ee2a8',
}

interface Renglon {
  partes: [string, string][]
  fondo?: string
}

/** Lo que muestra la terminal a los `t` segundos. */
export function agente(t: number) {
  const renglones: Renglon[] = [
    {
      partes: [
        ['✻ ', COLOR.agente],
        ['Agente de OT Web', PAL.crema],
      ],
    },
    { partes: [['  ~/ot-web · rama fabri', PAL.tenue]] },
    { partes: [] },
  ]
  let resto = t % CICLO
  /** Lo que se está tipeando en la caja, qué hace el agente y desde cuándo. */
  let entrada = ''
  let estado: string | null = null
  let lleva = 0

  recorrido: for (const tarea of TAREAS) {
    lleva = 0
    for (const p of tarea) {
      const d = dura(p)
      const termino = resto >= d
      if ('pide' in p) {
        if (termino) renglones.push({ partes: [['> ' + p.pide, PAL.crema]], fondo: COLOR.pedido }, { partes: [] })
        else entrada = p.pide.slice(0, Math.floor(resto * TIPEO))
      } else if ('piensa' in p) {
        if (!termino) estado = 'Pensando'
      } else if ('usa' in p) {
        // El punto late mientras la herramienta corre y queda verde al volver.
        const punto = termino ? PAL.verde : Math.floor(resto * 3) % 2 ? PAL.tenue : PAL.crema
        renglones.push({
          partes: [
            ['● ', punto],
            [p.usa, PAL.crema],
            [`(${p.con})`, PAL.suave],
          ],
        })
        if (termino) {
          renglones.push({
            partes: [
              ['  ⎿ ', PAL.tenue],
              [p.sale, p.sale.startsWith('✓') ? PAL.verde : PAL.suave],
            ],
          })
          for (const [signo, n, cambio] of p.diff ?? [])
            renglones.push({
              partes: [
                [`   ${String(n).padStart(4)} `, PAL.tenue],
                [`${signo} ${cambio}`, signo === '+' ? COLOR.verde : COLOR.rojo],
              ],
              fondo: signo === '+' ? COLOR.pone : COLOR.quita,
            })
        } else estado = p.verbo
      } else if ('dice' in p) {
        // Lo que cuenta sale de a letras, como cuando escribe.
        let letras = termino ? Infinity : Math.floor(resto * DICTADO)
        p.dice.forEach((r, i) => {
          if (letras <= 0) return
          renglones.push({
            partes: [
              [i === 0 ? '● ' : '  ', PAL.crema],
              [r.slice(0, letras), PAL.texto],
            ],
          })
          letras -= r.length
        })
        if (!termino) estado = 'Escribiendo'
      }
      if (!termino) break recorrido
      resto -= d
      if (!('pide' in p)) lleva += d
    }
    renglones.push({ partes: [] })
  }
  return { renglones, entrada, estado, lleva: lleva + (estado ? resto : 0) }
}

const RENGLON = 9
const ARRIBA = 12
const VISIBLES = 8
const CAJA = 100

export function dibujarTerminal(g: Lienzo, t: number) {
  rect(g, 0, 0, AZ, ALTO, COLOR.fondo)
  rect(g, 0, 0, AZ, ARRIBA - 2, COLOR.barra)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((color, k) => rect(g, 5 + k * 7, 3, 4, 4, color))
  texto(g, 'agente — ~/ot-web', AZ / 2, 8, PAL.tenue, 1, 'centro')

  const { renglones, entrada, estado, lleva } = agente(t)
  // Un renglón vacío al final no gasta lugar.
  while (renglones.length && renglones[renglones.length - 1].partes.length === 0) renglones.pop()
  renglones.slice(Math.max(0, renglones.length - VISIBLES)).forEach((r, k) => {
    const base = ARRIBA + 8 + k * RENGLON
    if (r.fondo) rect(g, r.fondo === COLOR.pedido ? 0 : 22, base - 8, AZ, RENGLON, r.fondo)
    let x = 4
    for (const [s, c] of r.partes) x += texto(g, s, x, base, c)
  })

  // Qué está haciendo, con la chispa que gira, los segundos y lo que lleva leído.
  if (estado) {
    const chispa = '✢✻✶✻'[Math.floor(t * 5) % 4]
    const x = 4 + texto(g, `${chispa} ${estado}… `, 4, CAJA - 4, COLOR.agente)
    texto(g, `(${Math.floor(lleva)} s · ↓ ${(0.4 + lleva * 0.21).toFixed(1).replace('.', ',')}k tokens)`, x, CAJA - 4, PAL.tenue)
  }

  // La caja donde se le escribe.
  rect(g, 4, CAJA, AZ - 8, 1, '#4a4a55')
  rect(g, 4, CAJA + 13, AZ - 8, 1, '#4a4a55')
  rect(g, 3, CAJA + 1, 1, 12, '#4a4a55')
  rect(g, AZ - 4, CAJA + 1, 1, 12, '#4a4a55')
  const x = 8 + texto(g, '> ', 8, CAJA + 10, PAL.suave)
  const ancho = texto(g, entrada, x, CAJA + 10, PAL.crema)
  if (!estado && Math.floor(t * 2) % 2 === 0) rect(g, x + ancho + 1, CAJA + 3, 5, 8, PAL.crema)
  texto(g, '? atajos', 5, ALTO - 3, PAL.tenue)
  texto(g, '▷▷ acepta ediciones', AZ - 5, ALTO - 3, PAL.violeta, 1, 'der')
}
