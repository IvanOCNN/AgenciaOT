/**
 * Dibuja los estampados de la camiseta de Fabricio PS1: el 23 adelante, y OT y
 * el 23 atrás. Sin las marcas de la de verdad: el sitio no lleva marcas de
 * terceros. Y sus tatuajes: la palabra del cuello, la daga de detrás de la oreja
 * el dibujo del hombro y la abeja del antebrazo, en negro sobre transparente.
 *
 *   node scripts/estampados-ps1.mjs
 *
 * Deja `origen/personajes/fabricio-frente.png` y `fabricio-espalda.png`, blanco
 * sobre transparente; `textura-de-fotos.py` los estampa en la camiseta. Se
 * pueden retocar a mano: el tamaño de cada imagen guarda la proporción del
 * estampado (ver `estampados` en `scripts/ps1_ropa.py`).
 */
import sharp from 'sharp'

const BLANCO = '#ecebe6'
const BORDE = '#5b5b60'
const LETRA = "font-family='Arial Black, Impact, sans-serif' font-weight='900' text-anchor='middle'"

async function dibujar(archivo, ancho, alto, cuerpo) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${ancho}' height='${alto}'>${cuerpo}</svg>`
  await sharp(Buffer.from(svg)).png().toFile(`origen/personajes/${archivo}`)
  console.log(`origen/personajes/${archivo}  ${ancho} × ${alto}`)
}

const texto = (x, y, tam, t) =>
  `<text x='${x}' y='${y}' font-size='${tam}' ${LETRA} fill='${BLANCO}' stroke='${BORDE}' stroke-width='${tam * 0.035}'>${t}</text>`

const TINTA = "fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'"
// El cuello: 1,3 × 7,2 cm, de arriba abajo.
await dibujar(
  'fabricio-tatuaje-cuello.png',
  72,
  400,
  `<text transform='translate(18,200) rotate(90)' font-family='Courier New, monospace' font-weight='700' font-size='84' text-anchor='middle' fill='#000'>Purpose</text>`,
)
// Detrás de la oreja: 2 × 6,5 cm, una daga.
await dibujar(
  'fabricio-tatuaje-oreja.png',
  120,
  390,
  `<g ${TINTA} stroke-width='9'><path d='M60 120 L60 370'/><path d='M46 130 L60 372 L74 130'/><path d='M24 116 Q60 96 96 116'/><path d='M60 112 L60 52'/><circle cx='60' cy='36' r='14'/><path d='M30 150 Q44 172 34 196 M90 150 Q76 172 86 196'/></g>`,
)
// El hombro: 5 × 7,5 cm, trazos sueltos.
await dibujar(
  'fabricio-tatuaje-hombro.png',
  200,
  300,
  `<g ${TINTA} stroke-width='7'><path d='M96 20 Q60 80 104 132 Q150 184 110 280'/><path d='M104 132 Q150 110 176 60'/><path d='M100 126 Q56 150 30 214'/><path d='M124 196 Q158 210 170 252'/></g>`,
)
// El antebrazo: 7 × 4 cm, una abeja.
await dibujar(
  'fabricio-tatuaje-antebrazo.png',
  280,
  160,
  `<g ${TINTA} stroke-width='7'><ellipse cx='150' cy='96' rx='52' ry='26'/><path d='M128 73 L128 119 M150 70 L150 122 M172 73 L172 119'/><circle cx='84' cy='96' r='16'/><path d='M72 84 Q54 62 40 66 M72 108 Q54 130 40 126'/><ellipse cx='136' cy='44' rx='40' ry='17' transform='rotate(-18 136 44)'/><ellipse cx='186' cy='42' rx='40' ry='16' transform='rotate(14 186 42)'/><path d='M202 96 L224 96'/></g>`,
)

// Parche de 24 × 21,6 cm.
await dibujar('fabricio-frente.png', 400, 360, texto(200, 285, 250, '23'))
// Parche de 28 × 40 cm: OT donde iba el nombre, el 23 grande abajo.
await dibujar('fabricio-espalda.png', 560, 800, texto(280, 170, 130, 'OT') + texto(280, 610, 340, '23'))
