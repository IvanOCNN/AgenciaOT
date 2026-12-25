/**
 * Arma Taragüí, la fuente pixel de las pantallas del estudio, y la deja en
 * public/fonts/pantallas/. La carga `src/scene/pantallas/pincel.ts` con
 * `FontFace`: no depende del CSS del sitio, que desde el 2026-12-17 no la usa.
 *
 *   node scripts/pantallas/fuente-pixel.mjs
 *
 * Los glifos están dibujados acá abajo, en una grilla: mayúsculas de 5×7,
 * minúsculas de 5 de alto con ascendentes y descendentes de 2. Cada píxel son
 * 128 unidades y el eme mide 8 píxeles (1024), así que a 16, 24 o 32 px CSS
 * cada píxel de la fuente cae en 2, 3 o 4 píxeles enteros de pantalla.
 *
 * El TTF se escribe a mano —sin dependencias— y sale empaquetado como WOFF 1
 * con el zlib de Node. Cada glifo es el contorno de sus píxeles soldados, no un
 * cuadrado por píxel: sin costuras entre cuadrados vecinos al suavizar.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const PX = 128
const EME = 8 * PX
const ASCENSO = 10
const DESCENSO = 2
const SALIDA = 'public/fonts/pantallas'

// ── Los glifos ────────────────────────────────────────────────────────────
// Filas de arriba abajo; `base` es la altura de la fila de abajo (0 = línea
// de base, -2 = descendente). El avance es el ancho más un píxel de aire.

const G = new Map()
const def = (c, filas, base = 0, avance) => G.set(c, { filas, base, avance })
const espejo = (filas) => filas.map((f) => [...f].reverse().join(''))
const volteo = (filas) => [...filas].reverse()

// Dígitos: todos de 5, para que los números encolumnen.
def('0', ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'])
def('1', ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'])
def('2', ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'])
def('3', ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'])
def('4', ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'])
def('5', ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'])
def('6', ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'])
def('7', ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'])
def('8', ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'])
def('9', ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'])

const MAY = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
}
for (const [c, f] of Object.entries(MAY)) def(c, f)

// Minúsculas: las de 5 filas van sobre la base; las de 7 llevan ascendente.
const MIN = {
  a: ['.###.', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.####', '#....', '#....', '#....', '.####'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.###.', '#...#', '#####', '#....', '.####'],
  f: ['..##', '.#..', '####', '.#..', '.#..', '.#..', '.#..'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['.#.', '...', '##.', '.#.', '.#.', '.#.', '###'],
  k: ['#...', '#...', '#..#', '#.#.', '##..', '#.#.', '#..#'],
  l: ['##.', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  m: ['####.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  n: ['####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  r: ['#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.####', '#....', '.###.', '....#', '####.'],
  t: ['.#..', '.#..', '####', '.#..', '.#..', '.#..', '..##'],
  u: ['#...#', '#...#', '#...#', '#...#', '.####'],
  v: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  z: ['#####', '...#.', '..#..', '.#...', '#####'],
}
for (const [c, f] of Object.entries(MIN)) def(c, f)
def('g', ['.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.'], -2)
def('j', ['..#', '...', '.##', '..#', '..#', '..#', '..#', '#.#', '.#.'], -2)
def('p', ['####.', '#...#', '#...#', '#...#', '####.', '#....', '#....'], -2)
def('q', ['.####', '#...#', '#...#', '#...#', '.####', '....#', '....#'], -2)
def('y', ['#...#', '#...#', '#...#', '#...#', '.####', '....#', '.###.'], -2)

// Signos.
def(' ', [], 0, 4)
def('!', ['#', '#', '#', '#', '#', '.', '#'])
def('"', ['#.#', '#.#'], 5)
def('#', ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'])
def('$', ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'])
def('%', ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'])
def('&', ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'])
def("'", ['#', '#'], 5)
def('(', ['..#', '.#.', '#..', '#..', '#..', '.#.', '..#'])
def(')', espejo(G.get('(').filas))
def('*', ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'], 1)
def('+', ['..#..', '..#..', '#####', '..#..', '..#..'], 1)
def(',', ['.#', '.#', '#.'], -1)
def('-', ['####'], 3)
def('.', ['#'])
def('/', ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'])
def(':', ['#', '.', '.', '#'], 1)
def(';', ['.#', '..', '..', '.#', '.#', '#.'], -1)
def('<', ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'])
def('=', ['#####', '.....', '#####'], 2)
def('>', espejo(G.get('<').filas))
def('?', ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'])
def('@', ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.####'])
def('[', ['###', '#..', '#..', '#..', '#..', '#..', '###'])
def('\\', espejo(G.get('/').filas))
def(']', espejo(G.get('[').filas))
def('^', ['..#..', '.#.#.', '#...#'], 4)
def('_', ['#####'], -1)
def('`', ['#.', '.#'], 5)
def('{', ['..#', '.#.', '.#.', '#..', '.#.', '.#.', '..#'])
def('|', ['#', '#', '#', '#', '#', '#', '#', '#', '#'], -1)
def('}', espejo(G.get('{').filas))
def('~', ['.##.#', '#..#.'], 3)

// Español: las tildes van encima, con una fila de aire.
const AGUDO5 = ['...#.', '..#..']
const AGUDO3 = ['..#', '.#.']
const DIERESIS = ['.#.#.']
const VIRGULILLA = ['.##.#', '#..#.']
const conMarca = (marca, filas) => [...marca, '.'.repeat(filas[0].length), ...filas]
const SIN_PUNTO = ['##.', '.#.', '.#.', '.#.', '###']
def('á', conMarca(AGUDO5, MIN.a))
def('é', conMarca(AGUDO5, MIN.e))
def('í', conMarca(AGUDO3, SIN_PUNTO))
def('ó', conMarca(AGUDO5, MIN.o))
def('ú', conMarca(AGUDO5, MIN.u))
def('ü', conMarca(DIERESIS, MIN.u))
def('ñ', conMarca(VIRGULILLA, MIN.n))
def('Á', conMarca(AGUDO5, MAY.A))
def('É', conMarca(AGUDO5, MAY.E))
def('Í', conMarca(AGUDO3, MAY.I))
def('Ó', conMarca(AGUDO5, MAY.O))
def('Ú', conMarca(AGUDO5, MAY.U))
def('Ü', conMarca(DIERESIS, MAY.U))
def('Ñ', conMarca(VIRGULILLA, MAY.N))
// Portugués de los juegos. La cedilla ocupa las dos filas de descendente.
const CIRCUNFLEJO = ['..#..', '.#.#.']
for (const [letra, marca] of [
  ['à', espejo(AGUDO5)], ['â', CIRCUNFLEJO], ['ê', CIRCUNFLEJO],
  ['ô', CIRCUNFLEJO], ['ã', VIRGULILLA], ['õ', VIRGULILLA],
]) {
  const base = letra.normalize('NFD')[0]
  def(letra, conMarca(marca, MIN[base]))
  def(letra.toUpperCase(), conMarca(marca, MAY[base.toUpperCase()]))
}
def('ç', [...MIN.c, '...#.', '..#..'], -2)
def('Ç', [...MAY.C, '...#.', '..#..'], -2)
def('¡', volteo(G.get('!').filas), -2)
def('¿', volteo(espejo(G.get('?').filas)), -2)
def('«', ['..#.#', '.#.#.', '#.#..', '.#.#.', '..#.#'])
def('»', espejo(G.get('«').filas))
def('°', ['.#.', '#.#', '.#.'], 4)
def('º', ['.#.', '#.#', '.#.', '...', '###'], 2)
def('ª', ['##.', '.##', '#.#', '...', '###'], 2)
def('²', ['##.', '..#', '.#.', '###'], 3)
def('·', ['#'], 3)
def('×', ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], 1)
def('©', ['.#####.', '#.....#', '#.###.#', '#.#...#', '#.###.#', '#.....#', '.#####.'])

// Tipografía fina y lo que usa la interfaz.
def('–', ['#####'], 3)
def('—', ['#######'], 3, 8)
def('−', ['#####'], 3)
def('‘', ['.#', '#.', '##'], 4)
def('’', ['##', '.#', '#.'], 4)
def('“', ['.#..#', '#..#.', '##.##'], 4)
def('”', ['##.##', '.#..#', '#..#.'], 4)
def('…', ['#.#.#'])
def('€', ['..###', '.#...', '####.', '.#...', '####.', '.#...', '..###'])
def('←', ['..#..', '.#...', '#####', '.#...', '..#..'], 1)
def('→', espejo(G.get('←').filas), 1)
def('↑', ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'])
def('↓', volteo(G.get('↑').filas))
def('↗', ['.####', '...##', '..#.#', '.#..#', '#....'], 1)
def('✕', G.get('×').filas, 1)
def('▶', ['#...', '##..', '###.', '####', '###.', '##..', '#...'])
def('◀', espejo(G.get('▶').filas))
def('■', ['#####', '#####', '#####', '#####', '#####'], 1)

// Bloques y marcos: ocupan la celda entera (6 de ancho, de -2 a 8) y se tocan
// con el vecino, para armar barras y recuadros con texto.
const ALTO_CELDA = ASCENSO + DESCENSO
const celda = (fila) => Array.from({ length: ALTO_CELDA }, (_, k) => fila(ALTO_CELDA - 1 - k))
const bloque = (c, fila) => def(c, celda(fila), -DESCENSO, 6)
bloque('█', () => '######')
bloque('▓', (y) => (y % 2 ? '#.####' : '###.##'))
bloque('▒', (y) => (y % 2 ? '#.#.#.' : '.#.#.#'))
bloque('░', (y) => (y % 2 ? '#.....' : '...#..'))
const MEDIO = 5 // la fila del medio de la celda, contando desde abajo
const marco = (c, arriba, medio, abajo) =>
  bloque(c, (y) => (y > MEDIO ? arriba : y === MEDIO ? medio : abajo))
marco('─', '......', '######', '......')
marco('│', '..#...', '..#...', '..#...')
marco('┌', '......', '..####', '..#...')
marco('┐', '......', '###...', '..#...')
marco('└', '..#...', '..####', '......')
marco('┘', '..#...', '###...', '......')
// Las dobles: dos rayas con una fila (o columna) de aire entre medio.
bloque('═', (y) => (y === MEDIO + 1 || y === MEDIO - 1 ? '######' : '......'))
bloque('║', () => '.#.#..')
bloque('╔', (y) => (y === MEDIO + 1 ? '.#####' : y === MEDIO - 1 ? '.#.###' : y > MEDIO ? '......' : '.#.#..'))
bloque('╗', (y) => (y === MEDIO + 1 ? '####..' : y === MEDIO - 1 ? '##.#..' : y > MEDIO ? '......' : '.#.#..'))
bloque('╚', (y) => (y === MEDIO - 1 ? '.#####' : y === MEDIO + 1 ? '.#.###' : y < MEDIO ? '......' : '.#.#..'))
bloque('╝', (y) => (y === MEDIO - 1 ? '####..' : y === MEDIO + 1 ? '##.#..' : y < MEDIO ? '......' : '.#.#..'))

// ── De píxeles a contornos ────────────────────────────────────────────────

/**
 * El contorno de un grupo de píxeles: cada píxel aporta sus cuatro lados en
 * sentido horario y los lados compartidos se anulan. Lo que queda se encadena
 * en lazos; los huecos salen antihorarios solos, que es lo que pide TrueType.
 */
