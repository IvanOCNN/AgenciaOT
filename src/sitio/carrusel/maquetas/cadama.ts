import { categorias, descuentoTransferencia, envioGratis, producto, type Producto } from '../../../data/maquetas/cadama'
import { ANGOSTA, C, SANS, SERIF, flores, foto, pesos } from '../../maquetas/cadama/dibujo'

/**
 * La maqueta de la tienda de CADAMA, dibujada en canvas 2D con los datos
 * inventados de `data/maquetas/cadama.ts`: cinco pantallas que van de fondo en
 * su tarjeta del carrusel —inicio, catálogo, producto, carrito y pago—. Misma
 * vista lógica que la de Requena: ANCHO × ALTO, la proporción del hueco de la
 * tarjeta debajo de la barra.
 */

export const ANCHO = 1040
export const ALTO = 638

type G = CanvasRenderingContext2D

interface Letra {
  t?: number
  p?: number
  c?: string
  f?: string
  al?: CanvasTextAlign
  esp?: number
}

function txt(g: G, s: string, x: number, y: number, { t = 13, p = 400, c = C.texto, f = SANS, al = 'left', esp = 0 }: Letra = {}) {
  g.font = `${p} ${t}px ${f}`
  g.fillStyle = c
  g.textAlign = al
  g.letterSpacing = `${esp}px`
  g.fillText(s, x, y)
  const w = g.measureText(s).width
  g.textAlign = 'left'
  g.letterSpacing = '0px'
  return w
}

function rect(g: G, x: number, y: number, w: number, h: number, fondo: string | CanvasGradient | null, borde: string | null = null, grosor = 1) {
  if (fondo) {
    g.fillStyle = fondo
    g.fillRect(x, y, w, h)
  }
  if (borde) {
    g.strokeStyle = borde
    g.lineWidth = grosor
    g.strokeRect(x + grosor / 2, y + grosor / 2, w - grosor, h - grosor)
  }
}

/** Un botón con el texto centrado. */
function boton(g: G, s: string, x: number, y: number, w: number, h: number, fondo: string, color: string, t = 14, borde: string | null = null) {
  rect(g, x, y, w, h, fondo, borde)
  txt(g, s, x + w / 2, y + h / 2 + t * 0.36, { t, p: 800, c: color, al: 'center' })
}

function bolsa(g: G, x: number, y: number, c: string) {
  g.strokeStyle = c
  g.lineWidth = 1.6
  g.strokeRect(x, y + 4, 13, 10)
  g.beginPath()
  g.arc(x + 6.5, y + 4, 3.5, Math.PI, 0)
  g.stroke()
}

// ── La cabecera de la tienda ────────────────────────────────────────────────

/** La franja de arriba, con los umbrales de envío gratis. */
function franja(g: G) {
  rect(g, 0, 0, ANCHO, 28, C.bordoOscuro)
  const a = `Envío gratis desde ${pesos(envioGratis.general)}`
  const b = `En Gran Resistencia, desde ${pesos(envioGratis.granResistencia)}`
  let x = -60
  for (let k = 0; x < ANCHO; k++) {
    x += txt(g, k % 2 ? b : a, x, 19, { t: 12, p: 700, c: '#f6e9ea' }) + 22
    txt(g, '·', x - 13, 19, { t: 12, p: 700, c: '#f6e9ea' })
  }
}

function logo(g: G, x: number, y: number) {
  g.save()
  g.beginPath()
  g.arc(x, y, 26, 0, Math.PI * 2)
  g.clip()
  flores(g, x - 26, y - 26, 52, 52, 3)
  g.restore()
  const oro = g.createLinearGradient(0, y - 22, 0, y + 6)
  oro.addColorStop(0, '#e9c983')
  oro.addColorStop(0.55, C.dorado)
  oro.addColorStop(1, '#a8772f')
  g.font = `700 34px ${ANGOSTA}`
  g.fontStretch = 'condensed'
  g.fillStyle = oro
  g.fillText('CADAMA', x + 38, y + 4)
  g.fontStretch = 'normal'
  txt(g, 'ROPA Y BIJOUTERIE', x + 39, y + 22, { t: 9.5, p: 600, c: C.magenta, esp: 2.6 })
}

