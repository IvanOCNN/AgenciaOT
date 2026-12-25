import { describe, expect, it } from 'vitest'
import { ARCHIVOS, costos, cursor, enLaFuente, resaltar } from './codigo'
import { ARRANQUE, CICLO, dibujarMusica, sonando, TEMAS } from './musica'
import { agente, CICLO as CICLO_AGENTE } from './terminal'
import { crearEditor } from './editor'
import { dibujarVideo } from './video'
import armarCuarto from '../../../scripts/armar-cuarto.py?raw'
import { DETALLE, MEDIDAS_ATLAS, origen } from '../pantallasVivas'
import { ALTO_DETALLE, AZ_DETALLE, ICONOS, letra, textoAjustado, type Lienzo } from './pincel'

/** Registra el dibujo y simula los lienzos auxiliares, sin DOM ni navegador. */
function lienzo() {
  const textos: { s: string; x: number; y: number }[] = []
  const imagenes: { fuente: unknown; x: number; y: number; ancho?: number; alto?: number }[] = []
  const documento: { createElement(): { width: number; height: number; getContext(): unknown } } = {
    createElement() {
      const canvas = { width: 0, height: 0, ownerDocument: documento, getContext: (): unknown => contexto }
      const contexto = {
        canvas, fillStyle: '', font: '', imageSmoothingEnabled: true, globalAlpha: 1,
        save() {}, restore() {}, beginPath() {}, clip() {}, rect() {}, translate() {}, fillRect() {},
        measureText(s: string) { return { width: s.length * 6 * (Number.parseInt(this.font, 10) / 8 || 1) } },
        fillText(s: string, x: number, y: number) { textos.push({ s, x, y }) },
        drawImage(fuente: unknown, x: number, y: number, ancho?: number, alto?: number) { imagenes.push({ fuente, x, y, ancho, alto }) },
      }
      return canvas
    },
  }
  return { g: documento.createElement().getContext() as unknown as Lienzo, textos, imagenes }
}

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
    expect(enLaFuente('Aceleração · VOCÊ · PÕE')).toBe('Aceleração · VOCÊ · PÕE')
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

  describe('el agente del editor', () => {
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
    expect(origen(0)).toEqual([0, 192])
    expect(origen(3)).toEqual([1152, 192])
    expect(origen(4)).toEqual([0, 0])
    expect(origen(7)).toEqual([1152, 0])
    expect(MEDIDAS_ATLAS).toEqual({ ancho: 1536, alto: 384 })
    expect(DETALLE).toEqual([2, 3, 5])
    for (let i = 0; i < 8; i++) {
      const [x, y] = origen(i)
      expect(x / MEDIDAS_ATLAS.ancho).toBe((i % 4) / 4)
      expect(y / MEDIDAS_ATLAS.alto).toBe((i < 4 ? 1 : 0) / 2)
    }
    expect(MEDIDAS_ATLAS.ancho).toBe(AZ_DETALLE * 4)
    expect(MEDIDAS_ATLAS.alto).toBe(ALTO_DETALLE * 2)
  })

  it('el atlas detallado cabe en el presupuesto de 3 MB extras, con todos los mipmaps RGBA', () => {
    function bytes(w: number, h: number) {
      let total = w * h * 4
      while (w > 1 || h > 1) {
        w = Math.max(1, Math.floor(w / 2))
        h = Math.max(1, Math.floor(h / 2))
        total += w * h * 4
      }
      return total
    }
    const extra = bytes(MEDIDAS_ATLAS.ancho, MEDIDAS_ATLAS.alto) - bytes(1024, 256)
    expect(extra / 1048576).toBeCloseTo(1.67, 2)
    expect(extra).toBeLessThan(3 * 1048576)
    expect(25.4 + extra / 1048576).toBeLessThan(32)
  })

  it('el pedido y el agente se ven en el lateral sin ocupar el editor', () => {
    const { g, textos } = lienzo()
    const antes = letra.lista
    letra.lista = true
    try {
      crearEditor().dibujar(g, 0)
      expect(textos.some((t) => t.s.includes('AGENTE') && t.x >= AZ_DETALLE - 108)).toBe(true)
      expect(textos.some((t) => t.s.includes('reparto.ts') && t.x < AZ_DETALLE - 108)).toBe(true)
      expect(textos.some((t) => t.s.includes('radio') && t.x >= AZ_DETALLE - 108)).toBe(true)
    } finally {
      letra.lista = antes
    }
  })

  it('la carátula grande y la miniatura usan la misma obra en cada pulso', () => {
    const { g, imagenes } = lienzo()
    dibujarMusica(g, 0, 0, 1)
    const portada = imagenes.find((m) => m.ancho === 80)!
    expect(portada.fuente).toBe(imagenes.find((m) => m.ancho === 26)?.fuente)
    dibujarMusica(g, 1, 0.5, 1)
    expect(imagenes.filter((m) => m.ancho === 80).every((m) => m.fuente === portada.fuente)).toBe(true)
    dibujarMusica(g, TEMAS[0].dura - ARRANQUE, 0, 1)
    expect(imagenes.filter((m) => m.ancho === 80).at(-1)?.fuente).not.toBe(portada.fuente)
  })

  it('el paisaje del video se reutiliza y el tiempo de reproducción avanza', () => {
    const { g, imagenes, textos } = lienzo()
    const antes = letra.lista
    letra.lista = true
    try {
      dibujarVideo(g, 0)
      dibujarVideo(g, 2)
      expect(imagenes).toHaveLength(2)
      expect(imagenes[0].fuente).toBe(imagenes[1].fuente)
      expect(textos.some((t) => t.s === '0:49 / 3:46')).toBe(true)
      expect(textos.some((t) => t.s === '0:51 / 3:46')).toBe(true)
    } finally {
      letra.lista = antes
    }
  })

  it('las etiquetas que no entran se recortan sin tocar la columna siguiente', () => {
    const { g, textos } = lienzo()
    const antes = letra.lista
    letra.lista = true
    try {
      expect(textoAjustado(g, 'pantallasVivas.ts', 10, 12, 42, '#fff')).toBeLessThanOrEqual(42)
      expect(textos[0].s).toBe('pantal…')
    } finally {
      letra.lista = antes
    }
  })
})
