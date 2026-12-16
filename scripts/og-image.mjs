/**
 * Las imágenes de marca que el sitio no dibuja pero sí publica.
 *
 *   node scripts/og-image.mjs
 *
 * Deja en `public/`:
 *
 *   og-image.jpg          la tarjeta que se ve al compartir el link, 1200×630
 *   logo.png              el del JSON-LD: tinta oscura sobre transparente, que
 *                         es como lo muestra Google, sobre blanco
 *   apple-touch-icon.png  el ícono de iOS, que no acepta WebP: 180×180
 *
 * **El logo sale de `src/sitio/Marca.tsx`**, el mismo trazado que usa el sitio.
 * La versión anterior leía `public/ot-logo-reverse.svg`, que se borró, y dejó de
 * andar sin que nadie se enterara: el sitio siguió pidiendo una tarjeta que ya
 * no existía.
 *
 * La tarjeta **no nombra un dominio** mientras no esté confirmado cuál es el
 * nuestro: ver `specs/pendientes.md`.
 */
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const W = 1200, H = 630
const CREMA = '#f2f2f0'
const FONDO = '#000000'
const TINTA = '#070d16'
const VERDE = '#00e5a0'
const HAIR = 'rgba(242,242,240,0.14)'

const marca = readFileSync('src/sitio/Marca.tsx', 'utf8')
const d = marca.match(/<path d="([^"]+)"/)?.[1]
const [, , LW, LH] = (marca.match(/viewBox="([^"]+)"/)?.[1] ?? '').split(/\s+/).map(Number)
if (!d || !LW || !LH) throw new Error('No encontré el trazado ni el viewBox en Marca.tsx')

/** El logo a un ancho dado, en `color`, con la esquina de arriba a la izquierda en (x, y). */
const logo = (x, y, ancho, color) =>
  `<g transform="translate(${x}, ${y}) scale(${ancho / LW})"><path d="${d}" fill="${color}"/></g>`

const tarjeta = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${FONDO}"/>
  <rect x="48" y="48" width="${W - 96}" height="${H - 96}" fill="none" stroke="${HAIR}" stroke-width="1"/>
  <line x1="48" y1="500" x2="${W - 48}" y2="500" stroke="${HAIR}" stroke-width="1"/>
  ${logo(96, 96, 130, CREMA)}
  <text x="96" y="330" font-family="Arial, Helvetica, sans-serif" font-size="86" font-weight="700" fill="${CREMA}" letter-spacing="1">OT Web</text>
  <text x="96" y="392" font-family="Arial, Helvetica, sans-serif" font-size="27" fill="${CREMA}" opacity="0.62">Software a medida, e-commerce y herramientas operativas.</text>
  <text x="96" y="432" font-family="Arial, Helvetica, sans-serif" font-size="27" fill="${CREMA}" opacity="0.62">Productos vivos, con usuarios reales.</text>
  <text x="96" y="556" font-family="Arial, Helvetica, sans-serif" font-size="21" font-weight="700" fill="${VERDE}" letter-spacing="3">ESTUDIO DE DESARROLLO</text>
  <text x="${W - 96}" y="556" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="21" fill="${CREMA}" opacity="0.45" letter-spacing="2">CHACO Y CORRIENTES, AR</text>
</svg>`

const LOGO = 512
const logoPng = `<svg xmlns="http://www.w3.org/2000/svg" width="${LOGO}" height="${Math.round((LOGO * LH) / LW)}">
  ${logo(0, 0, LOGO, TINTA)}
</svg>`

const ICONO = 180
const icono = `<svg xmlns="http://www.w3.org/2000/svg" width="${ICONO}" height="${ICONO}">
  <rect width="${ICONO}" height="${ICONO}" fill="${FONDO}"/>
  ${logo(30, 30 + (120 - (120 * LH) / LW) / 2, 120, CREMA)}
</svg>`

const salidas = [
  ['public/og-image.jpg', sharp(Buffer.from(tarjeta)).jpeg({ quality: 88, mozjpeg: true })],
  ['public/logo.png', sharp(Buffer.from(logoPng)).png({ compressionLevel: 9 })],
  ['public/apple-touch-icon.png', sharp(Buffer.from(icono)).png({ compressionLevel: 9 })],
]
for (const [ruta, imagen] of salidas) {
  await imagen.toFile(ruta)
  const m = await sharp(ruta).metadata()
  console.log('generado:', ruta, `${m.width}x${m.height}`, m.format)
}
