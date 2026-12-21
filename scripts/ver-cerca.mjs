/**
 * Cada sector del estudio de cerca, con la escena de verdad: para juzgar
 * texturas y retoques donde `ver-lugares.mjs` no llega.
 *
 *   node scripts/con-preview.mjs dist -- node scripts/ver-cerca.mjs [--salida blender/salida/cerca] [--solo gamer,espresso] [--extra muertos] [--semilla 1]
 *                                                                   [--reparto sillon:fabricio,gamer:nilo]
 *                                                                   [--toma nombre=x,y,z:x,y,z] (una toma suelta, desde:hacia; se repite)
 *
 * Usa `?ajustar&desde=…&hacia=…` (ver `AjustarCamara.tsx`): las tomas van en
 * metros de Blender, las mismas coordenadas de `armar-cuarto.py`. Deja un PNG
 * por toma en la carpeta de salida.
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const URL = process.env.URL ?? 'http://localhost:4173/'
const arg = (clave, omision) => {
  const i = process.argv.indexOf(clave)
  return i > 0 ? process.argv[i + 1] : omision
}
const SALIDA = arg('--salida', 'blender/salida/cerca')
const SOLO = arg('--solo', '')?.split(',').filter(Boolean)
/** Parámetros de más para la URL, como `bandas=0`: para comparar una toma con y sin algo. */
const EXTRA = arg('--extra', '')
/** Quién va en qué puesto (`?reparto=`, en `reparto.ts`); el resto se sortea. */
const REPARTO = arg('--reparto', '')

/** Lo que tarda la entrada completa, con margen. */
const CARGA = 12_000

/** nombre: [desde, hacia], en metros de Blender. */
const TOMAS = {
  // Primeros planos en reposo relativo, con --extra clip=2.5.
  'cara-ivan': [[-1.03, 0.64, 1.26], [-1.19, 1.20, 1.18]],
  'cara-fabricio': [[-5.30, 4.48, 1.70], [-5.62, 4.05, 1.59]],
  'cara-joaquin': [[6.52, 2.22, 1.26], [7.11, 2.30, 1.15]],
  'cara-nilo': [[-0.33, -4.78, 1.27], [-0.01, -4.32, 1.18]],
  'mano-ivan': [[-1.04, 0.75, 1.025], [-1.20, 1.03, 0.75]],
  'mano-nilo': [[-0.54, -4.74, 1.07], [-0.35, -4.51, 0.82]],
  'pies-joaquin': [[6.10, 2.30, 0.49], [6.69, 2.30, 0.09]],
  'pies-ivan': [[-1.14, 0.31, 0.29], [-1.17, 0.87, 0.10]],
  'pies-nilo': [[-0.74, -4.79, 0.38], [0, -4.69, 0.19]],
  'pies-fabricio': [[-4.97, 3.57, 0.34], [-5.62, 4.0, 0.10]],
  gamer: [[-1.6, -3.3, 1.6], [-0.2, -4.75, 1.0]],
  'gamer-lejos': [[-3.2, -4.3, 2.0], [0.0, -4.7, 1.0]],
  silla: [[-1.3, -2.7, 1.25], [0.0, -3.8, 0.7]],
  'silla-cerca': [[-0.75, -3.05, 1.35], [0.0, -3.75, 0.8]],
  espresso: [[-5.6, 3.25, 1.55], [-5.6, 4.7, 1.1]],
  'espresso-arriba': [[-5.35, 3.75, 1.95], [-5.6, 4.65, 1.38]],
  isla: [[-3.4, 1.0, 1.8], [-5.4, 2.7, 1.1]],
  cocina: [[-4.0, 3.4, 1.7], [-7.5, 3.6, 1.1]],
  living: [[4.0, 0.0, 1.6], [6.3, 2.4, 0.4]],
  puff: [[3.5, 2.0, 1.2], [4.5, 3.6, 0.3]],
  // Quien está en el sillón, de frente y de costado: con `--reparto sillon:<quien>`.
  sillon: [[5.1, 1.5, 1.2], [6.8, 2.3, 0.75]],
  'sillon-costado': [[6.3, 0.6, 1.15], [6.75, 2.3, 0.75]],
  tele: [[6.0, 0.6, 1.3], [4.5, 2.4, 1.0]],
  pool: [[3.0, -1.3, 1.8], [5.4, -2.9, 0.8]],
  oficina: [[1.4, -1.2, 1.5], [-0.6, 0.4, 0.8]],
  biblioteca: [[-5.6, -2.2, 1.6], [-7.8, -2.2, 1.5]],
  escritorio: [[0.05, 2.05, 1.4], [0.05, 0.9, 0.88]],
  'escritorio-teclado': [[0.3, 1.75, 1.25], [-0.05, 1.05, 0.75]],
  macbook: [[-2.25, -1.25, 1.3], [-1.6, 0.0, 0.85]],
  'mate-mesa': [[-0.05, -0.8, 1.2], [-0.45, -0.1, 0.82]],
  'mate-living': [[5.25, 1.3, 1.0], [5.89, 1.95, 0.45]],
  termo: [[0.95, 1.5, 1.05], [0.55, 0.95, 0.85]],
  'mesa-lejos': [[3.2, -1.4, 1.5], [-0.6, 0.5, 0.8]],
  hornalla: [[-5.2, 1.2, 2.3], [-6.4, 2.6, 0.9]],
  anafe: [[-6.9, 3.1, 1.6], [-7.69, 3.4, 0.92]],
  // Lo que cuelga: los pósters, pared por pared, y el neón sobre la heladera.
  'frente-izq': [[-5.2, -0.6, 1.7], [-5.6, -5, 1.9]],
  galeria: [[-3.2, -1.7, 1.7], [-3.2, -5, 1.85]],
  'frente-centro': [[-0.8, 0.2, 1.7], [-0.8, -5, 1.9]],
  'frente-der': [[5.9, -2.2, 1.7], [6.35, -5, 1.9]],
  nirvana: [[-1.1, 2.7, 1.7], [-1.6, 5, 1.95]],
  beatles: [[1.1, 2.7, 1.7], [1.6, 5, 1.95]],
  binario: [[-4.3, 2.9, 1.7], [-4.825, 5, 2.0]],
  bieber: [[5.7, 1.2, 1.7], [8, 1.65, 1.95]],
  neon: [[-3.6, 1.2, 1.7], [-8, 1.9, 2.7]],
  'neon-cerca': [[-5.7, 1.4, 2.5], [-8, 1.78, 3.0]],
  // La gente de cerca, como en las capturas de Fabri del 2026-12-18.
  'sillon-gente': [[5.3, 1.7, 1.2], [6.8, 2.3, 0.55]],
  'gamer-gente': [[-1.3, -3.6, 1.25], [0.2, -4.1, 0.9]],
  'isla-gente': [[-0.35, 0.75, 1.4], [-1.25, 1.44, 1.05]],
  'cafe-gente': [[-4.55, 4.25, 1.7], [-5.62, 3.63, 1.45]],
  // El café de Fabricio, con `--extra clip=<segundos>`: en la máquina, las manos, la vuelta y la banqueta.
  'cafe-maquina': [[-4.35, 3.75, 1.65], [-5.55, 4.45, 1.15]],
  'cafe-manos': [[-6.45, 3.95, 1.5], [-5.68, 4.3, 1.13]],
  'cafe-vuelta': [[-2.2, 0.6, 1.9], [-4.6, 2.6, 0.9]],
  'cafe-banqueta': [[-4.4, 0.7, 1.3], [-5.45, 1.55, 1.0]],
  'cafe-sorbo': [[-6.4, 0.6, 1.3], [-5.45, 1.55, 1.05]],
}