function contornos(pixeles) {
  const lleno = new Set(pixeles.map(([x, y]) => `${x},${y}`))
  const hay = (x, y) => lleno.has(`${x},${y}`)
  const lados = []
  for (const [x, y] of pixeles) {
    if (!hay(x - 1, y)) lados.push([x, y, x, y + 1])
    if (!hay(x, y + 1)) lados.push([x, y + 1, x + 1, y + 1])
    if (!hay(x + 1, y)) lados.push([x + 1, y + 1, x + 1, y])
    if (!hay(x, y - 1)) lados.push([x + 1, y, x, y])
  }
  const desde = new Map()
  for (const l of lados) {
    const k = `${l[0]},${l[1]}`
    if (!desde.has(k)) desde.set(k, [])
    desde.get(k).push(l)
  }
  const usados = new Set()
  const lazos = []
  for (const inicio of lados) {
    if (usados.has(inicio)) continue
    const lazo = []
    let l = inicio
    while (l && !usados.has(l)) {
      usados.add(l)
      lazo.push([l[0], l[1]])
      const dx = l[2] - l[0]
      const dy = l[3] - l[1]
      const siguientes = desde.get(`${l[2]},${l[3]}`).filter((s) => !usados.has(s))
      // En un vértice donde dos píxeles se tocan en diagonal hay dos salidas:
      // se dobla a la derecha, así cada píxel queda con su propio lazo.
      siguientes.sort((a, b) => giro(dx, dy, a) - giro(dx, dy, b))
      l = siguientes[0]
    }
    lazos.push(sinColineales(lazo))
  }
  return lazos
}
/** 0 a la derecha, 1 derecho, 2 a la izquierda (en coordenadas con y arriba). */
function giro(dx, dy, s) {
  const ex = s[2] - s[0]
  const ey = s[3] - s[1]
  const cruz = dx * ey - dy * ex
  return cruz < 0 ? 0 : cruz === 0 ? 1 : 2
}
function sinColineales(p) {
  return p.filter((v, i) => {
    const a = p[(i - 1 + p.length) % p.length]
    const b = p[(i + 1) % p.length]
    return (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]) !== 0
  })
}

