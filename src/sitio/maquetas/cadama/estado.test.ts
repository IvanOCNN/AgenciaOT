import { describe, expect, it } from 'vitest'
import { productos } from '../../../data/maquetas/cadama'
import { SILUETAS } from './dibujo'
import { MAXIMO, SIN_FILTROS, carrito, costoEnvio, descuento, faltaParaGratis, listar, opciones, subtotal } from './estado'

describe('maqueta de CADAMA', () => {
  it('la misma prenda en el mismo color y talle suma; en otro talle es otra línea', () => {
    let l = carrito([], { tipo: 'agregar', id: 'p5', color: 'Bordó', talle: 'S', cantidad: 1 })
    l = carrito(l, { tipo: 'agregar', id: 'p5', color: 'Bordó', talle: 'S', cantidad: 2 })
    l = carrito(l, { tipo: 'agregar', id: 'p5', color: 'Bordó', talle: 'M', cantidad: 1 })
    expect(l.map((x) => [x.talle, x.cantidad])).toEqual([['S', 3], ['M', 1]])
    expect(subtotal(l)).toBe(45_800 * 4)
  })

  it('la cantidad tiene tope y bajarla a cero saca la línea', () => {
    const l = carrito([], { tipo: 'agregar', id: 'p9', color: 'Dorado', talle: 'Único', cantidad: 9 })
    expect(l[0].cantidad).toBe(MAXIMO)
    expect(carrito(l, { tipo: 'cantidad', indice: 0, cantidad: 0 })).toEqual([])
  })

  it('el envío gratis llega antes en Gran Resistencia', () => {
    expect(faltaParaGratis(54_700)).toEqual({ general: 45_300, granResistencia: 0 })
    expect(costoEnvio('domicilio', '3500', 54_700)).toEqual({ costo: 0, zona: 'Gran Resistencia' })
    expect(costoEnvio('domicilio', '1414', 54_700)!.costo).toBeGreaterThan(0)
    expect(costoEnvio('domicilio', '35', 54_700)).toBeNull()
    expect(costoEnvio('retiro', '', 10)!.costo).toBe(0)
  })

  it('sólo la transferencia descuenta', () => {
    expect(descuento('transferencia', 50_000)).toBe(5_000)
    expect(descuento('debito', 50_000)).toBe(0)
  })

  it('un talle elegido tiene que estar en stock', () => {
    const conS = listar(productos, { tipo: 'categoria', categoria: 'Remeras' }, { ...SIN_FILTROS, talles: ['S'] }, 'nuevo')
    // La Remera Jazmín no tiene S.
    expect(conS.map((p) => p.id)).not.toContain('p13')
    expect(conS.length).toBeGreaterThan(0)
  })

  it('"sólo lo que hay en stock" saca lo agotado en todos los talles', () => {
    const abrigos = { tipo: 'categoria', categoria: 'Abrigos' } as const
    expect(listar(productos, abrigos, SIN_FILTROS, 'nuevo').map((p) => p.id)).toContain('p8')
    expect(listar(productos, abrigos, { ...SIN_FILTROS, soloStock: true }, 'nuevo').map((p) => p.id)).not.toContain('p8')
  })

  it('ordena por precio y por vendidos, y filtra por precio y color', () => {
    const ropa = { tipo: 'ropa' } as const
    const menor = listar(productos, ropa, SIN_FILTROS, 'menor').map((p) => p.precio)
    expect(menor).toEqual([...menor].sort((a, b) => a - b))
    const vendidos = listar(productos, ropa, SIN_FILTROS, 'vendido').map((p) => p.vendidos)
    expect(vendidos).toEqual([...vendidos].sort((a, b) => b - a))
    const rango = listar(productos, ropa, { ...SIN_FILTROS, desde: 30_000, hasta: 40_000 }, 'nuevo')
    expect(rango.every((p) => p.precio >= 30_000 && p.precio <= 40_000)).toBe(true)
    const negras = listar(productos, ropa, { ...SIN_FILTROS, colores: ['Negro'] }, 'nuevo')
    expect(negras.length).toBeGreaterThan(0)
    expect(negras.every((p) => p.colores.some((c) => c.nombre === 'Negro'))).toBe(true)
  })

  it('la búsqueda entiende plurales y tildes', () => {
    const buscar = (texto: string) => listar(productos, { tipo: 'busqueda', texto }, SIN_FILTROS, 'nuevo').map((p) => p.id)
    expect(buscar('vestidos')).toEqual(expect.arrayContaining(['p5', 'p6', 'p14']))
    expect(buscar('pantalones')).toEqual(expect.arrayContaining(['p3', 'p4']))
    expect(buscar('peonia')).toEqual(['p5'])
    expect(buscar('   ')).toEqual([])
  })

  it('las ofertas son las que tienen precio de antes, y el panel ofrece lo que hay', () => {
    const ofertas = listar(productos, { tipo: 'ofertas' }, SIN_FILTROS, 'nuevo')
    expect(ofertas.length).toBeGreaterThan(0)
    expect(ofertas.every((p) => p.antes! > p.precio)).toBe(true)
    expect(opciones(productos, { tipo: 'categoria', categoria: 'Bijouterie' }).talles).toEqual(['Único'])
  })

  it('cada prenda tiene su silueta, y sus talles agotados son talles suyos', () => {
    for (const p of productos) {
      expect(SILUETAS[p.silueta]).toBeTruthy()
      expect(p.agotados ?? []).toEqual((p.agotados ?? []).filter((t) => p.talles.includes(t)))
      if (p.medidas) expect(Object.keys(p.medidas).sort()).toEqual([...p.talles].sort())
    }
  })
})
