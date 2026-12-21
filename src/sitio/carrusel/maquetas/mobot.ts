import {
  asesores,
  columnas,
  conversacion,
  cuantosPorEtapa,
  desarrollo,
  ia,
  kpis,
  leads,
  miDia,
  pisos,
  resumenTorre,
  usuario,
  visitasDeHoy,
  type Asesor,
  type Etapa,
  type EstadoUnidad,
  type Lead,
  type Temperatura,
} from '../../../data/maquetas/mobot'

/**
 * La maqueta de mobot, el CRM inmobiliario, dibujada en canvas 2D con los datos
 * inventados de `data/maquetas/mobot.ts`: cuatro pantallas que van de fondo en
 * su tarjeta del carrusel —la grilla de unidades, el pipeline, la bandeja con
 * la IA y el inicio—, en el tema oscuro del sistema. Misma vista lógica que las
 * otras maquetas: ANCHO × ALTO.
 */

export const ANCHO = 1040
export const ALTO = 638

const FUENTE = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif'
const FONDO = '#0c1527'
const LATERAL = '#0a1222'
const PANEL = '#131f36'
const BORDE = '#26365a'
const TINTA = '#eef2f8'
const GRIS = '#9fb0c9'
const CREMA = '#f1ece4'
const NARANJA = '#f2a33a'
const VERDE = '#5fd98d'
const ROJO = '#f0603a'

type G = CanvasRenderingContext2D

interface Letra {
  t?: number
  p?: number
  c?: string
  al?: CanvasTextAlign
  max?: number
}