function glifo({ filas, base, avance }) {
  const ancho = Math.max(0, ...filas.map((f) => f.length))
  const pixeles = []
  filas.forEach((f, k) => {
    const y = base + filas.length - 1 - k
    ;[...f].forEach((c, x) => c === '#' && pixeles.push([x, y]))
  })
  const lazos = contornos(pixeles).map((l) => l.map(([x, y]) => [x * PX, y * PX]))
  return { lazos, avance: (avance ?? ancho + 1) * PX }
}

// ── TrueType ──────────────────────────────────────────────────────────────

class Bytes {
  partes = []
  u8(v) { this.partes.push(Buffer.from([v & 0xff])); return this }
  u16(v) { const b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); this.partes.push(b); return this }
  i16(v) { const b = Buffer.alloc(2); b.writeInt16BE(v); this.partes.push(b); return this }
  u32(v) { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); this.partes.push(b); return this }
  tag(t) { this.partes.push(Buffer.from(t, 'latin1')); return this }
  buf(b) { this.partes.push(b); return this }
  get() { return Buffer.concat(this.partes) }
}
const rellenar = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)])
function sumaControl(b) {
  const p = rellenar(b)
  let s = 0
  for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0
  return s
}

// .notdef primero: un rectángulo hueco.
const notdef = { lazos: [
  [[0, -2], [0, 7], [5, 7], [5, -2]].map(([x, y]) => [x * PX, y * PX]),
  [[1, -1], [4, -1], [4, 6], [1, 6]].map(([x, y]) => [x * PX, y * PX]),
], avance: 6 * PX }
const codigos = [...G.keys()].map((c) => c.codePointAt(0)).sort((a, b) => a - b)
const glifos = [notdef, ...codigos.map((cp) => glifo(G.get(String.fromCodePoint(cp))))]

