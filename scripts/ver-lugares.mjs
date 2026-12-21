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
  const movil = pantalla.width < 900
  const dialogo = p.locator('dialog#menu-movil[open]')
  const abrir = async () => {
    if (movil && !await dialogo.isVisible()) {
      await p.locator('button[aria-label="Abrir menú"]').click()
      await dialogo.waitFor({ state: 'visible' })
    }
  }
  const cerrar = async () => {
    if (movil && await dialogo.isVisible()) {
      await p.keyboard.press('Escape')
      await dialogo.waitFor({ state: 'hidden' })
    }
  }
  const menu = movil ? dialogo : p.locator('nav[aria-label="Secciones"]:visible')
  const botones = menu.locator('button[data-lugar]')
  await abrir()
  await botones.first().waitFor({ state: 'visible' })
  const ids = await botones.evaluateAll(bs => bs.map(b => b.dataset.lugar))
  await cerrar()

  // Inicio primero, que es donde abre: así la primera foto no espera un viaje.
  for (let i = 0; i < ids.length; i++) {
    if (i > 0 || ids[0] !== 'inicio') {
      await abrir()
      await menu.locator(`button[data-lugar="${ids[i]}"]`).click()
      if (movil) await dialogo.waitFor({ state: 'hidden' })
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
