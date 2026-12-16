/**
 * Mide una captura: cuán clara es, cuánto grano tiene y si ese grano es trama.
 *
 *   node scripts/medir-imagen.mjs [opciones] captura.png [otra.png ...]
 *
 *   --region nombre=x,y,ancho,alto   mide además ese rectángulo (se repite)
 *   --mascara mascara.png            la captura de `?mascara` de esa misma vista
 *   --sin vidrio,pantallas,gente     qué clases de la máscara quedan afuera
 *   --margen 10                      ensancha la máscara esos píxeles
 *   --excluir x,y,ancho,alto         saca ese rectángulo (se repite)
 *   --ver-mascara salida.png         guarda lo que quedó afuera, en rojo
 *   --desenfoque 2                   sigma del desenfoque del residuo, en px
 *   --json                           la salida entera, para guardar
 *
 * `acN` es la autocorrelación del residuo a N píxeles y `pico2` cuánto
 * sobresale el lag 2 de sus vecinos: la trama Bayer da +0,6; una textura, cero.
 *
 *   --movimiento                     las capturas son una tira: % que cambia
 *   --comparar                       dos capturas: diferencia por canal
 *   --quietos a.png,b.png,...        --comparar sólo donde esa tira no cambia
 *   --umbral 2                       cuánto cambia un canal para contar, de 255
 *
 * El vidrio no se separa por color —es malva, igual que el techo—: lo marca la
 * escena con `?mascara`, y `scripts/ver-imagen.mjs --mascara` saca esa captura.
 * Sin máscara (una captura ajena), `--excluir`.
 *
 * La luma es Rec. 709 sobre los valores de pantalla, de 0 a 255. El método y
 * los números de base están en `specs/imagen.md`.
 */
import sharp from 'sharp'
import { basename } from 'node:path'

const LAGS = 8

// --- argumentos -----------------------------------------------------------

const args = process.argv.slice(2)
const archivos = []
const regiones = []
const excluidos = []
const op = { desenfoque: 2, umbral: 2 }

const rect = (texto) => {
  const n = texto.split(',').map(Number)
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) throw new Error(`rectángulo inválido: ${texto}`)
  return { x: n[0], y: n[1], ancho: n[2], alto: n[3] }
}

for (let i = 0; i < args.length; i++) {
  const a = args[i]
  const texto = () => {
    if (i + 1 >= args.length) throw new Error(`${a} pide un valor`)
    return args[++i]
  }
  const numero = () => {
    const n = Number(texto())
    if (!Number.isFinite(n)) throw new Error(`${a} pide un número`)
    return n
  }
  if (a === '--region') {
    const t = texto()
    const [nombre, r] = t.includes('=') ? t.split('=') : [`r${regiones.length + 1}`, t]
    regiones.push({ nombre, ...rect(r) })
  } else if (a === '--excluir') excluidos.push(rect(texto()))
  else if (a === '--mascara') op.mascara = texto()
  else if (a === '--sin') op.sin = texto().split(',')
  else if (a === '--ver-mascara') op.verMascara = texto()
  else if (a === '--margen') op.margen = numero()
  else if (a === '--desenfoque') op.desenfoque = numero()
  else if (a === '--umbral') op.umbral = numero()
  else if (a === '--json') op.json = true
  else if (a === '--movimiento') op.movimiento = true
  else if (a === '--comparar') op.comparar = true
  else if (a === '--quietos') op.quietos = texto().split(',')
  else if (a.startsWith('--')) throw new Error(`opción desconocida: ${a}`)
  else archivos.push(a)
}

if (!archivos.length) {
  console.error('uso: node scripts/medir-imagen.mjs [opciones] captura.png [...]')
  process.exit(1)
}

// --- lectura y máscaras ---------------------------------------------------

async function leer(ruta) {
  const { data, info } = await sharp(ruta).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  return { ruta, ancho: info.width, alto: info.height, rgb: data }
}

function lumaDe({ rgb, ancho, alto }) {
  const l = new Float32Array(ancho * alto)
  for (let i = 0, p = 0; i < l.length; i++, p += 3) l[i] = 0.2126 * rgb[p] + 0.7152 * rgb[p + 1] + 0.0722 * rgb[p + 2]
  return l
}