function datosGlifo(g) {
  if (g.lazos.length === 0) return { datos: Buffer.alloc(0), caja: null, puntos: 0 }
  const todos = g.lazos.flat()
  const caja = {
    xMin: Math.min(...todos.map((p) => p[0])), yMin: Math.min(...todos.map((p) => p[1])),
    xMax: Math.max(...todos.map((p) => p[0])), yMax: Math.max(...todos.map((p) => p[1])),
  }
  const b = new Bytes().i16(g.lazos.length).i16(caja.xMin).i16(caja.yMin).i16(caja.xMax).i16(caja.yMax)
  let fin = -1
  for (const l of g.lazos) b.u16((fin += l.length))
  b.u16(0) // sin instrucciones
  for (let i = 0; i < todos.length; i++) b.u8(0x01) // todos sobre la curva, deltas de 16 bits
  let px = 0
  for (const [x] of todos) { b.i16(x - px); px = x }
  let py = 0
  for (const [, y] of todos) { b.i16(y - py); py = y }
  return { datos: rellenar(b.get()), caja, puntos: todos.length }
}
const armados = glifos.map(datosGlifo)

const glyf = Buffer.concat(armados.map((a) => a.datos))
const loca = new Bytes()
let desplazamiento = 0
for (const a of armados) { loca.u32(desplazamiento); desplazamiento += a.datos.length }
loca.u32(desplazamiento)

