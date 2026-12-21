/**
 * Datos inventados para la maqueta de la tienda de CADAMA: la tarjeta del
 * carrusel y la ventana del proyecto. Las prendas, los precios y los colores
 * son de ejemplo; nada sale de la tienda real.
 */

export type Categoria = 'Remeras' | 'Pantalones' | 'Vestidos' | 'Abrigos' | 'Bijouterie'
export type Talle = 'S' | 'M' | 'L' | 'XL' | 'Único'
/** La forma que dibuja la maqueta en lugar de una foto. */
export type Silueta = 'remera' | 'musculosa' | 'pantalon' | 'vestido' | 'campera' | 'saco' | 'aros' | 'collar' | 'pulsera' | 'anillo'

export interface Color {
  nombre: string
  hex: string
}

export interface Producto {
  id: string
  nombre: string
  categoria: Categoria
  precio: number
  /** Precio de antes, si está en oferta. */
  antes?: number
  talles: Talle[]
  colores: Color[]
  silueta: Silueta
  /** Medidas de la prenda, en cm, por talle: lo que la tienda muestra para elegir. */
  medidas?: Partial<Record<Talle, { busto?: number; cintura?: number; largo: number }>>
  nuevo?: boolean
  /** Talles sin stock: se ven tachados y no se pueden elegir. */
  agotados?: Talle[]
  /** Unidades vendidas, inventadas: ordenan "Lo más vendido". */
  vendidos: number
}

const BORDO: Color = { nombre: 'Bordó', hex: '#7a0f2e' }
const NEGRO: Color = { nombre: 'Negro', hex: '#1d1a1c' }
const CRUDO: Color = { nombre: 'Crudo', hex: '#efe4d6' }
const ROSA: Color = { nombre: 'Rosa viejo', hex: '#d9a0a6' }
const VERDE: Color = { nombre: 'Verde oliva', hex: '#6b6b3a' }
const CAMEL: Color = { nombre: 'Camel', hex: '#b98a5a' }
const AZUL: Color = { nombre: 'Azul jean', hex: '#4a6584' }
const DORADO: Color = { nombre: 'Dorado', hex: '#c9a24a' }
const PLATEADO: Color = { nombre: 'Plateado', hex: '#b9bcc2' }

