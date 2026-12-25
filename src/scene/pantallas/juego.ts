import { ALTO, AZ, azar, PAL, rect, texto, type Lienzo } from './pincel'
import { t as traducir } from '../../idioma'

/**
 * Lo que se juega en la PC gamer: RUTA 12, carreras de noche y con lluvia por
 * la ruta que une Corrientes y Misiones. Ruta en seudo 3D —un renglón de
 * pasto, banquina y asfalto por fila de píxeles—, dos rivales adelante y el
 * auto propio abajo, con el tablero encima. Diseño propio, no imita a ninguno.
 */

const HORIZONTE = 50
/** Cuánto baja la ruta con la cercanía: y = HORIZONTE + K / z. */
const K = 300
/** Medio ancho de la ruta: en pantalla, ANCHO / z. */
const ANCHO = 520
/** Largo de cada tramo de color, en las mismas unidades que z. */
const TRAMO = 7
const VUELTA = 78

const ESTRELLAS = (() => {
  const r = azar(77)
  return Array.from({ length: 26 }, () => [Math.floor(r() * AZ), Math.floor(r() * (HORIZONTE - 14)), r()] as const)
})()
const EDIFICIOS = (() => {
  const r = azar(5)
  const lista: { x: number; w: number; h: number }[] = []
  for (let x = 0; x < AZ * 2; ) {
    const w = 8 + Math.floor(r() * 16)
    lista.push({ x, w, h: 6 + Math.floor(r() * 18) })
    x += w + 1
  }
  return lista
})()
/** Lo que mide la tira de edificios: se repite cada tanto, sin costura. */
const LARGO_CIUDAD = EDIFICIOS.at(-1)!.x + EDIFICIOS.at(-1)!.w + 1

/** Qué tan doblada viene la ruta: positiva, a la derecha. */
const curva = (t: number) => Math.sin(t * 0.13) * 0.8 + Math.sin(t * 0.05 + 1) * 0.5

/** El auto, de atrás, en píxeles: c carrocería, o oscuro, v vidrio, l luces, r ruedas, p patente. */
export const AUTO = [
  '....oooooooooooooooo....',
  '...ovvvvvvvvvvvvvvvvo...',
  '..ovvvvvvvvvvvvvvvvvvo..',
  '.occcccccccccccccccccco.',
  'occcccccccccccccccccccco',
  'olll' + 'c'.repeat(16) + 'lllo',
  'olllccccccppppcccccclllo',
  'occcccccccccccccccccccco',
  'oooooooooooooooooooooooo',
  '.rrrr..............rrrr.',
  '.rrrr..............rrrr.',
]
export const COLORES_AUTO: Record<string, string> = { c: '#d62839', o: '#5a0d18', v: '#1b2a4a', l: '#ff4d6d', r: '#0a0a0e', p: '#f2f2f0' }

function auto(g: Lienzo, x: number, y: number, escala: number, frena: boolean) {
  AUTO.forEach((fila, f) =>
    [...fila].forEach((c, k) => {
      if (c === '.') return
      const color = c === 'l' && frena ? '#ffffff' : COLORES_AUTO[c]
      rect(g, x + k * escala, y + f * escala, escala, escala, color)
    }),
  )
}

/** Un rival de lejos: un bloque con las luces de atrás. */
function rival(g: Lienzo, cx: number, y: number, ancho: number, color: string) {
  const w = Math.max(3, Math.round(ancho))
  const h = Math.max(2, Math.round(ancho * 0.45))
  rect(g, cx - w / 2, y - h, w, h, color)
  const luz = Math.max(1, Math.round(w / 6))
  rect(g, cx - w / 2, y - h * 0.55, luz, Math.max(1, h * 0.25), '#ff4d6d')
  rect(g, cx + w / 2 - luz, y - h * 0.55, luz, Math.max(1, h * 0.25), '#ff4d6d')
}

