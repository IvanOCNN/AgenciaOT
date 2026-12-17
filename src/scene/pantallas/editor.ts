import { ARCHIVOS, costos, cursor, resaltar, type Tinta } from './codigo'
import { ALTO, AZ, marca, medir, PAL, rect, texto, type Lienzo } from './pincel'

/**
 * El editor de la iMac de la isla, la de quien trabaja: un archivo del sitio
 * que se termina de escribir de a ratos. Pestañas, números de renglón, el
 * renglón del cursor marcado, el minimapa y la barra de estado.
 */

const TINTAS: Record<Tinta, string> = {
  clave: PAL.violeta,
  cadena: PAL.amarillo,
  comentario: '#56677a',
  numero: PAL.naranja,
  funcion: PAL.celeste,
  tipo: PAL.verde,
  texto: PAL.texto,
  signo: PAL.suave,
}

const ARRIBA = 11
const ABAJO = ALTO - 9
const RENGLON = 10
const VISIBLES = Math.floor((ABAJO - ARRIBA - 2) / RENGLON)
const MARGEN = 30
const MINIMAPA = AZ - 16
/** De a cuánto corre el código a los costados un renglón largo, en píxeles. */
const SALTO = 48
/** Desde dónde se escribe cada archivo: lo de antes ya estaba. */
const YA_ESCRITO = 0.35
/** Lo que queda quieto al terminar un archivo, antes de pasar al otro. */
const PAUSA = 4

const archivos = ARCHIVOS.map((a) => {
  const renglones = resaltar(a.fuente)
  return { nombre: a.nombre, renglones, medidas: costos(renglones), desde: Math.floor(renglones.length * YA_ESCRITO) }
})

export function crearEditor() {
  let cual = 0
  let tecleado = 0
  let quieto = 0

  return {
    /** `pulsaciones`: cuántas teclas cayeron en este paso. */
    avanzar(dt: number, pulsaciones: number) {
      const a = archivos[cual]
      if (cursor(a.medidas, a.desde, tecleado).fin) {
        quieto += dt
        if (quieto > PAUSA) {
          quieto = 0
          tecleado = 0
          cual = (cual + 1) % archivos.length
        }
        return
      }
      tecleado += pulsaciones
    },
    dibujar(g: Lienzo, t: number) {
      const a = archivos[cual]
      const { renglon, columna } = cursor(a.medidas, a.desde, tecleado)
      rect(g, 0, 0, AZ, ALTO, PAL.fondo)

      // Las pestañas, con el logo a la izquierda.
      rect(g, 0, 0, AZ, ARRIBA, PAL.superficie)
      marca(g, 3, 2, 7, PAL.verde)
      let x = 16
      archivos.forEach((otro, i) => {
        const ancho = otro.nombre.length * 6 + 10
        if (i === cual) {
          rect(g, x, 0, ancho, ARRIBA, PAL.fondo)
          rect(g, x, 0, ancho, 1, PAL.verde)
        }
        texto(g, otro.nombre, x + 5, 8, i === cual ? PAL.crema : PAL.tenue)
        x += ancho + 1
      })

      // El renglón del cursor, marcado de punta a punta.
      const primero = Math.max(0, Math.min(renglon - VISIBLES + 3, a.renglones.length - VISIBLES))
      const yCursor = ARRIBA + 2 + (renglon - primero) * RENGLON
      rect(g, 0, yCursor, MINIMAPA, RENGLON, '#0e1a28')

      // Un renglón largo corre el código a la izquierda, de a saltos, como cualquier editor.
      const hastaCursor = medir(g, a.renglones[renglon].map((tr) => tr.texto).join('').slice(0, columna))
      const corrido = Math.ceil(Math.max(0, hastaCursor - (MINIMAPA - 12 - MARGEN)) / SALTO) * SALTO

      for (let k = 0; k < VISIBLES; k++) {
        const n = primero + k
        if (n >= a.renglones.length || n > renglon) break
        const base = ARRIBA + 2 + k * RENGLON + 8
        texto(g, String(n + 1), MARGEN - 6, base, n === renglon ? PAL.texto : '#3a4a5c', 1, 'der')
        g.save()
        g.beginPath()
        g.rect(MARGEN - 1, ARRIBA, MINIMAPA - MARGEN, ABAJO - ARRIBA)
        g.clip()
        // Hasta la columna del cursor en su renglón; enteros los de arriba.
        let resto = n === renglon ? columna : Infinity
        let cx = MARGEN - corrido
        for (const trozo of a.renglones[n]) {
          if (resto <= 0 || cx > MINIMAPA) break
          const parte = trozo.texto.slice(0, resto)
          cx += texto(g, parte, cx, base, TINTAS[trozo.tinta])
          resto -= trozo.texto.length
        }
        if (n === renglon && Math.floor(t * 2) % 2 === 0) rect(g, cx, base - 7, 1, 9, PAL.crema)
        g.restore()
      }
      // El canal de los números.
      rect(g, MARGEN - 3, ARRIBA, 1, ABAJO - ARRIBA, PAL.superficie)

      // El minimapa: un píxel por renglón, con el tramo que se ve marcado.
      rect(g, MINIMAPA, ARRIBA, AZ - MINIMAPA, ABAJO - ARRIBA, PAL.superficie)
      const escala = Math.min(1, (ABAJO - ARRIBA - 4) / a.renglones.length)
      rect(g, MINIMAPA, ARRIBA + 2 + primero * escala, AZ - MINIMAPA, VISIBLES * escala, PAL.panelClaro)
      a.renglones.forEach((r, n) => {
        if (n > renglon) return
        let mx = MINIMAPA + 2
        for (const trozo of r) {
          const w = Math.min(trozo.texto.length / 4, AZ - 2 - mx)
          if (w > 0 && trozo.texto.trim()) rect(g, mx, ARRIBA + 2 + n * escala, Math.max(1, w), 1, TINTAS[trozo.tinta])
          mx += trozo.texto.length / 4
        }
      })

      // La barra de estado, verde de marca.
      rect(g, 0, ABAJO, AZ, ALTO - ABAJO, PAL.verdeOscuro)
      texto(g, '⎇ fabri', 4, ALTO - 2, PAL.crema)
      texto(g, '✓ 0', 52, ALTO - 2, PAL.crema)
      texto(g, `Ln ${renglon + 1}, Col ${columna + 1}`, AZ - 30, ALTO - 2, PAL.crema, 1, 'der')
      texto(g, 'TS', AZ - 4, ALTO - 2, PAL.crema, 1, 'der')
    },
  }
}
