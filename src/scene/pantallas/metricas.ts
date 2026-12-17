import { ALTO, AZ, azar, marca, miles, PAL, pastilla, rect, texto, type Lienzo } from './pincel'

/**
 * El panel de métricas del sitio, en vivo: cuatro números, las visitas de la
 * última hora corriendo de derecha a izquierda, las páginas más vistas y los
 * pedidos por minuto. Es la pantalla que más se ve —la de adelante en Equipo—,
 * así que la idea grande es una sola: la curva verde.
 */

/** Cada cuánto entra un punto nuevo a la curva, en segundos. */
const PASO = 2.5
const PUNTOS = 34

/** Las visitas por minuto en el punto `n`: una marea lenta y algo de ruido, siempre igual. */
function visitas(n: number) {
  const r = azar(n * 7919 + 13)
  r()
  return 28 + 10 * Math.sin(n * 0.11) + 6 * Math.sin(n * 0.37 + 1) + r() * 9
}

const PAGINAS: [string, number, string][] = [
  ['Inicio', 0.62, PAL.verde],
  ['Servicios', 0.21, PAL.celeste],
  ['Equipo', 0.11, PAL.violeta],
  ['Gamer', 0.06, PAL.amarillo],
]

export function dibujarMetricas(g: Lienzo, t: number) {
  rect(g, 0, 0, AZ, ALTO, PAL.fondo)

  // Arriba: el nombre, el rango y la luz de en vivo.
  rect(g, 0, 0, AZ, 12, PAL.superficie)
  marca(g, 4, 2, 8, PAL.verde)
  texto(g, 'MÉTRICAS', 17, 9, PAL.crema)
  ;['1 H', '24 H', '7 D'].forEach((s, k) => {
    if (k === 0) pastilla(g, 72 + k * 22, 2, 20, 9, PAL.panelClaro)
    texto(g, s, 82 + k * 22, 9, k === 0 ? PAL.crema : PAL.tenue, 1, 'centro')
  })
  texto(g, '● EN VIVO', AZ - 4, 9, Math.floor(t * 1.5) % 2 ? PAL.verde : PAL.verdeOscuro, 1, 'der')

  // Los cuatro números.
  const n = t / PASO
  const hoy = 12_481 + Math.floor(t * 0.7)
  const kpis: [string, string, string, boolean][] = [
    ['VISITAS', miles(hoy), '+8,2%', true],
    ['CONSULTAS', String(37 + Math.floor(t / 47)), '+12%', true],
    ['CARGA', '1,8 s', '-0,3 s', true],
    ['UPTIME', '99,98%', '30 días', false],
  ]
  kpis.forEach(([nombre, valor, delta, sube], k) => {
    const x = 4 + k * 63
    rect(g, x, 15, 60, 29, PAL.superficie)
    texto(g, nombre, x + 4, 24, PAL.tenue)
    texto(g, valor, x + 4, 34, PAL.crema)
    texto(g, delta, x + 4, 42, sube ? PAL.verde : PAL.suave)
  })

  // La curva de la última hora.
  const cx = 4
  const cy = 48
  const cw = 170
  const ch = 54
  rect(g, cx, cy, cw, ch, PAL.superficie)
  texto(g, 'VISITAS / MIN', cx + 4, cy + 9, PAL.tenue)
  for (let k = 1; k < 4; k++) rect(g, cx + 2, cy + 12 + k * 10, cw - 4, 1, '#152030')
  const base = Math.floor(n)
  const corre = n - base
  const paso = (cw - 8) / (PUNTOS - 2)
  const alto = (v: number) => cy + ch - 4 - (v / 56) * (ch - 18)
  let previo: [number, number] | null = null
  for (let k = 0; k < PUNTOS; k++) {
    const x = cx + 4 + (k - corre) * paso
    const y = alto(visitas(base + k))
    if (x < cx + 2) continue
    // El área: una columna por punto, de la curva para abajo.
    rect(g, x, y, Math.ceil(paso), cy + ch - 2 - y, '#0a3a2e')
    if (previo) {
      g.strokeStyle = PAL.verde
      g.lineWidth = 1.5
      g.beginPath()
      g.moveTo(previo[0], previo[1])
      g.lineTo(x, y)
      g.stroke()
    }
    previo = [x, y]
  }
  if (previo) {
    rect(g, previo[0] - 2, previo[1] - 2, 5, 5, PAL.verde)
    rect(g, previo[0] - 1, previo[1] - 1, 3, 3, PAL.crema)
    texto(g, String(Math.round(visitas(base + PUNTOS - 1))), previo[0] - 4, previo[1] - 4, PAL.crema, 1, 'der')
  }

  // Las páginas más vistas.
  rect(g, 178, 48, 74, 54, PAL.superficie)
  texto(g, 'PÁGINAS', 182, 57, PAL.tenue)
  PAGINAS.forEach(([nombre, parte, color], k) => {
    const y = 59 + k * 11
    texto(g, nombre, 182, y + 7, PAL.texto)
    texto(g, `${Math.round(parte * 100)}%`, 249, y + 7, PAL.suave, 1, 'der')
    rect(g, 182, y + 9, 66, 1, '#152030')
    rect(g, 182, y + 9, Math.max(2, Math.round(66 * parte)), 1, color)
  })

  // Los pedidos por minuto, en barras.
  rect(g, 4, 105, 248, 20, PAL.superficie)
  texto(g, 'PEDIDOS', 8, 118, PAL.tenue)
  for (let k = 0; k < 40; k++) {
    const r = azar((base + k) * 31 + 5)
    const h = 3 + Math.round((0.35 + 0.65 * r()) * 11)
    rect(g, 58 + k * 4.8, 122 - h, 3, h, k === 39 ? PAL.verde : '#1f6b55')
  }
}
