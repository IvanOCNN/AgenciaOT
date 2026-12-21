// node scripts/imprimir-termos.mjs [--generar]
import assert from 'node:assert/strict'
import sharp from 'sharp'

const ladoTexturaTermo = 512
const altoImpresoTermo = .9
const inicioFranjaNeutraTermo = .925
const negroRgba = [33, 33, 39, 255]
const blancoRgba = [255, 255, 255, 255]

// Centros y anchos en milímetros desde la costura y el borde superior.
const impresiones = {
  mesa: [
    { nombre: 'CABJ', recorte: [106, 315, 171, 389], x: 124, y: 45, ancho: 52, giro: 4 },
    {
      nombre: 'Messi', recorte: [114, 29, 176, 116], x: 134, y: 139, ancho: 63, giro: -5,
      limite: [[119, 29], [176, 29], [176, 116], [114, 116], [114, 88], [119, 79]],
      blancos: [[116, 91], [121, 83], [132, 77], [151, 77], [165, 83], [174, 91], [169, 94], [117, 94]],
    },
    { nombre: 'AFA', recorte: [180, 305, 236, 379], x: 48, y: 150, ancho: 57, giro: 5 },
    {
      nombre: 'Copa Libertadores', recorte: [183, 380, 216, 466], x: 217, y: 170, ancho: 38, giro: 6,
      limite: [[183, 380], [213, 380], [213, 419], [216, 430], [216, 466], [183, 466]],
    },
    { nombre: 'Playadito', recorte: [281, 159, 333, 193], x: 92, y: 214, ancho: 63, giro: 5 },
    { nombre: 'Fernet', recorte: [22, 340, 46, 430], x: 218, y: 53, ancho: 25, giro: -5 },
    { nombre: 'Love Mate', recorte: [282, 95, 335, 154], x: 43, y: 47, ancho: 56, giro: 7 },
  ],
  mano: [
    {
      nombre: 'Diego Maradona', recorte: [180, 180, 249, 249], x: 132, y: 53, ancho: 76, giro: 5,
      blancos: [[182, 247], [185, 236], [195, 228], [207, 225], [222, 225], [234, 232], [246, 238], [246, 247]],
    },
    { nombre: 'Cerati', recorte: [278, 27, 335, 95], x: 138, y: 155, ancho: 70, giro: -7 },
    { nombre: 'AC/DC', recorte: [23, 256, 113, 299], x: 62, y: 213, ancho: 82, giro: -5 },
    { nombre: 'The Beatles', recorte: [200, 141, 273, 180], x: 211, y: 208, ancho: 83, giro: -6 },
    { nombre: 'Gardel', recorte: [288, 255, 336, 316], x: 219, y: 92, ancho: 58, giro: 7 },
    { nombre: 'Back to the Future', recorte: [24, 300, 103, 336], x: 57, y: 116, ancho: 79, giro: -6 },
    {
      nombre: 'Deadpool', recorte: [109, 396, 175, 466], x: 52, y: 46, ancho: 59, giro: 7,
      limite: [[124, 396], [175, 396], [175, 466], [109, 466], [109, 431], [122, 418]],
    },
  ],
}

function dentro(x, y, poligono) {
  let interior = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [a, b] = poligono[i]
    const [c, d] = poligono[j]
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) interior = !interior
  }
  return interior
}

function limpiarPuntos(figura, ancho) {
  const visitados = new Uint8Array(figura.length)
  for (let p = 0; p < figura.length; p++) {
    if (!figura[p] || visitados[p]) continue
    const grupo = [p]
    visitados[p] = 1
    for (let i = 0; i < grupo.length; i++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          // El recorte siempre tiene un margen transparente de dos píxeles.
          const q = grupo[i] + dy * ancho + dx
          if (!figura[q] || visitados[q]) continue
          visitados[q] = 1
          grupo.push(q)
        }
      }
    }
    // Quitar sólo el ruido aislado de la lámina, lejos de las siluetas.
    if (grupo.length < 5) for (const q of grupo) figura[q] = 0
  }
}

// Recorta el fondo blanco de la lámina. Un píxel extra sigue el contorno
// de los originales y los blancos encerrados siguen siendo parte del dibujo.
function recortarSticker(lamina, anchoLamina, sticker) {
  const [x0, y0, x1, y1] = sticker.recorte
  const ancho = x1 - x0 + 4, alto = y1 - y0 + 4
  const figura = new Uint8Array(ancho * alto)
  for (let y = 2; y < alto - 2; y++) {
    for (let x = 2; x < ancho - 2; x++) {
      const sx = x0 + x - 2, sy = y0 + y - 2
      if (sticker.limite && !dentro(sx + .5, sy + .5, sticker.limite)) continue
      const p = 4 * (sy * anchoLamina + sx)
      if (Math.min(lamina[p], lamina[p + 1], lamina[p + 2]) < 239 ||
          (sticker.blancos && dentro(sx + .5, sy + .5, sticker.blancos))) figura[y * ancho + x] = 1
    }
  }

  limpiarPuntos(figura, ancho)
  const borde = figura.slice()
  for (let y = 2; y < alto - 2; y++) {
    for (let x = 2; x < ancho - 2; x++) {
      if (!figura[y * ancho + x]) continue
      for (let dy = -1; dy <= 1; dy++) {
        borde.fill(1, (y + dy) * ancho + x - 1, (y + dy) * ancho + x + 2)
      }
    }
  }

  // Inundar desde fuera permite conservar blancos internos (caras, letras).
  const fuera = new Uint8Array(borde.length)
  const cola = [0]
  fuera[0] = 1
  for (let i = 0; i < cola.length; i++) {
    const p = cola[i], x = p % ancho, y = Math.floor(p / ancho)
    for (const q of [x ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1,
      y ? p - ancho : -1, y < alto - 1 ? p + ancho : -1]) {
      if (q < 0 || fuera[q] || borde[q]) continue
      fuera[q] = 1
      cola.push(q)
    }
  }

  const rgba = new Uint8Array(ancho * alto * 4)
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const p = y * ancho + x
      if (fuera[p]) continue
      const color = figura[p] || !borde[p]
      const origen = 4 * ((y0 + y - 2) * anchoLamina + x0 + x - 2)
      rgba.set(color ? lamina.subarray(origen, origen + 3) : [255, 249, 232], 4 * p)
      const vecino = figura[p - 1] || figura[p + 1] || figura[p - ancho] || figura[p + ancho]
      rgba[4 * p + 3] = color || vecino ? 255 : 128
    }
  }
  return { rgba, ancho, alto }
}

