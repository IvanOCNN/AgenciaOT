import { ALTO, AZ, azar, circulo, marca, PAL, pastilla, rect, texto, type Lienzo } from './pincel'

/**
 * La MacBook del escritorio vacío, bloqueada: el fondo de pantalla, la hora
 * grande y quién la dejó. Es lo que tiene una computadora que nadie usa, y en
 * chico se lee de una: un número claro sobre un fondo oscuro.
 */

/** La hora a la que arranca: el estudio es de noche. */
const DESDE = 23 * 60 + 47

const LUCES = (() => {
  const r = azar(9)
  return Array.from({ length: 40 }, () => [Math.floor(r() * AZ), 70 + Math.floor(r() * 22), r()] as const)
})()

export function dibujarReposo(g: Lienzo, t: number) {
  // El fondo: el río de noche, con el puente y las luces de la otra orilla.
  const cielo = ['#0a0f2a', '#101a3d', '#17234d', '#1f2c5a', '#2a3466']
  cielo.forEach((c, k) => rect(g, 0, k * 14, AZ, 14, c))
  rect(g, 0, 70, AZ, 22, '#0b1022')
  for (const [x, y, b] of LUCES) rect(g, x, y, 1, 1, b > 0.5 ? PAL.amarillo : PAL.naranja)
  // El agua devuelve las luces estiradas. Quietas: esta pantalla se redibuja una vez por segundo.
  rect(g, 0, 92, AZ, ALTO - 92, '#070b1a')
  for (const [x, , b] of LUCES) if (b > 0.6) rect(g, x, 96 + (x % 20), 1, 3, '#3a3418')
  // El puente: una curva y sus tensores.
  g.strokeStyle = '#3a4470'
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(0, 86)
  g.quadraticCurveTo(AZ / 2, 74, AZ, 86)
  g.stroke()
  for (const px of [70, 186]) {
    rect(g, px, 52, 3, 36, '#3a4470')
    for (let k = -3; k <= 3; k++) {
      g.beginPath()
      g.moveTo(px + 1, 54)
      g.lineTo(px + 1 + k * 14, 82)
      g.stroke()
    }
  }

  // La hora y el día.
  const minutos = Math.floor(DESDE + t / 60) % (24 * 60)
  const hora = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
  texto(g, 'miércoles 17 de diciembre', AZ / 2, 20, PAL.texto, 1, 'centro')
  texto(g, hora, AZ / 2, 48, PAL.crema, 3, 'centro')

  // Quién la dejó, y la contraseña.
  circulo(g, AZ / 2, 104, 8, PAL.verde)
  marca(g, AZ / 2 - 6, 99, 10, PAL.fondo)
  pastilla(g, AZ / 2 - 30, 115, 60, 10, '#ffffff22')
  texto(g, 'contraseña', AZ / 2, 123, PAL.suave, 1, 'centro')
}