/** Gaussiano separable, repitiendo el borde. */
function desenfocar(l, ancho, alto, sigma) {
  const radio = Math.max(1, Math.ceil(sigma * 3))
  const k = new Float32Array(2 * radio + 1)
  let suma = 0
  for (let i = -radio; i <= radio; i++) suma += k[i + radio] = Math.exp(-(i * i) / (2 * sigma * sigma))
  for (let i = 0; i < k.length; i++) k[i] /= suma

  const tmp = new Float32Array(l.length)
  const out = new Float32Array(l.length)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      let s = 0
      for (let i = -radio; i <= radio; i++) s += k[i + radio] * l[y * ancho + Math.min(ancho - 1, Math.max(0, x + i))]
      tmp[y * ancho + x] = s
    }
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      let s = 0
      for (let i = -radio; i <= radio; i++) s += k[i + radio] * tmp[Math.min(alto - 1, Math.max(0, y + i)) * ancho + x]
      out[y * ancho + x] = s
    }
  return out
}

/** El canal de cada clase en la captura de `?mascara`. */
const CLASES = { vidrio: 0, pantallas: 1, gente: 2 }

if (op.sin && !op.mascara) throw new Error('--sin pide la captura de ?mascara: --mascara mascara.png')
for (const clase of op.sin ?? []) if (!Object.hasOwn(CLASES, clase)) throw new Error(`clase desconocida: ${clase}`)
const mascara = op.mascara ? await leer(op.mascara) : null

/** Agranda la máscara `radio` píxeles para cada lado, primero a lo ancho y después a lo alto. */
function ensanchar(fuera, ancho, alto, radio) {
  const tmp = new Uint8Array(fuera.length)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++)
      if (fuera[y * ancho + x]) tmp.fill(1, y * ancho + Math.max(0, x - radio), y * ancho + Math.min(ancho, x + radio + 1))
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++)
      if (tmp[y * ancho + x]) for (let j = Math.max(0, y - radio); j <= Math.min(alto - 1, y + radio); j++) fuera[j * ancho + x] = 1
}

/** 1 donde NO se mide: las clases de la máscara que se sacan y los rectángulos. */
function fueraDe(img) {
  const fuera = new Uint8Array(img.ancho * img.alto)
  if (mascara) {
    if (mascara.ancho !== img.ancho || mascara.alto !== img.alto) throw new Error('la máscara no mide lo mismo que la captura')
    for (const clase of op.sin ?? ['vidrio'])
      for (let i = 0; i < fuera.length; i++) if (mascara.rgb[i * 3 + CLASES[clase]] > 127) fuera[i] = 1
    // La gente no posa igual en dos cargas: el margen cubre lo que se corrió.
    if (op.margen > 0) ensanchar(fuera, img.ancho, img.alto, Math.round(op.margen))
  }
  for (const r of excluidos)
    for (let y = Math.max(0, r.y); y < Math.min(img.alto, r.y + r.alto); y++)
      fuera.fill(1, y * img.ancho + Math.max(0, r.x), y * img.ancho + Math.min(img.ancho, r.x + r.ancho))
  return fuera
}

async function guardarMascara(img, fuera, ruta) {
  const out = Buffer.from(img.rgb)
  for (let i = 0; i < fuera.length; i++)
    if (fuera[i]) {
      out[i * 3] = 255
      out[i * 3 + 1] >>= 2
      out[i * 3 + 2] >>= 2
    }
  await sharp(out, { raw: { width: img.ancho, height: img.alto, channels: 3 } }).png().toFile(ruta)
}

// --- medidas --------------------------------------------------------------

const redondear = (v, d = 2) => (Number.isFinite(v) ? +v.toFixed(d) : null)