/** La franja, el logo, el buscador, el carrito y, si va, la barra de categorías. */
function cabecera(g: G, { carrito = 1, nav = true, activa = '' } = {}) {
  franja(g)
  rect(g, 0, 28, ANCHO, 78, C.blanco)
  logo(g, 104, 66)
  if (nav) {
    rect(g, 330, 46, 460, 40, C.crema, '#8a5a62')
    g.strokeStyle = C.bordo
    g.lineWidth = 2
    g.beginPath()
    g.arc(352, 64, 6, 0, Math.PI * 2)
    g.moveTo(356.5, 68.5)
    g.lineTo(361, 73)
    g.stroke()
    txt(g, 'Buscar: vestidos, remeras, aros…', 372, 71, { t: 13, c: '#7b6267' })
    boton(g, 'Buscar', 710, 46, 80, 40, C.bordo, C.blanco, 13)
  }
  rect(g, 828, 46, 132, 40, C.bordo)
  bolsa(g, 846, 57, C.blanco)
  txt(g, `Carrito (${carrito})`, 870, 71, { t: 13.5, p: 800, c: C.blanco })
  if (!nav) {
    rect(g, 0, 106, ANCHO, 1, '#e4d6d4')
    return 107
  }
  rect(g, 0, 106, ANCHO, 46, C.bordo)
  const items = [...categorias.filter((c) => c !== 'Bijouterie'), 'Bijouterie', 'Ofertas']
  g.font = `800 14px ${SANS}`
  const anchos = items.map((s) => g.measureText(s).width + 40)
  let x = (ANCHO - anchos.reduce((a, b) => a + b, 0)) / 2
  items.forEach((s, k) => {
    const w = anchos[k]
    if (s === 'Ofertas') rect(g, x, 110, w, 38, C.magenta)
    if (s === activa) rect(g, x, 110, w, 38, C.rosa)
    const color = s === activa ? C.bordo : s === 'Bijouterie' ? '#efc76f' : C.blanco
    txt(g, s, x + w / 2, 134, { t: 14, p: 800, c: color, al: 'center' })
    x += w
  })
  return 152
}

function migas(g: G, partes: string[], y: number) {
  let x = 48
  partes.forEach((s, k) => {
    const ultima = k === partes.length - 1
    const w = txt(g, s, x, y, { t: 12.5, p: ultima ? 800 : 400, c: ultima ? C.tinta : C.texto })
    if (!ultima) {
      rect(g, x, y + 3, w, 1, C.texto)
      txt(g, '›', x + w + 7, y, { t: 12, c: C.texto })
    }
    x += w + 22
  })
}

// ── Inicio ──────────────────────────────────────────────────────────────────

function pantallaInicio(g: G) {
  const y0 = cabecera(g)
  flores(g, 0, y0, ANCHO, 372, 11)
  // La tarjeta crema del hero.
  rect(g, 40, y0 + 22, 400, 328, '#f3e9e8')
  txt(g, 'ROPA Y BIJOUTERIE', 84, y0 + 70, { t: 12, p: 800, c: C.magenta, esp: 3 })
  ;['Te ayudamos a', 'sentirte única con', 'nuestras prendas.'].forEach((s, k) =>
    txt(g, s, 84, y0 + 116 + k * 42, { t: 36, f: SERIF, c: C.tinta }),
  )
  ;['Ropa pensada para todos los cuerpos, con las', 'medidas de cada prenda para que sepas cómo', 'te va a quedar.'].forEach((s, k) =>
    txt(g, s, 84, y0 + 230 + k * 21, { t: 13.5, c: C.texto }),
  )
  boton(g, 'Ver colección', 84, y0 + 290, 170, 42, C.bordo, C.blanco, 15)

  const y1 = y0 + 372
  rect(g, 0, y1, ANCHO, ALTO - y1, C.crema)
  txt(g, '¿Qué estás buscando?', ANCHO / 2, y1 + 44, { t: 28, f: SERIF, c: C.tinta, al: 'center' })
  txt(g, 'Elegí una categoría y entrá directo.', ANCHO / 2, y1 + 70, { t: 13.5, c: C.texto, al: 'center' })
  const oro = g.createLinearGradient(400, 0, 640, 0)
  oro.addColorStop(0, '#dcb262')
  oro.addColorStop(0.55, '#f8e8c4')
  oro.addColorStop(1, '#d9ac58')
  const tejas: Array<[string, string | CanvasGradient, string]> = [
    ['Ropa', C.rosa, C.tinta],
    ['Bijouterie', oro, C.tinta],
    ['Ofertas', C.magenta, C.blanco],
  ]
  tejas.forEach(([s, fondo, color], k) => {
    const x = 120 + k * 280
    rect(g, x, y1 + 92, 240, 120, fondo)
    txt(g, s, x + 120, y1 + 140, { t: 30, f: SERIF, c: color, al: 'center' })
  })
}

