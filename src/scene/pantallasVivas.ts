import { CanvasTexture, SRGBColorSpace } from 'three'
import { dibujarTele } from './tele'
import { topear, VIDA } from './vida'

/**
 * Las ocho pantallas del estudio, dibujadas en vivo en una sola imagen.
 *
 * Es la misma imagen de 4 × 2 azulejos que trae el .glb —ver `AZULEJOS` en
 * `armar-cuarto.py`—, así que alcanza con cambiarle la textura al material
 * `pantallas` y cada monitor muestra su azulejo, sin tocar la geometría. Una
 * textura, una llamada de dibujo, para todas.
 *
 *   0 iMac del que trabaja: código que se escribe
 *   1 iMac: el reproductor de música
 *   2 iMac: código quieto, con el cursor
 *   3 iMac: un modelo 3D que gira
 *   4 MacBook: la terminal con el servidor corriendo
 *   5 MacBook: el sitio, en el navegador
 *   6 notebook gamer: el reproductor de música
 *   7 la tele del living: un canal prendido (`tele.ts`); con `?vida=no`, un Pong
 *
 * **Responde al mouse.** Moverlo acelera la escritura y hace saltar el
 * ecualizador: el cuarto se da cuenta de que alguien mira.
 *
 * **A ritmo de persona.** Se escribe de a ratos, el disco tiene su tapa fija y
 * el modelo gira como en un visor. `?vida=no` vuelve a los ritmos de antes.
 */

/** Las velocidades: las de una persona, o las de antes con `?vida=no`. */
const RITMO = VIDA
  ? { escribe: 34, escribeMouse: 1.5, giro: 0.3, renglon: 2.4, ecualiza: 0.45, saltoMouse: 8 }
  : { escribe: 60, escribeMouse: 400 / 60, giro: 0.8, renglon: 1.5, ecualiza: 1, saltoMouse: 22 }

const AZ = 256
const ALTO = 160
const COLUMNAS = 4
const FILAS = 2
/** Cada cuánto se redibuja, en segundos: más seguido no se nota y cuesta. */
const PASO = 1 / 12