function medir(img, luma, residuo, fuera, r) {
  const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y)
  const x1 = Math.min(img.ancho, r.x + r.ancho), y1 = Math.min(img.alto, r.y + r.alto)

  const histograma = new Uint32Array(256)
  let n = 0, suma = 0, sumaRes = 0, sumaRes2 = 0
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * img.ancho + x
      if (fuera[i]) continue
      n++
      suma += luma[i]
      histograma[Math.min(255, Math.round(luma[i]))]++
      sumaRes += residuo[i]
      sumaRes2 += residuo[i] * residuo[i]
    }
  if (!n) return { region: r.nombre, pixeles: 0 }

  const percentil = (q) => {
    let acumulado = 0
    for (let v = 0; v < 256; v++) if ((acumulado += histograma[v]) >= q * n) return v
    return 255
  }
  let bajo = 0, sobre = 0
  for (let v = 0; v < 25; v++) bajo += histograma[v]
  for (let v = 201; v < 256; v++) sobre += histograma[v]

  // Autocorrelación del residuo: +1 si el grano se repite cada `lag` píxeles,
  // 0 si es ruido suelto. Horizontal y vertical, y el promedio de las dos.
  const mediaRes = sumaRes / n
  const horizontal = [], vertical = [], ambas = []
  for (let lag = 1; lag <= LAGS; lag++) {
    let h = 0, h2 = 0, v = 0, v2 = 0
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * img.ancho + x
        if (fuera[i]) continue
        const a = residuo[i] - mediaRes
        if (x + lag < x1 && !fuera[i + lag]) {
          const b = residuo[i + lag] - mediaRes
          h += a * b
          h2 += (a * a + b * b) / 2
        }
        const j = i + lag * img.ancho
        if (y + lag < y1 && !fuera[j]) {
          const b = residuo[j] - mediaRes
          v += a * b
          v2 += (a * a + b * b) / 2
        }
      }
    horizontal.push(redondear(h / h2, 3))
    vertical.push(redondear(v / v2, 3))
    ambas.push(redondear((h / h2 + v / v2) / 2, 3))
  }

  return {
    region: r.nombre,
    pixeles: n,
    media: redondear(suma / n, 1),
    mediana: percentil(0.5),
    p10: percentil(0.1),
    p90: percentil(0.9),
    bajo25: redondear((100 * bajo) / n, 1),
    sobre200: redondear((100 * sobre) / n, 1),
    ruido: redondear(Math.sqrt(Math.max(0, sumaRes2 / n - mediaRes * mediaRes)), 2),
    // Cuánto sobresale el lag 2 de sus vecinos: la firma de una trama de
    // período 2. Una textura da una curva que baja pareja y esto queda en cero.
    // En una región lisa del todo no hay residuo que correlacionar: queda en null.
    pico2: ambas[0] === null || ambas[1] === null || ambas[2] === null ? null : redondear(ambas[1] - (ambas[0] + ambas[2]) / 2, 3),
    autocorrelacion: ambas,
    autocorrelacionH: horizontal,
    autocorrelacionV: vertical,
  }
}

async function medirCaptura(ruta) {
  const img = await leer(ruta)
  const luma = lumaDe(img)
  const suave = desenfocar(luma, img.ancho, img.alto, op.desenfoque)
  const residuo = luma.map((v, i) => v - suave[i])
  const fuera = fueraDe(img)
  if (op.verMascara) await guardarMascara(img, fuera, op.verMascara)

  let afuera = 0
  for (const f of fuera) afuera += f
  const todas = [{ nombre: 'cuadro', x: 0, y: 0, ancho: img.ancho, alto: img.alto }, ...regiones]
  return {
    archivo: ruta,
    tamano: [img.ancho, img.alto],
    excluido: redondear((100 * afuera) / fuera.length, 1),
    regiones: todas.map((r) => medir(img, luma, residuo, fuera, r)),
  }
}

// --- movimiento y comparación ---------------------------------------------

/** Cuánto cambia el píxel i entre dos capturas: el canal que más se mueve. */
function cambio(a, b, i) {
  const p = i * 3
  return Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2]))
}

/** Una tira se compara píxel a píxel: todas sus capturas miden lo mismo. */
async function leerTira(rutas, ancho, alto) {
  const tira = []
  for (const r of rutas) {
    const img = await leer(r)
    if (img.ancho !== (ancho ?? tira[0]?.ancho ?? img.ancho) || img.alto !== (alto ?? tira[0]?.alto ?? img.alto))
      throw new Error(`${r} no mide lo mismo que las demás`)
    tira.push(img)
  }
  return tira
}

async function movimiento(rutas) {
  if (rutas.length < 2) throw new Error('--movimiento pide al menos dos capturas')
  const tira = await leerTira(rutas)
  const fuera = fueraDe(tira[0])
  const n = fuera.length
  let adentro = 0
  for (const f of fuera) adentro += 1 - f

  const algunaVez = new Uint8Array(n)
  const pares = []
  for (let k = 1; k < tira.length; k++) {
    let todo = 0, medido = 0
    for (let i = 0; i < n; i++) {
      if (cambio(tira[k - 1].rgb, tira[k].rgb, i) <= op.umbral) continue
      todo++
      algunaVez[i] = 1
      if (!fuera[i]) medido++
    }
    pares.push({ cuadro: redondear((100 * todo) / n, 2), medido: redondear((100 * medido) / adentro, 2) })
  }
  let vezTodo = 0, vezMedido = 0
  for (let i = 0; i < n; i++) {
    vezTodo += algunaVez[i]
    if (!fuera[i]) vezMedido += algunaVez[i]
  }
  const media = (campo) => redondear(pares.reduce((s, p) => s + p[campo], 0) / pares.length, 2)
  return {
    cuadros: tira.length,
    umbral: op.umbral,
    excluido: redondear((100 * (n - adentro)) / n, 1),
    porPar: { cuadro: media('cuadro'), medido: media('medido') },
    algunaVez: { cuadro: redondear((100 * vezTodo) / n, 2), medido: redondear((100 * vezMedido) / adentro, 2) },
    pares,
  }
}