export function dibujarJuego(g: Lienzo, t: number, energia: number) {
  const c = curva(t)
  const recorrido = t * 26
  const jugador = -c * 0.22 + Math.sin(t * 0.9) * 0.08

  // El cielo, en franjas: la consola no tenía degradés.
  const cielo = ['#07041a', '#0d0726', '#160a33', '#220d40', '#33124d', '#4a1a58']
  cielo.forEach((color, k) => rect(g, 0, Math.floor((k * HORIZONTE) / cielo.length), AZ, Math.ceil(HORIZONTE / cielo.length), color))
  for (const [x, y, brillo] of ESTRELLAS) if (Math.sin(t * 2 + brillo * 9) > -0.6) rect(g, x, y, 1, 1, brillo > 0.7 ? PAL.crema : '#7f7aa8')

  // La ciudad al fondo, que se corre con la curva.
  // El resto, siempre positivo: el % de JS conserva el signo.
  const corre = (((c * 40 + t * 1.5) % LARGO_CIUDAD) + LARGO_CIUDAD) % LARGO_CIUDAD
  for (const vuelta of [0, LARGO_CIUDAD])
    for (const e of EDIFICIOS) {
      const x = Math.round(e.x - corre + vuelta)
      if (x > AZ || x + e.w < 0) continue
      rect(g, x, HORIZONTE - e.h, e.w, e.h, '#120a22')
      // Las ventanas, contadas desde el edificio: si no, titilan al correrse.
      for (let wy = 2; wy < e.h - 2; wy += 3)
        for (let wx = 2; wx < e.w - 2; wx += 3) if ((wx * 7 + wy * 13 + e.x) % 5 === 0) rect(g, x + wx, HORIZONTE - e.h + wy, 1, 1, '#ffd23f')
    }

  // La ruta, fila por fila.
  for (let y = HORIZONTE; y < ALTO; y++) {
    const z = K / (y - HORIZONTE + 1)
    const medio = ANCHO / z
    const centro = AZ / 2 + c * Math.min(z, 70) * 1.9 - jugador * medio
    const par = Math.floor((z + recorrido) / TRAMO) % 2 === 0
    rect(g, 0, y, AZ, 1, par ? '#0b2a17' : '#0e3520')
    const banquina = medio * 0.14
    rect(g, centro - medio - banquina, y, (medio + banquina) * 2, 1, par ? '#d8d8de' : '#c8283c')
    rect(g, centro - medio, y, medio * 2, 1, par ? '#2a2a34' : '#25252e')
    if (par) {
      const linea = Math.max(1, medio * 0.03)
      rect(g, centro - medio / 3 - linea / 2, y, linea, 1, '#b8b8c4')
      rect(g, centro + medio / 3 - linea / 2, y, linea, 1, '#b8b8c4')
    }
  }

  // Los dos rivales, adelante, que van y vienen.
  ;[0, 1].forEach((i) => {
    const z = 16 + 10 * Math.sin(t * 0.07 + i * 2.4) + i * 9
    const y = HORIZONTE + K / z
    const medio = ANCHO / z
    const centro = AZ / 2 + c * Math.min(z, 70) * 1.9 - jugador * medio
    rival(g, centro + (i ? 0.45 : -0.4) * medio, y, medio * 0.55, i ? '#2d6bd6' : '#e0b020')
  })

  // La lluvia, en diagonal.
  const r = azar(Math.floor(t * 12))
  for (let k = 0; k < 28; k++) {
    const x = Math.floor(r() * (AZ + 20))
    const y = Math.floor(r() * ALTO)
    for (let s = 0; s < 4; s++) rect(g, x - s, y + s * 2, 1, 2, '#6e7fae')
  }

  // El auto propio, que se mueve un poco con el volante.
  const frena = Math.abs(c) > 1.1
  auto(g, AZ / 2 - 24 + jugador * 30 + Math.sin(t * 1.7) * 1.5, ALTO - 25, 2, frena)

  // El tablero.
  const vuelta = Math.floor(t / VUELTA) % 3
  const enVuelta = t % VUELTA
  const velocidad = Math.round(176 + Math.sin(t * 0.4) * 14 - Math.abs(c) * 12 + energia * 8)
  texto(g, 'POS', 6, 11, PAL.suave)
  texto(g, `${vuelta === 2 ? 2 : 3}/8`, 6, 27, PAL.crema, 2)
  texto(g, `${traducir('VUELTA', 'LAP', 'VOLTA')} ${vuelta + 1}/3`, AZ - 6, 11, PAL.suave, 1, 'der')
  texto(g, `${Math.floor(enVuelta / 60)}:${(enVuelta % 60).toFixed(2).padStart(5, '0')}`, AZ - 6, 21, PAL.amarillo, 1, 'der')
  texto(g, String(velocidad), AZ - 30, ALTO - 6, PAL.crema, 2, 'der')
  texto(g, 'KM/H', AZ - 6, ALTO - 6, PAL.suave, 1, 'der')
  texto(g, 'RUTA 12', AZ / 2, 11, PAL.amarillo, 1, 'centro')
}
