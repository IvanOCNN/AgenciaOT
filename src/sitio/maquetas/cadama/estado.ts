import {
  descuentoTransferencia,
  envio,
  envioGratis,
  producto,
  type Categoria,
  type Producto,
  type Talle,
} from '../../../data/maquetas/cadama'

/** Una prenda en el carrito: el mismo producto en otro color o talle es otra línea. */
export interface Linea {
  id: string
  color: string
  talle: Talle
  cantidad: number
}

export type Accion =
  | { tipo: 'agregar'; id: string; color: string; talle: Talle; cantidad: number }
  | { tipo: 'cantidad'; indice: number; cantidad: number }
  | { tipo: 'quitar'; indice: number }
  | { tipo: 'vaciar' }

/** Tope por línea, como un stock chico. */
export const MAXIMO = 5

export function carrito(lineas: Linea[], a: Accion): Linea[] {
  switch (a.tipo) {
    case 'agregar': {
      const i = lineas.findIndex((l) => l.id === a.id && l.color === a.color && l.talle === a.talle)
      if (i < 0) return [...lineas, { id: a.id, color: a.color, talle: a.talle, cantidad: Math.min(MAXIMO, a.cantidad) }]
      return lineas.map((l, k) => (k === i ? { ...l, cantidad: Math.min(MAXIMO, l.cantidad + a.cantidad) } : l))
    }
    case 'cantidad':
      if (a.cantidad < 1) return lineas.filter((_, k) => k !== a.indice)
      return lineas.map((l, k) => (k === a.indice ? { ...l, cantidad: Math.min(MAXIMO, a.cantidad) } : l))
    case 'quitar':
      return lineas.filter((_, k) => k !== a.indice)
    case 'vaciar':
      return []
  }
}

export const unidades = (lineas: Linea[]) => lineas.reduce((s, l) => s + l.cantidad, 0)
export const subtotal = (lineas: Linea[]) => lineas.reduce((s, l) => s + producto(l.id).precio * l.cantidad, 0)

/** Lo que le falta a la compra para el envío gratis, en cada zona; 0 si ya llega. */
export function faltaParaGratis(monto: number) {
  return {
    general: Math.max(0, envioGratis.general - monto),
    granResistencia: Math.max(0, envioGratis.granResistencia - monto),
  }
}

export const enStock = (p: Producto, t: Talle) => !p.agotados?.includes(t)
export const hayStock = (p: Producto) => p.talles.some((t) => enStock(p, t))

export interface Filtros {
  soloStock: boolean
  talles: Talle[]
  colores: string[]
  desde: number | null
  hasta: number | null
}

export const SIN_FILTROS: Filtros = { soloStock: false, talles: [], colores: [], desde: null, hasta: null }

export const contarFiltros = (f: Filtros) =>
  Number(f.soloStock) + f.talles.length + f.colores.length + Number(f.desde !== null) + Number(f.hasta !== null)

export type Orden = 'nuevo' | 'vendido' | 'menor' | 'mayor'

export const ORDENES: Array<{ id: Orden; nombre: string }> = [
  { id: 'nuevo', nombre: 'Lo más nuevo primero' },
  { id: 'vendido', nombre: 'Lo más vendido' },
  { id: 'menor', nombre: 'Menor precio' },
  { id: 'mayor', nombre: 'Mayor precio' },
]

/** De dónde sale un listado: una categoría, "Ropa" entera, las ofertas o una búsqueda. */
export type Alcance =
  | { tipo: 'categoria'; categoria: Categoria }
  | { tipo: 'ropa' }
  | { tipo: 'ofertas' }
  | { tipo: 'busqueda'; texto: string }

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function enAlcance(p: Producto, a: Alcance) {
  switch (a.tipo) {
    case 'categoria':
      return p.categoria === a.categoria
    case 'ropa':
      return p.categoria !== 'Bijouterie'
    case 'ofertas':
      return p.antes !== undefined
    case 'busqueda': {
      const q = sinTildes(a.texto.trim())
      // "vestidos" encuentra "Vestido": se compara cada palabra sin la s del plural.
      const palabras = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/e?s$/, ''))
      const donde = sinTildes(`${p.nombre} ${p.categoria}`)
      return palabras.length > 0 && palabras.every((w) => donde.includes(w))
    }
  }
}

/** El número de un id, que sigue el orden de carga: el más alto es el más nuevo. */
const numero = (p: Producto) => Number(p.id.slice(1))

export function listar(todos: Producto[], alcance: Alcance, f: Filtros, orden: Orden) {
  const l = todos.filter((p) => {
    if (!enAlcance(p, alcance)) return false
    if (f.soloStock && !hayStock(p)) return false
    // Un talle elegido tiene que estar en stock, como en la tienda.
    if (f.talles.length && !f.talles.some((t) => p.talles.includes(t) && enStock(p, t))) return false
    if (f.colores.length && !p.colores.some((c) => f.colores.includes(c.nombre))) return false
    if (f.desde !== null && p.precio < f.desde) return false
    if (f.hasta !== null && p.precio > f.hasta) return false
    return true
  })
  const por: Record<Orden, (a: Producto, b: Producto) => number> = {
    nuevo: (a, b) => numero(b) - numero(a),
    vendido: (a, b) => b.vendidos - a.vendidos,
    menor: (a, b) => a.precio - b.precio,
    mayor: (a, b) => b.precio - a.precio,
  }
  return l.sort(por[orden])
}

/** Los talles y colores que tiene sentido ofrecer en el panel, para lo que hay en el alcance. */
export function opciones(todos: Producto[], alcance: Alcance) {
  const l = todos.filter((p) => enAlcance(p, alcance))
  const talles = (['S', 'M', 'L', 'XL', 'Único'] as Talle[]).filter((t) => l.some((p) => p.talles.includes(t)))
  const colores = new Map<string, string>()
  l.forEach((p) => p.colores.forEach((c) => colores.set(c.nombre, c.hex)))
  const precios = l.map((p) => p.precio)
  return {
    talles,
    colores: [...colores].map(([nombre, hex]) => ({ nombre, hex })),
    minimo: precios.length ? Math.min(...precios) : 0,
    maximo: precios.length ? Math.max(...precios) : 0,
  }
}

export type Entrega = 'retiro' | 'domicilio'
export type Pago = 'transferencia' | 'debito' | 'credito'

/**
 * Lo que sale el envío: el retiro es gratis; a domicilio hace falta un código
 * postal de cuatro dígitos, y es gratis desde el umbral de su zona. `null` si
 * todavía no se puede calcular.
 */
export function costoEnvio(entrega: Entrega, cp: string, monto: number) {
  if (entrega === 'retiro') return { costo: 0, zona: null }
  if (!/^\d{4}$/.test(cp.trim())) return null
  const gr = envio.codigosGranResistencia.includes(cp.trim())
  const umbral = gr ? envioGratis.granResistencia : envioGratis.general
  return { costo: monto >= umbral ? 0 : gr ? envio.granResistencia : envio.resto, zona: gr ? 'Gran Resistencia' : 'Resto del país' }
}

/** El descuento por la forma de pago: sólo la transferencia tiene. */
export const descuento = (pago: Pago | null, monto: number) =>
  pago === 'transferencia' ? Math.round(monto * descuentoTransferencia) : 0
