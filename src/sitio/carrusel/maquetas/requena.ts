import {
  auditoria,
  conversaciones,
  embudo,
  panelDelDia,
  presupuestos,
  vendedor,
  vendedores,
  type Etapa,
  type Provincia,
} from '../../../data/maquetas/requena'

/**
 * La maqueta del CRM de Repuestos Requena, dibujada en canvas 2D con los datos
 * inventados de `data/maquetas/requena.ts`: cuatro pantallas que van de fondo
 * en su tarjeta del carrusel. Se dibuja en una vista lógica de ANCHO × ALTO,
 * la proporción del hueco de la tarjeta debajo de la barra.
 */

export const ANCHO = 1040
export const ALTO = 638

const FUENTE = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif'
const FONDO = '#f4f6fa'
const BLANCO = '#ffffff'
const BORDE = '#e2e6ee'
const TINTA = '#0f1b2d'
const GRIS = '#5b6678'
const SUAVE = '#8a94a6'
const AZUL = '#1f6feb'
const AZUL_SUAVE = '#e8f0fe'
const VERDE = '#1a7f4b'
const VERDE_SUAVE = '#e2f5ea'
const NARANJA = '#a85a00'
const NARANJA_SUAVE = '#fdf0dc'
const ROJO = '#c62828'
const ROJO_SUAVE = '#fde8e8'
const VIOLETA = '#6f3fc8'
const VIOLETA_SUAVE = '#efe8fb'
const NOCHE = '#11233f'

type G = CanvasRenderingContext2D

const COLOR_ETAPA: Record<Etapa, [string, string]> = {
  Nuevo: [AZUL, AZUL_SUAVE],
  Cotizando: [NARANJA, NARANJA_SUAVE],
  Presupuestado: [VIOLETA, VIOLETA_SUAVE],
  Ganado: [VERDE, VERDE_SUAVE],
  Perdido: [ROJO, ROJO_SUAVE],
}
const COLOR_PROVINCIA: Record<Provincia, [string, string]> = {
  Chaco: [VERDE, VERDE_SUAVE],
  Corrientes: [AZUL, AZUL_SUAVE],
  Formosa: [ROJO, ROJO_SUAVE],
}

const pesos = (n: number) => '$ ' + n.toLocaleString('es-AR')

// ── Piezas ──────────────────────────────────────────────────────────────────

function caja(g: G, x: number, y: number, w: number, h: number, r: number, fondo: string | null, borde: string | null = null) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  if (fondo) {
    g.fillStyle = fondo
    g.fill()
  }
  if (borde) {
    g.strokeStyle = borde
    g.lineWidth = 1
    g.stroke()
  }
}

interface Letra {
  t?: number
  p?: number
  c?: string
  al?: CanvasTextAlign
  max?: number
}

/** Un renglón; si no entra en `max`, se corta con puntos suspensivos. */
function txt(g: G, s: string, x: number, y: number, { t = 12, p = 400, c = TINTA, al = 'left', max }: Letra = {}) {
  g.font = `${p} ${t}px ${FUENTE}`
  g.fillStyle = c
  g.textAlign = al
  let r = s
  if (max && g.measureText(r).width > max) {
    while (r.length > 1 && g.measureText(r + '…').width > max) r = r.slice(0, -1)
    r = r.trimEnd() + '…'
  }
  g.fillText(r, x, y)
  g.textAlign = 'left'
  return g.measureText(r).width
}

/** Una píldora con texto; `y` es el borde de arriba. Devuelve el ancho. */
function chip(g: G, s: string, x: number, y: number, color: string, fondo: string, t = 10.5, punto = false) {
  g.font = `600 ${t}px ${FUENTE}`
  const extra = punto ? 9 : 0
  const w = g.measureText(s).width + 14 + extra
  const h = t + 9
  caja(g, x, y, w, h, h / 2, fondo)
  if (punto) {
    g.fillStyle = color
    g.beginPath()
    g.arc(x + 9, y + h / 2, 2.6, 0, Math.PI * 2)
    g.fill()
  }
  txt(g, s, x + 7 + extra, y + h / 2 + t * 0.36, { t, p: 600, c: color })
  return w
}

function boton(g: G, s: string, x: number, y: number, primario = false, t = 11) {
  g.font = `600 ${t}px ${FUENTE}`
  const w = g.measureText(s).width + 22
  caja(g, x, y, w, t + 15, 6, primario ? AZUL : BLANCO, primario ? null : BORDE)
  txt(g, s, x + 11, y + (t + 15) / 2 + t * 0.36, { t, p: 600, c: primario ? BLANCO : TINTA })
  return w
}

function avatar(g: G, x: number, y: number, r: number, iniciales: string, color = AZUL, anillo: string | null = null) {
  if (anillo) {
    g.strokeStyle = anillo
    g.lineWidth = 2
    g.beginPath()
    g.arc(x, y, r + 3, 0, Math.PI * 2)
    g.stroke()
  }
  g.fillStyle = color
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
  txt(g, iniciales, x, y + r * 0.36, { t: r * 0.85, p: 700, c: BLANCO, al: 'center' })
}

const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

