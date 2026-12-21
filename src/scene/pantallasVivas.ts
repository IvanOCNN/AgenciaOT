import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three'
import { dibujarTele } from './tele'
import { topear, VIDA } from './vida'
import { crearEditor } from './pantallas/editor'
import { dibujarMusica } from './pantallas/musica'
import { dibujarDiseno } from './pantallas/diseno'
import { dibujarMetricas } from './pantallas/metricas'
import { dibujarVideo } from './pantallas/video'
import { dibujarReposo } from './pantallas/reposo'
import { dibujarJuego } from './pantallas/juego'
import { ALTO, AZ, ALTO_DETALLE, AZ_DETALLE, esperarLetra, type Lienzo } from './pantallas/pincel'

/**
 * Las ocho pantallas del estudio, dibujadas en vivo en una sola imagen.
 *
 * Es la misma imagen de 4 × 2 azulejos que trae el .glb —ver `AZULEJOS` en
 * `armar-cuarto.py`—, así que alcanza con cambiarle la textura al material
 * `pantallas` y cada monitor muestra su azulejo, sin tocar la geometría. Una
 * textura, una llamada de dibujo, para todas. Cada app vive en `pantallas/`.
 *
 *   0 iMac de la isla, la de quien trabaja: el programa de diseño, con la portada armándose
 *   1 iMac de al lado: las métricas del sitio, en vivo
 *   2 iMac: el reproductor de música
 *   3 iMac: el editor, con código del sitio y un agente lateral (la de adelante en Equipo)
 *   4 MacBook de la isla: bloqueada, con la hora
 *   5 MacBook del escritorio vacío: un video del Paraná
 *   6 PC gamer: RUTA 12, el juego
 *   7 la tele del living: un canal prendido (`tele.ts`); con `?vida=no`, un Pong
 *
 * **Responde al mouse.** Moverlo acelera la escritura y hace saltar el
 * ecualizador: el cuarto se da cuenta de que alguien mira.
 *
 * **Las que se ven desde Inicio y desde Equipo son la 2, la 3 y la 5**: las
 * otras tres de la isla miran para el otro lado. Por eso ahí van el
 * reproductor, el editor con el agente y el video.
 *
 * Ver `specs/vida.md`, "Las pantallas".
 */

/** Las velocidades: las de una persona, o más apuradas con `?vida=no`. */
const RITMO = VIDA ? { teclas: 8, teclasMouse: 1.5, ecualiza: 1 } : { teclas: 16, teclasMouse: 4, ecualiza: 1.6 }

const COLUMNAS = 4
const FILAS = 2
export const MEDIDAS_ATLAS = { ancho: AZ_DETALLE * COLUMNAS, alto: ALTO_DETALLE * FILAS }
/** La tele se dibuja a 256 × 160, como cuando el lienzo era de 1024 × 320. */
const ALTO_TELE = 160

/** El pulso del lienzo: 12 veces por segundo, y se sube a la placa sólo entonces. */
const PASO = 1 / 12
/**
 * Cada cuántos pulsos se redibuja cada pantalla. Más seguido no se nota y
 * cuesta: lo que se mueve rápido —el juego, el ecualizador, el cursor del
 * diseño— va en cada uno; la hora de la bloqueada, una vez por segundo.
 *
 * **Todas en el mismo pulso, a propósito.** Desfasarlas repartiría el dibujo,
 * pero el lienzo se sube entero cada vez que algo cambia: desfasadas, se
 * subiría en casi todos los cuadros en vez de 12 veces por segundo.
 */
const CADA = [1, 2, 1, 1, 12, 2, 1, 1]

/** Dónde va el azulejo `i` en el lienzo: la fila de abajo es la de los azulejos 0 a 3. */
export const origen = (i: number) => [(i % COLUMNAS) * AZ_DETALLE, (FILAS - 1 - Math.floor(i / COLUMNAS)) * ALTO_DETALLE] as const

/** Las tres que se leen de cerca se dibujan a resolución nativa. */
export const DETALLE = [2, 3, 5] as const

export interface Pantallas {
  textura: CanvasTexture
  /** Avanzar el tiempo. `actividad` va de 0 a 1: cuánto se movió el mouse. */
  avanzar: (dt: number, actividad: number) => void
}

/** Va y vuelve entre 0 y `tope`. */
const rebote = (v: number, tope: number) => {
  const c = v % (2 * tope)
  return c < tope ? c : 2 * tope - c
}

/** El Pong de `?vida=no`, en el azulejo de la tele a 256 × 160. */
function pong(g: Lienzo, t: number, pelota: number) {
  g.fillStyle = '#07100a'
  g.fillRect(0, 0, AZ, ALTO_TELE)
  g.fillStyle = '#c9f2c2'
  for (let k = 0; k < 10; k++) g.fillRect(AZ / 2 - 1, 6 + k * 16, 3, 8)
  const px = 18 + rebote(pelota, AZ - 43)
  const py = 6 + rebote(pelota * 0.61 + 20, ALTO_TELE - 19)
  g.fillRect(px, py, 7, 7)
  // Cada paleta sigue a la pelota, la de enfrente con atraso.
  const paleta = (dy: number) => Math.max(4, Math.min(ALTO_TELE - 34, py - 12 + dy))
  g.fillRect(8, paleta(Math.sin(t * 1.3) * 12), 5, 30)
  g.fillRect(AZ - 13, paleta(Math.cos(t * 0.9) * 16), 5, 30)
  g.font = 'bold 20px monospace'
  g.fillText(String(Math.floor(t / 9) % 10), AZ / 2 - 34, 26)
  g.fillText(String(Math.floor(t / 13) % 10), AZ / 2 + 22, 26)
  g.fillStyle = 'rgba(0, 0, 0, 0.28)'
  for (let k = 0; k < ALTO_TELE; k += 4) g.fillRect(0, k, AZ, 1)
}

