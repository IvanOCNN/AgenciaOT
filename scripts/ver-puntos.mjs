// node scripts/con-preview.mjs dist -- node scripts/ver-puntos.mjs <carpeta> [ancho alto]
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { medirHistorico } from './medir-muertos.mjs'

const [, , salida = 'blender/salida/puntos', ancho = '1600', alto = '900'] = process.argv
const viewport = { width: Number(ancho), height: Number(alto) }
const url = new URL(process.env.URL ?? 'http://localhost:4173/')
await mkdir(salida, { recursive: true })
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const p = await nav.newPage({ viewport })
  const errores = []
  p.on('pageerror', e => errores.push(e.message))
  p.on('console', m => { if (m.type() === 'error') errores.push(m.text()) })
  await p.goto(url.href, { waitUntil: 'domcontentloaded' })
  const menu = p.locator('nav[aria-label="Secciones"]')
  await menu.locator('[data-lugar="equipo"]').waitFor({ timeout: 60000 })
  const informe = []
  for (const lugar of ['inicio', 'servicios', 'equipo', 'gamer', 'pool', 'cocina']) {
    if (lugar !== 'inicio') await menu.locator('[data-lugar="' + lugar + '"]').click()
    await p.mouse.move(30, viewport.height - 30)
    await p.waitForFunction(id => window.__inspeccion?.enDestino(id), lugar)
    await p.waitForTimeout(lugar === 'inicio' ? 2500 : 900)
    for (let i = 0; i < 2; i++) {
      if (i) await p.waitForTimeout(650)
      const id = lugar + '-' + i
      const captura = await p.screenshot({ path: join(salida, id + '.png') })
      const { data, info } = await sharp(captura).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      const { width, height } = info
      const puntos = medirHistorico(data, width, height)
      informe.push([id, puntos.length])
    }
  }
  console.log(informe.map(([id, n]) => id + '=' + n).join(' '))
  if (errores.length) throw Error(errores.join('\n'))
} finally {
  await nav.close()
}
