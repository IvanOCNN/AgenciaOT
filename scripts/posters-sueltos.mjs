/**
 * Los pósters, sueltos, para mirarlos de cerca en la inspección: el mismo marco y
 * las mismas medidas que `posters()` en `armar-cuarto.py`, pero el papel sale de
 * la imagen original a 1024 px del lado largo, no de la lámina de 512 del
 * horneado. El marco va pintado en la misma textura, en una franja al costado.
 *
 *   node scripts/posters-sueltos.mjs [soda,nirvana,…]
 *
 * Deja `public/models/objetos/poster-<cual>.glb` (KTX2, con `empacar-objeto.mjs`)
 * y su `.json`: la caja, los triángulos y dónde va en el estudio. Como la
 * espresso: metros, la base en y 0, centrado en x y z y el frente hacia +Z. La luz
 * de cuadro de latón no viene: es del estudio.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { chromium } from 'playwright'
import sharp from 'sharp'

/** De `colgados.py`: a cuánto de la pared queda el papel y cuánto sale el marco. */
const PAPEL = 0.02
const FRENTE = 0.034
/** De `colgados.MARCOS`: el color de cada marco, lineal. */
const MARCOS = { nogal: [0.16, 0.085, 0.045], grafito: [0.06, 0.062, 0.068], blanco: [0.78, 0.76, 0.7], laton: [0.6, 0.42, 0.16] }
/** De `armar-cuarto.py`. */
const [X0, Y0, GAMER_X, PANO_FRENTE] = [8.0, 5.0, 0.0, -3.2125]
const PILAR = Y0 - 0.14

/**
 * Las llamadas de `posters()`: dónde (x, y, z de Blender, el medio del papel en la
 * pared), el giro, el ancho, el marco y su perfil; `de` es la imagen y su
 * proporción (ancho / alto) la de su recorte en `POSTERS`.
 */
const POSTERS = {
  soda: { lugar: [PANO_FRENTE, -Y0, 1.86], giro: 0, ancho: 0.84, marco: 'grafito', perfil: 0.03, de: { archivo: 'soda-stereo.webp' }, prop: 1 },
  'king-of-pop': { lugar: [6.35, -Y0, 1.92], giro: 0, ancho: 0.72, marco: 'laton', perfil: 0.028, de: { archivo: 'king-of-pop.png' }, prop: 2 / 3 },
  nirvana: { lugar: [-1.6, PILAR, 1.95], giro: Math.PI, ancho: 0.37, marco: 'grafito', perfil: 0.016, de: { archivo: 'nirvana.webp' }, prop: 2 / 3 },
  bieber: { lugar: [X0 - 0.04, 1.65, 1.95], giro: Math.PI / 2, ancho: 0.37, marco: 'blanco', perfil: 0.016, de: { archivo: 'bieber.png' }, prop: 2 / 3 },
  beatles: {
    lugar: [1.6, PILAR, 1.95], giro: Math.PI, ancho: 0.37, marco: 'nogal', perfil: 0.016,
    de: { archivo: 'beatles.png', recorte: [54, 28, 400, 544] }, prop: 2 / 3,
  },
  bucle: { lugar: [GAMER_X - 0.45, -Y0, 2.02], giro: 0, ancho: 0.46, marco: 'grafito', perfil: 0.022, de: { lamina: 'bucle' }, prop: 2 / 3 },
  funciona: { lugar: [GAMER_X + 0.5, -Y0, 1.95], giro: 0, ancho: 0.46, marco: 'blanco', perfil: 0.022, de: { lamina: 'funciona' }, prop: 2 / 3 },
  binario: { lugar: [-4.825, PILAR, 2.0], giro: Math.PI, ancho: 0.36, marco: 'grafito', perfil: 0.016, de: { lamina: 'binario' }, prop: 1 },
}
const LARGO = 1024
const FRANJA = 64
const SALIDA = 'blender/salida/objetos'

const multiplo4 = (n) => Math.round(n / 4) * 4
const aSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