/**
 * Con `--semilla n`, `Math.random` sale de esa semilla: el reparto de la gente
 * en los puestos es el mismo en cada carga, y dos tomas se comparan cara a cara.
 */
const SEMILLA = arg('--semilla', '')

// Las tomas sueltas de `--toma`: para mirar algo una vez sin sumarlo a la lista.
process.argv.forEach((a, i) => {
  if (a !== '--toma') return
  const [nombre, camara] = process.argv[i + 1].split('=')
  TOMAS[nombre] = camara.split(':').map((p) => p.split(',').map(Number))
  SOLO.push(nombre)
})

mkdirSync(SALIDA, { recursive: true })
const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })).newPage()
if (SEMILLA)
  await p.addInitScript((n) => {
    let a = n >>> 0
    // mulberry32
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }, Number(SEMILLA))

for (const [nombre, [desde, hacia]] of Object.entries(TOMAS)) {
  if (SOLO.length && !SOLO.includes(nombre)) continue
  await p.goto(`${URL}?ajustar&desde=${desde.join(',')}&hacia=${hacia.join(',')}${EXTRA ? `&${EXTRA}` : ''}${REPARTO ? `&reparto=${REPARTO}` : ''}`, { waitUntil: 'domcontentloaded' })
  // El sitio abre en la portada: el estudio está abajo.
  await p.waitForSelector('#estudio')
  await p.evaluate(() => document.getElementById('estudio')?.scrollIntoView())
  await p.waitForTimeout(CARGA)
  // El cartel con los números de `?ajustar` tapa un rincón de la toma.
  await p.addStyleTag({ content: 'pre.fixed{display:none!important}' })
  await p.mouse.move(30, 870)
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}`)
}
await nav.close()
