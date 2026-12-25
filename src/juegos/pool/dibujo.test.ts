import { expect, it, vi } from 'vitest'
import { dibujar } from './dibujo'
import { RADIO } from './fisica'
import { Motor } from './motor'
import { aBufer, calcularVista } from './vista'

function contexto() {
  return {
    clearRect() {},
    fillRect() {},
    fillText() {},
    measureText: (s: string) => ({ width: s.length * 5 }),
    drawImage: vi.fn(),
  }
}

it('reutiliza las bolas dibujadas y sólo rehace el lienzo si cambia el radio', () => {
  const lienzos: { width: number; height: number; getContext: () => ReturnType<typeof contexto> }[] = []
  vi.stubGlobal('document', {
    createElement: () => {
      const g = contexto()
      const lienzo = { width: 0, height: 0, getContext: () => g }
      lienzos.push(lienzo)
      return lienzo
    },
  })
  try {
    const m = new Motor(() => 0.42)
    const v = calcularVista(1600, 900)
    const g = contexto()
    const pintar = (vista = v) => dibujar(g as unknown as CanvasRenderingContext2D, vista, m)
    pintar()
    expect(lienzos).toHaveLength(2)
    const atlas = lienzos[1]
    const r = Math.max(2, Math.round(RADIO * v.s))
    const lado = r * 2 + 2
    expect(atlas.width).toBe(16 * lado)
    expect(atlas.height).toBe(lado)

    g.drawImage.mockClear()
    m.blanca.x += 20
    m.bolas[1].enMesa = false
    pintar()
    expect(lienzos).toHaveLength(2)
    const copias = g.drawImage.mock.calls.filter(([fuente]) => fuente === atlas)
    expect(copias).toHaveLength(15)
    const [bx, by] = aBufer(v, m.blanca.x, m.blanca.y)
    expect(copias.at(-1)).toEqual([atlas, 0, 0, lado, lado, Math.round(bx) - r, Math.round(by) - r, lado, lado])

    // Al cambiar la orientación pero conservar el radio, sólo se rehace la mesa.
    pintar({ ...v, girada: true })
    expect(lienzos).toHaveLength(3)
    pintar(calcularVista(200, 400))
    expect(lienzos).toHaveLength(5)
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([
  'Falta de Jugador 1: primero una del otro grupo. Bola en mano para Jugador 2',
  'Foul by Player 1: wrong group hit first. Ball in hand for Player 2',
  'Falta de Jogador 1: primeiro uma bola do outro grupo. Bola na mão para Jogador 2',
])('muestra el aviso completo en un celular: %s', (aviso) => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: contexto }) })
  try {
    const m = new Motor(() => 0.42)
    m.empezar('dos')
    const v = calcularVista(390, 844, 3)
    const filas: string[] = []
    const g = {
      ...contexto(),
      fillText(s: string, x: number, y: number) {
        // Excluye la sombra, desplazada un píxel.
        if (x === Math.round(v.ancho / 2)) {
          expect(y - 8).toBeGreaterThanOrEqual(v.alto - v.hudAbajo)
          expect(s.length * 5).toBeLessThanOrEqual(v.ancho - 16)
          filas.push(s)
        }
      },
    }
    m.partida.aviso = aviso
    dibujar(g as unknown as CanvasRenderingContext2D, v, m)
    expect(filas.join(' ')).toBe(m.partida.aviso)
    expect(filas.length).toBeGreaterThan(1)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('muestra la guía antes del primer arrastre', () => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: contexto }) })
  try {
    const m = new Motor(() => 0.42)
    m.empezar('dos')
    m.confirmarBlanca()
    expect(m.apuntando).toBe(false)
    const guia = vi.spyOn(m, 'guia')
    dibujar(contexto() as unknown as CanvasRenderingContext2D, calcularVista(1280, 720), m)
    expect(guia).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