export const productos: Producto[] = [
  {
    id: 'p1', nombre: 'Remera Luna de algodón', categoria: 'Remeras', precio: 18_900, talles: ['S', 'M', 'L', 'XL'], vendidos: 48, agotados: ['XL'],
    colores: [CRUDO, NEGRO, ROSA], silueta: 'remera', nuevo: true,
    medidas: { S: { busto: 92, largo: 62 }, M: { busto: 98, largo: 64 }, L: { busto: 104, largo: 66 }, XL: { busto: 110, largo: 68 } },
  },
  {
    id: 'p2', nombre: 'Musculosa Brisa', categoria: 'Remeras', precio: 14_500, antes: 17_900, talles: ['S', 'M', 'L'], vendidos: 31,
    colores: [BORDO, CRUDO], silueta: 'musculosa',
    medidas: { S: { busto: 88, largo: 58 }, M: { busto: 94, largo: 60 }, L: { busto: 100, largo: 62 } },
  },
  {
    id: 'p3', nombre: 'Pantalón Palazzo Río', categoria: 'Pantalones', precio: 32_400, talles: ['S', 'M', 'L', 'XL'], vendidos: 22, agotados: ['S'],
    colores: [NEGRO, CAMEL, VERDE], silueta: 'pantalon',
    medidas: { S: { cintura: 66, largo: 104 }, M: { cintura: 72, largo: 105 }, L: { cintura: 78, largo: 106 }, XL: { cintura: 84, largo: 107 } },
  },
  {
    id: 'p4', nombre: 'Jean Mom Paraná', categoria: 'Pantalones', precio: 38_900, talles: ['S', 'M', 'L'], vendidos: 57,
    colores: [AZUL], silueta: 'pantalon', nuevo: true,
    medidas: { S: { cintura: 68, largo: 100 }, M: { cintura: 74, largo: 101 }, L: { cintura: 80, largo: 102 } },
  },
  {
    id: 'p5', nombre: 'Vestido Peonía', categoria: 'Vestidos', precio: 45_800, talles: ['S', 'M', 'L'], vendidos: 39, agotados: ['L'],
    colores: [BORDO, ROSA], silueta: 'vestido', nuevo: true,
    medidas: { S: { busto: 86, largo: 110 }, M: { busto: 92, largo: 112 }, L: { busto: 98, largo: 114 } },
  },
  {
    id: 'p6', nombre: 'Vestido Camelia corto', categoria: 'Vestidos', precio: 36_200, antes: 42_000, talles: ['S', 'M', 'L', 'XL'], vendidos: 26,
    colores: [NEGRO, VERDE], silueta: 'vestido',
    medidas: { S: { busto: 88, largo: 88 }, M: { busto: 94, largo: 90 }, L: { busto: 100, largo: 92 }, XL: { busto: 106, largo: 94 } },
  },
  {
    id: 'p7', nombre: 'Campera Bruma de paño', categoria: 'Abrigos', precio: 68_500, talles: ['S', 'M', 'L'], vendidos: 12, agotados: ['M'],
    colores: [CAMEL, NEGRO], silueta: 'campera',
    medidas: { S: { busto: 98, largo: 70 }, M: { busto: 104, largo: 72 }, L: { busto: 110, largo: 74 } },
  },
  {
    id: 'p8', nombre: 'Saco tejido Algarrobo', categoria: 'Abrigos', precio: 41_300, talles: ['Único'], vendidos: 18, agotados: ['Único'],
    colores: [CRUDO, BORDO], silueta: 'saco',
  },
  {
    id: 'p9', nombre: 'Aros Gota dorados', categoria: 'Bijouterie', precio: 8_900, talles: ['Único'], vendidos: 64,
    colores: [DORADO, PLATEADO], silueta: 'aros', nuevo: true,
  },
  {
    id: 'p10', nombre: 'Collar Lapacho', categoria: 'Bijouterie', precio: 12_400, antes: 15_500, talles: ['Único'], vendidos: 35,
    colores: [DORADO], silueta: 'collar',
  },
  {
    id: 'p11', nombre: 'Pulsera Esterlina trenzada', categoria: 'Bijouterie', precio: 9_700, talles: ['Único'], vendidos: 29,
    colores: [PLATEADO, DORADO], silueta: 'pulsera',
  },
  {
    id: 'p12', nombre: 'Anillo Piedra luna', categoria: 'Bijouterie', precio: 7_200, talles: ['Único'], vendidos: 21,
    colores: [PLATEADO], silueta: 'anillo', nuevo: true,
  },
  {
    id: 'p13', nombre: 'Remera Jazmín manga corta', categoria: 'Remeras', precio: 16_800, antes: 19_900, talles: ['S', 'M', 'L', 'XL'], vendidos: 44, agotados: ['S'],
    colores: [ROSA, VERDE], silueta: 'remera',
    medidas: { S: { busto: 90, largo: 60 }, M: { busto: 96, largo: 62 }, L: { busto: 102, largo: 64 }, XL: { busto: 108, largo: 66 } },
  },
  {
    id: 'p14', nombre: 'Vestido Totora largo', categoria: 'Vestidos', precio: 52_300, talles: ['S', 'M', 'L'], vendidos: 9,
    colores: [CAMEL, CRUDO], silueta: 'vestido', nuevo: true,
    medidas: { S: { busto: 86, largo: 128 }, M: { busto: 92, largo: 130 }, L: { busto: 98, largo: 132 } },
  },
]

export const categorias: Categoria[] = ['Remeras', 'Pantalones', 'Vestidos', 'Abrigos', 'Bijouterie']

/** Lo de la franja de arriba y el carrito: desde cuánto el envío es gratis. */
export const envioGratis = { general: 100_000, granResistencia: 50_000 }

/** Descuento por pagar con transferencia, como en la tienda. */
export const descuentoTransferencia = 0.1

/**
 * Lo que sale el envío a domicilio, inventado: menos en los códigos postales
 * de Gran Resistencia, y gratis desde el umbral de cada zona.
 */
export const envio = {
  codigosGranResistencia: ['3500', '3501', '3503', '3505', '3514'],
  granResistencia: 4_900,
  resto: 8_900,
}

export const producto = (id: string) => productos.find((p) => p.id === id)!
