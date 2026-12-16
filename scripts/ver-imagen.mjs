/**
 * Las capturas para decidir la pasada final mirando: cada vista con cada
 * variante, la tira de movimiento, la máscara de vidrio y las láminas.
 *
 *   pnpm build && pnpm preview --port 4181   (en otra terminal)
 *   URL=http://localhost:4181/ node scripts/ver-imagen.mjs [opciones]
 *
 *   --salida blender/salida/imagen   dónde deja todo
 *   --variantes antes,media          cuáles; `nombre:consulta` agrega una suelta
 *                                    y `--variantes ""`, ninguna
 *   --tira 10                        capturas seguidas por vista, todas en tira/
 *   --mascara                        mascara-<vista>.png, con ?mascara
 *   --entrada                        el plano de la carga, con ?entrada=0 y 0.5:
 *                                    tiene que medir igual en todas las variantes
 *   --laminas                        arma las láminas con lo ya capturado
 *   --medir                          medidas.txt y medidas.json de lo capturado
 *                                    (con cualquiera de las dos, no captura)
 *
 * Qué mide cada cosa y con qué se compara: `specs/imagen.md`.
 */
import { chromium } from 'playwright'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const URL = process.env.URL ?? 'http://localhost:4173/'

/**
 * Las variantes de la pasada final, con la consulta que las prende. La omisión
 * es sin trama y con tono `media` desde el 2026-12-12; `antes` es lo que había.
 */
const VARIANTES = {
  antes: 'trama=1&tono=no',
  'sin-trama': 'trama=0&tono=no',
  suave: 'trama=0&tono=suave',
  media: 'trama=0&tono=media',
  fuerte: 'trama=0&tono=fuerte',
  omision: '',
}

const ROTULOS = {
  antes: 'ANTES  ?trama=1&tono=no',
  'sin-trama': 'SIN TRAMA  ?tono=no',
  suave: 'SIN TRAMA + TONO SUAVE  ?tono=suave',
  media: 'SIN TRAMA + TONO MEDIA  (la omisión)',
  fuerte: 'SIN TRAMA + TONO FUERTE  ?tono=fuerte',
  omision: 'SIN PERILLAS',
}

const VISTAS = ['inicio', 'servicios', 'equipo']

/**
 * Qué se amplía de cada vista, en píxeles de la captura de 1600 × 900. Si se
 * mueve una cámara, se mueven acá.
 */
const RECORTES = {
  inicio: { piso: [300, 640, 120, 90], pared: [200, 190, 120, 90], cara: [1250, 455, 120, 90] },
  servicios: { piso: [120, 640, 120, 90], pared: [520, 200, 120, 90], cara: [868, 352, 120, 90] },
  equipo: { piso: [120, 620, 120, 90], pared: [1215, 180, 120, 90], cara: [860, 360, 120, 90] },
}

/** Dónde se mide la trama: piso de madera y hormigón liso, sin bordes adentro. */
const MEDIDAS = {
  inicio: { piso: [300, 640, 120, 90], pared: [200, 224, 200, 26] },
  servicios: { piso: [120, 640, 120, 90], pared: [555, 160, 30, 220] },
  equipo: { piso: [120, 620, 120, 90], pared: [1250, 160, 40, 170] },
}

/** Lo que tarda la entrada completa, con margen. */
const CARGA = 12_000
/** Lo que tarda el viaje de la cámara, y un resto para que termine de asentarse. */
const VIAJE = 6_000

const args = process.argv.slice(2)
const valor = (nombre, porOmision) => {
  const i = args.indexOf(nombre)
  if (i < 0) return porOmision
  if (i + 1 >= args.length) throw new Error(`${nombre} pide un valor`)
  return args[i + 1]
}
const SALIDA = valor('--salida', 'blender/salida/imagen')
const TIRA = Number(valor('--tira', 1))
if (!Number.isInteger(TIRA) || TIRA < 1) throw new Error('--tira pide un entero de 1 para arriba')
// Sin pedir, todas menos `omision`, que es `media` otra vez.
const pedidas = valor('--variantes', Object.keys(VARIANTES).filter((v) => v !== 'omision').join(',')).split(',').filter(Boolean)
// `nombre:consulta` se parte en el primer `:`; la consulta no puede llevar comas.
const variantes = pedidas.map((v) => (v.includes(':') ? [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)] : [v, VARIANTES[v]]))
for (const [nombre, consulta] of variantes) if (consulta === undefined) throw new Error(`variante desconocida: ${nombre}`)

