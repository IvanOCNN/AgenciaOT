import { ALTO_DETALLE as ALTO, AZ_DETALLE as AZ, azar, circulo, dibujarIcono, pastilla, rect, reloj, texto, textoAjustado, type Lienzo } from './pincel'
import { mezclarColor, trazo } from './arte'

/**
 * Un video inventado del litoral. El paisaje se pinta una vez y se anima con
 * destellos, autos y la barra de reproducción. No hay archivo de video, audio
 * ni una textura WebGL extra.
 */
const VIDEO = { x: 7, y: 22, w: 258, h: 126 }
const DURACION = 226
let paisaje: HTMLCanvasElement | undefined

function dibujarPaisaje(g: Lienzo) {
  const { w, h } = VIDEO
  const r = azar(231)
  // Hora azul: reflejos cálidos contra el violeta y el azul del cielo.
  for (let y = 0; y < 62; y += 4) {
    rect(g, 0, y, w, 4, mezclarColor('#101932', '#a26570', y / 62))
  }
  circulo(g, 202, 34, 13, '#d9b19b')
  circulo(g, 202, 34, 11, '#efc5a7')
  for (let k = 0; k < 34; k++) {
    const x = Math.floor(r() * w)
    const y = Math.floor(r() * 29)
    rect(g, x, y, 1, 1, k % 6 ? '#8787a5' : '#e1d5c4')
  }
  for (let k = 0; k < 10; k++) {
    const x = Math.floor(r() * w)
    const y = 23 + Math.floor(r() * 24)
    rect(g, x, y, 12 + Math.floor(r() * 30), 2, '#65516e')
  }
  // La silueta de Resistencia y Corrientes en la orilla; pocas luces grandes.
  for (let x = 0; x < w;) {
    const ancho = 4 + Math.floor(r() * 12)
    const alto = 2 + Math.floor(r() * 15)
    rect(g, x, 61 - alto, ancho, alto, '#1a2939')
    if (alto > 6) {
      rect(g, x + 2, 61 - alto + 3, 2, 1, '#94776c')
      rect(g, x + 2, 61 - alto + 6, 2, 1, '#c4a17d')
    }
    x += ancho + 1
  }
  // Agua y pequeños reflejos anclados debajo del puente.
  rect(g, 0, 61, w, h - 61, '#142a43')
  for (let y = 63; y < h; y += 3) {
    const x = Math.floor(r() * w)
    rect(g, 0, y, w, 1, y < 87 ? '#22364c' : '#192e46')
    rect(g, x, y, 6 + Math.floor(r() * 26), 1, '#43425c')
    const ancho = 6 + Math.floor(r() * (y - 56) * 0.5)
    rect(g, 202 - ancho / 2 + (r() - 0.5) * 18, y, ancho, 1, y % 2 ? '#655168' : '#957277')
  }
  // El puente cruza el plano, sus dos pilonos y obenques se recortan sobre el río.
  trazo(g, 0, 83, w - 1, 59, '#131d2e')
  trazo(g, 0, 84, w - 1, 60, '#131d2e')
  trazo(g, 0, 81, w - 1, 57, '#4a5261')
  for (const [x, base, alto] of [[68, 76, 38], [176, 66, 24]]) {
    rect(g, x - 2, base - alto, 4, alto + 25, '#263341')
    rect(g, x - 2, base - alto, 1, alto + 25, '#72707e')
    for (let k = -3; k <= 3; k++) {
      const otro = x + k * 11
      trazo(g, x, base - alto + 2, otro, 81 - otro * 24 / (w - 1), '#707181')
    }
    rect(g, x - 4, base - alto - 2, 8, 3, '#6d6873')
    rect(g, x, base - alto - 4, 2, 2, '#fd907a')
  }
  for (let x = 4; x < w; x += 12) {
    const y = 81 - x * 24 / (w - 1)
    rect(g, x, y - 2, 1, 3, '#8c7d6c')
    rect(g, x, y - 3, 2, 1, '#ffd797')
    rect(g, x, y + 6, 1, 4, '#695a65')
  }
  // Plantas en la orilla del primer plano.
  for (let k = 0; k < 31; k++) {
    const x = Math.floor(r() * w)
    const y = h - Math.floor(r() * 10)
    rect(g, x, y, 2 + Math.floor(r() * 5), h - y, '#0c1d28')
    trazo(g, x, h, x + k % 7 - 3, y - 6, '#142835')
  }
}

