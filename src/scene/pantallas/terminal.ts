import { borde, dibujarIcono, medir, PAL, pastilla, rect, texto, textoAjustado, type Lienzo } from './pincel'

/**
 * El agente que acompaña al editor: trabaja en el sitio.
 * Alguien le pide algo, y él lee los archivos, busca, propone el cambio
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

/** El lateral muestra el archivo y el resultado esenciales de cada herramienta. */
function partesDelPanel(renglon: Renglon): Renglon['partes'] {
  const partes = renglon.partes
  if (partes.length === 3 && partes[0][0] === '● ' && partes[2][0].startsWith('(')) {
    const nombre = partes[2][0].slice(1, -1).split('/').at(-1) ?? ''
    return [partes[0], [partes[1][0] + ' ', partes[1][1]], [nombre, partes[2][1]]]
  }
  if (partes.length === 2 && partes[0][0].includes('⎿')) {
    return [['⎿ ', partes[0][1]], [partes[1][0].split(' en ')[0], partes[1][1]]]
  }
  if (renglon.fondo === COLOR.pone || renglon.fondo === COLOR.quita) {
    return [[partes[1][0].replace('const ', ''), partes[1][1]]]
  }
  return partes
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

/** El pedido se mantiene visible y las herramientas desplazan su historial. */
export function dibujarAgente(g: Lienzo, t: number, x: number, y: number, w: number, h: number) {
  // La conversación ya está en marcha cuando se abre el estudio.
  const { renglones, entrada, estado, lleva } = agente(t + 11)
  const bordePanel = '#35383f'
  const adentro = x + 6
  const ancho = w - 12
  const abajo = y + h
  rect(g, x, y, w, h, '#1c2026')
  rect(g, x, y, 1, h, bordePanel)
  rect(g, x + 1, y, w - 1, 17, '#272b33')
  dibujarIcono(g, 'chispa1', adentro, y + 2, COLOR.agente, 2)
  texto(g, 'AGENTE', adentro + 16, y + 14, COLOR.agente, 2)

  const ultimo = renglones.map((r) => r.fondo).lastIndexOf(COLOR.pedido)
  const pedido = ultimo >= 0 ? renglones[ultimo].partes[0][0].slice(2) : ''
  const palabras = (entrada || pedido || '¿Qué revisamos?').split(' ')
  const lineas: string[] = []
  for (const palabra of palabras) {
    const previa = lineas.at(-1)
    if (previa && medir(g, previa + ' ' + palabra) <= ancho - 8) lineas[lineas.length - 1] += ' ' + palabra
    else lineas.push(palabra)
  }
  const caja = y + 23
  const altoCaja = 10 + 10 * Math.min(3, lineas.length)
  pastilla(g, adentro, caja, ancho, altoCaja, '#343745')
  lineas.slice(0, 3).forEach((linea, i) => textoAjustado(g, linea, adentro + 4, caja + 10 + i * 10, ancho - 8, PAL.crema))

  // Se reconocen las herramientas por sus puntos y los resultados por el
  // verde/rojo del diff aunque el monitor se vea de lejos.
  const log = renglones.slice(ultimo + 1).filter((r) => r.partes.length > 0)
  const inicio = caja + altoCaja + 8
  const fin = abajo - 39
  const visibles = Math.max(0, Math.floor((fin - inicio) / 10))
  for (const [i, renglon] of log.slice(Math.max(0, log.length - visibles)).entries()) {
    const base = inicio + i * 10 + 7
    if (renglon.fondo) rect(g, adentro, base - 7, ancho, 9, renglon.fondo)
    let cx = adentro + 2
    for (const [s, color] of partesDelPanel(renglon)) {
      const espacio = x + w - 5 - cx
      if (espacio <= 0) break
      cx += textoAjustado(g, s, cx, base, espacio, color)
    }
  }

  const chispa = '✢✻✶✻'[Math.floor(t * 5) % 4]
  if (estado) textoAjustado(g, `${chispa} ${estado}… ${Math.floor(lleva)}s`, adentro, abajo - 31, ancho, COLOR.agente)
  else texto(g, '✓ En contexto', adentro, abajo - 31, PAL.verde)
  rect(g, adentro, abajo - 26, ancho, 20, '#242935')
  borde(g, adentro, abajo - 26, ancho, 20, '#4b5264')
  textoAjustado(g, entrada || 'Pedir cambio', adentro + 4, abajo - 15, ancho - 17, entrada ? PAL.crema : PAL.suave)
  pastilla(g, x + w - 18, abajo - 17, 9, 9, '#ae725c')
  texto(g, '↑', x + w - 14, abajo - 10, '#131519', 1, 'centro')
}