// ── Catálogo ────────────────────────────────────────────────────────────────

function tarjeta(g: G, p: Producto, x: number, y: number, w: number) {
  foto(g, p.silueta, p.colores[0], x, y, w, 210)
  if (p.nuevo) {
    rect(g, x + 10, y + 10, 48, 20, C.bordo)
    txt(g, 'Nuevo', x + 34, y + 24, { t: 10.5, p: 800, c: C.blanco, al: 'center' })
  }
  txt(g, p.nombre, x, y + 236, { t: 14.5, p: 800, c: C.tinta })
  const talles = p.talles.length === 1 ? 'Talle único' : `Talles ${p.talles.slice(0, -1).join(', ')} y ${p.talles.at(-1)}`
  txt(g, talles, x, y + 256, { t: 12.5, c: C.texto })
  const w0 = txt(g, pesos(p.precio), x, y + 286, { t: 21, p: 800, c: C.bordo })
  if (p.antes) {
    const w1 = txt(g, pesos(p.antes), x + w0 + 10, y + 284, { t: 13, c: '#8c7378' })
    rect(g, x + w0 + 10, y + 279, w1, 1, '#8c7378')
  }
  boton(g, 'Elegir talle', x, y + 302, w, 38, C.bordo, C.blanco, 13.5)
}

function pantallaCatalogo(g: G) {
  const y0 = cabecera(g)
  rect(g, 0, y0, ANCHO, ALTO - y0, C.crema)
  migas(g, ['Inicio', 'Ropa'], y0 + 28)
  txt(g, 'Ropa', 48, y0 + 72, { t: 34, f: SERIF, c: C.tinta })

  const lista = [producto('p4'), producto('p1'), producto('p13'), producto('p5')]
  // La barra de ordenar y filtrar, con un filtro puesto.
  const ty = y0 + 88
  rect(g, 48, ty, 944, 42, C.blanco, C.borde)
  txt(g, '8 productos', 64, ty + 26, { t: 13, c: C.texto })
  rect(g, 676, ty, 1, 42, C.borde)
  txt(g, '⇅', 692, ty + 27, { t: 14, p: 700, c: C.bordo })
  txt(g, 'Ordenar', 710, ty + 26, { t: 13, p: 800, c: C.tinta })
  txt(g, 'Lo más vendido', 768, ty + 26, { t: 12.5, c: C.texto })
  rect(g, 884, ty, 1, 42, C.borde)
  txt(g, 'Filtrar (1)', 906, ty + 26, { t: 13, p: 800, c: C.tinta })
  rect(g, 48, ty + 52, 88, 26, C.rosa)
  txt(g, 'Talle M  ✕', 60, ty + 69, { t: 12, p: 700, c: C.tinta })

  const w = (944 - 3 * 24) / 4
  lista.forEach((p, k) => tarjeta(g, p, 48 + k * (w + 24), ty + 92, w))
}

// ── Producto ────────────────────────────────────────────────────────────────

