import { ALTO, AZ, circulo, marca, PAL, pastilla, rect, reloj, texto, type Lienzo } from './pincel'

/**
 * OT Radio, el reproductor del estudio: la tapa del disco, el tema que suena
 * con su barra, los controles, el ecualizador y lo que viene. Los temas y las
 * bandas son inventados; las tapas, dibujadas acá.
 */

interface Tema {
  titulo: string
  banda: string
  dura: number
  /** Los dos colores de la tapa. */
  tapa: [string, string]
  dibujo: 'luna' | 'ruta' | 'rio' | 'grilla'
}

const TEMAS: Tema[] = [
  { titulo: 'Paraná, 3 AM', banda: 'Los del Fondo', dura: 208, tapa: ['#1d2c8f', '#ffd23f'], dibujo: 'luna' },
  { titulo: 'Ruta 12', banda: 'Siesta Eléctrica', dura: 171, tapa: ['#3a0f2e', '#ff5fa2'], dibujo: 'ruta' },
  { titulo: 'Lluvia en Resistencia', banda: 'Chamamé Club', dura: 245, tapa: ['#0c3a3a', '#00e5a0'], dibujo: 'rio' },
  { titulo: 'Taragüí FM', banda: 'Estudio Nocturno', dura: 196, tapa: ['#2a1a05', '#ff8a3d'], dibujo: 'grilla' },
]
const CICLO = TEMAS.reduce((s, t) => s + t.dura, 0)
/** Para no arrancar siempre en el primer segundo del primer tema. */
const ARRANQUE = 61

/** Qué suena a los `t` segundos y por dónde va. */
export function sonando(t: number) {
  let resto = (t + ARRANQUE) % CICLO
  for (let i = 0; i < TEMAS.length; i++) {
    if (resto < TEMAS[i].dura) return { i, tema: TEMAS[i], va: resto }
    resto -= TEMAS[i].dura
  }
  return { i: 0, tema: TEMAS[0], va: 0 }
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
  const [x, y, lado] = [0, 0, 66]
  const [fondo, acento] = tema.tapa
  rect(g, x, y, lado, lado, fondo)
  const c = lado / 2
  if (tema.dibujo === 'luna') {
    circulo(g, x + c + 8, y + c - 8, lado * 0.22, acento)
    for (let k = 0; k < 7; k++) rect(g, x + 4, y + lado * 0.62 + k * 3, lado - 8, 1, k % 2 ? '#2b3db0' : '#16207a')
  } else if (tema.dibujo === 'ruta') {
    for (let k = 0; k < 6; k++) rect(g, x, y + c - 14 + k * 3, lado, 2, k % 2 ? '#5a1a48' : acento)
    g.fillStyle = '#12060f'
    g.beginPath()
    g.moveTo(x + c - 2, y + c + 4)
    g.lineTo(x + c + 2, y + c + 4)
    g.lineTo(x + lado - 6, y + lado)
    g.lineTo(x + 6, y + lado)
    g.fill()
    for (let k = 0; k < 4; k++) rect(g, x + c - 1, y + c + 8 + k * 7, 2, 3 + k, acento)
  } else if (tema.dibujo === 'rio') {
    for (let k = 0; k < 9; k++) {
      const yy = y + 10 + k * 6
      rect(g, x + 4 + ((k * 7) % 13), yy, lado - 16, 2, k % 3 ? '#14605a' : acento)
    }
  } else {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) rect(g, x + 6 + i * 14, y + 6 + j * 14, 10, 10, (i + j) % 3 ? '#4a3010' : acento)
  }
  marca(g, x + lado - 13, y + lado - 10, 7, PAL.crema)
}

export function dibujarMusica(g: Lienzo, t: number, energia: number, ritmo: number) {
  const { i, tema, va } = sonando(t)
  rect(g, 0, 0, AZ, ALTO, '#0a0d14')

  // La barra de arriba: el nombre, la búsqueda y quien escucha.
  rect(g, 0, 0, AZ, 12, PAL.superficie)
  marca(g, 4, 2, 8, PAL.amarillo)
  texto(g, 'OT RADIO', 17, 9, PAL.crema)
  pastilla(g, 76, 2, 92, 8, PAL.panelClaro)
  texto(g, '⌕ buscar temas', 80, 9, PAL.tenue)
  circulo(g, AZ - 9, 6, 4, PAL.violeta)

  // La tapa, grande, con su sombra.
  rect(g, 9, 19, 66, 66, '#000000')
  tapa(g, 8, 17, 66, tema)

  // El tema.
  texto(g, 'AHORA SUENA', 84, 25, PAL.amarillo)
  texto(g, tema.titulo, 84, 37, PAL.crema)
  texto(g, tema.banda, 84, 47, PAL.suave)
  texto(g, '♥', 160, 25, PAL.rosa)

  // El ecualizador: late a 120 por minuto y salta más con el mouse.
  const golpe = Math.exp(-((t * 2) % 1) * 5)
  for (let k = 0; k < 18; k++) {
    const onda = Math.abs(Math.sin(t * (2.1 + k * 0.53) * ritmo + k * 1.7)) * 0.6 + Math.abs(Math.sin(t * 0.7 + k)) * 0.4
    const grave = Math.max(0, 1 - k / 7) * golpe
    const h = Math.round(3 + (onda * 12 + grave * 10) * (0.7 + energia * 0.6))
    for (let y = 0; y < h; y += 2) rect(g, 84 + k * 5, 80 - y, 4, 1, y > 14 ? PAL.naranja : PAL.amarillo)
  }

  // La barra y los tiempos.
  const p = va / tema.dura
  rect(g, 8, 92, 166, 2, PAL.borde)
  rect(g, 8, 92, Math.round(166 * p), 2, PAL.amarillo)
  circulo(g, 8 + Math.round(166 * p), 92.5, 2, PAL.crema)
  texto(g, reloj(va), 8, 104, PAL.suave)
  texto(g, reloj(tema.dura), 174, 104, PAL.suave, 1, 'der')

  // Los controles.
  texto(g, '⤮', 52, 117, PAL.tenue)
  texto(g, '⏮', 70, 117, PAL.texto)
  circulo(g, 91, 113, 7, PAL.amarillo)
  texto(g, '⏸', 89, 117, '#0a0d14')
  texto(g, '⏭', 107, 117, PAL.texto)
  texto(g, '⟳', 125, 117, PAL.amarillo)

  // Lo que viene.
  rect(g, 182, 12, AZ - 182, ALTO - 12, PAL.superficie)
  texto(g, 'SIGUEN', 187, 24, PAL.tenue)
  for (let k = 1; k <= 3; k++) {
    const otro = TEMAS[(i + k) % TEMAS.length]
    const y = 30 + (k - 1) * 30
    tapa(g, 187, y, 20, otro)
    texto(g, otro.titulo.length > 9 ? otro.titulo.slice(0, 8) + '…' : otro.titulo, 211, y + 8, PAL.texto)
    texto(g, reloj(otro.dura), 211, y + 18, PAL.tenue)
  }
}
