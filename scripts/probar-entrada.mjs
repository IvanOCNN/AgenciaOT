/**
 * Regresión del barrido. El color espera al equipo y, a mitad del frente,
 * la ciudad y la gente ya se ven juntas. Ejecutar sobre el build:
 *   node scripts/con-preview.mjs dist -- node scripts/probar-entrada.mjs
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import sharp from 'sharp'

const url = process.env.URL ?? 'http://localhost:4173/'
const navegador = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const errores = []

// En la zona cercana del piso una celda gris llena cubre varios píxeles.
// Dos muestras de la espera distinguen la ola de los puntos chicos o fijos.
async function cuadradosDelPiso(pagina) {
  const captura = await pagina.locator('.escena-pixelada canvas').screenshot()
  const { data, info: { width, height } } = await sharp(captura).greyscale().raw().toBuffer({ resolveWithObject: true })
  const posiciones = new Set()
  for (let y = Math.ceil(height * 0.66); y < height - 2; y += 3) {
    for (let x = 10; x < width * 0.8; x += 3) {
      const i = y * width + x
      if (data[i] < 48 || data[i] > 140) continue
      if ([-width, width, -4, -2, 2, 4].every(d => Math.abs(data[i + d] - data[i]) < 10)) posiciones.add(i)
    }
  }
  return posiciones
}

// ?mascara pinta los vidrios rojos y los cuerpos azules. La captura también
// conserva las aristas blancas donde el plano todavía tapa el estudio.
async function contar(pagina) {
  const captura = await pagina.locator('.escena-pixelada canvas').screenshot()
  const pixeles = await sharp(captura).removeAlpha().raw().toBuffer()
  let lineas = 0, gente = 0, ciudad = 0
  for (let i = 0; i < pixeles.length; i += 3) {
    const r = pixeles[i], g = pixeles[i + 1], b = pixeles[i + 2]
    if (r > 180 && g > 180 && b > 180) lineas++
    if (r > 180 && g < 30 && b < 30) ciudad++
    if (b > 180 && g < 30 && r < 30) gente++
  }
  return { lineas, gente, ciudad }
}

try {
  const pagina = await navegador.newPage({ viewport: { width: 1440, height: 901 }, reducedMotion: 'no-preference' })
  pagina.on('pageerror', (e) => errores.push(e.message))
  pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })

  // Demorar una textura más que los nueve segundos que antes liberaban el barrido.
  const permiso = Promise.withResolvers()
  const pedido = pagina.waitForRequest(/ivan-textura\.ktx2/)
  await pagina.route(/ivan-textura\.ktx2/, async (ruta) => {
    await permiso.promise
    await ruta.continue()
  })
  await pagina.goto(url + '?mascara&entrada=0.5', { waitUntil: 'domcontentloaded' })
  await pedido
  await pagina.waitForTimeout(8100)
  const antes = await cuadradosDelPiso(pagina)
  await pagina.waitForTimeout(1400)
  const despues = await cuadradosDelPiso(pagina)
  const cambios = [...antes].filter(i => !despues.has(i)).length + [...despues].filter(i => !antes.has(i)).length
  console.log('Muestras de cuadrados del piso', antes.size, despues.size, 'cambios', cambios)
  assert.ok(cambios > 30, 'Faltan cuadrados grandes en movimiento sobre el piso')
  const espera = await contar(pagina)
  console.log('Durante la espera', espera)
  assert.ok(espera.lineas > 1000 && espera.gente === 0 && espera.ciudad === 0)

  const respuesta = pagina.waitForResponse(/ivan-textura\.ktx2/)
  permiso.resolve()
  await respuesta
  const limite = Date.now() + 15_000
  let mitad
  do {
    await pagina.waitForTimeout(200)
    mitad = await contar(pagina)
  } while (mitad.ciudad === 0 && Date.now() < limite)
  console.log('A mitad del barrido', mitad)
  assert.ok(mitad.lineas > 100 && mitad.gente > 100 && mitad.ciudad > 1000)

  // Al cerrar, ni el contorno ni las ondas pueden volver a tapar el estudio.
  await pagina.emulateMedia({ reducedMotion: 'reduce' })
  await pagina.setViewportSize({ width: 390, height: 844 })
  await pagina.goto(url + '?mascara&gato=no', { waitUntil: 'domcontentloaded' })
  await pagina.waitForFunction(() => document.querySelector('nav[aria-label="Secciones"]')?.closest('[inert]') === null)
  await pagina.waitForTimeout(600)
  const final = await contar(pagina)
  console.log('En móvil con movimiento reducido', final)
  assert.ok(final.lineas === 0 && final.ciudad > 100 && final.gente > 100)
  assert.deepEqual(errores, [])
} finally {
  await navegador.close()
}