function cuadro(g: Lienzo, t: number) {
  if (!paisaje) {
    paisaje = g.canvas.ownerDocument.createElement('canvas')
    paisaje.width = VIDEO.w
    paisaje.height = VIDEO.h
    dibujarPaisaje(paisaje.getContext('2d')!)
  }
  const { x, y, w, h } = VIDEO
  g.drawImage(paisaje, x, y)
  g.save()
  g.translate(x, y)
  g.beginPath()
  g.rect(0, 0, w, h)
  g.clip()
  // Dos autos cruzan el puente a ritmos distintos.
  for (let k = 0; k < 4; k++) {
    const px = ((t * (4 + k) + 73 * k) % (w + 14)) - 7
    const py = 81 - px * 24 / (w - 1)
    rect(g, px, py, 3, 1, '#ffd99f')
    rect(g, w - px, 82 - (w - px) * 24 / (w - 1), 2, 1, '#d66a67')
  }
  for (let k = 0; k < 14; k++) {
    const px = 150 + (k * 13) % 94
    const py = 89 + (k * 7) % 31
    rect(g, px + Math.round(Math.sin(t * 1.2 + k) * 3), py, 2 + k % 4, 1, k % 3 ? '#554b61' : '#9b777a')
  }
  // Una tira de controles, reconocible desde lejos por el progreso rojo.
  rect(g, 0, h - 15, w, 15, '#10141e')
  const segundos = (49 + t) % DURACION
  rect(g, 5, h - 17, w - 10, 2, '#5b5d69')
  const progreso = Math.round((w - 10) * segundos / DURACION)
  rect(g, 5, h - 17, progreso, 2, '#e95b5b')
  circulo(g, 5 + progreso, h - 16, 2, '#ef7470')
  dibujarIcono(g, 'pausa', 6, h - 12, '#e6eaf2')
  dibujarIcono(g, 'siguiente', 20, h - 12, '#bcc6d5')
  texto(g, `${reloj(segundos)} / ${reloj(DURACION)}`, 34, h - 4, '#bcc6d5')
  texto(g, 'CC  ■', w - 6, h - 4, '#bcc6d5', 1, 'der')
  g.restore()
}

const SUGERIDOS = [
  { titulo: 'Luces de ruta', detalle: '7:24', cielo: '#5c386c', suelo: '#222336', acento: '#ec8a70' },
  { titulo: 'Río arriba', detalle: '9:08', cielo: '#457379', suelo: '#1a4145', acento: '#e6cf97' },
  { titulo: 'De noche', detalle: '3:52', cielo: '#32486d', suelo: '#1e2745', acento: '#b9c3ef' },
]

export function dibujarVideo(g: Lienzo, t: number) {
  rect(g, 0, 0, AZ, ALTO, '#171a20')
  rect(g, 0, 0, AZ, 17, '#232730')
  pastilla(g, 7, 4, 16, 10, '#dc575b')
  dibujarIcono(g, 'play', 13, 5, '#fff4eb')
  texto(g, 'LITORAL', 27, 12, '#e6eaf2')
  pastilla(g, 108, 3, 156, 11, '#15191e')
  texto(g, 'Paraná de noche', 114, 11, '#9da8bd')
  dibujarIcono(g, 'lupa', 250, 5, '#9da8bd')
  circulo(g, AZ - 13, 9, 5, '#5c7785')

  cuadro(g, t)
  texto(g, 'Paraná de noche', 7, 165, '#e6eaf2', 2)
  circulo(g, 13, 180, 6, '#33586a')
  rect(g, 10, 180, 6, 2, '#e3ba8e')
  texto(g, 'Archivo Litoral', 24, 178, '#c2cad7')
  texto(g, '12,4 k vistas', 24, 188, '#79889a')
  pastilla(g, 192, 174, 73, 14, '#3b414c')
  texto(g, '♥  Me gusta', 228, 184, '#d9dce4', 1, 'centro')

  texto(g, 'SIGUIENTE', 275, 29, '#b8c1cd')
  SUGERIDOS.forEach((s, i) => {
    const y = 34 + i * 48
    rect(g, 275, y, 52, 29, s.cielo)
    circulo(g, 310, y + 10, 5, s.acento)
    rect(g, 275, y + 17, 52, 12, s.suelo)
    for (let k = 0; k < 6; k++) rect(g, 277 + k * 8, y + 16 - (k * 3) % 7, 6, 5 + (k * 3) % 7, '#222a38')
    rect(g, 306, y + 20, 21, 9, '#161922')
    textoAjustado(g, s.detalle, 307, y + 27, 20, '#dce2eb')
    const [primera, ...resto] = s.titulo.split(' ')
    textoAjustado(g, primera, 332, y + 9, 48, '#dce2eb')
    textoAjustado(g, resto.join(' '), 332, y + 20, 48, '#dce2eb')
    texto(g, 'Litoral', 275, y + 39, '#8794a5')
  })
}
