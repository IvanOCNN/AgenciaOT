import { ARCHIVOS, costos, cursor, resaltar, type Tinta, type Trozo } from './codigo'
import { ALTO, AZ, dibujarIcono, medir, rect, texto, type Icono, type Lienzo } from './pincel'

/**
 * El editor, en la iMac que queda adelante en Equipo: un archivo del sitio
 * que se termina de escribir de a ratos.
 *
 * Tiene la forma del editor que usa todo el mundo, para que se reconozca de
 * lejos: la barra de actividad, el explorador con el árbol del proyecto, las
 * pestañas, el código con su tema oscuro, el minimapa y la barra de estado
 * azul. Todo dibujado acá; ni un logo.
 */

/** El tema oscuro de siempre. */
const TEMA = {
  fondo: '#1e1e1e',
  lado: '#252526',
  actividad: '#333333',
  pestanas: '#2d2d2d',
  elegido: '#37373d',
  renglon: '#2a2d2e',
  numero: '#6e7681',
  apagado: '#858585',
  claro: '#cccccc',
  blanco: '#ffffff',
  estado: '#007acc',
  remoto: '#16825d',
  cambiado: '#e2c08d',
  ts: '#3178c6',
  tsx: '#4fc1ff',
  html: '#e37933',
}

const TINTAS: Record<Tinta, string> = {
  clave: '#569cd6',
  cadena: '#ce9178',
  comentario: '#6a9955',
  numero: '#b5cea8',
  funcion: '#dcdcaa',
  tipo: '#4ec9b0',
  texto: '#9cdcfe',
  signo: '#d4d4d4',
}
/** Las claves que mandan el flujo van en violeta, como en el tema. */
const DE_FLUJO = new Set('import export from return if else for while of in as default await break continue switch case throw try catch'.split(' '))
const tinta = (t: Trozo) => (t.tinta === 'clave' && DE_FLUJO.has(t.texto) ? '#c586c0' : TINTAS[t.tinta])

/** El ancho de la barra de actividad y del explorador; `X0`, donde empieza el editor. */
const ACTIVIDAD = 10
const LADO = 74
const X0 = ACTIVIDAD + LADO
const ARRIBA = 11
const ABAJO = ALTO - 9
const RENGLON = 9
const VISIBLES = Math.floor((ABAJO - ARRIBA - 1) / RENGLON)
/** Dónde terminan los números de renglón y dónde empieza el código. */
const NUMEROS = X0 + 19
const MARGEN = X0 + 22
const MINIMAPA = AZ - 12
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

/** El árbol del explorador: el nivel, el nombre y si es carpeta (abierta o no). */
const ARBOL: { nivel: number; nombre: string; carpeta?: 'abierta' | 'cerrada' }[] = [
  { nivel: 0, nombre: 'public', carpeta: 'cerrada' },
  { nivel: 0, nombre: 'src', carpeta: 'abierta' },
  { nivel: 1, nombre: 'scene', carpeta: 'abierta' },
  ...ARCHIVOS.map((a) => ({ nivel: 2, nombre: a.nombre })),
  { nivel: 2, nombre: 'tele.ts' },
  { nivel: 1, nombre: 'sitio', carpeta: 'cerrada' },
  { nivel: 1, nombre: 'App.tsx' },
  { nivel: 0, nombre: 'index.html' },
]
const colorDe = (nombre: string) => (nombre.endsWith('.tsx') ? TEMA.tsx : nombre.endsWith('.html') ? TEMA.html : TEMA.ts)

const ICONOS_DE_ACTIVIDAD: Icono[] = ['hojas', 'lupa', 'ramas', 'bicho', 'piezas']