function fondo() {
  const rgba = new Uint8Array(ladoTexturaTermo ** 2 * 4)
  for (let i = 0; i < rgba.length; i += 4) {
    const blanco = Math.floor(i / 4 / ladoTexturaTermo) >= Math.ceil(inicioFranjaNeutraTermo * ladoTexturaTermo)
    rgba.set(blanco ? blancoRgba : negroRgba, i)
  }
  return rgba
}

// Composición fuera de línea. El muestreo bilineal
// mezcla los cuatro píxeles premultiplicados por alfa sobre el negro mate.
function construirTexturaTermo(lamina, anchoLamina, stickersTermo, modelo) {
  const tinta = fondo()
  const ocupados = new Uint8Array(ladoTexturaTermo ** 2)
  const escala = ladoTexturaTermo / 270
  const escalaY = ladoTexturaTermo * altoImpresoTermo / 240
  for (const sticker of stickersTermo) {
    const { rgba, ancho, alto } = recortarSticker(lamina, anchoLamina, sticker)
    const factor = sticker.ancho / ancho
    const giro = sticker.giro * Math.PI / 180
    const c = Math.cos(giro), s = Math.sin(giro)
    const radio = Math.hypot(ancho, alto) * factor / 2
    for (let y = Math.max(0, Math.floor((sticker.y - radio) * escalaY)); y < Math.min(ladoTexturaTermo, (sticker.y + radio) * escalaY); y++) {
      for (let x = Math.max(0, Math.floor((sticker.x - radio) * escala)); x < Math.min(ladoTexturaTermo, (sticker.x + radio) * escala); x++) {
        const dx = (x + .5) / escala - sticker.x, dy = (y + .5) / escalaY - sticker.y
        const u = (dx * c + dy * s) / factor + ancho / 2 - .5
        const v = (-dx * s + dy * c) / factor + alto / 2 - .5
        const ix = Math.floor(u), iy = Math.floor(v)
        if (ix < 0 || iy < 0 || ix >= ancho - 1 || iy >= alto - 1) continue
        const tx = u - ix, ty = v - iy
        const muestras = [iy * ancho + ix, iy * ancho + ix + 1, (iy + 1) * ancho + ix, (iy + 1) * ancho + ix + 1]
        const pesos = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]
        const p = 4 * (y * ladoTexturaTermo + x)
        const alfas = muestras.map((m, i) => pesos[i] * rgba[4 * m + 3] / 255)
        const alfa = alfas.reduce((a, b) => a + b, 0)
        if (alfa === 0) continue
        const mm = x / escala
        const bajoAsa = modelo === 'mesa' ? Math.abs(mm - 168.75) < 11 : mm < 13 || mm > 257
        assert(!(bajoAsa && y / escalaY < 110), sticker.nombre + ' invade el asa')
        assert(y < ladoTexturaTermo * altoImpresoTermo, sticker.nombre + ' excede la pared')
        assert(!ocupados[p / 4], sticker.nombre + ' se superpone')
        ocupados[p / 4] = 1
        for (let k = 0; k < 3; k++) {
          const color = muestras.reduce((a, m, i) => a + alfas[i] * rgba[4 * m + k], 0)
          tinta[p + k] = Math.round(color + (1 - alfa) * tinta[p + k])
        }
      }
    }
  }
  return tinta
}

const argumentos = process.argv.slice(2)
assert(argumentos.length === 0 || (argumentos.length === 1 && argumentos[0] === '--generar'), 'Uso: node scripts/imprimir-termos.mjs [--generar]')
const { data: lamina, info } = await sharp('origen/texturas/lamina-stickers-termo.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
assert.equal(info.width, 358)
assert.equal(info.height, 500)
assert.equal(new Set(Object.values(impresiones).flat().map(s => s.nombre)).size, 14)
for (const [modelo, stickers] of Object.entries(impresiones)) {
  assert.equal(stickers.length, 7)
  const rgba = construirTexturaTermo(lamina, info.width, stickers, modelo)
  const ruta = 'public/img/termo-' + modelo + '.webp'
  if (argumentos.includes('--generar')) {
    await sharp(rgba, { raw: { width: ladoTexturaTermo, height: ladoTexturaTermo, channels: 4 } })
      .removeAlpha().webp({ lossless: true, effort: 6 }).toFile(ruta)
  }
  const publicada = await sharp(ruta).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  assert.equal(publicada.info.width, ladoTexturaTermo)
  assert.equal(publicada.info.height, ladoTexturaTermo)
  assert(Buffer.from(rgba).equals(publicada.data), ruta + ' difiere de la composición')
  console.log(ruta + ' verificado píxel por píxel')
}