const cajas = armados.map((a) => a.caja).filter(Boolean)
const total = {
  xMin: Math.min(...cajas.map((c) => c.xMin)), yMin: Math.min(...cajas.map((c) => c.yMin)),
  xMax: Math.max(...cajas.map((c) => c.xMax)), yMax: Math.max(...cajas.map((c) => c.yMax)),
}
const avances = glifos.map((g) => g.avance)

const hmtx = new Bytes()
glifos.forEach((g, i) => hmtx.u16(g.avance).i16(armados[i].caja?.xMin ?? 0))

// 2026-12-17, en segundos desde 1904: la fuente sale igual cada vez.
const FECHA = Math.floor(Date.UTC(2026, 11, 17) / 1000) + 2082844800
const head = new Bytes()
  .u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5)
  .u16(0b1011) // base en y=0, lsb en x=0, ppem entero
  .u16(EME).u32(0).u32(FECHA).u32(0).u32(FECHA)
  .i16(total.xMin).i16(total.yMin).i16(total.xMax).i16(total.yMax)
  .u16(0).u16(8).i16(2).i16(1).i16(0)
  .get()

const hhea = new Bytes()
  .u32(0x00010000).i16(ASCENSO * PX).i16(-DESCENSO * PX).i16(0)
  .u16(Math.max(...avances)).i16(0).i16(Math.min(...glifos.map((g, i) => g.avance - (armados[i].caja?.xMax ?? g.avance))))
  .i16(total.xMax).i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(glifos.length)
  .get()

const maxp = new Bytes()
  .u32(0x00010000).u16(glifos.length)
  .u16(Math.max(...armados.map((a) => a.puntos))).u16(Math.max(...glifos.map((g) => g.lazos.length)))
  .u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0)
  .get()

const promedio = Math.round(avances.slice(1).reduce((a, b) => a + b, 0) / (avances.length - 1))
const os2 = new Bytes()
  .u16(4).i16(promedio).u16(400).u16(5).u16(0)
  .i16(4 * PX).i16(4 * PX).i16(0).i16(PX).i16(4 * PX).i16(4 * PX).i16(0).i16(3 * PX)
  .i16(PX).i16(3 * PX).i16(0)
  .buf(Buffer.from([2, 11, 6, 0, 0, 0, 0, 0, 0, 0])) // panose: texto, sin serifa
  .u32(0b11).u32(0).u32(0).u32(0) // latín básico y suplemento
  .tag('OTWB')
  .u16(0x40 | 0x80) // regular, usar las métricas tipográficas
  .u16(Math.min(...codigos)).u16(Math.min(0xffff, Math.max(...codigos)))
  .i16(ASCENSO * PX).i16(-DESCENSO * PX).i16(0)
  .u16(Math.max(ASCENSO * PX, total.yMax)).u16(Math.max(DESCENSO * PX, -total.yMin))
  .u32(1).u32(0)
  .i16(5 * PX).i16(7 * PX).u16(0).u16(32).u16(0)
  .get()

const NOMBRES = {
  0: '© 2026 OT Web. Dibujada para otweb; uso libre dentro del sitio.',
  1: 'Taragui',
  2: 'Regular',
  3: 'OT Web: Taragui: 2026',
  4: 'Taragui',
  5: 'Version 1.000',
  6: 'Taragui-Regular',
}
const registros = Object.entries(NOMBRES).map(([id, texto]) => ({ id: Number(id), datos: Buffer.from(texto, 'utf16le').swap16() }))
const name = new Bytes().u16(0).u16(registros.length).u16(6 + 12 * registros.length)
let enCadena = 0
for (const r of registros) { name.u16(3).u16(1).u16(0x409).u16(r.id).u16(r.datos.length).u16(enCadena); enCadena += r.datos.length }
for (const r of registros) name.buf(r.datos)