export function crearEditor() {
  let cual = 0
  let tecleado = 0
  let quieto = 0

  function explorador(g: Lienzo, activo: string) {
    // La barra de actividad: el explorador elegido, con su raya blanca.
    rect(g, 0, 0, ACTIVIDAD, ALTO, TEMA.actividad)
    ICONOS_DE_ACTIVIDAD.forEach((icono, i) => dibujarIcono(g, icono, 2, 3 + i * 12, i === 0 ? TEMA.blanco : TEMA.apagado))
    rect(g, 0, 2, 1, 9, TEMA.blanco)
    // Los cambios sin subir, en la de las ramas.
    rect(g, 6, 31, 3, 3, TEMA.estado)
    dibujarIcono(g, 'engranaje', 2, ABAJO - 10, TEMA.apagado)

    rect(g, ACTIVIDAD, 0, LADO, ALTO, TEMA.lado)
    texto(g, 'EXPLORADOR', ACTIVIDAD + 4, 8, '#bbbbbb')
    rect(g, ACTIVIDAD, ARRIBA, LADO, RENGLON, TEMA.elegido)
    texto(g, '▾OT-WEB', ACTIVIDAD + 2, ARRIBA + 8, TEMA.blanco)
    ARBOL.forEach((item, k) => {
      const y = ARRIBA + (k + 1) * RENGLON
      const x = ACTIVIDAD + 2 + item.nivel * 2
      const elegido = item.nombre === activo
      if (elegido) rect(g, ACTIVIDAD, y, LADO, RENGLON, TEMA.elegido)
      if (item.carpeta) texto(g, (item.carpeta === 'abierta' ? '▾' : '▸') + item.nombre, x, y + 8, TEMA.claro)
      else {
        rect(g, x, y + 2, 4, 5, colorDe(item.nombre))
        // El que se está tocando, en el color de lo cambiado.
        texto(g, item.nombre, x + 6, y + 8, elegido ? TEMA.cambiado : TEMA.claro)
      }
    })
  }

  function pestanas(g: Lienzo) {
    rect(g, X0, 0, AZ - X0, ARRIBA, TEMA.pestanas)
    const anchos = archivos.map((a) => a.nombre.length * 6 + 22)
    // Si la elegida no entra, las pestañas corren, como en cualquier editor.
    const hasta = anchos.slice(0, cual + 1).reduce((s, a) => s + a + 1, 0)
    let x = X0 - Math.max(0, hasta - (AZ - X0))
    g.save()
    g.beginPath()
    g.rect(X0, 0, AZ - X0, ARRIBA)
    g.clip()
    archivos.forEach((otro, i) => {
      const elegida = i === cual
      if (elegida) {
        rect(g, x, 0, anchos[i], ARRIBA, TEMA.fondo)
        rect(g, x, 0, anchos[i], 1, TEMA.estado)
      }
      rect(g, x + 4, 3, 4, 5, colorDe(otro.nombre))
      texto(g, otro.nombre, x + 11, 8, elegida ? TEMA.blanco : TEMA.apagado)
      // La que se está escribiendo no está guardada: lleva el punto.
      texto(g, elegida ? '●' : '×', x + anchos[i] - 8, 8, elegida ? TEMA.claro : TEMA.apagado)
      x += anchos[i] + 1
    })
    g.restore()
  }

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
      rect(g, 0, 0, AZ, ALTO, TEMA.fondo)
      explorador(g, a.nombre)
      pestanas(g)

      // El renglón del cursor, marcado de punta a punta.
      const primero = Math.max(0, Math.min(renglon - VISIBLES + 3, a.renglones.length - VISIBLES))
      rect(g, X0, ARRIBA + 1 + (renglon - primero) * RENGLON, MINIMAPA - X0, RENGLON, TEMA.renglon)

      // Un renglón largo corre el código a la izquierda, de a saltos.
      const hastaCursor = medir(g, a.renglones[renglon].map((tr) => tr.texto).join('').slice(0, columna))
      const corrido = Math.ceil(Math.max(0, hastaCursor - (MINIMAPA - 12 - MARGEN)) / SALTO) * SALTO

      for (let k = 0; k < VISIBLES; k++) {
        const n = primero + k
        if (n >= a.renglones.length || n > renglon) break
        const base = ARRIBA + 1 + k * RENGLON + 8
        texto(g, String(n + 1), NUMEROS, base, n === renglon ? TEMA.claro : TEMA.numero, 1, 'der')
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
          cx += texto(g, parte, cx, base, tinta(trozo))
          resto -= trozo.texto.length
        }
        if (n === renglon && Math.floor(t * 2) % 2 === 0) rect(g, cx, base - 7, 1, 8, TEMA.blanco)
        g.restore()
      }

      // El minimapa: un píxel por renglón, con el tramo que se ve marcado.
      const escala = Math.min(1, (ABAJO - ARRIBA - 4) / a.renglones.length)
      rect(g, MINIMAPA, ARRIBA + 2 + primero * escala, AZ - MINIMAPA, Math.max(3, VISIBLES * escala), '#333333')
      a.renglones.forEach((r, n) => {
        if (n > renglon) return
        let mx = MINIMAPA + 1
        for (const trozo of r) {
          const w = Math.min(trozo.texto.length / 4, AZ - 1 - mx)
          if (w > 0 && trozo.texto.trim()) rect(g, mx, ARRIBA + 2 + n * escala, Math.max(1, w), 1, tinta(trozo))
          mx += trozo.texto.length / 4
        }
      })

      // La barra de estado, azul: la rama, los errores y dónde está el cursor.
      rect(g, 0, ABAJO, AZ, ALTO - ABAJO, TEMA.estado)
      rect(g, 0, ABAJO, ACTIVIDAD, ALTO - ABAJO, TEMA.remoto)
      texto(g, '×', 3, ALTO - 1, TEMA.blanco)
      texto(g, '⎇ fabri*', ACTIVIDAD + 4, ALTO - 1, TEMA.blanco)
      texto(g, '⊗ 0 ⚠ 0', ACTIVIDAD + 60, ALTO - 1, TEMA.blanco)
      texto(g, `Ln ${renglon + 1}, Col ${columna + 1}`, AZ - 24, ALTO - 1, TEMA.blanco, 1, 'der')
      texto(g, 'TS', AZ - 4, ALTO - 1, TEMA.blanco, 1, 'der')
    },
  }
}
