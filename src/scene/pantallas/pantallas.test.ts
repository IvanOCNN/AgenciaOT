import { describe, expect, it } from 'vitest'
import { ARCHIVOS, costos, cursor, enLaFuente, resaltar } from './codigo'
import { sonando } from './musica'
import { renglonesTerminal } from './terminal'
import armarCuarto from '../../../scripts/armar-cuarto.py?raw'
import { origen } from '../pantallasVivas'

describe('el resaltador', () => {
  const fuente = "import { a } from './b'\n/** dos\n renglones */\nconst n = 42 // fin\nfunction f(x: Tipo) {\n  return 'hola'\n}"
  const renglones = resaltar(fuente)

  it('devuelve el mismo texto, renglón por renglón', () => {
    expect(renglones.map((r) => r.map((t) => t.texto).join(''))).toEqual(fuente.split('\n'))
  })

  it('colorea cada cosa por lo que es', () => {
    const tinta = (texto: string) => renglones.flat().find((t) => t.texto === texto)?.tinta
    expect(tinta('import')).toBe('clave')
    expect(tinta("'./b'")).toBe('cadena')
    expect(tinta(' renglones */')).toBe('comentario')
    expect(tinta('42')).toBe('numero')
    expect(tinta('// fin')).toBe('comentario')
    expect(tinta('f')).toBe('funcion')
    expect(tinta('Tipo')).toBe('tipo')
  })

  it('se lleva los CRLF de Windows', () => {
    expect(resaltar('a\r\nb').map((r) => r.map((t) => t.texto).join(''))).toEqual(['a', 'b'])
  })

  it('cambia lo que Taragüí no tiene', () => {
    expect(enLaFuente('año → ✓')).toBe('año → ?')
  })

  it('lee archivos de verdad del sitio', () => {
    for (const { fuente } of ARCHIVOS) expect(resaltar(fuente).length).toBeGreaterThan(20)
  })
})

describe('el cursor del editor', () => {
  const medidas = costos(resaltar('ab\n  cd\ne'))

  it('no cobra la sangría', () => {
    expect(medidas.map((m) => m.cuesta)).toEqual([3, 3, 2])
    expect(cursor(medidas, 0, 3)).toEqual({ renglon: 1, columna: 2, fin: false })
  })

  it('termina en el último carácter', () => {
    expect(cursor(medidas, 0, 99)).toEqual({ renglon: 2, columna: 1, fin: true })
  })
})

describe('las pantallas', () => {
  it('el reproductor pasa de tema y vuelve a empezar', () => {
    const vistos = new Set(Array.from({ length: 900 }, (_, s) => sonando(s).tema.titulo))
    expect(vistos.size).toBe(4)
    expect(sonando(0).va).toBeLessThan(sonando(0).tema.dura)
    // A los 820 s de música (61 ya sonaron al arrancar) vuelve el primero, desde cero.
    expect(sonando(820 - 61)).toMatchObject({ i: 0, va: 0 })
  })

  it('la terminal escribe el comando antes de la salida', () => {
    expect(renglonesTerminal(0.5)[0].partes.at(-1)?.[0]).toMatch(/^pn/)
    expect(renglonesTerminal(20).length).toBeGreaterThan(5)
  })

  it('en las pausas la terminal espera con el prompt', () => {
    // A los 7,5 s el build terminó y falta para el comando que sigue.
    const renglones = renglonesTerminal(7.5)
    expect(renglones.at(-1)?.partes.map(([texto]) => texto).join('')).toBe('~/ot-web fabri $ ')
  })

  it('el lienzo tiene los azulejos que arma Blender', () => {
    // `AZULEJOS = (4, 2)` en armar-cuarto.py: si cambia, cada monitor mira otro azulejo.
    expect(armarCuarto).toMatch(/^AZULEJOS = \(4, 2\)\r?$/m)
    // Con flipY apagado la primera fila del lienzo es la de arriba: ahí van 4 a 7.
    expect(origen(0)).toEqual([0, 128])
    expect(origen(3)).toEqual([768, 128])
    expect(origen(4)).toEqual([0, 0])
    expect(origen(7)).toEqual([768, 0])
  })
})