function pantallaProducto(g: G, carrito = 1) {
  const y0 = cabecera(g, { carrito, activa: 'Vestidos' })
  rect(g, 0, y0, ANCHO, ALTO - y0, C.crema)
  const p = producto('p5')
  migas(g, ['Inicio', 'Vestidos', p.nombre], y0 + 26)
  const y = y0 + 42
  foto(g, p.silueta, p.colores[0], 48, y, 440, ALTO - y)
  rect(g, 48, y, 440, ALTO - y, null, '#e7d3d3')

  const x = 528
  rect(g, x, y, 464, ALTO - y, C.blanco)
  const ix = x + 36
  txt(g, p.nombre, ix, y + 50, { t: 32, f: SERIF, c: C.tinta })
  txt(g, `Color: ${p.colores[0].nombre}`, ix, y + 76, { t: 13, c: C.texto })
  txt(g, pesos(p.precio), ix, y + 116, { t: 30, p: 800, c: C.bordo })
  txt(g, 'La misma prenda en otros colores', ix, y + 148, { t: 13, p: 800, c: C.tinta })
  let cx = ix
  p.colores.forEach((c, k) => {
    g.font = `600 13px ${SANS}`
    const w = g.measureText(c.nombre).width + 52
    rect(g, cx, y + 160, w, 38, k === 0 ? C.rosa : C.blanco, k === 0 ? C.bordo : C.borde)
    rect(g, cx + 14, y + 171, 16, 16, c.hex)
    txt(g, c.nombre, cx + 38, y + 184, { t: 13, p: 600, c: C.tinta })
    cx += w + 10
  })
  txt(g, 'Elegí el talle', ix, y + 226, { t: 13, p: 800, c: C.tinta })
  p.talles.forEach((t, k) => {
    const tx = ix + k * 58
    const agotado = p.agotados?.includes(t)
    const elegido = t === 'S'
    rect(g, tx, y + 236, 48, 44, elegido ? C.bordo : C.blanco, agotado ? '#d9c6c8' : C.bordo, 1.5)
    txt(g, t, tx + 24, y + 264, { t: 15, p: 800, c: elegido ? C.blanco : agotado ? '#b9a5a8' : C.bordo, al: 'center' })
    if (agotado) {
      g.strokeStyle = '#d9c6c8'
      g.lineWidth = 1.2
      g.beginPath()
      g.moveTo(tx + 4, y + 276)
      g.lineTo(tx + 44, y + 240)
      g.stroke()
    }
  })
  txt(g, 'Cantidad', ix, y + 308, { t: 13, p: 800, c: C.tinta })
  boton(g, '−', ix, y + 318, 40, 38, '#efe1df', C.tinta, 16, C.borde)
  txt(g, '1', ix + 64, y + 343, { t: 15, p: 800, c: C.tinta, al: 'center' })
  boton(g, '+', ix + 88, y + 318, 40, 38, '#efe1df', C.tinta, 16, C.borde)
  boton(g, 'Agregar al carrito', ix, y + 372, 392, 48, C.bordo, C.blanco, 16)
  txt(g, 'Medidas de la prenda', ix, y + 452, { t: 18, f: SERIF, c: C.tinta })
}

// ── Carrito lateral ─────────────────────────────────────────────────────────

