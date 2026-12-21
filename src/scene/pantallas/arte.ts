import { rect, type Lienzo } from './pincel'

/** Mezcla colores de la paleta antes de pintar, sin degradés subpíxel. */
export function mezclarColor(a: string, b: string, peso: number) {
  const canal = (i: number) => Math.round(Number.parseInt(a.slice(i, i + 2), 16) * (1 - peso) + Number.parseInt(b.slice(i, i + 2), 16) * peso)
  return '#' + [1, 3, 5].map((i) => canal(i).toString(16).padStart(2, '0')).join('')
}

/** Una diagonal escalonada de pixel art. Se usa en las imágenes fijas. */
export function trazo(g: Lienzo, x: number, y: number, hastaX: number, hastaY: number, color: string) {
  x = Math.round(x)
  y = Math.round(y)
  hastaX = Math.round(hastaX)
  hastaY = Math.round(hastaY)
  const dx = Math.abs(hastaX - x)
  const dy = -Math.abs(hastaY - y)
  const sx = x < hastaX ? 1 : -1
  const sy = y < hastaY ? 1 : -1
  let error = dx + dy
  for (;;) {
    rect(g, x, y, 1, 1, color)
    if (x === hastaX && y === hastaY) break
    const doble = error * 2
    if (doble >= dy) {
      error += dy
      x += sx
    }
    if (doble <= dx) {
      error += dx
      y += sy
    }
  }
}