mkdirSync(join(SALIDA, 'tira'), { recursive: true })

const url = (consulta) => (consulta ? `${URL}?${consulta}` : URL)

async function conPagina(nav, hacer) {
  const ctx = await nav.newContext({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' })
  const p = await ctx.newPage()
  try {
    await hacer(p)
  } finally {
    await ctx.close()
  }
}

/** Recorre las tres vistas y le pasa cada una, ya quieta, a `sacar`. */
async function porVista(p, consulta, sacar) {
  await p.goto(url(consulta), { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(CARGA)
  // El cursor lejos de todo y siempre en el mismo lugar: mueve la cámara.
  await p.mouse.move(30, 870)
  const menu = p.locator('header nav')
  for (const vista of VISTAS) {
    if (vista !== 'inicio') {
      await menu.getByRole('button', { name: vista[0].toUpperCase() + vista.slice(1), exact: true }).click()
      await p.mouse.move(30, 870)
    }
    await p.waitForTimeout(VIAJE)
    await sacar(vista)
  }
}

async function capturar() {
  const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })

  for (const [nombre, consulta] of variantes)
    await conPagina(nav, (p) =>
      porVista(p, consulta, async (vista) => {
        await p.screenshot({ path: join(SALIDA, `${vista}-${nombre}.png`) })
        // La tira entera va en tira/, con la primera adentro.
        if (TIRA > 1) copyFileSync(join(SALIDA, `${vista}-${nombre}.png`), join(SALIDA, 'tira', `${vista}-${nombre}-00.png`))
        for (let i = 1; i < TIRA; i++) await p.screenshot({ path: join(SALIDA, 'tira', `${vista}-${nombre}-${String(i).padStart(2, '0')}.png`) })
        console.log(`  ${vista}-${nombre}`)
      }),
    )

  if (args.includes('--mascara'))
    await conPagina(nav, (p) =>
      porVista(p, 'mascara', async (vista) => {
        // Sólo el canvas: el menú y los textos de encima no son escena.
        const estilo = await p.addStyleTag({ content: 'body * { visibility: hidden !important } canvas { visibility: visible !important }' })
        await p.screenshot({ path: join(SALIDA, `mascara-${vista}.png`) })
        // Se saca enseguida: con el menú oculto no hay a qué hacerle clic.
        await estilo.evaluate((e) => e.remove())
        console.log(`  mascara-${vista}`)
      }),
    )

  if (args.includes('--entrada'))
    for (const [nombre, consulta] of variantes)
      for (const progreso of ['0', '0.5'])
        await conPagina(nav, async (p) => {
          await p.goto(url([`entrada=${progreso}`, consulta].filter(Boolean).join('&')), { waitUntil: 'domcontentloaded' })
          await p.waitForTimeout(CARGA)
          await p.mouse.move(30, 870)
          await p.waitForTimeout(1000)
          await p.screenshot({ path: join(SALIDA, `entrada-${progreso}-${nombre}.png`) })
          console.log(`  entrada-${progreso}-${nombre}`)
        })

  await nav.close()
}

// --- láminas --------------------------------------------------------------

const rotulo = (texto, ancho, alto = 44) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">
      <rect width="100%" height="100%" fill="#000"/>
      <text x="14" y="${alto * 0.68}" font-family="Consolas, monospace" font-size="${alto * 0.5}" fill="#fff">${texto.replace(/&/g, '&amp;')}</text>
    </svg>`,
  )

/** Las variantes de una vista, una al lado de la otra, a tamaño real. */
async function lamina(vista, nombres) {
  const W = 1600, H = 900, R = 44, COLUMNAS = Math.min(3, nombres.length)
  const filas = Math.ceil(nombres.length / COLUMNAS)
  const piezas = []
  nombres.forEach((n, i) => {
    const x = (i % COLUMNAS) * W, y = Math.floor(i / COLUMNAS) * (H + R)
    piezas.push({ input: rotulo(`${vista.toUpperCase()} · ${ROTULOS[n] ?? n}`, W, R), left: x, top: y })
    piezas.push({ input: join(SALIDA, `${vista}-${n}.png`), left: x, top: y + R })
  })
  await sharp({ create: { width: W * COLUMNAS, height: (H + R) * filas, channels: 3, background: '#000' } })
    .composite(piezas)
    .png({ compressionLevel: 9 })
    .toFile(join(SALIDA, `lamina-${vista}.png`))
  // El PNG pesa 17 MB. Para mandar va un JPG sin submuestreo de color; la trama
  // se juzga en el PNG o en los recortes, que no pierden nada.
  await sharp(join(SALIDA, `lamina-${vista}.png`))
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toFile(join(SALIDA, `lamina-${vista}.jpg`))
}

/** Piso, pared y cara de una vista, ampliados 4× sin suavizar, en cada variante. */
async function recortes(vista, nombres) {
  const Z = 4, R = 36, MARGEN = 150
  const zonas = Object.entries(RECORTES[vista])
  const [, , w, h] = zonas[0][1]
  const piezas = []
  for (const [c, n] of nombres.entries()) {
    piezas.push({ input: rotulo(ROTULOS[n]?.split('  ')[0] ?? n, w * Z, R), left: MARGEN + c * w * Z, top: 0 })
    for (const [f, [, [x, y, ancho, alto]]] of zonas.entries()) {
      const pieza = await sharp(join(SALIDA, `${vista}-${n}.png`))
        .extract({ left: x, top: y, width: ancho, height: alto })
        .resize(ancho * Z, alto * Z, { kernel: 'nearest' })
        .png()
        .toBuffer()
      piezas.push({ input: pieza, left: MARGEN + c * w * Z, top: R + f * h * Z })
    }
  }
  for (const [f, [zona]] of zonas.entries()) piezas.push({ input: rotulo(zona.toUpperCase(), MARGEN, R), left: 0, top: R + f * h * Z + 8 })
  await sharp({ create: { width: MARGEN + nombres.length * w * Z, height: R + zonas.length * h * Z, channels: 3, background: '#000' } })
    .composite(piezas)
    .png({ compressionLevel: 9 })
    .toFile(join(SALIDA, `recortes-${vista}.png`))
}

/** La tabla de `medir-imagen.mjs` de cada vista, sin el vidrio si hay máscara. */
function medir() {
  const tablas = []
  const todo = []
  for (const vista of VISTAS) {
    const capturas = variantes.map(([n]) => join(SALIDA, `${vista}-${n}.png`)).filter(existsSync)
    if (!capturas.length) continue
    const mascara = join(SALIDA, `mascara-${vista}.png`)
    const base = [
      'scripts/medir-imagen.mjs',
      ...Object.entries(MEDIDAS[vista]).flatMap(([nombre, r]) => ['--region', `${nombre}=${r.join(',')}`]),
      ...(existsSync(mascara) ? ['--mascara', mascara, '--sin', 'vidrio'] : []),
      ...capturas,
    ]
    tablas.push(execFileSync('node', base, { encoding: 'utf8' }))
    todo.push(...JSON.parse(execFileSync('node', [...base, '--json'], { encoding: 'utf8' })))
  }
  writeFileSync(join(SALIDA, 'medidas.txt'), tablas.join('\n'))
  writeFileSync(join(SALIDA, 'medidas.json'), JSON.stringify(todo, null, 1))
  console.log(tablas.join('\n'))
}

// Las dos arman con lo ya capturado, y pueden ir juntas; sin ninguna, captura.
if (!args.includes('--medir') && !args.includes('--laminas')) await capturar()
if (args.includes('--laminas')) {
  for (const vista of VISTAS) {
    const nombres = variantes.map(([n]) => n).filter((n) => existsSync(join(SALIDA, `${vista}-${n}.png`)))
    if (!nombres.length) continue
    await lamina(vista, nombres)
    await recortes(vista, nombres)
    console.log(`  lamina-${vista} · recortes-${vista}`)
  }
}
if (args.includes('--medir')) medir()
