/**
 * Graba lo que se mueve solo: un video de una vista, recortado, y la tele de
 * cerca. Para mirar la vida del estudio con y sin `?vida=no`.
 *
 *   pnpm build && pnpm preview --port 4183   (en otra terminal)
 *   URL=http://localhost:4183/ node scripts/ver-vida.mjs [opciones]
 *
 *   --salida blender/salida/vida     dónde deja los videos
 *   --nombre despues                 el nombre de esta tanda
 *   --consulta vida=no               lo que va después del ?
 *   --vista servicios                inicio, servicios o equipo
 *   --segundos 12                    cuánto graba, ya quieta la vista
 *   --recorte x,y,ancho,alto         qué parte del cuadro de 1600 × 900 (se repite)
 *   --tele                           la tele de cerca: pide `pnpm run dev`,
 *                                    porque lee el lienzo de las pantallas
 *
 * Usa ffmpeg para cortar y recortar. Ver `specs/vida.md`.
 */
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:4183/'
const args = process.argv.slice(2)
const valor = (nombre, porOmision) => {
  const i = args.indexOf(nombre)
  return i < 0 ? porOmision : args[i + 1]
}
const todos = (nombre) => args.flatMap((a, i) => (a === nombre ? [args[i + 1]] : []))

const SALIDA = valor('--salida', 'blender/salida/vida')
const NOMBRE = valor('--nombre', 'vida')
const CONSULTA = valor('--consulta', '')
const VISTA = valor('--vista', 'servicios')
const SEGUNDOS = Number(valor('--segundos', 12))
const RECORTES = todos('--recorte').map((r) => r.split(',').map(Number))
/** Lo que tarda la entrada completa, con margen, y el viaje de la cámara. */
const CARGA = 12_000
const VIAJE = 6_000

mkdirSync(SALIDA, { recursive: true })
const crudo = join(SALIDA, `crudo-${NOMBRE}`)
rmSync(crudo, { recursive: true, force: true })

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })

if (args.includes('--tele')) {
  // La tele sola: el azulejo 7 del lienzo de las pantallas, cuadro a cuadro.
  const p = await nav.newPage({ viewport: { width: 1600, height: 900 } })
  await p.goto(`${URL}?${CONSULTA}`, { waitUntil: 'domcontentloaded' })
  // Sólo existe en desarrollo: contra el preview no aparece nunca.
  await p.waitForFunction(() => '__pantallas' in window, null, { timeout: 30_000 }).catch(() => {
    throw new Error('no hay __pantallas: --tele va contra pnpm run dev, no contra el preview')
  })
  mkdirSync(crudo, { recursive: true })
  const cuadros = Math.round(SEGUNDOS * 12)
  const inicio = Date.now()
  for (let k = 0; k < cuadros; k++) {
    const png = await p.evaluate(() => {
      const lienzo = window.__pantallas
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 160
      // El azulejo 7 está en la fila de arriba del lienzo, a la derecha. Mide
      // 256 × 128 y la tele va dibujada achatada: acá se estira de vuelta.
      c.getContext('2d').drawImage(lienzo, 768, 0, 256, 128, 0, 0, 256, 160)
      return c.toDataURL('image/png').split(',')[1]
    })
    writeFileSync(join(crudo, `${String(k).padStart(4, '0')}.png`), Buffer.from(png, 'base64'))
    await p.waitForTimeout(Math.max(0, inicio + ((k + 1) * 1000) / 12 - Date.now()))
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', join(crudo, '%04d.png'), '-vf', 'scale=768:480:flags=neighbor', '-pix_fmt', 'yuv420p', join(SALIDA, `tele-${NOMBRE}.mp4`)])
  console.log(`  tele-${NOMBRE}.mp4`)
} else {
  const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: crudo, size: { width: 1600, height: 900 } } })
  const p = await ctx.newPage()
  const nacio = Date.now()
  await p.goto(`${URL}?${CONSULTA}`, { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(CARGA)
  await p.mouse.move(30, 870)
  if (VISTA !== 'inicio') {
    await p.locator('header nav').getByRole('button', { name: VISTA[0].toUpperCase() + VISTA.slice(1), exact: true }).click()
    await p.mouse.move(30, 870)
  }
  await p.waitForTimeout(VIAJE)
  const desde = (Date.now() - nacio) / 1000
  await p.waitForTimeout(SEGUNDOS * 1000)
  await ctx.close()
  const webm = readdirSync(crudo).find((a) => a.endsWith('.webm'))
  if (!webm) throw new Error(`Playwright no dejó el video en ${crudo}`)
  const video = join(crudo, webm)
  const cortes = RECORTES.length ? RECORTES : [[0, 0, 1600, 900]]
  // libx264 en yuv420p pide lados pares.
  cortes.forEach(([x, y, ancho, alto], k) => {
    const [w, h] = [ancho - (ancho % 2), alto - (alto % 2)]
    const destino = join(SALIDA, `${VISTA}-${NOMBRE}${cortes.length > 1 ? `-${k + 1}` : ''}.mp4`)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(desde), '-t', String(SEGUNDOS), '-i', video, '-vf', `crop=${w}:${h}:${x}:${y}`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20', destino])
    console.log(`  ${destino}`)
  })
}
await nav.close()
