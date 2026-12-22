/**
 * Dibuja los estampados y los tatuajes de los personajes PS1.
 *
 *   node scripts/estampados-ps1.mjs
 *
 * Las imágenes quedan en origen/personajes/. El horneado lee los dibujos
 * de gente_mpfb.py. Al publicar, tatuajes_fabricio.py coloca la tinta del
 * cuello y el brazo derecho, y tejidos_ps1.py dibuja la ropa definitiva.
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
// Medidas en milímetros. El negro define la cobertura de la tinta.
// Las letras son trazos propios para conservar los huecos a escala PS1.
const tatuaje = (nombre, ancho, alto, dibujo) =>
  dibujar('fabricio-tatuaje-' + nombre + '.png', ancho * 4, alto * 4,
    `<g transform="scale(4)" ${TINTA} stroke-width="2">${dibujo}</g>`)

await tatuaje('cuello', 16, 80, `
  <path stroke-width="2.7" d="
    M3 5L6 2H11L13 5L10 8H6M6 3V12L4 13
    M4 17L5 22L10 21M10 16V21L12 22
    M4 27L6 28V32M6 29L10 26L12 27
    M4 37L6 38V46M6 38L10 36L12 39L10 42H6
    M4 52L7 49L11 50L12 54L9 56L5 55Z
    M11 60L5 61L6 63L11 64L10 66L5 67
    M5 74L11 72L9 70L5 72V76L8 78L12 76"/>
`)

// Daga detrás de la oreja. La guarda se ramifica bajo la línea del pelo.
await tatuaje('oreja', 27, 88, `
  <path d="M13 2L17 9L13 16L9 9Z M13 12V32 M5 11L9 22L13 26L18 21L23 9
    M2 18L6 28L12 34L20 29L25 18 M3 40L9 32L14 38L21 32L24 36
    M6 43L10 38M20 41L17 37 M11 40L13 85L16 39"/>
  <path fill="black" d="M7 24L13 18L18 25L14 34Z M12 40H16L13 82Z"/>
`)

// Del dorso de la mano al pliegue del codo. Las dos ramas dejan el
// pulgar libre y se juntan antes de la muñeca. La abeja mira al codo.
await tatuaje('antebrazo', 90, 310, `
  <path d="M17 13Q21 22 29 23Q28 31 37 31L43 40Q48 48 55 37
    Q51 51 57 55L67 61M26 23Q36 21 45 31M36 31Q35 39 41 45
    Q45 40 50 53L54 65M41 45Q49 54 58 56L63 69
    M62 4Q60 23 56 29L61 34L56 40L60 45Q55 53 57 58L65 74
    M62 23Q58 30 64 31Q56 32 60 39Q65 43 68 34Q67 45 62 50
    M57 56Q62 51 66 58M59 60L66 65M64 71L62 78"/>
  <path d="M58 73Q57 80 49 81Q57 80 58 86Q59 79 64 80
    M58 85C51 92 47 97 42 89Q36 87 31 92Q27 94 24 91Q29 96 23 103
    Q32 105 33 97Q37 106 41 108Q38 96 47 96Q54 98 55 108
    M42 89Q45 98 31 97M58 89L52 97M51 104Q60 107 63 99
    Q59 105 68 106L78 113L81 123"/>
  <path d="M65 105Q52 106 54 116Q60 120 65 114Q59 121 60 127
    Q63 135 72 132Q78 127 74 116Q80 131 69 144
    M54 109Q45 113 49 123Q53 130 57 121Q56 115 50 113
    M48 121Q48 128 53 130L58 129L61 132Q65 133 66 137
    M57 128L58 124L61 122M51 128L55 125L56 128
    M70 133Q71 138 66 139Q63 143 65 148"/>
  <path d="M65 138Q60 137 59 142C49 151 45 165 47 172
    M58 142Q49 161 55 163L59 158Q61 163 68 161
    Q80 160 84 171Q74 157 66 158Q59 158 60 149L62 144
    M53 151C40 161 37 175 46 181Q48 174 56 175Q63 178 62 185
    M59 162Q58 177 66 174Q70 172 68 166Q70 176 80 175
    Q70 174 72 184Q71 180 65 179L61 183Q64 190 69 190
    M38 170Q35 185 44 188Q48 189 51 186Q57 188 61 182
    M46 189Q48 193 54 190Q49 195 51 211M51 195Q54 190 58 199
    Q56 187 66 192L64 186"/>
  <g transform="translate(43 252) rotate(-12)" stroke-width="2.6">
    <path d="M-8 16C-34 6 -35 -31 -13 -18C-9 -44 23 -42 20 -14
      C36 -19 32 2 9 16L-8 16Z M-24 -2Q-40 8 -8 16
      M20 -14L9 16L4 -14L7 -21M-13 -18L-8 16L-1 2L9 16
      M-8 16Q0 48 9 16M-1 2V15 M-6 30L-5 34M9 30L10 33"/>
    <path fill="black" d="M-13 -18L-11 -26L4 -15L4 -11Q-4 -17 -12 -12Z
      M-12 -8Q-5 -14 5 -8L6 -5Q-5 -9 -11 -4Z"/>
  </g>
`)

// Espada de la cara exterior. El eje largo termina en una punta fina
// hacia la muñeca. La guarda tiene calados y dos remates en los extremos.
const guarda = `
  <path d="M3 119L9 131L16 135L21 132L17 141L26 145Q33 148 34 137
    Q34 149 43 151L35 158L38 166L31 163Q27 167 28 172L19 166
    L14 171L10 163L5 162M10 155L28 154L26 159L17 161L10 158
    M8 141L11 148L21 147M18 145L23 153M26 145L27 151
    M35 151L32 155L33 160 M13 172L21 179L25 174L31 185L21 181
    M8 170L11 180L6 188M22 131L30 125L26 135Z"/>
  <path fill="black" stroke="none" d="M28 148L35 155L30 164L28 157Z
    M24 174L31 185L26 182Z M7 151L12 155L6 158Z"/>
`
await tatuaje('espada', 100, 235, `
  <path stroke-width="1.6" d="M29 4Q56 12 55 46Q51 69 65 77M31 18Q50 24 49 47
    M65 13Q58 35 68 54Q75 70 69 88 M32 85Q32 68 47 54M42 64L36 96
    M60 71Q74 90 69 114 M30 112L25 100L31 101 M61 180Q75 198 65 231"/>
  <path fill="black" stroke="none" d="M42 22L48 27L49 36L45 30Z M62 25L67 36L62 34Z"/>
  <path d="M39 26L42 44L48 49L49 57L52 48L48 41Z
    M47 48L46 80L40 86L45 100L43 114L49 103L53 118L58 112L55 99L59 86L52 80L50 53
    M48 65L52 88L49 96L46 88Z M39 79L35 85L40 92M52 75L62 81L63 95
    M43 105L37 110L39 118L44 120L40 134L46 141L48 120L53 131L52 142L59 137
    L56 120L65 115L59 103 M48 126L50 152L54 147L55 139
    M44 151L50 146L57 154L50 163L44 157Z M50 163L49 179L46 185
    L52 192L57 185L54 177L54 166 M52 192L59 211L57 197L61 201"/>
  <g transform="translate(50 0)" stroke-width="1.8">${guarda}<g transform="scale(-1 1)">${guarda}</g></g>
  <path fill="black" stroke="none" d="M49 150L54 155L50 160L46 155Z
    M37 136L47 149L38 145Z M63 136L54 149L60 145Z M47 176L50 187L54 174L50 180Z"/>
`)
// El hombro: 5 × 7,5 cm, trazos sueltos.
await dibujar(
  'fabricio-tatuaje-hombro.png',
  200,
  300,
  `<g ${TINTA} stroke-width='7'><path d='M96 20 Q60 80 104 132 Q150 184 110 280'/><path d='M104 132 Q150 110 176 60'/><path d='M100 126 Q56 150 30 214'/><path d='M124 196 Q158 210 170 252'/></g>`,
)
// Parche de 24 × 21,6 cm.
await dibujar('fabricio-frente.png', 400, 360, texto(200, 285, 250, '23'))
// Parche de 28 × 40 cm: OT donde iba el nombre, el 23 grande abajo.
await dibujar('fabricio-espalda.png', 560, 800, texto(280, 170, 130, 'OT') + texto(280, 610, 340, '23'))

// ── Joaquín ──
// La carita de la remera: propia y lisa, sin el dibujo ni el texto de la de
// verdad. Parche de 21 × 21 cm.
const NEGRO = '#17171a'
await dibujar(
  'joaquin-frente.png',
  420,
  420,
  `<circle cx='210' cy='210' r='190' fill='#f0c41c' stroke='${NEGRO}' stroke-width='14'/>` +
    `<ellipse cx='148' cy='168' rx='21' ry='36' fill='${NEGRO}'/><ellipse cx='272' cy='168' rx='21' ry='36' fill='${NEGRO}'/>` +
    `<path d='M108 246 Q210 352 312 246' fill='none' stroke='${NEGRO}' stroke-width='17' stroke-linecap='round'/>`,
)
// El antebrazo izquierdo: 5 × 5 cm, un sol.
await dibujar(
  'joaquin-tatuaje-antebrazo.png',
  200,
  200,
  `<g ${TINTA} stroke-width='9'><circle cx='100' cy='100' r='34'/>` +
    [0, 45, 90, 135, 180, 225, 270, 315]
      .map((a) => `<path d='M100 46 L100 18' transform='rotate(${a} 100 100)'/>`)
      .join('') +
    `</g>`,
)

// ── Nilo ──
// La tira de botones de la camisa: 5 cm de ancho por 50 de alto, las dos
// costuras y un botón cada 8 cm.
await dibujar(
  'nilo-camisa-frente.png',
  100,
  1000,
  `<path d='M22 0 L22 1000 M78 0 L78 1000' stroke='#0f1424' stroke-width='5' fill='none'/>` +
    [80, 240, 400, 560, 720, 880].map((y) => `<circle cx='50' cy='${y}' r='11' fill='#d8d5cb' stroke='#8d8b84' stroke-width='3'/>`).join(''),
)
// El antebrazo izquierdo: 4 × 6 cm, trazos sueltos.
await dibujar(
  'nilo-tatuaje-antebrazo.png',
  160,
  240,
  `<g ${TINTA} stroke-width='8'><path d='M80 20 L80 220'/><path d='M80 70 Q40 90 34 140'/><path d='M80 110 Q124 124 128 176'/><circle cx='80' cy='44' r='18'/></g>`,
)