function pantallaCarrito(g: G) {
  pantallaProducto(g, 2)
  rect(g, 0, 0, ANCHO, ALTO, 'rgba(74,0,18,0.55)')

  const x = 640
  const w = ANCHO - x
  rect(g, x, 0, w, ALTO, C.blanco)
  rect(g, x, 0, w, 56, C.bordoOscuro)
  txt(g, 'Tu carrito (2)', x + 20, 34, { t: 15, p: 800, c: C.blanco })
  rect(g, ANCHO - 54, 9, 38, 38, null, '#e3b866', 1.5)
  g.strokeStyle = C.blanco
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(ANCHO - 43, 20)
  g.lineTo(ANCHO - 27, 36)
  g.moveTo(ANCHO - 27, 20)
  g.lineTo(ANCHO - 43, 36)
  g.stroke()

  const lineas = [
    { p: producto('p5'), detalle: 'Talle S · Bordó' },
    { p: producto('p9'), detalle: 'Talle único · Dorado' },
  ]
  const total = lineas.reduce((s, l) => s + l.p.precio, 0)
  rect(g, x, 56, w, 96, C.crema)
  const falta = envioGratis.general - total
  let tx = x + 20
  tx += txt(g, 'Te faltan ', tx, 84, { t: 14, c: C.tinta })
  tx += txt(g, pesos(falta), tx, 84, { t: 14, p: 800, c: C.tinta })
  txt(g, ' para el envío gratis.', tx, 84, { t: 14, c: C.tinta })
  rect(g, x + 20, 98, w - 40, 8, '#f1c9d2')
  rect(g, x + 20, 98, (w - 40) * (total / envioGratis.general), 8, C.magenta)
  txt(g, 'En Gran Resistencia ya tenés envío gratis.', x + 20, 132, { t: 12.5, p: 700, c: C.verde })

  lineas.forEach(({ p, detalle }, k) => {
    const y = 172 + k * 128
    foto(g, p.silueta, p.colores[0], x + 20, y, 80, 100)
    txt(g, p.nombre, x + 116, y + 18, { t: 14, p: 800, c: C.tinta })
    txt(g, detalle, x + 116, y + 38, { t: 12, c: C.texto })
    boton(g, '−', x + 116, y + 56, 38, 36, '#efe1df', C.tinta, 15, C.borde)
    txt(g, '1', x + 177, y + 79, { t: 14, p: 800, c: C.tinta, al: 'center' })
    boton(g, '+', x + 200, y + 56, 38, 36, C.blanco, C.tinta, 15, C.tinta)
    txt(g, pesos(p.precio), ANCHO - 20, y + 80, { t: 14, p: 700, c: C.bordo, al: 'right' })
    if (k === 0) rect(g, x + 20, y + 114, w - 40, 1, '#eedcdd')
  })

  rect(g, x, 480, w, 1, '#e4d6d4')
  txt(g, 'Total', x + 20, 512, { t: 19, p: 800, c: C.tinta })
  txt(g, 'Sin envío', x + 20, 532, { t: 12, c: C.texto })
  txt(g, pesos(total), ANCHO - 20, 520, { t: 30, p: 800, c: C.bordo, al: 'right' })
  rect(g, x + 20, 548, w - 40, 58, C.bordo)
  txt(g, 'PAGO SEGURO', x + w / 2, 570, { t: 11, p: 800, c: '#f2d6dc', al: 'center', esp: 1.6 })
  txt(g, 'FINALIZAR COMPRA', x + w / 2, 594, { t: 16, p: 800, c: C.blanco, al: 'center', esp: 1 })
  txt(g, 'Seguir comprando', x + w / 2, 628, { t: 13.5, p: 800, c: C.tinta, al: 'center' })
}

// ── Pago ────────────────────────────────────────────────────────────────────

function opcion(g: G, x: number, y: number, w: number, titulo: string, sello: string, bajada: string, elegida: boolean, precio: string) {
  rect(g, x, y, w, 70, elegida ? C.rosa : C.blanco, elegida ? C.bordo : '#8a5a62', elegida ? 2 : 1)
  g.strokeStyle = C.tinta
  g.lineWidth = 1.4
  g.beginPath()
  g.arc(x + 26, y + 26, 9, 0, Math.PI * 2)
  g.stroke()
  if (elegida) {
    g.fillStyle = C.bordo
    g.beginPath()
    g.arc(x + 26, y + 26, 5, 0, Math.PI * 2)
    g.fill()
  }
  const w0 = txt(g, titulo, x + 46, y + 31, { t: 14.5, p: 800, c: C.tinta })
  g.font = `800 12px ${SANS}`
  const ws = g.measureText(sello).width + 14
  rect(g, x + 56 + w0, y + 15, ws, 22, elegida ? C.bordo : C.rosa)
  txt(g, sello, x + 63 + w0, y + 31, { t: 12, p: 800, c: elegida ? C.blanco : C.tinta })
  txt(g, precio, x + w - 18, y + 31, { t: 14.5, p: 800, c: C.bordo, al: 'right' })
  txt(g, bajada, x + 46, y + 54, { t: 12.5, c: C.texto })
}

