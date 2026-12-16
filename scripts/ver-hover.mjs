/**
 * Los paneles de destino, encendidos con el cursor.
 *
 * Los tres van sobre paredes, no sobre muebles. Dos caen en la vista de inicio y
 * en puntos que se pueden calcular: el del altillo en (868, 134) y el del fondo
 * en (1098, 434). Si se mueve un panel, estos números se recalculan proyectando
 * su centro con la cámara de `inicio`.
 *
 * **El tercero no se ve desde inicio y por eso va aparte.** El de "[Ir a
 * Inicio]" está en el hueco de la puerta de entrada, o sea **detrás** de esa
 * cámara: para fotografiarlo hay que viajar primero a Servicios, que mira hacia
 * la puerta. Desde ahí cae en (400, 280).
 *
 *   pnpm build && pnpm preview   (en otra terminal)
 *   node scripts/ver-hover.mjs
 */
import { chromium } from 'playwright'

const nav = await chromium.launch({
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const ctx = await nav.newContext({
  viewport: { width: 1600, height: 900 },
  reducedMotion: 'no-preference',
})
const p = await ctx.newPage()
await p.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(12000)

for (const [nombre, x, y] of [
  ['altillo', 868, 134],
  ['fondo', 1098, 434],
  // Sin panel: la estufa no lleva a ninguna parte y no tiene que encenderse.
  ['estufa', 700, 520],
]) {
  // Un solo movimiento, sin `steps`. Con los pasos intermedios el hover no
  // llega a registrarse: se midió, y de veinte lecturas seguidas ninguna
  // encontró el cartel, mientras que con el movimiento simple aparece en las
  // veinte.
  await p.mouse.move(x, y)
  await p.waitForTimeout(900)
  await p.screenshot({ path: `blender/salida/hover-${nombre}.png` })
  // Qué panel se encendió, además de la foto: una captura donde no pasa nada
  // se ve igual que una donde el cursor erró por diez píxeles.
  const cartel = await p.evaluate(
    () =>
      [...document.querySelectorAll('span')]
        .map((s) => s.textContent ?? '')
        .find((s) => s.startsWith('[Ir a')) ?? 'nada',
  )
  console.log(`  hover ${nombre} en ${x},${y} -> ${cartel}`)
}

/*
 * **El panel de la puerta, desde Servicios.**
 *
 * Se viaja con el menú de arriba y se espera el viaje entero de la cámara: con
 * menos, el cursor cae sobre la escena vieja y no enciende nada.
 */
await p.locator('header nav').getByRole('button', { name: 'Servicios', exact: true }).click()
await p.waitForTimeout(6000)

const leerCartel = () =>
  p.evaluate(
    () =>
      [...document.querySelectorAll('span')]
        .map((s) => s.textContent ?? '')
        .find((s) => s.startsWith('[Ir a')) ?? 'nada',
  )

/*
 * **Se insiste hasta que el panel prenda, y hace falta.** Después del viaje de
 * la cámara el primer movimiento del cursor a veces no enciende nada: llega con
 * el encuadre todavía moviéndose y el rayo da contra otra cosa. Se entra dos
 * veces —un punto al lado y después el bueno, que es lo que dispara el
 * `pointerover`— y se reintenta hasta tres veces.
 */
let cartelPuerta = 'nada'
for (let intento = 0; intento < 3 && cartelPuerta === 'nada'; intento++) {
  await p.mouse.move(467, 312)
  await p.waitForTimeout(150)
  await p.mouse.move(487, 332)
  await p.waitForTimeout(700)
  cartelPuerta = await leerCartel()
}
await p.screenshot({ path: 'blender/salida/hover-puerta.png' })
console.log(`  hover puerta en 487,332 -> ${cartelPuerta}`)

await ctx.close()
await nav.close()
