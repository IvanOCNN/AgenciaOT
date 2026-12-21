import { rect, type Lienzo } from '../../scene/pantallas/pincel'

const ANCHO = 32
const ALTO = 18
const sprites = new Map<string, HTMLCanvasElement>()

function tono(color: string, factor: number) {
  const rgb = Number.parseInt(color.slice(1), 16)
  return '#' + [16, 8, 0].map((i) => Math.min(255, Math.round(((rgb >> i) & 255) * factor)).toString(16).padStart(2, '0')).join('')
}

/** Tres carrocerías vistas de atrás, con la cabina desplazada al doblar. */
function spriteAuto(g: Lienzo, color: string, modelo: number, giro: number, frena: boolean) {
  const clave = [color, modelo, giro, frena].join(':')
  const anterior = sprites.get(clave)
  if (anterior) return anterior
  const sprite = g.canvas.ownerDocument.createElement('canvas')
  sprite.width = ANCHO
  sprite.height = ALTO
  const p = sprite.getContext('2d')!
  const claro = tono(color, 1.32)
  const sombra = tono(color, 0.48)
  const oscuro = '#100d19'
  const cabina = modelo === 1 ? 6 : modelo === 2 ? 3 : 4
  const techo = modelo === 1 ? 0 : modelo === 2 ? 3 : 2
  const luz = frena ? '#fff0ba' : '#ff5268'
  // Cada fila se desplaza un píxel como máximo por escalón, sin rotación filtrada.
  function pintar(x: number, y: number, w: number, h: number, tinta: string) {
    p.fillStyle = tinta
    for (let f = y; f < y + h; f++) p.fillRect(x + Math.round(giro * (15 - f) / 8), f, w, 1)
  }
  pintar(3, 13, 6, 5, oscuro)
  pintar(23, 13, 6, 5, oscuro)
  pintar(5, 15, 2, 2, '#363442')
  pintar(25, 15, 2, 2, '#363442')
  pintar(cabina + 2, techo, ANCHO - 2 * cabina - 4, 1, oscuro)
  pintar(cabina + 1, techo + 1, ANCHO - 2 * cabina - 2, 2, claro)
  pintar(cabina, techo + 3, ANCHO - 2 * cabina, 5, sombra)
  pintar(cabina + 2, techo + 3, ANCHO - 2 * cabina - 4, 4, '#222e49')
  pintar(cabina + 3, techo + 3, ANCHO - 2 * cabina - 7, 1, '#7884a1')
  pintar(cabina + 3, techo + 4, 1, 2, '#455a73')
  pintar(2, 8, 28, 2, claro)
  pintar(1, 10, 30, 5, color)
  pintar(2, 10, 28, 1, sombra)
  pintar(3, 11, modelo === 2 ? 4 : 6, 2, '#6d1428')
  pintar(modelo === 2 ? 25 : 23, 11, modelo === 2 ? 4 : 6, 2, '#6d1428')
  pintar(3, 11, modelo === 2 ? 3 : 5, 1, luz)
  pintar(modelo === 2 ? 26 : 24, 11, modelo === 2 ? 3 : 5, 1, luz)
  pintar(11, 12, 10, 2, sombra)
  pintar(13, 12, 6, 2, '#d8d4c6')
  pintar(14, 13, 4, 1, '#54566b')
  pintar(1, 14, 30, 2, sombra)
  pintar(3, 15, 26, 1, oscuro)
  pintar(7, 16, 3, 1, '#80828b')
  pintar(22, 16, 3, 1, '#80828b')
  if (modelo === 0) {
    pintar(2, 7, 28, 1, oscuro)
    pintar(4, 8, 2, 1, sombra)
    pintar(26, 8, 2, 1, sombra)
  }
  sprites.set(clave, sprite)
  return sprite
}

export function pintarAuto(g: Lienzo, cx: number, abajo: number, ancho: number, color: string, modelo: number, frena: boolean, giro = 0) {
  const sprite = spriteAuto(g, color, modelo, Math.round(Math.max(-1, Math.min(1, giro))), frena)
  const w = Math.max(1, Math.round(ancho))
  const h = Math.max(1, Math.round(w * ALTO / ANCHO))
  const x = Math.round(cx - w / 2)
  const y = Math.round(abajo) - h
  const opacidad = g.globalAlpha
  // Reflejo de las luces sobre el agua, en dos bandas de profundidad.
  g.globalAlpha = opacidad * (frena ? 0.54 : 0.26)
  for (const lado of [-1, 1]) {
    const luz = cx + lado * w * 0.32
    rect(g, luz - w * 0.07, abajo - 1, w * 0.14, Math.max(1, h * 0.17), '#fa506c')
    rect(g, luz - w * 0.045, abajo + h * 0.15, w * 0.09, Math.max(1, h * 0.15), '#91334b')
  }
  g.globalAlpha = opacidad
  g.imageSmoothingEnabled = w < ANCHO
  g.drawImage(sprite, x, y, w, h)
}

/** Agua expulsada por las ruedas: partículas ligadas al reloj de la carrera. */
export function spray(g: Lienzo, cx: number, abajo: number, ancho: number, reloj: number, velocidad: number, pasto: boolean) {
  const fuerza = velocidad / 58
  if (fuerza < 0.14) return
  const tinta = pasto ? '#8b8561' : '#9baec6'
  for (const lado of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const edad = (reloj * 4 + i / 8) % 1
      g.globalAlpha = (1 - edad) * fuerza * 0.46
      const x = cx + lado * ancho * (0.31 + edad * (0.19 + (i % 3) * 0.04))
      const y = abajo - 2 + edad * ancho * 0.25
      rect(g, x, y, 1 + Math.floor(edad * 2), 1, tinta)
    }
  }
  g.globalAlpha = 1
}