/** El logo: el cuadrado azul con la camioneta. */
function logo(g: G, x: number, y: number, s: number) {
  caja(g, x, y, s, s, s * 0.26, AZUL)
  const u = s / 10
  g.fillStyle = BLANCO
  g.beginPath()
  g.roundRect(x + 1.8 * u, y + 2.6 * u, 4.4 * u, 4 * u, 0.7 * u)
  g.moveTo(x + 6.6 * u, y + 3.8 * u)
  g.lineTo(x + 7.6 * u, y + 3.8 * u)
  g.lineTo(x + 8.4 * u, y + 5 * u)
  g.lineTo(x + 8.4 * u, y + 6.6 * u)
  g.lineTo(x + 6.6 * u, y + 6.6 * u)
  g.closePath()
  g.fill()
  for (const cx of [3.4, 7.2]) {
    g.beginPath()
    g.arc(x + cx * u, y + 7 * u, 1.25 * u, 0, Math.PI * 2)
    g.fillStyle = AZUL
    g.fill()
    g.beginPath()
    g.arc(x + cx * u, y + 7 * u, 0.8 * u, 0, Math.PI * 2)
    g.fillStyle = BLANCO
    g.fill()
  }
}

/** Los íconos de la barra lateral, de trazo, en una caja de 18. */
const ICONOS: ((g: G) => void)[] = [
  (g) => {
    g.roundRect(1, 2, 16, 11, 3)
    g.moveTo(5, 13)
    g.lineTo(4, 17)
    g.lineTo(9, 13)
  },
  (g) => {
    g.roundRect(1, 3, 16, 12, 2)
    g.moveTo(4, 7)
    g.lineTo(8, 7)
    g.moveTo(4, 11)
    g.lineTo(12, 11)
  },
  (g) => {
    g.moveTo(10, 1)
    g.lineTo(3, 10)
    g.lineTo(9, 10)
    g.lineTo(8, 17)
    g.lineTo(15, 8)
    g.lineTo(9, 8)
    g.closePath()
  },
  (g) => {
    g.moveTo(3, 1)
    g.lineTo(11, 1)
    g.lineTo(15, 5)
    g.lineTo(15, 17)
    g.lineTo(3, 17)
    g.closePath()
  },
  (g) => {
    g.arc(9, 9, 7.5, 0, Math.PI * 2)
    g.moveTo(9, 4.5)
    g.lineTo(9, 9)
    g.lineTo(12, 11)
  },
  (g) => {
    g.roundRect(1, 3, 16, 14, 2)
    g.moveTo(1, 7.5)
    g.lineTo(17, 7.5)
    g.moveTo(5, 1)
    g.lineTo(5, 4)
    g.moveTo(13, 1)
    g.lineTo(13, 4)
  },
  (g) => {
    g.moveTo(2, 16)
    g.lineTo(16, 16)
    for (const [x, h] of [[4, 6], [8, 11], [12, 8]]) {
      g.moveTo(x, 15)
      g.lineTo(x, 15 - h)
    }
  },
  (g) => {
    g.moveTo(1, 14)
    g.lineTo(7, 8)
    g.lineTo(10, 11)
    g.lineTo(17, 4)
    g.moveTo(12, 4)
    g.lineTo(17, 4)
    g.lineTo(17, 9)
  },
  (g) => {
    g.moveTo(9, 1)
    g.lineTo(16, 5)
    g.lineTo(16, 13)
    g.lineTo(9, 17)
    g.lineTo(2, 13)
    g.lineTo(2, 5)
    g.closePath()
    g.moveTo(2, 5)
    g.lineTo(9, 9)
    g.lineTo(16, 5)
    g.moveTo(9, 9)
    g.lineTo(9, 17)
  },
  (g) => {
    g.arc(7, 6, 3.5, 0, Math.PI * 2)
    g.moveTo(1, 17)
    g.arc(7, 17, 6, Math.PI, 0)
    g.moveTo(13, 2.8)
    g.arc(12.5, 6, 3.2, -Math.PI / 2, Math.PI / 2)
    g.moveTo(14, 11.5)
    g.quadraticCurveTo(17, 13, 17, 17)
  },
]

/** La barra lateral angosta, con el ícono de la pantalla marcado. */
function lateral(g: G, activo: number) {
  g.fillStyle = BLANCO
  g.fillRect(0, 0, 56, ALTO)
  g.fillStyle = BORDE
  g.fillRect(56, 0, 1, ALTO)
  logo(g, 11, 12, 34)
  ICONOS.forEach((dibujar, k) => {
    const y = 74 + k * 44
    if (k === activo) {
      caja(g, 8, y - 9, 40, 36, 8, AZUL_SUAVE)
      g.fillStyle = AZUL
      g.fillRect(0, y - 9, 3, 36)
    }
    g.save()
    g.translate(19, y)
    g.beginPath()
    dibujar(g)
    g.strokeStyle = k === activo ? AZUL : '#3b4657'
    g.lineWidth = 1.6
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.stroke()
    g.restore()
  })
  avatar(g, 28, ALTO - 30, 14, 'LB', AZUL)
}

function encabezado(g: G, titulo: string, x: number, y: number, al?: string) {
  const w = txt(g, titulo, x, y, { t: 21, p: 700 })
  if (al) txt(g, al, x + w + 12, y - 1, { t: 11, c: GRIS })
}

function rotulo(g: G, s: string, x: number, y: number, c = GRIS) {
  g.letterSpacing = '0.4px'
  txt(g, s, x, y, { t: 9.5, p: 700, c })
  g.letterSpacing = '0px'
}

// ── Pantallas ───────────────────────────────────────────────────────────────