function pantallaPago(g: G) {
  const y0 = cabecera(g, { carrito: 2, nav: false })
  rect(g, 0, y0, ANCHO, ALTO - y0, C.crema)
  txt(g, 'Terminar la compra', 48, y0 + 52, { t: 34, f: SERIF, c: C.tinta })
  const pasos = ['Tu carrito', 'Datos de envío', 'Pago']
  let x = 48
  pasos.forEach((s, k) => {
    g.font = `700 14px ${SANS}`
    const w = g.measureText(s).width + 68
    const actual = k === 2
    rect(g, x, y0 + 70, w, 40, actual ? C.bordo : 'transparent', actual ? null : k < 2 ? C.bordo : C.borde, 1.5)
    rect(g, x + 14, y0 + 80, 20, 20, actual ? C.blanco : '#f1dfe2')
    txt(g, String(k + 1), x + 24, y0 + 95, { t: 12.5, p: 800, c: C.bordo, al: 'center' })
    txt(g, s, x + 46, y0 + 96, { t: 14, p: 700, c: actual ? C.blanco : C.tinta })
    x += w
    if (k < 2) {
      rect(g, x + 14, y0 + 90, 32, 1, C.bordo)
      x += 60
    }
  })

  const lineas = [producto('p5'), producto('p9')]
  const sub = lineas.reduce((s, p) => s + p.precio, 0)
  const desc = Math.round(sub * descuentoTransferencia)

  const y = y0 + 130
  rect(g, 48, y, 600, ALTO - y, C.blanco)
  rect(g, 76, y + 26, 30, 30, C.bordo)
  txt(g, '3', 91, y + 47, { t: 14, p: 800, c: C.blanco, al: 'center' })
  txt(g, '¿Cómo querés pagar?', 120, y + 50, { t: 24, f: SERIF, c: C.tinta })
  opcion(g, 76, y + 78, 544, 'Transferencia o efectivo', '10% off', 'Te pasamos los datos para transferir, o pagás en el local.', true, pesos(sub - desc))
  opcion(g, 76, y + 160, 544, 'Tarjeta de débito', 'Precio de lista', 'Pagás en la página de Mercado Pago.', false, pesos(sub))
  opcion(g, 76, y + 242, 544, 'Tarjeta de crédito en un pago', 'Precio de lista', 'Pagás en la página de Mercado Pago.', false, pesos(sub))

  const rx = 676
  const rw = 316
  rect(g, rx, y, rw, ALTO - y, C.blanco)
  txt(g, 'Tu compra', rx + 28, y + 48, { t: 24, f: SERIF, c: C.tinta })
  lineas.forEach((p, k) => {
    const ly = y + 70 + k * 78
    foto(g, p.silueta, p.colores[0], rx + 28, ly, 56, 66)
    txt(g, p.nombre, rx + 98, ly + 18, { t: 13.5, p: 800, c: C.tinta })
    txt(g, k ? 'Talle único · Dorado' : 'Talle S · Bordó', rx + 98, ly + 36, { t: 11.5, c: C.texto })
    txt(g, pesos(p.precio), rx + 98, ly + 56, { t: 13.5, p: 800, c: C.bordo })
  })
  const fy = y + 238
  rect(g, rx + 28, fy - 16, rw - 56, 1, '#e4d6d4')
  ;[
    ['2 productos', pesos(sub), C.tinta],
    ['Envío a Gran Resistencia', 'Gratis', C.verde],
    ['Transferencia, 10% off', '−' + pesos(desc), C.verde],
  ].forEach(([a, b, c], k) => {
    txt(g, a, rx + 28, fy + 8 + k * 24, { t: 13, c: C.texto })
    txt(g, b, rx + rw - 28, fy + 8 + k * 24, { t: 13, p: 800, c, al: 'right' })
  })
  txt(g, 'Total', rx + 28, fy + 104, { t: 18, p: 800, c: C.tinta })
  txt(g, pesos(sub - desc), rx + rw - 28, fy + 106, { t: 28, p: 800, c: C.bordo, al: 'right' })
  boton(g, 'Confirmar la compra', rx + 28, fy + 124, rw - 56, 48, C.bordo, C.blanco, 16)
}

const PANTALLAS = [pantallaInicio, pantallaCatalogo, pantallaProducto, pantallaCarrito, pantallaPago]

/** Cuántas pantallas tiene la maqueta: cada una es un fondo de la tarjeta. */
export const PANTALLAS_CADAMA = PANTALLAS.length

/** Dibuja la pantalla `k` en coordenadas lógicas de ANCHO × ALTO, desde 0, 0. */
export function dibujarCadama(g: G, k: number) {
  g.save()
  g.beginPath()
  g.rect(0, 0, ANCHO, ALTO)
  g.clip()
  g.fillStyle = C.crema
  g.fillRect(0, 0, ANCHO, ALTO)
  g.textBaseline = 'alphabetic'
  g.letterSpacing = '0px'
  PANTALLAS[k % PANTALLAS.length](g)
  g.restore()
}