async function comparar(rutas) {
  if (rutas.length !== 2) throw new Error('--comparar pide dos capturas')
  const [rutaA, rutaB] = rutas
  const a = await leer(rutaA)
  const b = await leer(rutaB)
  if (a.ancho !== b.ancho || a.alto !== b.alto) throw new Error('las dos capturas no miden lo mismo')
  const fuera = fueraDe(a)

  // Con --quietos se compara sólo donde la tira no cambia nunca: lo que anima
  // (gente, lluvia, pantallas) difiere entre dos capturas sin que nada cambie.
  if (op.quietos) {
    const tira = await leerTira(op.quietos, a.ancho, a.alto)
    for (let k = 1; k < tira.length; k++)
      for (let i = 0; i < fuera.length; i++) if (cambio(tira[0].rgb, tira[k].rgb, i) > 0) fuera[i] = 1
  }

  let n = 0, maximo = 0, suma = 0, distintos = 0, pasados = 0
  for (let i = 0; i < fuera.length; i++) {
    if (fuera[i]) continue
    const d = cambio(a.rgb, b.rgb, i)
    n++
    suma += d
    if (d > maximo) maximo = d
    if (d > 0) distintos++
    if (d > op.umbral) pasados++
  }
  return {
    a: rutaA,
    b: rutaB,
    comparado: redondear((100 * n) / fuera.length, 1),
    maximo,
    media: redondear(suma / Math.max(1, n), 4),
    distintos: redondear((100 * distintos) / Math.max(1, n), 3),
    sobreUmbral: redondear((100 * pasados) / Math.max(1, n), 3),
  }
}

// --- salida ---------------------------------------------------------------

const dos = (v) => (v === null ? '—' : v.toFixed(2))

function tabla(filas) {
  const anchos = filas[0].map((_, c) => Math.max(...filas.map((f) => String(f[c]).length)))
  for (const f of filas) console.log('  ' + f.map((v, c) => (c < 2 ? String(v).padEnd(anchos[c]) : String(v).padStart(anchos[c]))).join('  '))
}

if (op.movimiento) {
  const m = await movimiento(archivos)
  if (op.json) console.log(JSON.stringify(m, null, 1))
  else {
    console.log(`  ${m.cuadros} cuadros, cambia = un canal se mueve más de ${m.umbral}/255; afuera de la medida: ${m.excluido}%`)
    console.log(`  por par de cuadros     cuadro entero ${m.porPar.cuadro}%   sin lo excluido ${m.porPar.medido}%`)
    console.log(`  alguna vez en la tira  cuadro entero ${m.algunaVez.cuadro}%   sin lo excluido ${m.algunaVez.medido}%`)
  }
} else if (op.comparar) {
  const c = await comparar(archivos)
  if (op.json) console.log(JSON.stringify(c, null, 1))
  else {
    console.log(`  comparado ${c.comparado}% del cuadro`)
    console.log(`  diferencia máxima ${c.maximo}/255 · media ${c.media} · distintos ${c.distintos}% · sobre ${op.umbral}/255: ${c.sobreUmbral}%`)
  }
} else {
  const medidas = []
  for (const ruta of archivos) medidas.push(await medirCaptura(ruta))
  if (op.json) console.log(JSON.stringify(medidas, null, 1))
  else {
    const filas = [['captura', 'región', 'media', 'med', 'p10', 'p90', '<25 %', '>200 %', 'ruido', 'pico2', ...Array.from({ length: LAGS }, (_, i) => `ac${i + 1}`)]]
    for (const m of medidas)
      for (const r of m.regiones)
        filas.push(
          r.pixeles
            ? [basename(m.archivo), r.region, r.media, r.mediana, r.p10, r.p90, r.bajo25, r.sobre200, r.ruido, dos(r.pico2), ...r.autocorrelacion.map(dos)]
            : [basename(m.archivo), r.region, ...Array(8 + LAGS).fill('—')],
        )
    tabla(filas)
  }
}
