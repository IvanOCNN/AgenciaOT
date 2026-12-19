import { describe, expect, it } from 'vitest'
import { ARCHIVOS, costos, cursor, enLaFuente, resaltar } from './codigo'
import { ARRANQUE, CICLO, sonando, TEMAS } from './musica'
import { agente, CICLO as CICLO_AGENTE } from './terminal'
import armarCuarto from '../../../scripts/armar-cuarto.py?raw'
import { origen } from '../pantallasVivas'
import { ICONOS } from './pincel'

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
    const vistos = new Set(Array.from({ length: CICLO }, (_, s) => sonando(s).tema.titulo))
    expect(vistos.size).toBe(TEMAS.length)
    expect(sonando(0).va).toBeLessThan(sonando(0).tema.dura)
    // Al terminar la lista (lo de ARRANQUE ya sonó al arrancar) vuelve el primero, desde cero.
    expect(sonando(CICLO - ARRANQUE)).toMatchObject({ i: 0, va: 0 })
  })

  describe('el agente de la terminal', () => {
    const escrito = (t: number) => agente(t).renglones.map((r) => r.partes.map(([texto]) => texto).join(''))

    it('primero le escriben, y el pedido no está en la lista hasta el Enter', () => {
      const { entrada, estado } = agente(1)
      expect(entrada.length).toBeGreaterThan(3)
      expect(estado).toBeNull()
      expect(escrito(1).some((r) => r.startsWith('>'))).toBe(false)
      expect(escrito(6)).toContain('> que la radio muestre seis temas')
    })

    it('lee antes de editar, muestra el diff y recién después corre los tests', () => {
      const todo = escrito(22)
      const lugar = (comienzo: string) => todo.findIndex((r) => r.startsWith(comienzo))
      expect(lugar('● Leer(')).toBeGreaterThan(-1)
      expect(lugar('● Editar(')).toBeGreaterThan(lugar('● Leer('))
      expect(lugar('● Correr(pnpm test)')).toBeGreaterThan(lugar('● Editar('))
      expect(todo.some((r) => /^\s+42 - /.test(r))).toBe(true)
      expect(todo.some((r) => /^\s+42 \+ /.test(r))).toBe(true)
      expect(todo.some((r) => r.includes('✓ 505 tests pasan'))).toBe(true)
    })

    it('mientras una herramienta corre dice qué hace, y su resultado todavía no está', () => {
      // A los 6 s está leyendo el primer archivo.
      expect(agente(6).estado).toBe('Leyendo')
      expect(escrito(6).some((r) => r.includes('⎿'))).toBe(false)
    })

    it('vuelve a empezar', () => {
      expect(escrito(CICLO_AGENTE + 6)).toEqual(escrito(6))
    })
  })

  it('cada ícono tiene todas sus filas del mismo ancho', () => {
    // Una fila corta corre el ícono y nadie avisa.
    for (const [nombre, filas] of Object.entries(ICONOS)) expect(new Set(filas.map((f) => f.length)).size, nombre).toBe(1)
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