export function crearPantallas(): Pantallas {
  const lienzo = document.createElement('canvas')
  lienzo.width = MEDIDAS_ATLAS.ancho
  lienzo.height = MEDIDAS_ATLAS.alto
  const g = lienzo.getContext('2d')!
  const textura = new CanvasTexture(lienzo)
  textura.colorSpace = SRGBColorSpace
  // Como las texturas de un glTF: la primera fila es la de arriba. Sin esto
  // cada pantalla mostraba el azulejo de la otra fila, cabeza abajo.
  textura.flipY = false
  // De cerca quedan los píxeles enteros; de lejos se conservan mipmaps y
  // anisotropía para evitar que titile el texto al moverse la cámara.
  textura.magFilter = NearestFilter
  // Las MacBook y los monitores de costado se miran de canto.
  textura.anisotropy = 4

  const editor = crearEditor()
  let t = 0
  let pelota = 0
  let energia = 0
  let acumulado = 0
  let pulso = 0
  // La tele se dibuja a su tamaño aparte y se achata al pegarla, suavizada: a
  // escala, sus líneas de tubo daban un moiré.
  const tele = document.createElement('canvas')
  tele.width = AZ
  tele.height = ALTO_TELE
  const gTele = tele.getContext('2d')!
  // Las demás apps conservan sus píxeles y proporciones: se pintan en un único
  // lienzo de trabajo y se copian al atlas. Este lienzo sólo vive en RAM.
  const base = document.createElement('canvas')
  base.width = AZ
  base.height = ALTO
  const gBase = base.getContext('2d')!
  const costo = { peor: 0, total: 0, cuadros: 0 }

  const dibujos: ((g: Lienzo) => void)[] = [
    (g) => dibujarDiseno(g, t),
    (g) => dibujarMetricas(g, t),
    (g) => dibujarMusica(g, t, energia, RITMO.ecualiza),
    (g) => editor.dibujar(g, t),
    (g) => dibujarReposo(g, t),
    (g) => dibujarVideo(g, t),
    (g) => dibujarJuego(g, t, energia),
    (g) => {
      if (VIDA) dibujarTele(gTele, 0, 0, t)
      else pong(gTele, t, pelota)
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      g.drawImage(tele, 0, 0, AZ, ALTO_TELE, 0, 0, AZ, ALTO)
    },
  ]

  /** Dibuja las que tocan en este pulso, o todas. */
  function dibujar(todas = false) {
    dibujos.forEach((dibujo, i) => {
      if (!todas && pulso % CADA[i]) return
      g.save()
      g.translate(...origen(i))
      g.beginPath()
      g.rect(0, 0, AZ_DETALLE, ALTO_DETALLE)
      g.clip()
      if (DETALLE.some((indice) => indice === i)) dibujo(g)
      else {
        gBase.save()
        dibujo(gBase)
        gBase.restore()
        g.imageSmoothingEnabled = false
        g.drawImage(base, 0, 0, AZ_DETALLE, ALTO_DETALLE)
      }
      g.restore()
    })
    textura.needsUpdate = true
  }

  dibujar(true)
  // Cuando llega Taragüí, todo de nuevo: hasta ahí no se escribió nada.
  esperarLetra(() => dibujar(true))

  let publicado = false
  function publicarLienzo() {
    // La captura de tele existente todavía recorta una celda de 256 × 128.
    // Sólo se genera su vista del atlas cuando el diagnóstico la pide.
    const clasico = document.createElement('canvas')
    clasico.width = AZ * COLUMNAS
    clasico.height = ALTO * FILAS
    const gc = clasico.getContext('2d')!
    Object.defineProperty(window, '__pantallas', {
      configurable: true,
      get() {
        gc.imageSmoothingEnabled = true
        gc.drawImage(lienzo, 0, 0, clasico.width, clasico.height)
        return clasico
      },
    })
    Object.assign(window, { __pantallasDetalle: lienzo })
    publicado = true
  }

  return {
    textura,
    avanzar(crudo, actividad) {
      // Para capturar las pantallas solas: `scripts/ver-pantallas.mjs --lienzo`
      // y `ver-vida.mjs --tele`. Acá y no al crearlas, porque en desarrollo se
      // crean dos y avanza una.
      if (import.meta.env.DEV && !publicado) publicarLienzo()
      const dt = topear(crudo)
      t += dt
      energia += (actividad - energia) * Math.min(1, dt * 3)
      // Se teclea de a ratos: unos segundos de corrido y una pausa para pensar.
      const escribe = VIDA ? Math.max(0, Math.sin(t * 0.55) + Math.sin(t * 0.23 + 1) * 0.6 + 0.2) : 1
      editor.avanzar(dt, dt * escribe * RITMO.teclas * (1 + energia * RITMO.teclasMouse))
      pelota += dt * (75 + energia * 140)
      // El sobrante queda para el pulso que viene: así son 12 por segundo y no 10.
      acumulado += dt
      if (acumulado < PASO) return
      acumulado = Math.min(acumulado - PASO, PASO)
      pulso++
      const antes = import.meta.env.DEV ? performance.now() : 0
      dibujar()
      // Lo que cuesta dibujarlas, en desarrollo: el peor pulso y el promedio.
      if (import.meta.env.DEV) {
        const ms = performance.now() - antes
        costo.peor = Math.max(costo.peor, ms)
        costo.total += ms
        costo.cuadros++
        Object.assign(window, { __pantallasCosto: costo })
      }
    },
  }
}
