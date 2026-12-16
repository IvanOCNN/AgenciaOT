/**
 * Una foto de cada vista, **con la escena de verdad**.
 *
 * `armar-cuarto.py` saca el mismo encuadre en Blender, y sirve para lo que
 * sirve: decir si la cámara quedó adentro de una pared o mirando el piso. Un
 * encuadre puede pasar ahí y en el navegador estar mirando la nuca de alguien.
 *
 * Esto abre el sitio compilado, hace clic en cada sección del menú, espera a
 * que la cámara llegue y saca la captura. Es el paso de después, no el de
 * antes: en Blender se descarta lo que está mal, acá se elige entre lo que
 * está bien.
 *
 *   pnpm build && pnpm preview   (en otra terminal)
 *   node scripts/ver-lugares.mjs
 *
 * Deja un PNG por vista en `blender/salida/lugar-<id>.png`.
 */
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const SALIDA = 'blender/salida'

/** Lo que tarda la entrada completa: contorno 3,2 s + barrido, con margen. */
const CARGA = 12_000
/** Lo que tarda el viaje de la cámara entre dos lugares. */
const VIAJE = 4_000

const nav = await chromium.launch({
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const ctx = await nav.newContext({
  viewport: { width: 1600, height: 900 },
  reducedMotion: 'no-preference',
})
const p = await ctx.newPage()

await p.goto(URL, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(CARGA)

// El cursor lejos de todo: si queda encima de un mueble, el panel de destino se
// enciende y tapa justo lo que se está mirando.
await p.mouse.move(30, 870)

await p.screenshot({ path: `${SALIDA}/lugar-inicio.png` })
console.log('  lugar-inicio')

// El nombre de la sección aparece dos veces: en el menú de arriba, que mueve la
// cámara, y en las pestañas del contenido de abajo, que no. Es el de arriba.
const menu = p.locator('header nav')

for (const nombre of ['Servicios', 'Equipo']) {
  await menu.getByRole('button', { name: nombre, exact: true }).click()
  await p.mouse.move(30, 870)
  await p.waitForTimeout(VIAJE)
  const id = nombre.toLowerCase()
  await p.screenshot({ path: `${SALIDA}/lugar-${id}.png` })
  console.log(`  lugar-${id}`)
}

await ctx.close()
await nav.close()