// cmap formato 4: un tramo por corrida de códigos seguidos.
const tramos = []
codigos.forEach((cp, i) => {
  const t = tramos.at(-1)
  if (cp > 0xffff) throw new Error(`fuera del plano básico: ${cp}`)
  if (t && cp === t.fin + 1) t.fin = cp
  else tramos.push({ inicio: cp, fin: cp, glifo: i + 1 })
})
tramos.push({ inicio: 0xffff, fin: 0xffff, glifo: 0, cierre: true })
const n = tramos.length
const potencia = 2 ** Math.floor(Math.log2(n))
const sub = new Bytes().u16(4).u16(16 + 8 * n).u16(0).u16(2 * n).u16(2 * potencia).u16(Math.log2(potencia)).u16(2 * n - 2 * potencia)
for (const t of tramos) sub.u16(t.fin)
sub.u16(0)
for (const t of tramos) sub.u16(t.inicio)
for (const t of tramos) sub.u16(t.cierre ? 1 : t.glifo - t.inicio)
for (let i = 0; i < n; i++) sub.u16(0)
const cmap = new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12).buf(sub.get()).get()

const post = new Bytes().u32(0x00030000).u32(0).i16(-PX).i16(PX).u32(0).u32(0).u32(0).u32(0).u32(0).get()

const tablas = { 'OS/2': os2, cmap, glyf, head, hhea, hmtx: hmtx.get(), loca: loca.get(), maxp, name: name.get(), post }
const etiquetas = Object.keys(tablas).sort()
// La suma de head se toma con checkSumAdjustment en cero, antes de ajustarlo.
const sumas = Object.fromEntries(etiquetas.map((t) => [t, sumaControl(tablas[t])]))

function sfnt() {
  const nt = etiquetas.length
  const p = 2 ** Math.floor(Math.log2(nt))
  const cab = new Bytes().u32(0x00010000).u16(nt).u16(p * 16).u16(Math.log2(p)).u16(nt * 16 - p * 16)
  let off = 12 + 16 * nt
  const cuerpo = []
  for (const t of etiquetas) {
    const d = tablas[t]
    cab.tag(t).u32(sumas[t]).u32(off).u32(d.length)
    cuerpo.push(rellenar(d))
    off += rellenar(d).length
  }
  const fuente = Buffer.concat([cab.get(), ...cuerpo])
  // checkSumAdjustment, con la fuente entera ya armada.
  const ajuste = (0xb1b0afba - sumaControl(fuente)) >>> 0
  const enHead = fuente.indexOf(head)
  fuente.writeUInt32BE(ajuste, enHead + 8)
  tablas.head = fuente.subarray(enHead, enHead + head.length)
  return fuente
}

function woff(ttf) {
  const nt = etiquetas.length
  let off = 44 + 20 * nt
  const dir = new Bytes()
  const cuerpo = []
  for (const t of etiquetas) {
    const d = tablas[t]
    const z = deflateSync(d, { level: 9 })
    const usar = z.length < d.length ? z : d
    dir.tag(t).u32(off).u32(usar.length).u32(d.length).u32(sumas[t])
    cuerpo.push(rellenar(usar))
    off += rellenar(usar).length
  }
  const cab = new Bytes().tag('wOFF').u32(0x00010000).u32(off).u16(nt).u16(0).u32(ttf.length).u16(1).u16(0)
    .u32(0).u32(0).u32(0).u32(0).u32(0)
  return Buffer.concat([cab.get(), dir.get(), ...cuerpo])
}

const ttf = sfnt()
const empaquetada = woff(ttf)
mkdirSync(SALIDA, { recursive: true })
writeFileSync(`${SALIDA}/taragui.woff`, empaquetada)
console.log(`${glifos.length} glifos · ttf ${ttf.length} B · woff ${empaquetada.length} B → ${SALIDA}/taragui.woff`)
if (process.argv.includes('--ttf')) writeFileSync(`${SALIDA}/taragui.ttf`, ttf)
