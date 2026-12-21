import { ARCHIVOS, costos, cursor, resaltar, type Tinta, type Trozo } from './codigo'
import { ALTO_DETALLE as ALTO, AZ_DETALLE as AZ, dibujarIcono, medir, pastilla, rect, texto, textoAjustado, type Icono, type Lienzo } from './pincel'
import { dibujarAgente } from './terminal'

/**
 * El editor, en la iMac que queda adelante en Equipo: un archivo del sitio
 * que se termina de escribir de a ratos.
 *
 * Tiene la forma del editor que usa todo el mundo, para que se reconozca de
 * lejos: la barra de actividad, el explorador con el árbol del proyecto, las
 * pestañas, el código con su tema oscuro, el minimapa, el agente lateral y
 * la barra de estado azul. Todo dibujado acá.
 */

/** El tema oscuro de siempre. */
const TEMA = {
  fondo: '#20242c',
  lado: '#282c35',
  actividad: '#1b1e26',
  pestanas: '#2e333d',
  elegido: '#363f4d',
  renglon: '#2c3440',
  numero: '#6e7681',
  apagado: '#8b95a5',
  claro: '#c8d0dc',
  blanco: '#ebeff6',
  estado: '#1769a4',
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
const ACTIVIDAD = 14
const LADO = 72
const X0 = ACTIVIDAD + LADO
const AGENTE = AZ - 108
const TITULO = 15
const PESTANAS = 30
const ARRIBA = 42
const ABAJO = ALTO - 12
const RENGLON = 10
const VISIBLES = Math.floor((ABAJO - ARRIBA - 1) / RENGLON)
/** Dónde terminan los números de renglón y dónde empieza el código. */
const NUMEROS = X0 + 19
const MARGEN = X0 + 22
const MINIMAPA = AGENTE - 12
/** De a cuánto corre el código a los costados un renglón largo, en píxeles. */
const SALTO = 48
/** Desde dónde se escribe cada archivo: lo de antes ya estaba. */
const YA_ESCRITO = 0.35
/** Lo que queda quieto al terminar un archivo, antes de pasar al otro. */
const PAUSA = 4

const archivos = ARCHIVOS.map((a) => {
  const renglones = resaltar(a.fuente)
  const funcion = renglones.findIndex((r) => r.some((t) => t.tinta === 'clave' && t.texto === 'function'))
  const desde = funcion >= 0 ? Math.min(renglones.length - 1, funcion + 2) : Math.floor(renglones.length * YA_ESCRITO)
  return { nombre: a.nombre, renglones, medidas: costos(renglones), desde }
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
  let tecleado = 10
  let quieto = 0

  function explorador(g: Lienzo, activo: string) {
    // La barra de actividad: el explorador elegido, con su raya blanca.
    rect(g, 0, TITULO, ACTIVIDAD, ABAJO - TITULO, TEMA.actividad)
    ICONOS_DE_ACTIVIDAD.forEach((icono, i) => dibujarIcono(g, icono, 3, TITULO + 6 + i * 17, i === 0 ? TEMA.blanco : TEMA.apagado))
    rect(g, 0, TITULO + 3, 2, 15, '#70b4eb')
    // Los cambios sin subir, en la de las ramas.
    rect(g, 8, TITULO + 43, 4, 4, TEMA.estado)
    dibujarIcono(g, 'chispa1', 4, TITULO + 93, '#df997a')
    dibujarIcono(g, 'engranaje', 3, ABAJO - 12, TEMA.apagado)

    rect(g, ACTIVIDAD, TITULO, LADO, ABAJO - TITULO, TEMA.lado)
    texto(g, 'ARCHIVOS', ACTIVIDAD + 5, TITULO + 11, TEMA.claro)
    rect(g, ACTIVIDAD, PESTANAS, LADO, RENGLON, '#303744')
    texto(g, '▾ OT-WEB', ACTIVIDAD + 3, PESTANAS + 8, TEMA.blanco)
    g.save()
    g.beginPath()
    g.rect(ACTIVIDAD, PESTANAS + RENGLON, LADO, ABAJO - PESTANAS - RENGLON)
    g.clip()
    ARBOL.forEach((item, k) => {
      const y = PESTANAS + (k + 1) * RENGLON
      const x = ACTIVIDAD + 2 + item.nivel * 2
      const elegido = item.nombre === activo
      if (elegido) {
        rect(g, ACTIVIDAD, y, LADO, RENGLON, TEMA.elegido)
        rect(g, ACTIVIDAD, y, 1, RENGLON, '#6ba9e3')
      }
      if (item.carpeta) textoAjustado(g, (item.carpeta === 'abierta' ? '▾' : '▸') + item.nombre, x, y + 8, X0 - x - 2, TEMA.claro)
      else {
        rect(g, x, y + 2, 4, 5, colorDe(item.nombre))
        textoAjustado(g, item.nombre, x + 6, y + 8, X0 - x - 8, elegido ? TEMA.cambiado : TEMA.claro)
      }
    })
    g.restore()
    rect(g, ACTIVIDAD, ABAJO - 23, LADO, 1, '#3a404b')
    texto(g, '▸ SÍMBOLOS', ACTIVIDAD + 3, ABAJO - 13, TEMA.apagado)
    texto(g, '▸ HISTORIAL', ACTIVIDAD + 3, ABAJO - 3, TEMA.apagado)
  }

  function pestanas(g: Lienzo) {
    rect(g, X0, TITULO, AGENTE - X0, PESTANAS - TITULO, TEMA.pestanas)
    const anchos = archivos.map((a) => a.nombre.length * 6 + 18)
    // Si la elegida no entra, las pestañas corren, como en cualquier editor.
    const hasta = anchos.slice(0, cual + 1).reduce((s, a) => s + a + 1, 0)
    let x = X0 - Math.max(0, hasta - (AGENTE - X0))
    g.save()
    g.beginPath()
    g.rect(X0, TITULO, AGENTE - X0, PESTANAS - TITULO)
    g.clip()
    archivos.forEach((otro, i) => {
      const elegida = i === cual
      if (elegida) {
        rect(g, x, TITULO, anchos[i], PESTANAS - TITULO, TEMA.fondo)
        rect(g, x, TITULO, anchos[i], 2, '#6ba9e3')
      }
      rect(g, x + 4, TITULO + 5, 4, 5, colorDe(otro.nombre))
      texto(g, otro.nombre, x + 10, PESTANAS - 4, elegida ? TEMA.blanco : TEMA.apagado)
      // La que se está escribiendo no está guardada: lleva el punto.
      texto(g, elegida ? '●' : '×', x + anchos[i] - 8, PESTANAS - 4, elegida ? TEMA.claro : TEMA.apagado)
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
      rect(g, 0, 0, AZ, TITULO, '#252934')
      ;['#d87270', '#d9b05b', '#65ba8b'].forEach((color, k) => pastilla(g, 5 + k * 8, 5, 5, 5, color))
      pastilla(g, 111, 3, 158, 10, '#303744')
      texto(g, '⌕ OT-WEB', AZ / 2, 11, TEMA.claro, 1, 'centro')
      texto(g, '■  ···', AZ - 5, 11, TEMA.apagado, 1, 'der')
      explorador(g, a.nombre)
      pestanas(g)
      rect(g, X0, PESTANAS, AGENTE - X0, ARRIBA - PESTANAS, '#242a34')
      textoAjustado(g, `src > scene > ${a.nombre}`, X0 + 5, ARRIBA - 3, AGENTE - X0 - 10, TEMA.apagado)
      rect(g, X0, ARRIBA - 1, AGENTE - X0, 1, '#373e4b')

      // El renglón del cursor, marcado de punta a punta.
      const primero = Math.max(0, Math.min(renglon - 5, a.renglones.length - VISIBLES))
      rect(g, X0, ARRIBA + 1 + (renglon - primero) * RENGLON, MINIMAPA - X0, RENGLON, TEMA.renglon)

      // Un renglón largo corre el código a la izquierda, de a saltos.
      const hastaCursor = medir(g, a.renglones[renglon].map((tr) => tr.texto).join('').slice(0, columna))
      const corrido = Math.ceil(Math.max(0, hastaCursor - (MINIMAPA - 8 - MARGEN)) / SALTO) * SALTO

      for (let k = 0; k < VISIBLES; k++) {
        const n = primero + k
        if (n >= a.renglones.length) break
        const base = ARRIBA + 1 + k * RENGLON + 8
        texto(g, String(n + 1), NUMEROS, base, n === renglon ? TEMA.claro : TEMA.numero, 1, 'der')
        if (n === renglon) rect(g, X0 + 1, base - 7, 2, 8, '#83b5e4')
        g.save()
        g.beginPath()
        g.rect(MARGEN - 1, ARRIBA, MINIMAPA - MARGEN, ABAJO - ARRIBA)
        g.clip()
        // Hasta la columna del cursor en su renglón; el resto del archivo ya existe.
        let resto = n === renglon ? columna : Infinity
        let cx = MARGEN - corrido
        // Guías de sangría finas, detrás de los caracteres.
        for (let nivel = 2; nivel <= a.medidas[n].sangria; nivel += 2) {
          const guia = cx + nivel * 6 - 6
          if (guia >= MARGEN && guia < MINIMAPA) rect(g, guia, base - 7, 1, RENGLON, '#343b47')
        }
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
      rect(g, MINIMAPA, ARRIBA, AGENTE - MINIMAPA, ABAJO - ARRIBA, '#1c2027')
      rect(g, MINIMAPA, ARRIBA + 2 + primero * escala, AGENTE - MINIMAPA, Math.max(3, VISIBLES * escala), '#323a47')
      const opacidad = g.globalAlpha
      g.globalAlpha = opacidad * 0.58
      a.renglones.forEach((r, n) => {
        let mx = MINIMAPA + 1
        for (const trozo of r) {
          const w = Math.min(trozo.texto.length / 4, AGENTE - 1 - mx)
          if (w > 0 && trozo.texto.trim()) rect(g, mx, ARRIBA + 2 + n * escala, Math.max(1, w), 1, tinta(trozo))
          mx += trozo.texto.length / 4
          if (mx >= AGENTE - 1) break
        }
      })
      g.globalAlpha = opacidad

      dibujarAgente(g, t, AGENTE, TITULO, AZ - AGENTE, ABAJO - TITULO)
      // La barra de estado, azul: la rama, los errores y dónde está el cursor.
      rect(g, 0, ABAJO, AZ, ALTO - ABAJO, TEMA.estado)
      rect(g, 0, ABAJO, ACTIVIDAD, ALTO - ABAJO, TEMA.remoto)
      texto(g, '×', 3, ALTO - 3, TEMA.blanco)
      texto(g, '⎇ fabri*', ACTIVIDAD + 4, ALTO - 3, TEMA.blanco)
      texto(g, '⊗ 0 ⚠ 0', ACTIVIDAD + 60, ALTO - 3, TEMA.blanco)
      texto(g, `Ln ${renglon + 1}, Col ${columna + 1}`, AZ - 75, ALTO - 3, TEMA.blanco, 1, 'der')
      texto(g, 'UTF-8  TS', AZ - 6, ALTO - 3, TEMA.blanco, 1, 'der')
    },
  }
}
