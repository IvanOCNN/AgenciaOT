import { ALTO, AZ, circulo, dibujarIcono, marca, rect, reloj, texto, type Lienzo } from './pincel'

/**
 * El reproductor del estudio, con la forma del que usa todo el mundo: la
 * columna negra con las listas, la lista abierta con su tapa y su botón verde,
 * los temas con el que suena marcado, y abajo la barra con los controles, el
 * avance y el ecualizador. Los temas y las bandas son inventados; las tapas,
 * dibujadas acá.
 */

interface Tema {
  titulo: string
  banda: string
  dura: number
  /** Los dos colores de la tapa. */
  tapa: [string, string]
  dibujo: 'luna' | 'ruta' | 'rio' | 'grilla'
}

export const TEMAS: Tema[] = [
  { titulo: 'Paraná, 3 AM', banda: 'Los del Río', dura: 208, tapa: ['#1d2c8f', '#ffd23f'], dibujo: 'luna' },
  { titulo: 'Ruta 12', banda: 'Siesta Club', dura: 171, tapa: ['#3a0f2e', '#ff5fa2'], dibujo: 'ruta' },
  { titulo: 'Lluvia al sur', banda: 'Chamamé Lab', dura: 245, tapa: ['#0c3a3a', '#00e5a0'], dibujo: 'rio' },
  { titulo: 'Taragüí FM', banda: 'El Litoral', dura: 196, tapa: ['#2a1a05', '#ff8a3d'], dibujo: 'grilla' },
  { titulo: 'Siesta larga', banda: 'Trasnoche', dura: 187, tapa: ['#2a1650', '#b48cff'], dibujo: 'luna' },
  { titulo: 'Último deploy', banda: 'Fabri & Co', dura: 224, tapa: ['#06283a', '#5ec8ff'], dibujo: 'grilla' },
]
export const CICLO = TEMAS.reduce((s, t) => s + t.dura, 0)
/** Para no arrancar siempre en el primer segundo del primer tema. */
export const ARRANQUE = 61

/** Qué suena a los `t` segundos y por dónde va. */
export function sonando(t: number) {
  let resto = (t + ARRANQUE) % CICLO
  for (let i = 0; i < TEMAS.length; i++) {
    if (resto < TEMAS[i].dura) return { i, tema: TEMAS[i], va: resto }
    resto -= TEMAS[i].dura
  }
  return { i: 0, tema: TEMAS[0], va: 0 }
}

const C = {
  fondo: '#121212',
  lado: '#000000',
  barra: '#181818',
  fila: '#2a2a2a',
  raya: '#4d4d4d',
  verde: '#1ed760',
  gris: '#b3b3b3',
  tenue: '#6a6a6a',
  blanco: '#ffffff',
}

/** La tapa se dibuja a 66 píxeles; las chicas, achicadas. */
function tapa(g: Lienzo, x0: number, y0: number, tamano: number, tema: Tema) {
  g.save()
  g.translate(x0, y0)
  g.scale(tamano / 66, tamano / 66)
  g.beginPath()
  g.rect(0, 0, 66, 66)
  g.clip()
  dibujarTapa(g, tema)
  g.restore()
}

function dibujarTapa(g: Lienzo, tema: Tema) {
  const lado = 66
  const [fondo, acento] = tema.tapa
  rect(g, 0, 0, lado, lado, fondo)
  const c = lado / 2
  /** El acento, apagado: para las rayas de atrás. */
  const apagado = (pintar: () => void) => {
    g.globalAlpha = 0.3
    pintar()
    g.globalAlpha = 1
  }
  if (tema.dibujo === 'luna') {
    circulo(g, c + 8, c - 8, lado * 0.22, acento)
    apagado(() => {
      for (let k = 0; k < 7; k++) rect(g, 4, lado * 0.62 + k * 3, lado - 8, k % 2 ? 1 : 2, acento)
    })
  } else if (tema.dibujo === 'ruta') {
    for (let k = 0; k < 6; k += 2) rect(g, 0, c - 14 + k * 3, lado, 2, acento)
    g.fillStyle = '#12060f'
    g.beginPath()
    g.moveTo(c - 2, c + 4)
    g.lineTo(c + 2, c + 4)
    g.lineTo(lado - 6, lado)
    g.lineTo(6, lado)
    g.fill()
    for (let k = 0; k < 4; k++) rect(g, c - 1, c + 8 + k * 7, 2, 3 + k, acento)
  } else if (tema.dibujo === 'rio') {
    for (let k = 0; k < 9; k++) {
      const raya = () => rect(g, 4 + ((k * 7) % 13), 10 + k * 6, lado - 16, 2, acento)
      if (k % 3) apagado(raya)
      else raya()
    }
  } else {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const cuadro = () => rect(g, 6 + i * 14, 6 + j * 14, 10, 10, acento)
        if ((i + j) % 3) apagado(cuadro)
        else cuadro()
      }
  }
  marca(g, lado - 13, lado - 10, 7, '#f2f2f0')
}

const LADO = 60
const LISTAS = ['Trasnoche', 'Siesta', 'Chamamé', 'Lo-fi', 'Ruta 12', 'Lluvia']
/** Donde empieza la lista de temas y lo que mide cada fila. */
const FILAS = 43
const FILA = 10
/** La barra de abajo. */
const BARRA = 104

