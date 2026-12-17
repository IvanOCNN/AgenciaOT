/**
 * Los cursores pixel del sitio, como SVG en data URI para `index.css`.
 *
 *   node scripts/cursores-pixel.mjs
 *
 * Imprime las tres reglas `url(...)` con su punto activo; se pegan en el
 * bloque de cursores de `index.css`. Cada celda de la grilla son 2 px.
 */

const ESCALA = 2
const TINTA = { B: '#000', W: '#f2f2f0' }

const CURSORES = {
  flecha: {
    activo: [0, 0],
    grilla: [
      'B...........',
      'BB..........',
      'BWB.........',
      'BWWB........',
      'BWWWB.......',
      'BWWWWB......',
      'BWWWWWB.....',
      'BWWWWWWB....',
      'BWWWWWWWB...',
      'BWWWWWBBBB..',
      'BWWBWWB.....',
      'BWB.BWWB....',
      'BB..BWWB....',
      'B....BWWB...',
      '.....BWWB...',
      '......BB....',
    ],
  },
  mano: {
    activo: [5, 0],
    grilla: [
      '....BB..........',
      '...BWWB.........',
      '...BWWB.........',
      '...BWWB.........',
      '...BWWBBB.......',
      '...BWWBWWBBB....',
      '...BWWBWWBWWBB..',
      'BB.BWWWWWWWWWWB.',
      'BWBBWWWWWWWWWWB.',
      'BWWBWWWWWWWWWWB.',
      '.BWWWWWWWWWWWWB.',
      '..BWWWWWWWWWWWB.',
      '..BWWWWWWWWWWB..',
      '...BWWWWWWWWWB..',
      '....BWWWWWWWB...',
      '....BBBBBBBBB...',
    ],
  },
  texto: {
    activo: [3, 8],
    grilla: [
      'BBB.BBB',
      'BWWBWWB',
      'BBBWBBB',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      '..BWB..',
      'BBBWBBB',
      'BWWBWWB',
      'BBB.BBB',
    ],
  },
}

/** Un trazo por color, con las corridas horizontales soldadas. */
function svg(grilla) {
  const w = grilla[0].length * ESCALA
  const h = grilla.length * ESCALA
  const trazos = Object.entries(TINTA).map(([letra, color]) => {
    let d = ''
    grilla.forEach((fila, y) => {
      for (const m of fila.matchAll(new RegExp(`${letra}+`, 'g'))) {
        d += `M${m.index * ESCALA} ${y * ESCALA}h${m[0].length * ESCALA}v${ESCALA}h-${m[0].length * ESCALA}z`
      }
    })
    return `<path fill='${color}' d='${d}'/>`
  })
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' shape-rendering='crispEdges'>${trazos.join('')}</svg>`
}

for (const [nombre, { activo, grilla }] of Object.entries(CURSORES)) {
  const uri = `data:image/svg+xml,${svg(grilla).replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}`
  console.log(`--cursor-${nombre}: url("${uri}") ${activo[0] * ESCALA} ${activo[1] * ESCALA};`)
}
