import { ALTO_DETALLE as ALTO, AZ_DETALLE as AZ, azar, circulo, dibujarIcono, pastilla, rect, reloj, texto, textoAjustado, type Lienzo } from './pincel'
import { mezclarColor, trazo } from './arte'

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
  fondo: '#151817',
  lado: '#0b0e0d',
  barra: '#121514',
  fila: '#2a332e',
  raya: '#505b53',
  verde: '#1ed760',
  gris: '#b4bdb8',
  tenue: '#79857e',
  blanco: '#e9efea',
}

const TAMANO_TAPA = 80
const tapas = new Map<Tema, HTMLCanvasElement>()

/** El arte original se dibuja una vez en RAM; la carátula y la miniatura
 * comparten el mismo lienzo, nunca una textura WebGL aparte. */
function tapa(g: Lienzo, x0: number, y0: number, tamano: number, tema: Tema) {
  let lienzo = tapas.get(tema)
  if (!lienzo) {
    lienzo = g.canvas.ownerDocument.createElement('canvas')
    lienzo.width = lienzo.height = TAMANO_TAPA
    dibujarTapa(lienzo.getContext('2d')!, tema)
    tapas.set(tema, lienzo)
  }
  const suavizado = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = tamano < TAMANO_TAPA
  g.drawImage(lienzo, x0, y0, tamano, tamano)
  g.imageSmoothingEnabled = suavizado
}

function dibujarTapa(g: Lienzo, tema: Tema) {
  const lado = TAMANO_TAPA
  const [fondo, acento] = tema.tapa
  rect(g, 0, 0, lado, lado, fondo)
  const r = azar(57)
  const oscuro = mezclarColor(fondo, '#090c15', 0.64)
  const medio = mezclarColor(fondo, acento, 0.28)
  const claro = mezclarColor(acento, '#f5e8d3', 0.22)

  if (tema.dibujo === 'grilla') {
    // Una gráfica de vinilo, con surcos, etiqueta y bloques de imprenta.
    rect(g, 5, 5, 70, 70, medio)
    for (let i = 0; i < 7; i++) {
      rect(g, 5, 7 + i * 10, 70, 3, oscuro)
      rect(g, 8 + i * 10, 5, 3, 70, oscuro)
    }
    circulo(g, 42, 40, 29, '#12131b')
    for (const radio of [26, 22, 18, 14]) {
      circulo(g, 42, 40, radio, '#3a3843')
      circulo(g, 42, 40, radio - 1, '#161720')
    }
    circulo(g, 42, 40, 11, acento)
    circulo(g, 42, 40, 3, oscuro)
    rect(g, 8, 65, 17, 2, claro)
    rect(g, 8, 69, 11, 1, claro)
    return
  }

  // Atardecer en planos de color, con estrellas y una orilla en silueta.
  for (let y = 0; y < 46; y += 5) rect(g, 0, y, lado, 5, mezclarColor(oscuro, medio, y / 46))
  for (let k = 0; k < 24; k++) rect(g, Math.floor(r() * lado), Math.floor(r() * 35), 1, 1, k % 4 === 0 ? claro : medio)
  const solX = tema.dibujo === 'ruta' ? 40 : 56
  circulo(g, solX, 25, 15, acento)
  circulo(g, solX, 25, 12, claro)
  for (let k = 0; k < 3; k++) rect(g, solX - 13 + k, 29 + k * 4, 27 - k * 2, 1, medio)
  for (let x = 0; x < lado; x += 5) {
    const h = 3 + Math.floor(r() * 9)
    rect(g, x, 46 - h, 5, h, oscuro)
  }

  if (tema.dibujo === 'ruta') {
    rect(g, 0, 46, lado, 34, '#1a1020')
    for (let y = 46; y < 80; y++) {
      const w = (y - 44) * 1.05
      rect(g, 40 - w, y, w * 2, 1, '#343044')
      rect(g, 40 - w, y, 1, 1, acento)
      rect(g, 40 + w - 1, y, 1, 1, acento)
      if (y % 8 < 4) rect(g, 39, y, 2, 1, claro)
    }
    rect(g, 32, 61, 16, 8, oscuro)
    rect(g, 35, 58, 10, 5, '#3a415c')
    rect(g, 31, 65, 18, 3, '#5e243c')
    rect(g, 32, 66, 4, 2, '#ff6a66')
    rect(g, 44, 66, 4, 2, '#ff6a66')
  } else {
    // El río, los destellos de la luna y los tensores del puente.
    rect(g, 0, 46, lado, 34, oscuro)
    for (let y = 48; y < lado; y += 2) {
      const ancho = Math.round(4 + r() * (y - 40))
      const x = Math.round(solX - ancho / 2 + (r() - 0.5) * 14)
      rect(g, x, y, Math.min(lado - x, ancho), 1, y % 6 ? medio : mezclarColor(acento, oscuro, 0.4))
    }
    if (tema.dibujo === 'luna') {
      rect(g, 0, 49, lado, 3, '#10151e')
      for (const x of [17, 45]) {
        rect(g, x, 31, 2, 20, '#131923')
        for (let k = -3; k <= 3; k++) trazo(g, x, 32, x + k * 5, 49, '#504d63')
      }
      rect(g, 0, 48, lado, 2, '#262536')
      for (let x = 3; x < lado; x += 8) rect(g, x, 48, 2, 1, claro)
    } else {
      for (let k = 0; k < 40; k++) {
        const x = Math.floor(r() * 80)
        const y = Math.floor(r() * 75)
        trazo(g, x, y, x - 2, y + 4, medio)
      }
      rect(g, 0, 41, 80, 4, '#0e2529')
    }
  }
  // Firma gráfica pequeña, como el pie de una carátula impresa.
  rect(g, 4, 73, 21, 1, claro)
  rect(g, 4, 76, 12, 1, claro)
}

