// Una misma pestaña cambia de tamaño sin recargar. Medimos lo que recibió
// la GPU, no la cuenta que hizo React antes de que se redimensionara el canvas.
// node scripts/con-preview.mjs dist -- node scripts/ver-grilla.mjs
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const salida = process.argv[2] ?? 'blender/salida/grilla'
mkdirSync(salida, { recursive: true })
const navegador = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await navegador.newPage({ viewport: { width: 1600, height: 900 } })
  const errores = []
  p.on('pageerror', (e) => errores.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()) })
  await p.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const ubicaciones = new WeakSet()
    const buscar = gl.getUniformLocation
    gl.getUniformLocation = function (programa, nombre) {
      const u = buscar.call(this, programa, nombre)
      if (u && nombre === 'uGrillaPs1') ubicaciones.add(u)
      return u
    }
    const enviar = gl.uniform2f
    gl.uniform2f = function (u, x, y) {
      if (ubicaciones.has(u)) window.__grillaMedida = [x, y]
      enviar.call(this, u, x, y)
    }
  })
  await p.goto(process.env.URL ?? 'http://localhost:4173/', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => window.__inspeccion, null, { timeout: 45000 })
  await p.locator('button[data-lugar="equipo"]').click()
  await p.waitForTimeout(4000)
  for (const [width, height, x, y] of [
    [1600, 900, 1365, 768], [1366, 768, 1366, 768], [1920, 1080, 1365, 768],
    [390, 844, 390, 219], [1600, 900, 1365, 768],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(([x, y]) => {
      const [a, b] = window.__grillaMedida ?? []
      return a === x && b === y
    }, [x, y], { timeout: 10000 })
    await p.waitForTimeout(500)
    await p.screenshot({ path: `${salida}/equipo-${width}.png` })
    console.log(`${width} × ${height} → ${x} × ${y}`)
  }
  if (errores.length) throw new Error(errores.join('\n'))
} finally {
  await navegador.close()
}
