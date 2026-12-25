import { ALTO, ANCHO } from './fisica'

/**
 * Cómo cae la mesa en la pantalla. El juego se dibuja en un búfer chico, de
 * unos 320 píxeles de alto, y se estira por un entero de píxeles del
 * dispositivo: el escalón es parte del look, como en el estudio. Parada, la
 * mesa va girada 90°, a lo largo de la pantalla.
 */

/** Las bandas y la baranda, alrededor del paño, en unidades de mesa. */
export const BORDE = 46
/** El alto del búfer al que se apunta, en píxeles suyos. */
const ALTO_BUSCADO = 320
/** Arriba, los nombres y las bolas de cada uno; abajo, el aviso. */
const HUD_ARRIBA = 24
const HUD_ABAJO = 16
export const PASO_AVISO = 12
/** La barra de fuerza: su grosor y su aire. */
const BARRA = 8
const MARGEN = 8

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Vista {
  /** Píxeles del dispositivo por píxel del búfer. */
  escala: number
  /** El búfer, en sus píxeles. */
  ancho: number
  alto: number
  /** Lo que mide el lienzo en CSS. */
  anchoCss: number
  altoCss: number
  /** Píxeles del búfer por unidad de mesa. */
  s: number
  /** Parada: el largo de la mesa va de arriba abajo. */
  girada: boolean
  /** Dónde cae el (0, 0) del paño en el búfer. */
  ox: number
  oy: number
  barra: Rect & { vertical: boolean }
  hudArriba: number
  hudAbajo: number
}

export function calcularVista(anchoCss: number, altoCss: number, dpr = 1): Vista {
  const escala = Math.max(1, Math.round((Math.min(anchoCss, altoCss) * dpr) / ALTO_BUSCADO))
  const ancho = Math.floor((anchoCss * dpr) / escala)
  const alto = Math.floor((altoCss * dpr) / escala)
  const girada = alto > ancho
  // Lo que ocupa la mesa con su baranda, ya girada si hace falta.
  const largo = ANCHO + 2 * BORDE
  const corto = ALTO + 2 * BORDE
  const [mw, mh] = girada ? [corto, largo] : [largo, corto]
  // Acostada, la barra va al costado; parada, abajo.
  const libreW = ancho - 2 * MARGEN - (girada ? 0 : BARRA + MARGEN)
  // El aviso más largo combina la reposición de la ocho con una falta.
  // Reservamos 125 caracteres de hasta 6 px, con 8 px de margen por lado.
  const filas = Math.ceil((125 * 6) / Math.max(180, ancho - 16))
  const hudAbajo = HUD_ABAJO + PASO_AVISO * (filas - 1)
  const libreH = alto - HUD_ARRIBA - hudAbajo - (girada ? BARRA + MARGEN : 0)
  const s = Math.max(0.05, Math.min(libreW / mw, libreH / mh))
  const tw = Math.round(mw * s)
  const th = Math.round(mh * s)
  const tx = Math.round(MARGEN + (libreW - tw) / 2)
  const ty = Math.round(HUD_ARRIBA + (libreH - th) / 2)
  const barra = girada
    ? { x: tx, y: ty + th + MARGEN, w: tw, h: BARRA, vertical: false }
    : { x: tx + tw + MARGEN, y: ty, w: BARRA, h: th, vertical: true }
  return {
    escala,
    ancho,
    alto,
    anchoCss: (ancho * escala) / dpr,
    altoCss: (alto * escala) / dpr,
    s,
    girada,
    ox: tx + BORDE * s,
    oy: ty + BORDE * s,
    barra,
    hudArriba: HUD_ARRIBA,
    hudAbajo,
  }
}

/** De la mesa al búfer. */
export function aBufer(v: Vista, x: number, y: number): [number, number] {
  return v.girada ? [v.ox + (ALTO - y) * v.s, v.oy + x * v.s] : [v.ox + x * v.s, v.oy + y * v.s]
}

/** Del búfer a la mesa. */
export function aMesa(v: Vista, bx: number, by: number): [number, number] {
  return v.girada ? [(by - v.oy) / v.s, ALTO - (bx - v.ox) / v.s] : [(bx - v.ox) / v.s, (by - v.oy) / v.s]
}

/** Un rectángulo de la mesa (alineado a los ejes) al búfer, en enteros. */
export function rectABufer(v: Vista, x0: number, y0: number, x1: number, y1: number): Rect {
  const [ax, ay] = aBufer(v, x0, y0)
  const [bx, by] = aBufer(v, x1, y1)
  const x = Math.round(Math.min(ax, bx))
  const y = Math.round(Math.min(ay, by))
  return { x, y, w: Math.round(Math.max(ax, bx)) - x, h: Math.round(Math.max(ay, by)) - y }
}
