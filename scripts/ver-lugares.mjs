/**
 * Una foto de cada vista, **con la escena de verdad**, apaisada y parada.
 *
 * `armar-cuarto.py` saca el mismo encuadre en Blender, y sirve para lo que
 * sirve: decir si la cámara quedó adentro de una pared o mirando el piso. Un
 * encuadre puede pasar ahí y en el navegador estar mirando la nuca de alguien.
 *
 * Esto abre el sitio compilado, hace clic en cada botón del menú de lugares,
 * espera a que la cámara llegue y saca la captura.
 *
 *   pnpm build && pnpm preview   (en otra terminal)
 *   node scripts/ver-lugares.mjs
 *
 * o, sin pisar `dist/` ni el puerto de nadie:
 *
 *   pnpm exec vite build --outDir blender/salida/x/dist
 *   node scripts/con-preview.mjs blender/salida/x/dist -- node scripts/ver-lugares.mjs
 *
 * Deja `lugar-<id>-<apaisado|parado>.png` en `SALIDA` (por omisión
 * `blender/salida/lugares`). `PANTALLAS=apaisado` saca sólo una; `QUERY=?muertos` se
 * suma a la dirección.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SALIDA = process.env.SALIDA ?? 'blender/salida/lugares'
const TODAS = { apaisado: { width: 1600, height: 900 }, parado: { width: 390, height: 844 } }
const PANTALLAS = (process.env.PANTALLAS ?? 'apaisado,parado').split(',').filter((n) => TODAS[n])

/** Lo que tarda la entrada completa: contorno 3,2 s + barrido, con margen. */
const CARGA = 14_000
/** Lo que tarda el viaje de la cámara entre dos lugares, con margen. */
const VIAJE = 3_500

mkdirSync(SALIDA, { recursive: true })
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })

for (const nombre of PANTALLAS) {
  const pantalla = TODAS[nombre]
  const ctx = await nav.newContext({ viewport: pantalla, reducedMotion: 'no-preference' })
  const p = await ctx.newPage()
  await p.goto(URL + (process.env.QUERY ?? ''), { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(CARGA)

  // El menú de lugares, el que mueve la cámara; las pestañas del contenido no.
  const menu = p.locator('nav[aria-label="Secciones"]')
  const botones = menu.locator('button[data-lugar]')
  const hayIds = (await botones.count()) > 0
  const lista = hayIds ? botones : menu.getByRole('button')
  const n = await lista.count()
  const ids = []
  for (let i = 0; i < n; i++) ids.push(hayIds ? await lista.nth(i).getAttribute('data-lugar') : (await lista.nth(i).innerText()).trim().toLowerCase())

  // Inicio primero, que es donde abre: así la primera foto no espera un viaje.
  for (let i = 0; i < n; i++) {
    if (i > 0 || ids[0] !== 'inicio') {
      await lista.nth(i).click()
      await p.waitForTimeout(VIAJE)
    }
    // El cursor lejos de todo: si queda encima de un mueble, el panel de destino se enciende.
    await p.mouse.move(30, pantalla.height - 30)
    await p.waitForTimeout(800)
    await p.screenshot({ path: `${SALIDA}/lugar-${ids[i]}-${nombre}.png` })
    console.log(`  lugar-${ids[i]}-${nombre}`)
  }
  await ctx.close()
}

await nav.close()