/** Los de programación, de `lamina.html` a 8 píxeles por píxel: la letra pixel queda nítida. */
async function laminas(ids) {
  if (!ids.length) return {}
  const K = 8
  const nav = await chromium.launch()
  const p = await (await nav.newContext({ viewport: { width: 512, height: 512 }, deviceScaleFactor: K })).newPage()
  await p.goto(pathToFileURL(resolve('scripts/posters/lamina.html')).href)
  await p.waitForSelector('body[data-lista]')
  const salida = {}
  for (const id of ids) {
    const r = await p.$eval(`#${id}`, (e) => {
      const c = e.getBoundingClientRect()
      return { x: c.x, y: c.y, width: c.width, height: c.height }
    })
    salida[id] = await p.screenshot({ clip: r })
  }
  await nav.close()
  return salida
}

async function papel(cual, ancho, alto, deLamina) {
  const { de } = POSTERS[cual]
  let img = sharp(de.lamina ? deLamina[de.lamina] : `origen/posters/${de.archivo}`).removeAlpha()
  if (de.recorte) img = img.extract({ left: de.recorte[0], top: de.recorte[1], width: de.recorte[2], height: de.recorte[3] })
  return img.resize(ancho, alto, { fit: 'cover', kernel: 'lanczos3' }).raw().toBuffer()
}

/**
 * La textura: el papel a la izquierda y, en la franja, el marco en cuatro
 * columnas —el canto de afuera, el frente, el labio que baja al papel y la
 * espalda— con su sombreado pintado.
 */
function textura(rgbPapel, pw, alto, marco) {
  const ancho = pw + FRANJA
  const px = Buffer.alloc(ancho * alto * 3)
  for (let j = 0; j < alto; j++) rgbPapel.copy(px, j * ancho * 3, j * pw * 3, (j + 1) * pw * 3)
  const base = MARCOS[marco]
  const col = FRANJA / 4
  // Cuánta luz recibe cada columna, y cómo cambia de un borde al otro (u de 0 a 1).
  const luz = [(u) => 0.75, (u) => 1.05 + 0.12 * (1 - u), (u) => 0.55 + 0.3 * u, () => 0.35]
  for (let j = 0; j < alto; j++) {
    for (let i = 0; i < FRANJA; i++) {
      const k = Math.min(3, Math.floor(i / col))
      const u = (i - k * col) / (col - 1)
      const grano = 1 + 0.05 * Math.sin(j * 0.9 + i * 2.1) * Math.sin(j * 0.13)
      const o = (j * ancho + pw + i) * 3
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(255 * aSrgb(Math.min(1, base[c] * luz[k](u) * grano)))
    }
  }
  return { px, ancho }
}

/** El marco y el papel, en los ejes del glTF: el frente a +Z, la espalda en z 0. */
function malla(ancho, alto, perfil, pw, texAncho, texAlto) {
  const a = ancho / 2
  const h = alto / 2
  const fuera = [[-a - perfil, -h - perfil], [a + perfil, -h - perfil], [a + perfil, h + perfil], [-a - perfil, h + perfil]]
  const dentro = [[-a, -h], [a, -h], [a, h], [-a, h]]
  const anillos = [fuera.map(([x, y]) => [x, y, 0]), fuera.map(([x, y]) => [x, y, FRENTE]),
    dentro.map(([x, y]) => [x, y, FRENTE - 0.005]), dentro.map(([x, y]) => [x, y, PAPEL])]
  const pos = []
  const uv = []
  const idx = []
  const u0 = pw / texAncho
  const columna = (k) => [u0 + ((k + 0.15) / 4) * (1 - u0), u0 + ((k + 0.85) / 4) * (1 - u0)]
  const quad = (p, uvs) => {
    const n = pos.length / 3
    p.forEach((q) => pos.push(...q))
    uvs.forEach((q) => uv.push(...q))
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  for (let r = 0; r < 3; r++) {
    const [c0, c1] = columna(r)
    for (let k = 0; k < 4; k++) {
      const s = (k + 1) % 4
      // De afuera hacia adentro: u va de c0 a c1.
      quad([anillos[r][k], anillos[r][s], anillos[r + 1][s], anillos[r + 1][k]], [[c0, 0.98], [c0, 0.02], [c1, 0.02], [c1, 0.98]])
    }
  }
  const [b0, b1] = columna(3)
  quad([fuera[1], fuera[0], fuera[3], fuera[2]].map(([x, y]) => [x, y, 0]), [[b0, 1], [b1, 1], [b1, 0], [b0, 0]])
  // El papel: medio píxel adentro, para que el marco no se cuele por el borde.
  const e = 0.5 / texAncho
  const v = 0.5 / texAlto
  quad(dentro.map(([x, y]) => [x, y, PAPEL]), [[e, 1 - v], [u0 - e, 1 - v], [u0 - e, v], [e, v]])
  // La base en y 0 y el medio del fondo en z 0.
  for (let i = 0; i < pos.length; i += 3) {
    pos[i + 1] += h + perfil
    pos[i + 2] -= FRENTE / 2
  }
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint16Array(idx) }
}