/** Un renglón; si no entra en `max`, se corta con puntos suspensivos. */
function txt(g: G, s: string, x: number, y: number, { t = 13, p = 400, c = TINTA, al = 'left', max }: Letra = {}) {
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

/** Parte un texto en renglones de hasta `max` de ancho. */
function partir(g: G, s: string, max: number, t: number, p = 400) {
  g.font = `${p} ${t}px ${FUENTE}`
  const renglones: string[] = []
  let r = ''
  for (const w of s.split(' ')) {
    const prueba = r ? `${r} ${w}` : w
    if (g.measureText(prueba).width > max && r) {
      renglones.push(r)
      r = w
    } else r = prueba
  }
  if (r) renglones.push(r)
  return renglones
}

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

function punto(g: G, x: number, y: number, r: number, c: string) {
  g.fillStyle = c
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
}

/** Un botón: crema el principal, oscuro con borde el resto. Devuelve el ancho. */
function boton(g: G, s: string, x: number, y: number, principal = false, h = 38, t = 13.5) {
  g.font = `600 ${t}px ${FUENTE}`
  const w = g.measureText(s).width + 32
  caja(g, x, y, w, h, 9, principal ? CREMA : '#16233d', principal ? null : BORDE)
  txt(g, s, x + w / 2, y + h / 2 + t * 0.36, { t, p: 600, c: principal ? FONDO : TINTA, al: 'center' })
  return w
}

/** Una píldora; `y` es el borde de arriba. Devuelve el ancho. */
function pildora(g: G, s: string, x: number, y: number, c: string, fondo: string, t = 11.5, conPunto: string | null = null) {
  g.font = `600 ${t}px ${FUENTE}`
  const extra = conPunto ? 12 : 0
  const w = g.measureText(s).width + 18 + extra
  const h = t + 10
  caja(g, x, y, w, h, h / 2, fondo)
  if (conPunto) punto(g, x + 11, y + h / 2, 3, conPunto)
  txt(g, s, x + 9 + extra, y + h / 2 + t * 0.36, { t, p: 600, c })
  return w
}

function avatar(g: G, x: number, y: number, r: number, a: Asesor | string, fondo = '#26344f', color = TINTA) {
  punto(g, x, y, r, fondo)
  const ini = typeof a === 'string' ? a : a.iniciales
  txt(g, ini, x, y + r * 0.33, { t: r * 0.82, p: 700, c: color, al: 'center' })
}

const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')

// ── El armazón: lateral de íconos y barra de arriba ──────────────────────────

const CAMINOS = [
  'M4 11l8-7 8 7v9h-5v-6h-6v6H4z',
  'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 2.9 3 6',
  'M6 3h12v18H6zM12 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 16h6',
  'M4 4h16v16H4zM9 8v7M14 8v4',
  'M4 21V7l7-4v18M11 21h9V10l-9-3M7 10h1M7 14h1M14 13h2M14 17h2',
  'M4 6l1.5 1.5L8 5M11 6h9M4 12l1.5 1.5L8 11M11 12h9M11 18h9M4 18h4',
  'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  'M4 5h16v11H9l-5 4z',
  'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
]

// Se arman al dibujar: en Node, donde corren los tests, no hay Path2D.
let iconos: Path2D[] | null = null
let lupa: Path2D | null = null
const ICONOS = () => (iconos ??= CAMINOS.map((d) => new Path2D(d)))
const LUPA = () => (lupa ??= new Path2D('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4'))

function icono(g: G, camino: Path2D, x: number, y: number, tam: number, c: string) {
  g.save()
  g.translate(x, y)
  g.scale(tam / 24, tam / 24)
  g.strokeStyle = c
  g.lineWidth = 1.7
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.stroke(camino)
  g.restore()
}

/** Las secciones del lateral: inicio, leads, contactos, pipeline, inventario… */
const SECCION = { inicio: 0, leads: 1, pipeline: 3, inventario: 4 } as const

function armazon(g: G, activa: number) {
  g.fillStyle = LATERAL
  g.fillRect(0, 0, 64, ALTO)
  g.fillStyle = '#1c2840'
  g.fillRect(64, 0, 1, ALTO)
  // El logo: el círculo crema con el punto naranja.
  punto(g, 32, 34, 12, CREMA)
  punto(g, 32, 34, 7, NARANJA)
  ICONOS().forEach((c, k) => {
    const y = 96 + k * 46
    if (k === activa) caja(g, 12, y - 8, 40, 40, 10, '#1b2740', '#2c3b5a')
    icono(g, c, 21, y + 1, 22, k === activa ? TINTA : GRIS)
  })
  // Los leads sin leer, en el ícono de leads.
  punto(g, 46, 96 + 46 - 3, 8, CREMA)
  txt(g, '3', 46, 96 + 46 + 1, { t: 10, p: 700, c: FONDO, al: 'center' })

  // La barra de arriba.
  g.fillStyle = '#1c2840'
  g.fillRect(65, 60, ANCHO, 1)
  caja(g, 92, 12, 380, 36, 10, '#111c31', '#2c3b5a')
  icono(g, LUPA(), 104, 21, 18, GRIS)
  txt(g, 'Buscar', 130, 35, { t: 14, c: GRIS })
  caja(g, 410, 20, 50, 20, 5, '#1a2640', '#2c3b5a')
  txt(g, 'Ctrl K', 435, 34, { t: 10.5, c: GRIS, al: 'center' })
  pildora(g, 'En vivo', 852, 19, VERDE, '#14321f', 11.5, VERDE)
  // La campana, con avisos.
  g.strokeStyle = TINTA
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(943, 38)
  g.lineTo(963, 38)
  g.moveTo(946, 37)
  g.quadraticCurveTo(946, 22, 953, 22)
  g.quadraticCurveTo(960, 22, 960, 37)
  g.stroke()
  punto(g, 965, 20, 9, NARANJA)
  txt(g, '9+', 965, 24, { t: 9.5, p: 700, c: FONDO, al: 'center' })
  avatar(g, 1000, 30, 17, usuario, '#5a3a1c', CREMA)
}

function titulo(g: G, s: string, sub: string, y = 0) {
  txt(g, s, 92, 114 + y, { t: 29, p: 700 })
  txt(g, sub, 92, 140 + y, { t: 13.5, c: GRIS })
}

// ── Inventario: la grilla de unidades ───────────────────────────────────────

const COLOR_ESTADO: Record<EstadoUnidad, { fondo: string | null; borde: string | null; leyenda: string }> = {
  disponible: { fondo: null, borde: '#3a4b6e', leyenda: '#cfd8e6' },
  reservada: { fondo: 'rgba(242,163,58,0.16)', borde: NARANJA, leyenda: NARANJA },
  vendida: { fondo: '#45567a', borde: null, leyenda: '#5d6f94' },
  bloqueada: { fondo: '#26344f', borde: '#3a4b6e', leyenda: '#3a4b6e' },
}

function rayado(g: G, x: number, y: number, w: number, h: number) {
  g.save()
  g.beginPath()
  g.roundRect(x, y, w, h, 8)
  g.clip()
  g.strokeStyle = '#3d4f74'
  g.lineWidth = 2
  for (let k = -h; k < w; k += 9) {
    g.beginPath()
    g.moveTo(x + k, y + h)
    g.lineTo(x + k + h, y)
    g.stroke()
  }
  g.restore()
}

function pantallaInventario(g: G) {
  armazon(g, SECCION.inventario)
  txt(g, 'Inventario / Desarrollos', 92, 90, { t: 12, c: GRIS })
  const wNombre = txt(g, desarrollo.nombre, 92, 124, { t: 29, p: 700 })
  pildora(g, 'En vivo', 92 + wNombre + 14, 103, VERDE, '#14321f', 11, VERDE)
  txt(g, `${desarrollo.direccion} · Entrega ${desarrollo.entrega}`, 92, 148, { t: 13, c: GRIS })
  txt(g, `${desarrollo.unidades} unidades en ${desarrollo.torres.length} torres`, 92, 167, { t: 13, c: GRIS })

  // Los botones, alineados a la derecha.
  g.font = `600 13.5px ${FUENTE}`
  const wReserva = g.measureText('Nueva reserva').width + 32
  const wLista = g.measureText('Lista de precios').width + 32
  const xReserva = 1010 - wReserva
  const xLapiz = xReserva - 10 - 38
  const xLista = xLapiz - 10 - wLista
  const xBuscar = xLista - 12 - 160
  caja(g, xBuscar, 108, 160, 38, 9, '#111c31', BORDE)
  icono(g, LUPA(), xBuscar + 12, 118, 17, GRIS)
  txt(g, 'Buscar unidad', xBuscar + 36, 132, { t: 13, c: GRIS })
  boton(g, 'Lista de precios', xLista, 108)
  caja(g, xLapiz, 108, 38, 38, 9, '#16233d', BORDE)
  g.strokeStyle = TINTA
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(xLapiz + 12, 135)
  g.lineTo(xLapiz + 27, 120)
  g.stroke()
  boton(g, 'Nueva reserva', xReserva, 108, true)

  // Los totales de la torre.
  const total = Object.values(resumenTorre).reduce((a, b) => a + b, 0)
  const ancho = (1010 - 92 - 3 * 14) / 4
  ;(['disponible', 'reservada', 'vendida', 'bloqueada'] as const).forEach((e, k) => {
    const x = 92 + k * (ancho + 14)
    caja(g, x, 192, ancho, 80, 14, PANEL, BORDE)
    const c = COLOR_ESTADO[e]
    caja(g, x + 18, 207, 12, 12, 3, e === 'disponible' ? null : c.leyenda, e === 'disponible' ? c.leyenda : null)
    txt(g, e[0].toUpperCase() + e.slice(1), x + 38, 218, { t: 13, c: '#cfd8e6' })
    txt(g, String(resumenTorre[e]), x + 18, 251, { t: 28, p: 700 })
    txt(g, `${Math.round((resumenTorre[e] / total) * 100)}% de Torre A`, x + 18, 266, { t: 11.5, c: GRIS })
  })

  // La grilla, en un panel que sigue por debajo del borde.
  caja(g, 92, 286, 918, 400, 16, PANEL, BORDE)
  caja(g, 110, 302, 186, 40, 12, '#0f1a2e')
  caja(g, 114, 306, 88, 32, 9, '#1f2c47')
  txt(g, 'Torre A', 158, 327, { t: 14, p: 600, al: 'center' })
  txt(g, 'Torre B', 250, 327, { t: 14, c: GRIS, al: 'center' })
  let fx = 992
  ;['3 ambientes', '2 ambientes', 'Monoambiente', 'Todas'].forEach((s, k) => {
    g.font = `500 12.5px ${FUENTE}`
    const fw = g.measureText(s).width + 30
    fx -= fw
    caja(g, fx, 306, fw, 32, 16, k === 3 ? CREMA : null, k === 3 ? null : BORDE)
    txt(g, s, fx + fw / 2, 326, { t: 12.5, p: 500, c: k === 3 ? FONDO : '#cfd8e6', al: 'center' })
    fx -= 8
  })

  const x0 = 180
  const cw = (992 - x0 - 5 * 10) / 6
  columnas.forEach((c, k) => txt(g, `${c.letra} · ${c.lado}`, x0 + k * (cw + 10) + cw / 2, 368, { t: 12, c: '#cfd8e6', al: 'center' }))
  pisos.slice(0, 5).forEach((piso, f) => {
    const y = 380 + f * 60
    txt(g, `Piso ${piso.numero}`, 110, y + 30, { t: 12.5, c: '#cfd8e6' })
    piso.unidades.forEach((u, k) => {
      const x = x0 + k * (cw + 10)
      const c = COLOR_ESTADO[u.estado]
      caja(g, x, y, cw, 50, 8, c.fondo, c.borde)
      if (u.estado === 'bloqueada') rayado(g, x, y, cw, 50)
      txt(g, u.nombre, x + 10, y + 21, { t: 14, p: 700 })
      txt(g, u.tipo, x + 10, y + 39, { t: 11, c: u.estado === 'vendida' ? '#dfe5ef' : '#cfd8e6' })
      if (u.consultas > 0) {
        g.strokeStyle = TINTA
        g.lineWidth = 1.3
        g.beginPath()
        g.arc(x + cw - 14, y + 14, 8.5, 0, Math.PI * 2)
        g.stroke()
        txt(g, String(u.consultas), x + cw - 14, y + 18, { t: 10, p: 700, al: 'center' })
      }
    })
  })
}

// ── Pipeline ────────────────────────────────────────────────────────────────

const ETAPAS: Array<[Etapa, string]> = [
  ['Nuevo', '#8a94a6'],
  ['Contactado', '#3aa0f0'],
  ['Visita agendada', '#8b5cf6'],
  ['Negociación', NARANJA],
  ['Reserva', ROJO],
]

const TEMPERATURA: Record<Temperatura, [string, string, string]> = {
  Frío: ['✻', '#cfd8e6', '#1e2c48'],
  Tibio: ['◐', NARANJA, 'rgba(242,163,58,0.14)'],
  Caliente: ['▲', ROJO, 'rgba(240,96,58,0.16)'],
}

function tarjetaLead(g: G, l: Lead, x: number, y: number, w: number) {
  caja(g, x, y, w, 112, 12, '#17243f', BORDE)
  for (let k = 0; k < 3; k++) {
    punto(g, x + 12, y + 17 + k * 5, 1.3, GRIS)
    punto(g, x + 17, y + 17 + k * 5, 1.3, GRIS)
  }
  txt(g, l.nombre, x + 26, y + 25, { t: 13.5, p: 700, max: w - 36 })
  const [simbolo, color, fondo] = TEMPERATURA[l.temperatura]
  const tw = pildora(g, `${simbolo} ${l.temperatura}`, x + 26, y + 33, color, fondo, 11)
  txt(g, l.origen, x + 34 + tw, y + 46, { t: 11.5, c: GRIS, max: w - tw - 44 })
  if (l.asesor) {
    avatar(g, x + 20, y + 67, 8, asesores[l.asesor], '#4a3418', '#f3d9b5')
    txt(g, asesores[l.asesor].nombre.split(' ')[0], x + 33, y + 71, { t: 11.5, c: '#cfd8e6' })
  } else txt(g, 'Sin asignar', x + 12, y + 71, { t: 11.5, c: NARANJA })
  txt(g, l.hace, x + w - 12, y + 71, { t: 11.5, c: GRIS, al: 'right' })
  caja(g, x + 10, y + 80, w - 20, 24, 7, null, '#3a4b6e')
  txt(g, 'Mover a…', x + 20, y + 96, { t: 11.5, c: '#cfd8e6' })
  g.strokeStyle = GRIS
  g.lineWidth = 1.3
  g.beginPath()
  g.moveTo(x + w - 28, y + 89)
  g.lineTo(x + w - 24, y + 93)
  g.lineTo(x + w - 20, y + 89)
  g.stroke()
}

function pantallaPipeline(g: G) {
  armazon(g, SECCION.pipeline)
  titulo(g, 'Pipeline', 'Arrastrá cada lead a la etapa en la que está. En el celular usá «Mover a…».')
  const bw = 140
  caja(g, 1010 - bw, 92, bw, 40, 10, CREMA)
  txt(g, '+  Nuevo lead', 1010 - bw / 2, 117, { t: 14, p: 600, c: FONDO, al: 'center' })

  const filtros = ['Torre Ribera', 'Buscar', 'Todos los asesores', 'Todos los orígenes', 'Cualquier temperatura']
  const fw = (918 - 4 * 10) / 5
  filtros.forEach((s, k) => {
    const x = 92 + k * (fw + 10)
    caja(g, x, 158, fw, 36, 9, '#111c31', BORDE)
    if (s === 'Buscar') {
      icono(g, LUPA(), x + 12, 167, 16, GRIS)
      txt(g, s, x + 34, 181, { t: 12.5, c: GRIS })
    } else {
      txt(g, s, x + 12, 181, { t: 12.5, c: '#dfe5ef', max: fw - 34 })
      g.strokeStyle = GRIS
      g.lineWidth = 1.3
      g.beginPath()
      g.moveTo(x + fw - 22, 173)
      g.lineTo(x + fw - 18, 177)
      g.lineTo(x + fw - 14, 173)
      g.stroke()
    }
  })

  const cw = (918 - 4 * 12) / 5
  ETAPAS.forEach(([etapa, color], k) => {
    const x = 92 + k * (cw + 12)
    caja(g, x, 208, cw, 460, 14, '#101b30', BORDE)
    punto(g, x + 16, 230, 4, color)
    txt(g, etapa, x + 27, 235, { t: 13, p: 700, max: cw - 70 })
    const n = String(cuantosPorEtapa[etapa])
    caja(g, x + cw - 34, 221, 24, 18, 9, '#1c2a46')
    txt(g, n, x + cw - 22, 234, { t: 11, p: 600, c: GRIS, al: 'center' })
    leads
      .filter((l) => l.etapa === etapa)
      .slice(0, 3)
      .forEach((l, j) => tarjetaLead(g, l, x + 8, 250 + j * 122, cw - 16))
  })
}

// ── Bandeja de leads, con la conversación y la IA ───────────────────────────

const COLOR_ETAPA: Record<Etapa, string> = Object.fromEntries(ETAPAS) as Record<Etapa, string>

function pantallaBandeja(g: G) {
  armazon(g, SECCION.leads)
  // La lista.
  caja(g, 92, 78, 352, 600, 16, PANEL, BORDE)
  txt(g, 'Leads', 110, 110, { t: 21, p: 700 })
  txt(g, '72 leads', 110, 128, { t: 12, c: GRIS })
  caja(g, 300, 92, 128, 34, 9, CREMA)
  txt(g, '+  Nuevo lead', 364, 114, { t: 13, p: 600, c: FONDO, al: 'center' })
  caja(g, 108, 142, 270, 36, 9, '#111c31', BORDE)
  icono(g, LUPA(), 118, 151, 16, GRIS)
  txt(g, 'Nombre, teléfono o email', 140, 165, { t: 12.5, c: GRIS })
  caja(g, 388, 142, 40, 36, 9, '#111c31', BORDE)
  g.strokeStyle = TINTA
  g.lineWidth = 1.4
  for (const [y, a] of [
    [154, 396],
    [160, 412],
    [166, 402],
  ] as const) {
    g.beginPath()
    g.moveTo(396, y)
    g.lineTo(420, y)
    g.stroke()
    punto(g, a, y, 2.4, TINTA)
  }
  let cx = 108
  let cy = 188
  ;['Todos', 'Por responder', 'Mis leads', 'Sin asignar', 'Calientes', 'Correos'].forEach((s, k) => {
    g.font = `600 12px ${FUENTE}`
    const w = g.measureText(s).width + 22
    if (cx + w > 430) {
      cx = 108
      cy += 34
    }
    caja(g, cx, cy, w, 28, 14, k === 0 ? CREMA : null, k === 0 ? null : BORDE)
    txt(g, s, cx + w / 2, cy + 18.5, { t: 12, p: 600, c: k === 0 ? FONDO : '#dfe5ef', al: 'center' })
    cx += w + 6
  })

  const lista = [leads[0], leads[2], leads[4], leads[1], leads[3]]
  lista.forEach((l, k) => {
    const y = 262 + k * 78
    if (k === 0) {
      g.fillStyle = '#1b2843'
      g.fillRect(93, y, 350, 78)
      g.fillStyle = TINTA
      g.fillRect(93, y, 3, 78)
    }
    g.fillStyle = BORDE
    g.fillRect(93, y + 78, 350, 1)
    avatar(g, 130, y + 30, 18, iniciales(l.nombre))
    txt(g, l.nombre, 158, y + 24, { t: 14, p: 700, max: 190 })
    txt(g, `+${l.telefono}`, 158, y + 43, { t: 12, c: GRIS })
    pildora(g, l.etapa, 158, y + 51, '#dfe5ef', '#1e2c48', 10.5, COLOR_ETAPA[l.etapa])
    txt(g, l.hace.replace('hace ', ''), 428, y + 24, { t: 11.5, c: GRIS, al: 'right' })
    if (l.sinLeer) {
      punto(g, 419, y + 44, 9, NARANJA)
      txt(g, String(l.sinLeer), 419, y + 48, { t: 10.5, p: 700, c: FONDO, al: 'center' })
    }
  })

  // La conversación.
  const x = 456
  const w = 554
  caja(g, x, 78, w, 600, 16, '#0f192d', BORDE)
  g.save()
  g.beginPath()
  g.roundRect(x, 78, w, 600, 16)
  g.clip()
  g.fillStyle = PANEL
  g.fillRect(x, 78, w, 64)
  g.fillStyle = BORDE
  g.fillRect(x, 142, w, 1)
  const l = leads[0]
  avatar(g, x + 34, 110, 18, iniciales(l.nombre))
  txt(g, l.nombre, x + 62, 105, { t: 16, p: 700 })
  punto(g, x + 66, 122, 3.5, COLOR_ETAPA[l.etapa])
  txt(g, `${l.etapa} · ${asesores.va.nombre} · +${l.telefono}`, x + 75, 126, { t: 12, c: GRIS })
  // Los puntitos del fondo del chat.
  g.fillStyle = '#1a2742'
  for (let py = 156; py < 678; py += 18) for (let px = x + 10; px < x + w; px += 18) g.fillRect(px, py, 1.5, 1.5)

  // El resumen de la IA, arriba de todo.
  caja(g, x + 18, 156, w - 36, 64, 12, 'rgba(139,92,246,0.12)', 'rgba(139,92,246,0.55)')
  txt(g, '✦  Resumen de la IA', x + 32, 177, { t: 12, p: 700, c: '#c4b2fb' })
  partir(g, ia.resumen, w - 70, 12.5).slice(0, 2).forEach((r, k) => txt(g, r, x + 32, 196 + k * 17, { t: 12.5, c: '#dfe5ef' }))

  let y = 236
  conversacion.slice(1).forEach((m) => {
    const derecha = m.de === 'asesor'
    const renglones = partir(g, m.texto, 300, 13)
    const bw = Math.min(330, Math.max(...renglones.map((r) => g.measureText(r).width)) + 28)
    const bh = renglones.length * 18 + 28
    const bx = derecha ? x + w - 18 - bw : x + 18
    caja(g, bx, y, bw, bh, 12, derecha ? '#24406b' : '#1d2b46')
    renglones.forEach((r, k) => txt(g, r, bx + 14, y + 21 + k * 18, { t: 13 }))
    txt(g, m.hora, bx + bw - 12, y + bh - 8, { t: 10, c: GRIS, al: 'right' })
    y += bh + 10
  })

  // La sugerencia de la IA y el campo para escribir.
  const sy = 532
  caja(g, x + 18, sy, w - 36, 40, 10, '#17243f', 'rgba(139,92,246,0.55)')
  txt(g, '✦', x + 32, sy + 25, { t: 13, p: 700, c: '#c4b2fb' })
  txt(g, ia.sugerencia, x + 52, sy + 25, { t: 12.5, c: '#dfe5ef', max: w - 150 })
  txt(g, 'Usar', x + w - 34, sy + 25, { t: 12.5, p: 700, c: '#c4b2fb', al: 'right' })
  caja(g, x + 18, sy + 52, w - 84, 44, 22, '#111c31', BORDE)
  txt(g, 'Escribí un mensaje por WhatsApp', x + 40, sy + 79, { t: 13.5, c: GRIS })
  punto(g, x + w - 40, sy + 74, 22, CREMA)
  g.strokeStyle = FONDO
  g.lineWidth = 1.8
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(x + w - 50, sy + 74)
  g.lineTo(x + w - 30, sy + 66)
  g.lineTo(x + w - 36, sy + 84)
  g.lineTo(x + w - 40, sy + 76)
  g.closePath()
  g.stroke()
  g.restore()
}

// ── Inicio: los números y «Mi día» ──────────────────────────────────────────

function pantallaInicio(g: G) {
  armazon(g, SECCION.inicio)
  titulo(g, 'Inicio', 'sábado, 19 de diciembre')
  g.font = `600 13.5px ${FUENTE}`
  const w2 = g.measureText('+  Nueva tarea').width + 32
  const w1 = g.measureText('Nuevo lead').width + 32
  boton(g, '+  Nueva tarea', 1010 - w2, 96)
  boton(g, 'Nuevo lead', 1010 - w2 - 10 - w1, 96, true)

  const kw = (918 - 2 * 14) / 3
  kpis.forEach((k, i) => {
    const x = 92 + (i % 3) * (kw + 14)
    const y = 164 + Math.floor(i / 3) * 104
    caja(g, x, y, kw, 92, 14, PANEL, BORDE)
    txt(g, k.nombre, x + 20, y + 28, { t: 13, c: '#cfd8e6' })
    txt(g, String(k.valor), x + 20, y + 64, { t: 30, p: 700, c: k.nombre === 'Atrasadas' ? ROJO : TINTA })
    if (k.nota) txt(g, k.nota, x + 20, y + 82, { t: 11.5, c: GRIS })
  })

  // Mi día.
  const y0 = 384
  caja(g, 92, y0, 560, 300, 14, PANEL, BORDE)
  txt(g, 'Mi día', 112, y0 + 34, { t: 17, p: 700 })
  txt(g, `${miDia.filter((t) => t.hecha).length} de ${miDia.length} hechas`, 632, y0 + 34, { t: 12.5, c: GRIS, al: 'right' })
  miDia.forEach((t, k) => {
    const y = y0 + 56 + k * 56
    g.fillStyle = BORDE
    g.fillRect(112, y, 520, 1)
    if (t.hecha) {
      g.strokeStyle = VERDE
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(124, y + 28, 10, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.moveTo(119, y + 28)
      g.lineTo(123, y + 32)
      g.lineTo(130, y + 24)
      g.stroke()
    } else {
      g.strokeStyle = GRIS
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(124, y + 28, 10, 0, Math.PI * 2)
      g.stroke()
    }
    txt(g, t.hora, 146, y + 33, { t: 12.5, p: 600, c: GRIS })
    const tw = txt(g, t.texto, 192, y + 33, { t: 13.5, c: t.hecha ? GRIS : TINTA, max: t.atrasada ? 330 : 430 })
    if (t.hecha) {
      g.fillStyle = GRIS
      g.fillRect(192, y + 28, tw, 1)
    }
    if (t.atrasada) pildora(g, 'Atrasada', 192 + tw + 10, y + 18, ROJO, 'rgba(240,96,58,0.16)', 11)
  })

  // Visitas de hoy.
  caja(g, 666, y0, 344, 300, 14, PANEL, BORDE)
  txt(g, 'Visitas de hoy', 686, y0 + 34, { t: 17, p: 700 })
  txt(g, 'Agenda', 990, y0 + 34, { t: 12.5, c: GRIS, al: 'right' })
  visitasDeHoy.forEach((v, k) => {
    const y = y0 + 56 + k * 76
    caja(g, 682, y, 312, 64, 10, '#17243f', BORDE)
    caja(g, 694, y + 12, 56, 40, 8, 'rgba(139,92,246,0.16)')
    txt(g, v.hora, 722, y + 37, { t: 14, p: 700, c: '#c4b2fb', al: 'center' })
    txt(g, v.lead, 762, y + 28, { t: 13.5, p: 700, max: 190 })
    txt(g, `${desarrollo.nombre} · ${v.unidad}`, 762, y + 47, { t: 12, c: GRIS })
    avatar(g, 970, y + 32, 12, asesores[v.asesor], '#4a3418', '#f3d9b5')
  })
}

const PANTALLAS = [pantallaInventario, pantallaPipeline, pantallaBandeja, pantallaInicio]

/** Cuántas pantallas tiene la maqueta: cada una es un fondo de la tarjeta. */
export const PANTALLAS_MOBOT = PANTALLAS.length

/** Dibuja la pantalla `k` en coordenadas lógicas de ANCHO × ALTO, desde 0, 0. */
export function dibujarMobot(g: G, k: number) {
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
