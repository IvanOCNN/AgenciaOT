/**
 * Dibuja los estampados de la camiseta de Fabricio PS1: el 23 adelante, y OT y
 * el 23 atrás. Sin las marcas de la de verdad: el sitio no lleva marcas de
 * terceros.
 *
 *   node scripts/estampados-ps1.mjs
 *
 * Deja `origen/personajes/fabricio-frente.png` y `fabricio-espalda.png`, blanco
 * sobre transparente; `textura-ps1.py` los pone sobre los parches que arma
 * `modelar-ps1.py`. Se pueden retocar a mano: el tamaño de cada imagen guarda
 * la proporción del parche (ver `estampados` en `scripts/ps1_ropa.py`).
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

// Parche de 24 × 21,6 cm.
await dibujar('fabricio-frente.png', 400, 360, texto(200, 285, 250, '23'))
// Parche de 28 × 40 cm: OT donde iba el nombre, el 23 grande abajo.
await dibujar('fabricio-espalda.png', 560, 800, texto(280, 170, 130, 'OT') + texto(280, 610, 340, '23'))
