import { rect, type Lienzo } from '../../scene/pantallas/pincel'
import { curvaPorVenir, LARGO } from './carrera'
import { modulo } from './proyeccion'

const PASO = 9
type Tipo = 'poste' | 'arbol' | 'farol' | 'curva'

interface Objeto {
  tipo: Tipo
  lado: number
  x: number
  giro: number
}

/** Objetos fijos de la ruta, repetidos con ella. */
const objetos: Objeto[][] = Array.from({ length: LARGO / PASO }, (_, i) => {
  const pos = i * PASO
  const giro = curvaPorVenir(pos + 15, 24)
  const anterior = curvaPorVenir(pos + 6, 24)
  const lado = i % 2 ? -1 : 1
  return [
    { tipo: 'poste', lado, x: lado * 1.26, giro: 0 },
    { tipo: 'poste', lado: -lado, x: -lado * 1.26, giro: 0 },
    Math.abs(giro) >= 0.65 && Math.abs(anterior) < 0.65
      ? { tipo: 'curva', lado: 1, x: 1.52, giro: Math.sign(giro) }
      : i % 5 === 0
        ? { tipo: 'farol', lado, x: lado * 1.7, giro: 0 }
        : { tipo: 'arbol', lado, x: lado * (1.9 + (i % 3) * 0.23), giro: 0 },
  ]
})

export function objetosEn(pos: number) {
  return objetos[modulo(Math.round(pos / PASO), objetos.length)]
}

export const PASO_BANQUINA = PASO

/** Siluetas de píxeles con la base anclada a la proyección del suelo. */
export function pintarObjeto(g: Lienzo, objeto: Objeto, cx: number, abajo: number, medio: number) {
  const s = medio / 28
  if (s < 0.23 || cx < -medio || cx > g.canvas.width + medio) return
  function pixel(x: number, y: number, w: number, h: number, color: string) {
    const izq = Math.round(cx + x * s)
    const sup = Math.round(abajo + y * s)
    const der = Math.round(cx + (x + w) * s)
    const inf = Math.round(abajo + (y + h) * s)
    if (der > izq && inf > sup) rect(g, izq, sup, der - izq, inf - sup, color)
  }
  if (objeto.tipo === 'poste') {
    pixel(-0.7, -6, 1.4, 6, '#363749')
    pixel(-1, -6, 2, 2.5, '#e1d7bc')
    pixel(-1, -5, 2, 1, '#ff6b56')
  } else if (objeto.tipo === 'arbol') {
    pixel(-1, -13, 2, 13, '#1b2028')
    pixel(-7, -23, 14, 11, '#081f20')
    pixel(-5, -27, 10, 13, '#0c302d')
    pixel(-3, -30, 6, 6, '#163c37')
    pixel(-8, -19, 10, 5, '#0c2a28')
    pixel(2, -24, 4, 6, '#21453c')
  } else if (objeto.tipo === 'farol') {
    pixel(-0.45, -29, 0.9, 29, '#4b465a')
    const x = objeto.lado > 0 ? -5 : 0
    pixel(x, -30, 5, 1.4, '#6a6571')
    pixel(x, -29, 3, 1.6, '#ffd88a')
    const opacidad = g.globalAlpha
    g.globalAlpha = opacidad * 0.24
    pixel(x - 1, -30, 5, 4, '#e8b56d')
    g.globalAlpha = opacidad
  } else {
    pixel(-0.6, -12, 1.2, 12, '#6e707f')
    pixel(-4.5, -18, 9, 9, '#181721')
    pixel(-3.8, -17.3, 7.6, 7.6, '#e9b647')
    const giro = objeto.giro
    pixel(-0.6, -15.5, 1.2, 4.5, '#32271d')
    pixel(giro > 0 ? 0 : -2.5, -15.5, 2.5, 1.2, '#32271d')
    pixel(giro > 0 ? 1.5 : -2.5, -16.5, 1, 2.7, '#32271d')
  }
}