/** Cuánto sube la barra `k` del ecualizador, de 0 a 1: late a 120 por minuto. */
function banda(k: number, t: number, energia: number, ritmo: number) {
  const golpe = Math.exp(-((t * 2) % 1) * 5)
  const onda = Math.abs(Math.sin(t * (2.1 + k * 0.53) * ritmo + k * 1.7)) * 0.6 + Math.abs(Math.sin(t * 0.7 + k)) * 0.4
  return Math.min(1, (onda * 0.55 + Math.max(0, 1 - k / 5) * golpe * 0.45) * (0.75 + energia * 0.6))
}

export function dibujarMusica(g: Lienzo, t: number, energia: number, ritmo: number) {
  const { i, tema, va } = sonando(t)
  rect(g, 0, 0, AZ, ALTO, C.fondo)

  // La columna de la izquierda: adónde ir y las listas.
  rect(g, 0, 0, LADO, BARRA, C.lado)
  ;['⌂ Inicio', '⌕ Buscar', '▤ Listas'].forEach((s, k) => texto(g, s, 5, 11 + k * 10, C.gris))
  rect(g, 5, 36, LADO - 10, 1, C.fila)
  LISTAS.forEach((s, k) => texto(g, s, 5, 48 + k * 10, k === 0 ? C.verde : C.tenue))

  // La cabecera de la lista: se tiñe del color de la tapa y se apaga hacia abajo.
  const tinte = g.createLinearGradient(0, 0, 0, FILAS)
  tinte.addColorStop(0, '#46389a')
  tinte.addColorStop(1, C.fondo)
  g.fillStyle = tinte
  g.fillRect(LADO, 0, AZ - LADO, FILAS)
  // La tapa de la lista: las cuatro primeras, en mosaico.
  rect(g, LADO + 6, 6, 32, 32, '#000000')
  for (let k = 0; k < 4; k++) tapa(g, LADO + 5 + (k % 2) * 16, 4 + Math.floor(k / 2) * 16, 16, TEMAS[k])
  texto(g, 'PLAYLIST', LADO + 43, 11, C.blanco)
  texto(g, 'Trasnoche', LADO + 43, 29, C.blanco, 2)
  texto(g, `OT Web · ${TEMAS.length} temas`, LADO + 43, 39, C.gris)
  circulo(g, AZ - 18, 28, 7, C.verde)
  dibujarIcono(g, 'pausa', AZ - 20, 25, '#000000')

  // Los temas; el que suena va en verde, con sus barritas en vez del número.
  TEMAS.forEach((otro, k) => {
    const base = FILAS + k * FILA + 8
    const suena = k === i
    if (suena) {
      rect(g, LADO + 2, base - 8, AZ - LADO - 4, FILA, C.fila)
      for (let b = 0; b < 3; b++) {
        const h = 1 + Math.round(banda(b * 2, t, energia, ritmo) * 6)
        rect(g, LADO + 6 + b * 3, base - h, 2, h, C.verde)
      }
    } else texto(g, String(k + 1), LADO + 13, base, C.tenue, 1, 'der')
    texto(g, otro.titulo, LADO + 18, base, suena ? C.verde : C.blanco)
    texto(g, otro.banda, LADO + 98, base, C.gris)
    texto(g, reloj(otro.dura), AZ - 5, base, C.gris, 1, 'der')
  })

  // La barra de abajo: qué suena, los controles y por dónde va.
  rect(g, 0, BARRA, AZ, ALTO - BARRA, C.barra)
  rect(g, 0, BARRA, AZ, 1, C.fila)
  tapa(g, 4, BARRA + 3, 18, tema)
  // El título llega hasta los controles; la banda, hasta el tiempo.
  g.save()
  g.beginPath()
  g.rect(26, BARRA, 92, 13)
  g.rect(26, BARRA + 13, 66, 11)
  g.clip()
  texto(g, tema.titulo, 26, BARRA + 11, C.blanco)
  texto(g, tema.banda, 26, BARRA + 20, C.gris)
  g.restore()

  texto(g, '⤮', 122, BARRA + 11, C.verde)
  texto(g, '⏮', 136, BARRA + 11, C.gris)
  circulo(g, 154, BARRA + 7, 5, C.blanco)
  rect(g, 152, BARRA + 5, 2, 5, '#000000')
  rect(g, 155, BARRA + 5, 2, 5, '#000000')
  texto(g, '⏭', 167, BARRA + 11, C.gris)
  texto(g, '⟳', 181, BARRA + 11, C.gris)

  const p = va / tema.dura
  const [x0, ancho] = [122, 66]
  texto(g, reloj(va), x0 - 4, BARRA + 21, C.gris, 1, 'der')
  rect(g, x0, BARRA + 16, ancho, 2, C.raya)
  rect(g, x0, BARRA + 16, Math.round(ancho * p), 2, C.blanco)
  circulo(g, x0 + Math.round(ancho * p), BARRA + 16.5, 2, C.blanco)
  texto(g, reloj(tema.dura), x0 + ancho + 4, BARRA + 21, C.gris)

  // El ecualizador, a la derecha: salta más con el mouse.
  for (let k = 0; k < 8; k++) {
    const h = 2 + Math.round(banda(k, t, energia, ritmo) * 16)
    rect(g, AZ - 34 + k * 4, ALTO - 3 - h, 3, h, C.verde)
  }
}