const LADO = 84
const LISTAS = ['Trasnoche', 'Siesta', 'Chamamé', 'Lo-fi', 'Ruta 12']
/** Donde empieza la lista de temas y lo que mide cada fila. */
const FILAS = 94
const FILA = 10
/** La barra de abajo. */
const BARRA = 156

/** Cuánto sube la barra `k` del ecualizador, de 0 a 1: late a 120 por minuto. */
function banda(k: number, t: number, energia: number, ritmo: number) {
  const golpe = Math.exp(-((t * 2) % 1) * 5)
  const onda = Math.abs(Math.sin(t * (2.1 + k * 0.53) * ritmo + k * 1.7)) * 0.6 + Math.abs(Math.sin(t * 0.7 + k)) * 0.4
  return Math.min(1, (onda * 0.55 + Math.max(0, 1 - k / 5) * golpe * 0.45) * (0.75 + energia * 0.6))
}

export function dibujarMusica(g: Lienzo, t: number, energia: number, ritmo: number) {
  const { i, tema, va } = sonando(t)
  rect(g, 0, 0, AZ, ALTO, C.fondo)

  // Biblioteca, navegación y listas propias.
  rect(g, 0, 0, LADO, BARRA, C.lado)
  circulo(g, 12, 10, 6, C.verde)
  rect(g, 9, 8, 6, 1, '#10241a')
  rect(g, 10, 11, 4, 1, '#10241a')
  texto(g, 'MÚSICA', 22, 13, C.blanco)
  pastilla(g, 4, 21, LADO - 8, 14, '#242c27')
  ;['⌂ Inicio', '⌕ Buscar', '▤ Biblioteca'].forEach((s, k) => textoAjustado(g, s, 8, 31 + k * 13, LADO - 13, k === 0 ? C.blanco : C.gris))
  rect(g, 7, 64, LADO - 14, 1, '#27322a')
  texto(g, 'TUS LISTAS', 8, 75, C.tenue)
  LISTAS.forEach((s, k) => {
    const y = 80 + k * 14
    if (k === 0) rect(g, 3, y, LADO - 6, 13, C.fila)
    tapa(g, 7, y + 1, 11, TEMAS[k])
    textoAjustado(g, s, 23, y + 10, LADO - 27, k === 0 ? C.verde : C.gris)
  })

  // Cabecera: una carátula grande y el nombre de la lista. El color acompaña
  // al disco que está sonando, en bandas anchas para que sobrevivan al PS1.
  for (let y = 0; y < FILAS; y += 7) {
    rect(g, LADO, y, AZ - LADO, Math.min(7, FILAS - y), mezclarColor(tema.tapa[0], C.fondo, 0.22 + 0.78 * y / FILAS))
  }
  rect(g, LADO + 7, 8, TAMANO_TAPA + 4, TAMANO_TAPA + 4, '#101513')
  tapa(g, LADO + 9, 10, TAMANO_TAPA, tema)
  const cabecera = LADO + 100
  texto(g, 'PLAYLIST · NOCHE', cabecera, 18, C.gris)
  texto(g, 'Trasnoche', cabecera, 39, C.blanco, 2)
  textoAjustado(g, tema.titulo, cabecera, 54, AZ - cabecera - 20, C.blanco)
  textoAjustado(g, tema.banda, cabecera, 65, AZ - cabecera - 20, C.gris)
  texto(g, `OT Web · ${TEMAS.length} temas`, cabecera, 80, C.gris)
  dibujarIcono(g, 'corazon', AZ - 48, 73, C.gris)
  circulo(g, AZ - 21, 76, 12, C.verde)
  dibujarIcono(g, 'pausa', AZ - 26, 69, '#10231a', 2)

  // Los temas; el que suena va en verde, con sus barritas en vez del número.
  TEMAS.forEach((otro, k) => {
    const base = FILAS + k * FILA + 8
    const suena = k === i
    if (suena) {
      rect(g, LADO + 2, base - 8, AZ - LADO - 4, FILA, C.fila)
      for (let b = 0; b < 3; b++) {
        const h = 1 + Math.round(banda(b * 2, t, energia, ritmo) * 7)
        rect(g, LADO + 7 + b * 3, base - h, 2, h, C.verde)
      }
    } else texto(g, String(k + 1), LADO + 13, base, C.tenue, 1, 'der')
    textoAjustado(g, otro.titulo, LADO + 23, base, 137, suena ? C.verde : C.blanco)
    textoAjustado(g, otro.banda, LADO + 169, base, 91, C.gris)
    texto(g, reloj(otro.dura), AZ - 9, base, C.gris, 1, 'der')
  })

  // La barra de abajo: qué suena, los controles y por dónde va.
  rect(g, 0, BARRA, AZ, ALTO - BARRA, C.barra)
  rect(g, 0, BARRA, AZ, 1, C.fila)
  tapa(g, 6, BARRA + 5, 26, tema)
  textoAjustado(g, tema.titulo, 39, BARRA + 15, 91, C.blanco)
  textoAjustado(g, tema.banda, 39, BARRA + 26, 91, C.gris)
  dibujarIcono(g, 'corazon', 126, BARRA + 8, C.verde)

  dibujarIcono(g, 'azar', 150, BARRA + 8, C.verde)
  dibujarIcono(g, 'anterior', 169, BARRA + 8, C.gris)
  circulo(g, 194, BARRA + 11, 9, C.blanco)
  rect(g, 190, BARRA + 6, 3, 10, '#151a17')
  rect(g, 195, BARRA + 6, 3, 10, '#151a17')
  dibujarIcono(g, 'siguiente', 216, BARRA + 8, C.gris)
  dibujarIcono(g, 'repetir', 234, BARRA + 8, C.gris)

  const p = va / tema.dura
  const [x0, ancho] = [145, 106]
  texto(g, reloj(va), x0 - 4, BARRA + 31, C.gris, 1, 'der')
  rect(g, x0, BARRA + 26, ancho, 3, C.raya)
  rect(g, x0, BARRA + 26, Math.round(ancho * p), 3, C.verde)
  circulo(g, x0 + Math.round(ancho * p), BARRA + 27, 2, C.blanco)
  texto(g, reloj(tema.dura), x0 + ancho + 5, BARRA + 31, C.gris)

  // Volumen y un ecualizador pequeño, separado del tiempo de reproducción.
  rect(g, 298, BARRA + 9, 3, 5, C.gris)
  for (let k = 0; k < 4; k++) rect(g, 301 + k, BARRA + 8 - k, 1, 7 + k * 2, C.gris)
  rect(g, 311, BARRA + 11, 26, 2, C.raya)
  rect(g, 311, BARRA + 11, 18, 2, C.blanco)
  circulo(g, 329, BARRA + 12, 2, C.blanco)

  // El ecualizador, a la derecha: salta más con el mouse.
  for (let k = 0; k < 7; k++) {
    const h = 2 + Math.round(banda(k, t, energia, ritmo) * 23)
    rect(g, AZ - 39 + k * 5, ALTO - 5 - h, 3, h, k < 3 ? C.verde : '#64b884')
  }
}