function normales(pos, idx) {
  const n = new Float32Array(pos.length)
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]])
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const l = Math.hypot(...x) || 1
    for (const i of [idx[t], idx[t + 1], idx[t + 2]]) for (let c = 0; c < 3; c++) n[i * 3 + c] = x[c] / l
  }
  return n
}

/** Dónde va el origen del `.glb` en el estudio, en three ((x, z, -y) de Blender), y el giro sobre la vertical. */
function enElEstudio({ lugar: [x, y, z], giro }, alto, perfil) {
  const bx = x - Math.sin(giro) * (FRENTE / 2)
  const by = y + Math.cos(giro) * (FRENTE / 2)
  const bz = z - (alto / 2 + perfil)
  const r = (v) => Math.round(v * 1e4) / 1e4
  // El frente del constructor es su +Y; el del .glb, +Z: media vuelta más.
  return { posicion: [r(bx), r(bz), r(-by)], rotacionY: r((giro + Math.PI) % (2 * Math.PI)) }
}

const pedidos = process.argv[2] ? process.argv[2].split(',') : Object.keys(POSTERS)
mkdirSync(SALIDA, { recursive: true })
const deLamina = await laminas(pedidos.filter((c) => POSTERS[c].de.lamina).map((c) => POSTERS[c].de.lamina))
const io = new NodeIO()
for (const cual of pedidos) {
  const p = POSTERS[cual]
  const alto = p.ancho / p.prop
  const texAlto = p.prop >= 1 ? multiplo4(LARGO / p.prop) : LARGO
  const pw = p.prop >= 1 ? LARGO : multiplo4(LARGO * p.prop)
  const { px, ancho: texAncho } = textura(await papel(cual, pw, texAlto, deLamina), pw, texAlto, p.marco)
  const png = await sharp(px, { raw: { width: texAncho, height: texAlto, channels: 3 } }).png().toBuffer()
  writeFileSync(`${SALIDA}/poster-${cual}.png`, png)

  const { pos, uv, idx } = malla(p.ancho, alto, p.perfil, pw, texAncho, texAlto)
  const doc = new Document()
  const buf = doc.createBuffer()
  const tex = doc.createTexture(`poster_${cual}`).setImage(png).setMimeType('image/png')
  const mat = doc.createMaterial(`poster_${cual}`).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.6)
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normales(pos, idx)).setBuffer(buf))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf))
    .setMaterial(mat)
  const nodo = doc.createNode(`poster_${cual}`).setMesh(doc.createMesh(`poster_${cual}`).addPrimitive(prim))
  doc.createScene().addChild(nodo)
  const crudo = `${SALIDA}/poster-${cual}-crudo.glb`
  await io.write(crudo, doc)
  const final = `public/models/objetos/poster-${cual}.glb`
  console.log(execFileSync('node', ['scripts/propios/cafe/empacar-objeto.mjs', crudo, final]).toString().trim().split('\n').pop())

  const caja = [p.ancho + 2 * p.perfil, alto + 2 * p.perfil, FRENTE].map((v) => Math.round(v * 1e4) / 1e4)
  const datos = { id: `poster-${cual}`, caja, triangulos: idx.length / 3, textura: [texAncho, texAlto], ...enElEstudio(p, alto, p.perfil) }
  writeFileSync(`public/models/objetos/poster-${cual}.json`, JSON.stringify(datos, null, 1) + '\n')
}