function pantallaConversaciones(g: G) {
  lateral(g, 0)
  const abierta = conversaciones[0]

  // La bandeja.
  const x0 = 57
  const w0 = 296
  g.fillStyle = BLANCO
  g.fillRect(x0, 0, w0, ALTO)
  g.fillStyle = BORDE
  g.fillRect(x0 + w0, 0, 1, ALTO)
  const x = x0 + 16
  txt(g, 'Conversaciones', x, 34, { t: 20, p: 700 })
  chip(g, '✦ IA encendida', x + 172, 19, VIOLETA, VIOLETA_SUAVE, 10)
  const total = Object.values(embudo).reduce((a, b) => a + b, 0)
  txt(g, `${total} conversaciones`, x, 54, { t: 11.5, c: GRIS })
  const wr = chip(g, `◷ Respuesta prom. hoy  ${panelDelDia.respuestaPromedioMin} min`, x, 66, ROJO, ROJO_SUAVE, 10.5)
  chip(g, `Posibles ventas  ${panelDelDia.calientesEsperando}`, x + wr + 6, 66, AZUL, AZUL_SUAVE, 10.5)
  caja(g, x, 98, w0 - 32, 30, 7, FONDO)
  txt(g, '⌕  Buscar cliente, teléfono, mensaje o nota…', x + 12, 117, { t: 11.5, c: SUAVE })

  rotulo(g, 'EMBUDO', x, 150)
  const etapas = Object.keys(embudo) as Etapa[]
  g.font = `600 10px ${FUENTE}`
  const anchos = etapas.map((e) => g.measureText(e).width)
  const hueco = (w0 - 32 - anchos.reduce((a, b) => a + b, 0)) / (etapas.length - 1)
  let cx = x
  etapas.forEach((e, k) => {
    const col = anchos[k] + hueco
    txt(g, e, cx, 170, { t: 10, p: 600, c: TINTA })
    txt(g, String(embudo[e]), cx, 193, { t: 17, p: 700, c: COLOR_ETAPA[e][0] })
    g.fillStyle = '#e8ebf1'
    g.fillRect(cx, 200, col - 12, 3)
    g.fillStyle = COLOR_ETAPA[e][0]
    g.fillRect(cx, 200, (col - 12) * Math.min(1, embudo[e] / 112), 3)
    cx += col
  })

  caja(g, x, 214, 160, 26, 6, FONDO)
  caja(g, x + 3, 217, 46, 20, 5, BLANCO, BORDE)
  txt(g, 'Todas', x + 11, 231, { t: 10.5, p: 600 })
  txt(g, 'No leídas', x + 57, 231, { t: 10.5, c: GRIS })
  txt(g, 'Leídas', x + 114, 231, { t: 10.5, c: GRIS })
  txt(g, '⚲ Filtros', x + w0 - 32, 231, { t: 10.5, c: GRIS, al: 'right' })

  conversaciones.slice(0, 5).forEach((c, k) => {
    const y = 252 + k * 76
    if (c === abierta) caja(g, x0 + 6, y - 4, w0 - 12, 72, 8, '#f1f5ff')
    if (c.sinLeer > 0) {
      g.fillStyle = c.etapa === 'Nuevo' ? AZUL : NARANJA
      g.fillRect(x0 + 6, y, 3, 62)
    }
    avatar(g, x + 18, y + 22, 16, iniciales(c.cliente), c.ads ? '#e8863a' : '#4b5a70', c.ads ? '#f2b27a' : null)
    const nombre = x + 44
    const wn = txt(g, c.cliente, nombre, y + 16, { t: 12.5, p: 700 })
    if (c.ads) chip(g, 'Ads', nombre + wn + 6, y + 4, '#3b4657', '#eceff4', 9)
    const ultimo = c.mensajes[c.mensajes.length - 1]
    txt(g, ultimo.hora, x0 + w0 - 16, y + 16, { t: 10.5, c: GRIS, al: 'right' })
    const quien = ultimo.de === 'cliente' ? '' : ultimo.de === 'ia' ? 'IA: ' : vendedor(c.vendedor).nombre.split(' ')[0] + ': '
    txt(g, quien + ultimo.texto, nombre, y + 34, { t: 11, c: GRIS, max: w0 - 100 })
    if (c.sinLeer > 0) {
      g.fillStyle = AZUL
      g.beginPath()
      g.arc(x0 + w0 - 24, y + 31, 8, 0, Math.PI * 2)
      g.fill()
      txt(g, String(c.sinLeer), x0 + w0 - 24, y + 35, { t: 10, p: 700, c: BLANCO, al: 'center' })
    }
    const w1 = chip(g, 'En atención', nombre, y + 44, VERDE, VERDE_SUAVE, 9.5)
    chip(g, c.etapa, nombre + w1 + 6, y + 44, ...COLOR_ETAPA[c.etapa], 9.5, true)
  })

  // El chat abierto.
  const x1 = x0 + w0 + 1
  const w1 = 470
  g.fillStyle = BLANCO
  g.fillRect(x1, 0, w1, 64)
  g.fillStyle = BORDE
  g.fillRect(x1, 64, w1, 1)
  avatar(g, x1 + 30, 32, 17, iniciales(abierta.cliente), '#4b5a70', '#e8863a')
  txt(g, abierta.cliente, x1 + 56, 27, { t: 14, p: 700 })
  const wt = txt(g, abierta.telefono, x1 + 56, 46, { t: 11, c: GRIS })
  chip(g, abierta.provincia, x1 + 62 + wt, 35, ...COLOR_PROVINCIA[abierta.provincia], 9.5, true)
  let bx = x1 + w1 - 14 - medirBoton(g, 'Presupuesto IA')
  boton(g, 'Presupuesto IA', bx, 18, true)
  bx -= medirBoton(g, '▸ Reanudar IA') + 6
  boton(g, '▸ Reanudar IA', bx, 18)

  const derecha = x1 + w1 - 18
  let y = 90
  txt(g, abierta.vehiculo + ' · consulta desde Meta Ads', x1 + w1 / 2, y, { t: 10.5, c: SUAVE, al: 'center' })
  y += 18
  for (const m of abierta.mensajes) {
    const cliente = m.de === 'cliente'
    g.font = `${cliente ? 400 : 500} 12.5px ${FUENTE}`
    const ancho = Math.min(300, g.measureText(m.texto).width + 26)
    const lineas = partir(g, m.texto, ancho - 26)
    const alto = 18 + lineas.length * 17 + (cliente ? 0 : 16)
    if (m.auditoria) {
      const bien = m.auditoria === 'bien'
      txt(g, 'Auditoría IA ·', derecha - (bien ? 34 : 82), y + 9, { t: 10, c: GRIS, al: 'right' })
      txt(g, bien ? 'Bien' : 'Para corregir', derecha, y + 9, { t: 10, p: 700, c: bien ? VERDE : ROJO, al: 'right' })
      y += 16
    }
    const bx2 = cliente ? x1 + 18 : derecha - ancho
    const fondo = cliente ? BLANCO : m.de === 'ia' ? VIOLETA : AZUL
    caja(g, bx2, y, ancho, alto, 12, fondo, cliente ? BORDE : null)
    let ty = y + 21
    if (!cliente) {
      txt(g, m.de === 'ia' ? '✦ Respuesta de la IA' : vendedor(abierta.vendedor).nombre, bx2 + 13, ty - 1, { t: 10.5, p: 700, c: BLANCO })
      ty += 16
    }
    for (const l of lineas) {
      txt(g, l, bx2 + 13, ty, { t: 12.5, p: cliente ? 400 : 500, c: cliente ? TINTA : BLANCO })
      ty += 17
    }
    txt(g, m.hora + (cliente ? '' : '  ✓✓'), cliente ? bx2 + 2 : derecha, y + alto + 13, { t: 9.5, c: SUAVE, al: cliente ? 'left' : 'right' })
    y += alto + 24
  }
  // Escribiendo, y el compositor.
  caja(g, x1 + 18, y, 54, 26, 13, BLANCO, BORDE)
  for (let k = 0; k < 3; k++) {
    g.fillStyle = SUAVE
    g.beginPath()
    g.arc(x1 + 33 + k * 12, y + 13, 3, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = BLANCO
  g.fillRect(x1, ALTO - 58, w1, 58)
  g.fillStyle = BORDE
  g.fillRect(x1, ALTO - 58, w1, 1)
  caja(g, x1 + 46, ALTO - 44, w1 - 108, 32, 16, FONDO)
  txt(g, 'Atendida por ' + vendedor(abierta.vendedor).nombre, x1 + 62, ALTO - 24, { t: 11.5, c: SUAVE })
  g.fillStyle = AZUL
  g.beginPath()
  g.arc(x1 + w1 - 36, ALTO - 28, 16, 0, Math.PI * 2)
  g.fill()
  txt(g, '➤', x1 + w1 - 36, ALTO - 23, { t: 13, c: BLANCO, al: 'center' })
  txt(g, '☺', x1 + 26, ALTO - 22, { t: 16, c: SUAVE, al: 'center' })

  // Los datos del contacto.
  const x2 = x1 + w1
  g.fillStyle = BORDE
  g.fillRect(x2, 0, 1, ALTO)
  const w2 = ANCHO - x2
  rotulo(g, 'DATOS DEL CONTACTO', x2 + 16, 30)
  txt(g, '✕', ANCHO - 16, 31, { t: 12, c: GRIS, al: 'right' })
  caja(g, x2 + 12, 46, w2 - 24, 150, 10, BLANCO, BORDE)
  avatar(g, x2 + w2 / 2, 86, 26, iniciales(abierta.cliente), NOCHE)
  txt(g, abierta.cliente, x2 + w2 / 2, 134, { t: 13.5, p: 700, al: 'center' })
  txt(g, abierta.telefono, x2 + w2 / 2, 153, { t: 11, c: GRIS, al: 'center' })
  g.font = `600 9.5px ${FUENTE}`
  const wp = g.measureText(abierta.provincia).width + 23
  chip(g, abierta.provincia, x2 + (w2 - wp) / 2, 164, ...COLOR_PROVINCIA[abierta.provincia], 9.5, true)

  caja(g, x2 + 12, 208, w2 - 24, 74, 10, BLANCO, BORDE)
  rotulo(g, 'VEHÍCULO', x2 + 26, 230)
  txt(g, abierta.vehiculo, x2 + 26, 252, { t: 12.5, p: 600 })
  txt(g, 'Kit de distribución · con bomba', x2 + 26, 270, { t: 10.5, c: GRIS })

  caja(g, x2 + 12, 294, w2 - 24, 160, 10, BLANCO, BORDE)
  const filas: [string, () => void][] = [
    ['ESTADO', () => chip(g, 'En atención', ANCHO - 28 - medir(g, 'En atención', 9.5, true), 0, VERDE, VERDE_SUAVE, 9.5, true)],
    ['CLASIFICAR', () => chip(g, abierta.etapa, ANCHO - 28 - medir(g, abierta.etapa, 9.5, true), 0, ...COLOR_ETAPA[abierta.etapa], 9.5, true)],
    ['FASE', () => chip(g, 'Con seguimiento', ANCHO - 28 - medir(g, 'Con seguimiento', 9.5, true), 0, VIOLETA, VIOLETA_SUAVE, 9.5, true)],
    ['ASIGNADO A', () => chip(g, vendedor(abierta.vendedor).nombre, ANCHO - 28 - medir(g, vendedor(abierta.vendedor).nombre, 9.5), 0, AZUL, AZUL_SUAVE, 9.5)],
  ]
  filas.forEach(([nombre, valor], k) => {
    const fy = 314 + k * 36
    rotulo(g, nombre, x2 + 26, fy + 13)
    g.save()
    g.translate(0, fy)
    valor()
    g.restore()
    if (k < filas.length - 1) {
      g.fillStyle = '#eef0f4'
      g.fillRect(x2 + 26, fy + 28, w2 - 52, 1)
    }
  })

  caja(g, x2 + 12, 466, w2 - 24, 96, 10, BLANCO, BORDE)
  rotulo(g, 'NOTA INTERNA', x2 + 26, 488)
  caja(g, x2 + 26, 498, w2 - 52, 50, 6, '#fffaf0', '#f1e6cc')
  txt(g, 'Cliente de taller. Pide', x2 + 36, 517, { t: 10.5, c: GRIS })
  txt(g, 'factura A.', x2 + 36, 533, { t: 10.5, c: GRIS })
}

const medir = (g: G, s: string, t: number, punto = false) => {
  g.font = `600 ${t}px ${FUENTE}`
  return g.measureText(s).width + 14 + (punto ? 9 : 0)
}

/** Parte un texto en renglones de hasta `max`. */
function partir(g: G, s: string, max: number) {
  const lineas: string[] = []
  let l = ''
  for (const p of s.split(' ')) {
    const prueba = l ? l + ' ' + p : p
    if (g.measureText(prueba).width > max && l) {
      lineas.push(l)
      l = p
    } else l = prueba
  }
  if (l) lineas.push(l)
  return lineas
}

function pantallaPresupuestos(g: G) {
  lateral(g, 3)
  const x = 80
  const ancho = ANCHO - x - 20
  encabezado(g, 'Presupuestos IA', x, 40)
  let bx = ANCHO - 20 - medirBoton(g, 'Hoy  ›')
  boton(g, 'Hoy  ›', bx, 22)
  bx -= medirBoton(g, '⤓ Exportar') + 8
  boton(g, '⤓ Exportar', bx, 22)

  const total = presupuestos.reduce((a, p) => a + p.total, 0)
  caja(g, x, 64, ancho, 70, 10, BLANCO, BORDE)
  rotulo(g, 'PRESUPUESTOS', x + 20, 88)
  txt(g, String(presupuestos.length), x + 20, 119, { t: 25, p: 700 })
  rotulo(g, 'EN TOTAL', x + 140, 88)
  txt(g, pesos(total), x + 140, 119, { t: 25, p: 700 })
  const cuenta = new Map<string, number>()
  for (const p of presupuestos) cuenta.set(p.vendedor, (cuenta.get(p.vendedor) ?? 0) + 1)
  const pildoras: [string, number][] = [['Todos', presupuestos.length], ...[...cuenta].map(([v, n]) => [vendedor(v).nombre.split(' ')[0], n] as [string, number])]
  let px = x + ancho - 16
  for (let k = pildoras.length - 1; k >= 0; k--) {
    const [nombre, n] = pildoras[k]
    const s = `${nombre}  ${n}`
    g.font = `600 11px ${FUENTE}`
    const w = g.measureText(s).width + 22
    px -= w
    caja(g, px, 86, w, 26, 13, k === 0 ? AZUL_SUAVE : BLANCO, k === 0 ? '#9cbdf5' : BORDE)
    txt(g, s, px + 11, 103, { t: 11, p: 600, c: k === 0 ? AZUL : TINTA })
    px -= 6
  }

  caja(g, x, 148, ancho, ALTO - 148 + 20, 10, BLANCO, BORDE)
  const cols = { hora: x + 18, cliente: x + 76, pres: x + 330, total: x + 660, mando: x + 676, acciones: x + ancho - 16 }
  rotulo(g, 'HORA', cols.hora, 175)
  rotulo(g, 'CLIENTE', cols.cliente, 175)
  rotulo(g, 'PRESUPUESTO', cols.pres, 175)
  txt(g, 'TOTAL', cols.total, 175, { t: 9.5, p: 700, c: GRIS, al: 'right' })
  rotulo(g, 'LO MANDÓ', cols.mando, 175)
  g.fillStyle = BORDE
  g.fillRect(x, 188, ancho, 1)

  presupuestos.forEach((p, k) => {
    const y = 189 + k * 72
    const conv = conversaciones.find((c) => c.cliente === p.cliente)
    txt(g, p.hora, cols.hora, y + 30, { t: 12, p: 500 })
    txt(g, '✓✓', cols.hora, y + 47, { t: 9.5, c: AZUL })
    avatar(g, cols.cliente + 18, y + 35, 16, iniciales(p.cliente), AZUL, '#7ccf9e')
    txt(g, p.cliente, cols.cliente + 44, y + 30, { t: 12.5, p: 700, max: 200 })
    const tel = conv?.telefono ?? '549 362 000-' + String(900 + k * 7).padStart(4, '0')
    const wt = txt(g, tel, cols.cliente + 44, y + 48, { t: 10.5, c: GRIS })
    chip(g, p.provincia, cols.cliente + 50 + wt, y + 37, ...COLOR_PROVINCIA[p.provincia], 9, true)
    txt(g, p.vehiculo, cols.pres, y + 30, { t: 12.5, p: 600, max: 300 })
    txt(g, p.detalle, cols.pres, y + 48, { t: 10.5, c: GRIS, max: 300 })
    txt(g, pesos(p.total), cols.total, y + 39, { t: 12.5, p: 700, al: 'right' })
    chip(g, vendedor(p.vendedor).nombre.split(' ')[0], cols.mando, y + 27, AZUL, AZUL_SUAVE, 9.5)
    const wc = medirBoton(g, 'Ir al chat', 10.5)
    boton(g, 'Ir al chat', cols.acciones - wc, y + 22, true, 10.5)
    boton(g, 'PDF', cols.acciones - wc - 8 - medirBoton(g, 'PDF', 10.5), y + 22, false, 10.5)
    g.fillStyle = '#eef0f4'
    g.fillRect(x, y + 72, ancho, 1)
  })
}

const medirBoton = (g: G, s: string, t = 11) => {
  g.font = `600 ${t}px ${FUENTE}`
  return g.measureText(s).width + 22
}

function tarjetaNumero(g: G, x: number, y: number, w: number, h: number, numero: string, etiqueta: string, color = TINTA, acento = false) {
  caja(g, x, y, w, h, 9, BLANCO, BORDE)
  if (acento) {
    g.save()
    g.beginPath()
    g.roundRect(x, y, w, h, 9)
    g.clip()
    g.fillStyle = ROJO
    g.fillRect(x, y, 3, h)
    g.restore()
  }
  txt(g, numero, x + 16, y + h / 2 + 3, { t: 22, p: 700, c: color })
  txt(g, etiqueta, x + 16, y + h / 2 + 21, { t: 11, c: GRIS, max: w - 30 })
  txt(g, '›', x + w - 14, y + 20, { t: 13, c: SUAVE, al: 'right' })
}

function pantallaPanel(g: G) {
  lateral(g, 4)
  const x = 80
  const ancho = ANCHO - x - 20
  encabezado(g, 'Panel del día', x, 40)
  const wb = medirBoton(g, 'Actualizar')
  boton(g, 'Actualizar', ANCHO - 20 - wb, 22)
  txt(g, 'Actualizado a las 18:20', ANCHO - 30 - wb, 40, { t: 10.5, c: GRIS, al: 'right' })

  rotulo(g, 'PARA ATENDER YA', x, 74)
  txt(g, 'Ver por cliente', x + 102, 74, { t: 10, p: 600, c: AZUL })
  const d = panelDelDia
  const arriba: [number, string][] = [
    [d.calientesEsperando, 'clientes calientes esperando'],
    [d.chatsDemorados, 'chats demorados'],
    [d.sinLeer, 'sin leer'],
    [d.sinSeguimiento, 'sin seguimiento'],
  ]
  const w4 = (ancho - 3 * 10) / 4
  arriba.forEach(([n, e], k) => tarjetaNumero(g, x + k * (w4 + 10), 84, w4, 72, String(n), e, n > 0 && k > 0 ? ROJO : TINTA, n > 0 && k > 0))

  rotulo(g, 'RITMO Y MOVIMIENTO', x, 180)
  const abajo: [string, string, string][] = [
    [`${d.respuestaPromedioMin}m`, 'respuesta promedio del equipo', ROJO],
    ['12m', 'mediana', TINTA],
    [String(d.presupuestosHoy), 'presupuestos hoy', TINTA],
    [String(d.sinSeguimiento), 'presupuestos sin seguimiento', NARANJA],
    ['2', 'pedidos a preparar', NARANJA],
  ]
  const w5 = (ancho - 4 * 10) / 5
  abajo.forEach(([n, e, c], k) => tarjetaNumero(g, x + k * (w5 + 10), 190, w5, 62, n, e, c))

  // La tabla por vendedor.
  const ty = 268
  caja(g, x, ty, ancho, ALTO - ty + 20, 10, BLANCO, BORDE)
  const c0 = x + 180
  const columnas: [string, number, string][] = [
    ['CALIENTES', c0 + 70, ROJO],
    ['DEMORADOS', c0 + 160, GRIS],
    ['SIN LEER', c0 + 240, GRIS],
    ['RESPUESTA HOY', c0 + 350, GRIS],
    ['ACTIVOS', c0 + 440, GRIS],
    ['PRESUPUESTOS', c0 + 550, GRIS],
    ['SIN SEGUIM.', c0 + 650, GRIS],
  ]
  rotulo(g, 'PARA ATENDER YA', c0 + 12, ty + 22)
  rotulo(g, 'RITMO', c0 + 270, ty + 22)
  rotulo(g, 'MOVIMIENTO DEL DÍA', c0 + 380, ty + 22)
  rotulo(g, 'VENDEDOR', x + 18, ty + 48)
  for (const [n, cx, c] of columnas) txt(g, n, cx, ty + 48, { t: 9.5, p: 700, c, al: 'right' })
  g.fillStyle = BORDE
  g.fillRect(x, ty + 60, ancho, 1)
  g.fillRect(c0, ty + 8, 1, ALTO - ty)

  vendedores.forEach((v, k) => {
    const y = ty + 61 + k * 64
    const a = auditoria.find((r) => r.vendedor === v.id)!
    const suyas = conversaciones.filter((c) => c.vendedor === v.id)
    const sinLeer = suyas.reduce((s, c) => s + c.sinLeer, 0)
    const calientes = suyas.filter((c) => c.etapa === 'Nuevo' && c.sinLeer > 0).length
    const activos = suyas.filter((c) => c.etapa !== 'Ganado' && c.etapa !== 'Perdido').length
    const pres = presupuestos.filter((p) => p.vendedor === v.id).length * 4 + a.auditorias
    const lento = a.respuestaMin > 25
    g.strokeStyle = lento ? ROJO : VERDE
    g.lineWidth = 1.5
    g.beginPath()
    g.arc(x + 22, y + 26, 3.5, 0, Math.PI * 2)
    g.stroke()
    txt(g, v.nombre, x + 34, y + 30, { t: 12.5, p: 700 })
    if (lento) txt(g, 'Desconectado · 1 sin ver', x + 34, y + 47, { t: 10, c: ROJO })
    else txt(g, 'En línea', x + 34, y + 47, { t: 10, c: VERDE })
    const valores: [string, string][] = [
      [String(calientes), calientes ? ROJO : TINTA],
      [lento ? '1' : '0', lento ? ROJO : TINTA],
      [String(sinLeer), sinLeer ? ROJO : TINTA],
      [`${a.respuestaMin}m`, lento ? ROJO : TINTA],
      [String(activos), TINTA],
      [String(pres), TINTA],
      [String(k % 3 === 2 ? 2 : k % 2), NARANJA],
    ]
    valores.forEach(([s, c], j) => txt(g, s, columnas[j][1], y + 37, { t: 13, p: 600, c, al: 'right' }))
    txt(g, `mediana ${Math.round(a.respuestaMin * 0.7)}m`, columnas[3][1], y + 52, { t: 9.5, c: GRIS, al: 'right' })
    g.fillStyle = '#eef0f4'
    g.fillRect(x, y + 64, ancho, 1)
  })
}

function pantallaAuditoria(g: G) {
  lateral(g, 6)
  const x = 80
  const ancho = ANCHO - x - 20
  encabezado(g, 'Auditoría', x, 40, 'actualizado 18/12/2026, 08:46')
  let bx = ANCHO - 20 - medirBoton(g, '⤓ Reporte')
  boton(g, '⤓ Reporte', bx, 22)
  bx -= medirBoton(g, '◉ Generar auditoría') + 8
  boton(g, '◉ Generar auditoría', bx, 22, true)

  caja(g, x, 62, ancho, 46, 10, BLANCO, BORDE)
  caja(g, x + 10, 70, 180, 30, 6, BLANCO, BORDE)
  rotulo(g, 'VENDEDOR', x + 22, 89)
  txt(g, 'Todos', x + 84, 90, { t: 12 })
  txt(g, '⌄', x + 176, 88, { t: 12, c: GRIS, al: 'right' })
  caja(g, x + 200, 70, 252, 30, 6, FONDO)
  const rangos = ['Todo', 'Hoy', 'Ayer', '7 días', '30 días']
  let rx = x + 204
  rangos.forEach((r, k) => {
    g.font = `500 11.5px ${FUENTE}`
    const w = g.measureText(r).width + 20
    if (k === 2) caja(g, rx, 73, w, 24, 5, BLANCO, BORDE)
    txt(g, r, rx + 10, 89, { t: 11.5, p: k === 2 ? 700 : 500, c: k === 2 ? AZUL : '#3b4657' })
    rx += w + 2
  })
  caja(g, x + ancho - 170, 70, 160, 30, 6, BLANCO, BORDE)
  rotulo(g, 'DESDE', x + ancho - 158, 89)
  txt(g, '17/12/2026', x + ancho - 114, 90, { t: 11.5 })

  const prom = Math.round(auditoria.reduce((s, a) => s + a.cumplimiento, 0) / auditoria.length)
  const resp = Math.round(auditoria.reduce((s, a) => s + a.respuestaMin, 0) / auditoria.length)
  const auditadas = auditoria.reduce((s, a) => s + a.auditorias, 0)
  const numeros: [string, string, string, string][] = [
    ['CUMPLIMIENTO PROMEDIO', `${prom}%`, `${auditadas} auditadas`, NARANJA],
    ['RESPUESTA PROMEDIO', `${resp} min`, 'conversaciones auditadas', TINTA],
    ['CONVERSACIONES', String(Object.values(embudo).reduce((a, b) => a + b, 0)), `${auditadas} auditadas`, TINTA],
    ['SIN ATENDER', String(panelDelDia.sinLeer), 'más de 8 h esperando', TINTA],
  ]
  const w4 = (ancho - 30) / 4
  numeros.forEach(([r, n, e, c], k) => {
    const cx = x + k * (w4 + 10)
    caja(g, cx, 122, w4, 90, 10, BLANCO, BORDE)
    rotulo(g, r, cx + 16, 146)
    txt(g, n, cx + 16, 180, { t: 26, p: 700, c })
    txt(g, e, cx + 16, 199, { t: 10.5, c: GRIS })
    if (k > 0) txt(g, '›', cx + w4 - 14, 147, { t: 13, c: GRIS, al: 'right' })
  })

  // El ranking.
  const rw = 470
  caja(g, x, 226, rw, ALTO - 226 + 20, 10, BLANCO, BORDE)
  txt(g, 'Ranking por vendedor', x + 18, 254, { t: 14, p: 700 })
  txt(g, `${auditoria.length} vendedores`, x + rw - 18, 254, { t: 11, c: GRIS, al: 'right' })
  g.fillStyle = BORDE
  g.fillRect(x, 270, rw, 1)
  auditoria.forEach((a, k) => {
    const y = 271 + k * 70
    const v = vendedor(a.vendedor)
    const [nota, c, f] = a.cumplimiento >= 85 ? ['bien', VERDE, VERDE_SUAVE] : a.cumplimiento >= 65 ? ['atención', NARANJA, NARANJA_SUAVE] : ['falla', ROJO, ROJO_SUAVE]
    avatar(g, x + 38, y + 35, 19, v.iniciales, AZUL)
    txt(g, v.nombre, x + 68, y + 27, { t: 12.5, p: 700 })
    txt(g, `respuesta prom. ${a.respuestaMin} min · ${a.auditorias} auditorías`, x + 68, y + 45, { t: 10.5, c: GRIS })
    const s = `${a.cumplimiento}% · ${nota}`
    chip(g, s, x + rw - 36 - medir(g, s, 10), y + 22, c, f, 10)
    txt(g, '›', x + rw - 18, y + 37, { t: 14, c: GRIS, al: 'right' })
    const barra = rw - 130
    g.fillStyle = '#eceff4'
    g.fillRect(x + 68, y + 55, barra, 4)
    g.fillStyle = c
    g.fillRect(x + 68, y + 55, (barra * a.cumplimiento) / 100, 4)
    g.fillStyle = '#eef0f4'
    g.fillRect(x, y + 70, rw, 1)
  })

  // El reporte diario.
  const qx = x + rw + 14
  const qw = ancho - rw - 14
  caja(g, qx, 226, qw, 270, 10, BLANCO, BORDE)
  g.save()
  g.beginPath()
  g.roundRect(qx, 226, qw, 270, 10)
  g.clip()
  g.fillStyle = NOCHE
  g.fillRect(qx, 226, qw, 62)
  g.restore()
  txt(g, '◉', qx + 22, 262, { t: 13, c: BLANCO, al: 'center' })
  txt(g, 'Reporte diario', qx + 40, 252, { t: 13.5, p: 700, c: BLANCO })
  txt(g, 'resumen del período', qx + 40, 270, { t: 10.5, c: '#b8c4d8' })
  const mejor = auditoria[0]
  const peor = auditoria[auditoria.length - 1]
  const lento = [...auditoria].sort((a, b) => b.respuestaMin - a.respuestaMin)[0]
  const renglones = [
    `Cumplimiento promedio del equipo: ${prom}%.`,
    `${vendedor(mejor.vendedor).nombre} lideró con ${mejor.cumplimiento}%.`,
    `${vendedor(peor.vendedor).nombre} necesita atención: ${peor.cumplimiento}%.`,
    `${panelDelDia.chatsDemorados * 9} respuestas tardaron más de 10 min.`,
    `Aprobadas: ${Math.round(auditadas * 0.7)} de ${auditadas} auditorías.`,
    `${vendedor(lento.vendedor).nombre} tuvo las respuestas más lentas.`,
  ]
  renglones.forEach((r, k) => {
    const y = 316 + k * 28
    g.fillStyle = AZUL
    g.beginPath()
    g.arc(qx + 22, y - 4, 2.6, 0, Math.PI * 2)
    g.fill()
    txt(g, r, qx + 34, y, { t: 11.5, max: qw - 50 })
  })
  caja(g, qx, 508, qw, 108, 10, BLANCO, BORDE)
  txt(g, 'Hallazgos de la IA', qx + 18, 534, { t: 13.5, p: 700 })
  txt(g, '2', qx + qw - 18, 534, { t: 11, c: GRIS, al: 'right' })
  chip(g, 'Para corregir', qx + 18, 548, ROJO, ROJO_SUAVE, 9.5)
  txt(g, `Saludo sin respuesta · ${vendedor('ro').nombre}`, qx + 108, 561, { t: 11, max: qw - 126 })
  chip(g, 'Bien', qx + 18, 578, VERDE, VERDE_SUAVE, 9.5)
  txt(g, `Presupuesto con descuento · ${vendedor('ma').nombre}`, qx + 60, 591, { t: 11, max: qw - 78 })
}

const PANTALLAS = [pantallaConversaciones, pantallaPresupuestos, pantallaPanel, pantallaAuditoria]

/** Cuántas pantallas tiene la maqueta: cada una es un fondo de la tarjeta. */
export const PANTALLAS_REQUENA = PANTALLAS.length

/** Dibuja la pantalla `k` en coordenadas lógicas de ANCHO × ALTO, desde 0, 0. */
export function dibujarRequena(g: G, k: number) {
  g.save()
  g.beginPath()
  g.rect(0, 0, ANCHO, ALTO)
  g.clip()
  g.fillStyle = FONDO
  g.fillRect(0, 0, ANCHO, ALTO)
  g.textBaseline = 'alphabetic'
  g.letterSpacing = '0px'
  PANTALLAS[k % PANTALLAS.length](g)
  g.restore()
}
