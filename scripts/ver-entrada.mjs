/**
 * Graba la entrada de la portada y saca capturas a tiempos exactos.
 *
 * **Existe porque un agente no puede ver la escena**, y hasta ahora cada ajuste
 * visual era una ida y vuelta: cambiar un número, pedirle a alguien que mire, y
 * enterarse por escrito de si mejoró. Para un efecto que dura cinco segundos y
 * se juzga contra una captura de referencia, eso no alcanza.
 *
 * Levanta un Chromium de verdad —con la placa de video, no por software— abre la
 * portada y deja un video y una tira de capturas del arranque.
 *
 *   node scripts/ver-entrada.mjs [url] [segundos]
 *
 * Las capturas salen en `blender/salida/entrada-NNNNms.png`, que ya está fuera
 * de git. El video, en `blender/salida/video/`.
 *
 * **Ojo con lo que este script NO prueba.** Corre en una ventana headless: los
 * tiempos son fieles, pero si algo depende de que la pestaña tenga foco —los
 * FPS, sin ir más lejos— acá no se mide. Para eso está `Diagnostico.tsx`.
 */
import { chromium } from 'playwright'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const URL = process.argv[2] ?? 'http://localhost:4173/'
const SEGUNDOS = Number(process.argv[3] ?? 9)
const SALIDA = 'blender/salida'
const VIDEO = join(SALIDA, 'video')

/** A qué milisegundos del arranque se saca cada captura. */
const MOMENTOS = (process.env.MOMENTOS ?? '200,700,1200,1700,2300,3000,3800,4600,5600,7000').split(',').map(Number)

rmSync(VIDEO, { recursive: true, force: true })
mkdirSync(VIDEO, { recursive: true })

const navegador = await chromium.launch({
  // **Con placa de video, y hace falta decirlo.** El headless de Chromium cae en
  // renderizado por software si no se lo fuerza, y una escena de interior a
  // media resolución tarda segundos por cuadro: los tiempos de la entrada
  // saldrían todos mal.
  args: [
    '--use-angle=default',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
  ],
})

const contexto = await navegador.newContext({
  viewport: { width: 1600, height: 900 },
  recordVideo: { dir: VIDEO, size: { width: 1600, height: 900 } },
  // Que no herede la preferencia del sistema: con movimiento reducido la
  // entrada se saltea entera y no habría nada que grabar.
  reducedMotion: 'no-preference',
})

const pagina = await contexto.newPage()

const consola = []
pagina.on('console', (m) => consola.push(`[${m.type()}] ${m.text()}`))
pagina.on('pageerror', (e) => consola.push(`[error] ${e.message}`))

const t0 = Date.now()
await pagina.goto(URL, { waitUntil: 'domcontentloaded' })

for (const ms of MOMENTOS) {
  const espera = ms - (Date.now() - t0)
  if (espera > 0) await pagina.waitForTimeout(espera)
  const nombre = join(SALIDA, `entrada-${String(ms).padStart(5, '0')}ms.png`)
  await pagina.screenshot({ path: nombre })

  // Y lo que la entrada dice de sí misma en ese mismo instante. Es lo que
  // convierte "no se ve el wireframe" en un dato: si el progreso ya está en 1
  // el barrido terminó antes de tiempo; si los materiales tratados son 0, el
  // shader no se inyectó en ninguno y el efecto no existe.
  const e = await pagina.evaluate(() => {
    const w = window.__entrada
    if (!w) return null
    return {
      progreso: +w.estado.progreso.value.toFixed(3),
      contorno: +w.estado.contorno.value.toFixed(3),
      terminado: w.estado.terminado,
      tratados: w.tratados,
    }
  })

  const det = e
    ? `progreso ${String(e.progreso).padEnd(6)} contorno ${String(e.contorno).padEnd(6)} materiales ${String(e.tratados).padEnd(4)} terminado ${e.terminado}`
    : '(sin __entrada)'
  console.log(`  ${String(ms).padStart(5)} ms   ${det}`)
}

const resto = SEGUNDOS * 1000 - (Date.now() - t0)
if (resto > 0) await pagina.waitForTimeout(resto)

// Lo que la escena sabe de sí misma, leído del DOM y del renderizador.
const estado = await pagina.evaluate(() => {
  const canvas = document.querySelector('canvas')
  return {
    canvas: canvas ? `${canvas.width}x${canvas.height}` : '(no hay canvas)',
    menu: [...document.querySelectorAll('nav button')].map((b) => b.textContent?.trim()),
    movimientoReducido: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
})

await contexto.close()
await navegador.close()

console.log('')
console.log('canvas             ', estado.canvas)
console.log('movimiento reducido', estado.movimientoReducido)
console.log('menú               ', estado.menu.join(' · ') || '(vacío)')
if (consola.length) {
  console.log('')
  console.log('consola del navegador:')
  for (const l of consola.slice(0, 25)) console.log('  ' + l)
}
console.log('')
console.log('video en           ', VIDEO)