function azar(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const TINTAS = ['#c8d3e0', '#7aa2f7', '#9ece6a', '#e0af68', '#bb9af7', '#565f89']

/** Un archivo de código inventado: renglones de bloques de color con sangría. */
function archivo(semilla: number, renglones = 80) {
  const r = azar(semilla)
  const lineas: { sangria: number; trozos: { largo: number; color: string }[] }[] = []
  let sangria = 0
  for (let i = 0; i < renglones; i++) {
    if (r() < 0.1) {
      lineas.push({ sangria: 0, trozos: [] })
      continue
    }
    const s = r()
    if (s > 0.8) sangria = Math.min(4, sangria + 1)
    else if (s < 0.2) sangria = Math.max(0, sangria - 1)
    const trozos = []
    let largo = 0
    const total = 40 + r() * 140
    while (largo < total) {
      const l = 8 + r() * 34
      trozos.push({ largo: l, color: TINTAS[Math.floor(r() * TINTAS.length)] })
      largo += l + 5
    }
    lineas.push({ sangria, trozos })
  }
  return lineas
}

export interface Pantallas {
  textura: CanvasTexture
  /** Avanzar el tiempo. `actividad` va de 0 a 1: cuánto se movió el mouse. */
  avanzar: (dt: number, actividad: number) => void
}

export function crearPantallas(): Pantallas {
  const lienzo = document.createElement('canvas')
  lienzo.width = AZ * COLUMNAS
  lienzo.height = ALTO * FILAS
  const g = lienzo.getContext('2d')!
  const textura = new CanvasTexture(lienzo)
  textura.colorSpace = SRGBColorSpace
  // Como las texturas de un glTF: la primera fila es la de arriba. Sin esto
  // cada pantalla mostraba el azulejo de la otra fila, cabeza abajo.
  textura.flipY = false

  const codigo = [archivo(7), archivo(19)]
  let pelota = 0
  const consola = [
    '$ pnpm run dev',
    '  VITE v8.2.2  ready in 412 ms',
    '  ➜  Local:   http://localhost:5173/',
    '$ pnpm run test',
    '  ✓ 47 passed',
    '$ git push',
    '  main -> main',
  ]
  let t = 0
  let escritos = 0
  let acumulado = 0
  let energia = 0

  /** Dónde va el azulejo `i` en el lienzo: la fila de abajo de la imagen es la 0. */
  const origen = (i: number) => [(i % COLUMNAS) * AZ, (FILAS - 1 - Math.floor(i / COLUMNAS)) * ALTO] as const

  /** `hasta`: cuánto lleva escrito, en píxeles. `cursorEn`: el renglón del cursor si no se escribe. */
  function editor(i: number, lineas: ReturnType<typeof archivo>, hasta: number, primera: number, cursorEn = -1) {
    const [x0, y0] = origen(i)
    g.fillStyle = '#0b1220'
    g.fillRect(x0, y0, AZ, ALTO)
    g.fillStyle = '#141d2e'
    g.fillRect(x0, y0, AZ, 12)
    g.fillStyle = '#1f2b40'
    g.fillRect(x0 + 6, y0 + 2, 54, 8)
    g.fillStyle = '#0e1626'
    g.fillRect(x0, y0 + 12, 22, ALTO - 12)
    const alto = 9
    let resto = hasta
    for (let k = 0; k < (ALTO - 16) / alto; k++) {
      const n = primera + k
      const linea = lineas[n % lineas.length]
      const y = y0 + 16 + k * alto
      g.fillStyle = '#33405c'
      g.fillRect(x0 + 5, y + 2, 11, 3)
      let x = x0 + 28 + linea.sangria * 10
      for (const trozo of linea.trozos) {
        if (resto <= 0) break
        const largo = Math.min(trozo.largo, resto)
        g.fillStyle = trozo.color
        g.fillRect(x, y + 1, largo, 4)
        resto -= trozo.largo + 5
        // Si se cortó acá, el cursor queda donde termina lo escrito.
        x += resto > 0 ? trozo.largo + 5 : largo
      }
      if (resto <= 0 || k === cursorEn) {
        // El cursor, que titila donde se está escribiendo.
        if (Math.floor(t * 2) % 2 === 0) {
          g.fillStyle = '#e6edf3'
          g.fillRect(x, y, 2, 7)
        }
        if (resto <= 0) return
      }
    }
  }

  function musica(i: number) {
    const [x0, y0] = origen(i)
    g.fillStyle = '#121212'
    g.fillRect(x0, y0, AZ, ALTO)
    g.fillStyle = '#000000'
    g.fillRect(x0, y0, 54, ALTO)
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k === 1 ? '#1ed760' : '#b3b3b3'
      g.fillRect(x0 + 8, y0 + 16 + k * 14, k === 1 ? 32 : 26, 4)
    }
    // La tapa del disco: un degradé que gira de color despacio.
    // Con vida, la tapa es una sola por pantalla: una tapa de disco no cambia.
    const tono = VIDA ? i * 47 + 200 : t * 12
    const tapa = g.createLinearGradient(x0 + 66, y0 + 14, x0 + 130, y0 + 78)
    tapa.addColorStop(0, `hsl(${tono % 360}, 70%, 55%)`)
    tapa.addColorStop(1, `hsl(${(tono + 120) % 360}, 70%, 35%)`)
    g.fillStyle = tapa
    g.fillRect(x0 + 66, y0 + 14, 64, 64)
    g.fillStyle = '#ffffff'
    g.fillRect(x0 + 140, y0 + 26, 92, 7)
    g.fillStyle = '#b3b3b3'
    g.fillRect(x0 + 140, y0 + 40, 60, 5)
    // El ecualizador salta con la música y más con el mouse.
    for (let k = 0; k < 14; k++) {
      const h = 6 + Math.abs(Math.sin(t * (3 + k * 0.7) * RITMO.ecualiza + k)) * (10 + energia * RITMO.saltoMouse)
      g.fillStyle = '#1ed760'
      g.fillRect(x0 + 140 + k * 6, y0 + 78 - h, 4, h)
    }
    // La barra de progreso y los controles.
    const p = (t / 200) % 1
    g.fillStyle = '#4d4d4d'
    g.fillRect(x0 + 66, y0 + 116, 166, 3)
    g.fillStyle = '#1ed760'
    g.fillRect(x0 + 66, y0 + 116, 166 * p, 3)
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(x0 + 149, y0 + 136, 9, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#121212'
    g.fillRect(x0 + 145, y0 + 131, 3, 10)
    g.fillRect(x0 + 151, y0 + 131, 3, 10)
  }

  function modelo3d(i: number) {
    const [x0, y0] = origen(i)
    g.fillStyle = '#232323'
    g.fillRect(x0, y0, AZ, ALTO)
    g.fillStyle = '#2d2d2d'
    g.fillRect(x0, y0, AZ, 12)
    g.fillRect(x0, y0 + 12, 30, ALTO - 12)
    g.strokeStyle = '#3a3a3a'
    g.lineWidth = 1
    for (let k = 0; k < 9; k++) {
      g.beginPath()
      g.moveTo(x0 + 40 + k * 26, y0 + 150)
      g.lineTo(x0 + 128 + (k - 4) * 8, y0 + 96)
      g.stroke()
    }
    // Un cubo en alambre que gira: lo que se ve en cualquier programa de 3D.
    const a = t * RITMO.giro
    const vertices = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])))
    const p = vertices.map(([x, y, z]) => {
      const xr = x * Math.cos(a) - z * Math.sin(a)
      const zr = x * Math.sin(a) + z * Math.cos(a)
      const yr = y * Math.cos(0.5) - zr * Math.sin(0.5)
      return [x0 + 140 + xr * 34, y0 + 76 + yr * 34]
    })
    g.strokeStyle = '#ff8a2a'
    g.lineWidth = 2
    for (let m = 0; m < 8; m++)
      for (let n = m + 1; n < 8; n++) {
        const d = vertices[m].reduce((s, v, k) => s + (v !== vertices[n][k] ? 1 : 0), 0)
        if (d !== 1) continue
        g.beginPath()
        g.moveTo(p[m][0], p[m][1])
        g.lineTo(p[n][0], p[n][1])
        g.stroke()
      }
  }

  function terminal(i: number) {
    const [x0, y0] = origen(i)
    g.fillStyle = '#0c0c0c'
    g.fillRect(x0, y0, AZ, ALTO)
    g.font = '11px monospace'
    const n = Math.floor(t / RITMO.renglon) % (consola.length + 3)
    for (let k = 0; k < Math.min(n, consola.length); k++) {
      g.fillStyle = consola[k].startsWith('$') ? '#9ece6a' : '#c0caf5'
      g.fillText(consola[k], x0 + 8, y0 + 20 + k * 17)
    }
  }

  function sitio(i: number) {
    const [x0, y0] = origen(i)
    g.fillStyle = '#e8e8e8'
    g.fillRect(x0, y0, AZ, 14)
    g.fillStyle = '#ffffff'
    g.fillRect(x0 + 40, y0 + 3, 150, 8)
    g.fillStyle = '#05070c'
    g.fillRect(x0, y0 + 14, AZ, ALTO - 14)
    g.fillStyle = '#f4efe6'
    g.font = 'bold 22px sans-serif'
    g.fillText('OT WEB', x0 + 16, y0 + 60)
    g.fillStyle = '#7d8590'
    g.fillRect(x0 + 16, y0 + 72, 140, 5)
    g.fillRect(x0 + 16, y0 + 82, 110, 5)
    for (let k = 0; k < 3; k++) {
      g.fillStyle = ['#38bdf8', '#f97316', '#a3e635'][k]
      g.fillRect(x0 + 16 + k * 76, y0 + 104, 66, 40)
    }
  }

  /** Va y vuelve entre 0 y `tope`. */
  const rebote = (v: number, tope: number) => {
    const c = v % (2 * tope)
    return c < tope ? c : 2 * tope - c
  }

  function tele(i: number) {
    const [x0, y0] = origen(i)
    if (VIDA) {
      dibujarTele(g, x0, y0, t)
      return
    }
    g.fillStyle = '#07100a'
    g.fillRect(x0, y0, AZ, ALTO)
    g.fillStyle = '#c9f2c2'
    for (let k = 0; k < 10; k++) g.fillRect(x0 + AZ / 2 - 1, y0 + 6 + k * 16, 3, 8)
    const px = 18 + rebote(pelota, AZ - 43)
    const py = 6 + rebote(pelota * 0.61 + 20, ALTO - 19)
    g.fillRect(x0 + px, y0 + py, 7, 7)
    // Cada paleta sigue a la pelota, la de enfrente con atraso.
    const paleta = (dy: number) => Math.max(4, Math.min(ALTO - 34, py - 12 + dy))
    g.fillRect(x0 + 8, y0 + paleta(Math.sin(t * 1.3) * 12), 5, 30)
    g.fillRect(x0 + AZ - 13, y0 + paleta(Math.cos(t * 0.9) * 16), 5, 30)
    g.font = 'bold 20px monospace'
    g.fillText(String(Math.floor(t / 9) % 10), x0 + AZ / 2 - 34, y0 + 26)
    g.fillText(String(Math.floor(t / 13) % 10), x0 + AZ / 2 + 22, y0 + 26)
    // Las líneas del tubo.
    g.fillStyle = 'rgba(0, 0, 0, 0.28)'
    for (let k = 0; k < ALTO; k += 4) g.fillRect(x0, y0 + k, AZ, 1)
  }

  function dibujar() {
    editor(0, codigo[0], escritos % 2400, Math.floor(escritos / 2400) * 14)
    musica(1)
    editor(2, codigo[1], Infinity, 4, 7)
    modelo3d(3)
    terminal(4)
    sitio(5)
    musica(6)
    tele(7)
    textura.needsUpdate = true
  }

  dibujar()

  return {
    textura,
    avanzar(crudo, actividad) {
      // Para capturar las pantallas solas: `scripts/ver-vida.mjs`. Acá y no al
      // crearlas, porque en desarrollo se crean dos y avanza una.
      if (import.meta.env.DEV) Object.assign(window, { __pantallas: lienzo })
      const dt = topear(crudo)
      t += dt
      energia += (actividad - energia) * Math.min(1, dt * 3)
      // Se escriben más caracteres cuanto más se mueve el mouse. Con vida, de a
      // ratos: unos segundos de corrido y una pausa para pensar.
      const escribe = VIDA ? Math.max(0, Math.sin(t * 0.55) + Math.sin(t * 0.23 + 1) * 0.6 + 0.2) : 1
      escritos += dt * escribe * RITMO.escribe * (1 + energia * RITMO.escribeMouse)
      pelota += dt * (75 + energia * 140)
      acumulado += dt
      if (acumulado < PASO) return
      acumulado = 0
      dibujar()
    },
  }
}
