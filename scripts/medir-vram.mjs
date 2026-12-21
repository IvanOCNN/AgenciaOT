/**
 * Cuánta memoria de video ocupan las texturas, medida en WebGL y no estimada.
 *
 *   pnpm build && pnpm preview        (en otra terminal)
 *   node scripts/medir-vram.mjs [url] [segundos] [--notebook]
 *
 * Intercepta las llamadas que reservan texturas en la placa —`texStorage2D`,
 * `texImage2D`, las comprimidas— y suma los bytes. Estimar por los archivos
 * miente: una textura que ningún material usa nunca se sube, y un WebP chico se
 * descomprime entero.
 *
 * Cuenta también los render targets (la pasada final, el halo): el tope de
 * `TOPE_MB` es la suma de las dos cosas.
 */
import { chromium } from 'playwright'

// Decisión de Fabri del 2026-12-14: 32 MB entre texturas y búferes (subido de 24).
const TOPE_MB = 32

const [url = process.env.URL ?? 'http://localhost:4173/', segundosArg = '14'] = process.argv.slice(2).filter((a) => a !== '--notebook')

const nav = await chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
const viewport = process.argv.includes('--notebook') ? { width: 1366, height: 768 } : { width: 1600, height: 900 }
const p = await (await nav.newContext({ viewport })).newPage()
await p.addInitScript(() => {
  const gl = WebGL2RenderingContext
  // Bytes por téxel de los formatos que usa three; los comprimidos se miden por su largo.
  const bpp = {
    [gl.RGBA8]: 4, [gl.SRGB8_ALPHA8]: 4, [gl.RGB8]: 3, [gl.R8]: 1, [gl.RG8]: 2,
    [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.R16F]: 2, [gl.DEPTH_COMPONENT24]: 4,
    [gl.DEPTH24_STENCIL8]: 4, [gl.DEPTH_COMPONENT16]: 2, [gl.DEPTH_COMPONENT32F]: 4,
  }
  bpp[gl.RG16F] = 4
  bpp[gl.R11F_G11F_B10F] = 4
  bpp[gl.RGBA] = 4
  bpp[gl.RGB] = 3
  // Los comprimidos en los que KTX2Loader transcodifica: BC7, S3TC, ETC2 y ASTC 4×4.
  for (const f of [0x8e8c, 0x8e8d, 0x83f2, 0x83f3, 0x8c4e, 0x8c4f, 0x9278, 0x9279, 0x93b0, 0x93d0]) bpp[f] = 1
  for (const f of [0x83f0, 0x83f1, 0x8c4c, 0x8c4d, 0x9274, 0x9275, 0x8d64]) bpp[f] = 0.5
  const v = (window.__vram = { texturas: 0, bufers: 0, llamadas: 0, desconocidos: new Set(), grandes: [] })
  const profundidad = new Set([gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT32F, gl.DEPTH24_STENCIL8, gl.DEPTH32F_STENCIL8])
  const P = gl.prototype
  // Lo atado en cada contexto —textura por unidad, renderbuffer—, para saber a
  // quién cobrarle cada reserva y descontarla cuando se borra: three re-crea la
  // textura si cambia de formato, y sin esto la vieja se contaba dos veces.
  const estados = new WeakMap()
  const estado = (ctx) => {
    if (!estados.has(ctx)) estados.set(ctx, { unidad: 0, atadas: new Map(), rb: null })
    return estados.get(ctx)
  }
  // Una cara de cubemap se reserva con su target, pero se ata como TEXTURE_CUBE_MAP.
  const caras = new Set([0x8515, 0x8516, 0x8517, 0x8518, 0x8519, 0x851a])
  const atada = (ctx, target) => {
    const e = estado(ctx)
    return e.atadas.get(`${e.unidad}:${caras.has(target) ? gl.TEXTURE_CUBE_MAP : target}`)
  }
  const bytesDe = new Map()
  const minimo = (Number(new URLSearchParams(location.search).get('vramMin')) || 4) * 1048576
  // Cada contexto WebGL por separado: el carrusel de Lo que hicimos tiene el suyo.
  const ids = new WeakMap()
  v.contextos = {}
  const sumar = (ctx, tipo, bytes) => {
    if (!ids.has(ctx)) ids.set(ctx, `#${Object.keys(v.contextos).length + 1} (${ctx.canvas.closest?.('[id]')?.id || 'sin nombre'})`)
    const c = (v.contextos[ids.get(ctx)] ??= { texturas: 0, bufers: 0 })
    c[tipo] += bytes
    v[tipo] += bytes
  }
  const cobrar = (ctx, obj, clave, tipo, bytes, que) => {
    if (bytes > minimo) v.grandes.push(`${que} = ${(bytes / 1048576).toFixed(1)} MB (${tipo})`)
    v.llamadas++
    if (!obj) return sumar(ctx, tipo, bytes)
    let c = bytesDe.get(obj)
    if (!c) bytesDe.set(obj, (c = new Map()))
    const viejo = c.get(clave)
    if (viejo) sumar(ctx, viejo.tipo, -viejo.bytes)
    c.set(clave, { tipo, bytes })
    sumar(ctx, tipo, bytes)
  }
  const descontar = (ctx, obj) => {
    for (const { tipo, bytes } of bytesDe.get(obj)?.values() ?? []) sumar(ctx, tipo, -bytes)
    bytesDe.delete(obj)
  }
  // Lo que no es una textura de imagen —media precisión o profundidad— es un
  // render target: la pasada final, el halo, la transmisión del vidrio.
  const esBufer = (formato) => profundidad.has(formato) || formato === gl.RGBA16F || formato === gl.RG16F
  const porTexel = (formato) => {
    if (bpp[formato] === undefined) v.desconocidos.add(formato)
    return bpp[formato] ?? 4
  }
  const envolver = (nombre, antes) => {
    const original = P[nombre]
    P[nombre] = function (...a) {
      antes(this, ...a)
      return original.apply(this, a)
    }
  }
  envolver('activeTexture', (ctx, u) => void (estado(ctx).unidad = u))
  envolver('bindTexture', (ctx, target, tex) => {
    const e = estado(ctx)
    e.atadas.set(`${e.unidad}:${target}`, tex)
  })
  envolver('deleteTexture', (ctx, tex) => descontar(ctx, tex))
  envolver('texStorage2D', (ctx, target, niveles, formato, w, h) => {
    let total = 0
    for (let i = 0; i < niveles; i++) total += Math.max(1, w >> i) * Math.max(1, h >> i)
    const bytes = total * porTexel(formato) * (target === gl.TEXTURE_CUBE_MAP ? 6 : 1)
    cobrar(ctx, atada(ctx, target), 'storage', esBufer(formato) ? 'bufers' : 'texturas', bytes, `${w}x${h} niveles ${niveles} formato 0x${formato.toString(16)}`)
  })
  // three reserva los render targets con texImage2D y datos nulos. Sólo la forma
  // con ancho y alto: la de seis argumentos sube una imagen a lo ya reservado.
  envolver('texImage2D', (ctx, target, nivel, formato, w, h, ...resto) => {
    if (resto.length < 4 || typeof w !== 'number') return
    const tipo = resto[3] == null || esBufer(formato) ? 'bufers' : 'texturas'
    cobrar(ctx, atada(ctx, target), `${target}:${nivel}`, tipo, w * h * porTexel(formato), `texImage2D ${w}x${h} nivel ${nivel} formato 0x${formato.toString(16)}`)
  })
  // Los renderbuffers: la profundidad y el multimuestreo de los búferes.
  envolver('bindRenderbuffer', (ctx, target, r) => void (estado(ctx).rb = r))
  envolver('deleteRenderbuffer', (ctx, r) => descontar(ctx, r))
  envolver('renderbufferStorage', (ctx, target, formato, w, h) => {
    cobrar(ctx, estado(ctx).rb, 'rb', 'bufers', w * h * porTexel(formato), `renderbuffer ${w}x${h} formato 0x${formato.toString(16)}`)
  })
  envolver('renderbufferStorageMultisample', (ctx, target, muestras, formato, w, h) => {
    cobrar(ctx, estado(ctx).rb, 'rb', 'bufers', w * h * Math.max(1, muestras) * porTexel(formato), `renderbuffer ${w}x${h} x${muestras} formato 0x${formato.toString(16)}`)
  })
  envolver('compressedTexImage2D', (ctx, target, nivel, formato, w, h, ...resto) => {
    const datos = resto.find((x) => ArrayBuffer.isView(x))
    cobrar(ctx, atada(ctx, target), `${target}:${nivel}`, 'texturas', datos ? datos.byteLength : 0, `comprimida ${w}x${h} nivel ${nivel}`)
  })
})
await p.goto(url, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(Number(segundosArg) * 1000)
// Recorre todos los lugares del menú, rincones incluidos: lo que no se ve no se sube a la placa.
const lugares = p.locator('nav[aria-label="Secciones"] button[data-lugar]')
const ids = await lugares.evaluateAll((bs) => bs.map((b) => b.dataset.lugar))
if (ids.length === 0) throw new Error('el menú no tiene lugares: ¿cambió nav[aria-label="Secciones"]?')
for (const id of [...ids.slice(1), ids[0]]) {
  await lugares.and(p.locator(`[data-lugar="${id}"]`)).click()
  await p.waitForTimeout(3000)
}
console.log(`lugares recorridos: ${ids.join(', ')}`)
// Con la inspección: lo que suma abrir la cafetera, y después el estante con todo pedido.
const abiertos = await p.evaluate(async () => {
  const ins = window.__inspeccion
  if (!ins) return null
  const antes = window.__vram.texturas
  ins.pedir('cafetera-filtro')
  ins.abrir('cafetera-filtro')
  await new Promise((listo) => setTimeout(listo, 6000))
  return window.__vram.texturas - antes
})
// Pasar por las seis piezas, abrir a Kaneki y medir los modelos que siguen en memoria.
let estante = null
const senal = p.getByRole('button', { name: /Ir al estante/ })
if (abiertos !== null) {
  await p.evaluate(() => window.__inspeccion.cerrar())
  await p.waitForTimeout(2000)
  await lugares.and(p.locator('[data-lugar="pool"]')).click()
  await p.waitForTimeout(4000)
  if (await senal.count()) {
    const antes = await p.evaluate(() => window.__vram.texturas)
    // Se mueven con el paralaje: Playwright nunca las ve quietas.
    await senal.click({ force: true })
    await p.waitForTimeout(5000)
    const marcas = p.locator('button[aria-label^="Mirar de cerca"]:visible')
    const n = await marcas.count()
    if (n !== 6) throw new Error(`Se esperaban seis piezas del estante, hay ${n}`)
    const peluche = p.getByRole('button', { name: 'Mirar de cerca: Peluche de Kaneki', exact: true })
    for (let i = 0; i < n; i++) await marcas.nth(i).focus()
    await peluche.focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(() => window.__inspeccion.estado.progreso > 0.99)
    await p.waitForTimeout(8000)
    const { abiertos, id } = await p.evaluate(() => ({ abiertos: [...window.__inspeccion.estado.pedidos], id: window.__inspeccion.estado.abierto }))
    if (id !== 'kaneki' || !abiertos.includes(id)) throw Error('El peluche no quedó en inspección')
    estante = { n, abiertos, suma: (await p.evaluate(() => window.__vram.texturas)) - antes }
  }
}
// Los pósters: se tocan desde cualquier lugar, así que el tope es de cuántos quedan pedidos (TOPE_PEDIDOS).
// El cursor pasa por los siete, de a uno, y se abre el más pesado.
let posters = null
if (abiertos !== null) {
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => window.__inspeccion.estado.progreso === 0)
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => window.__inspeccion.enDestino('inicio'))
  const antes = await p.evaluate(() => window.__vram.texturas)
  posters = await p.evaluate(async () => {
    const ins = window.__inspeccion
    const ids = ['bucle', 'binario', 'beatles', 'nirvana', 'king-of-pop', 'bieber', 'soda'].map((c) => `poster-${c}`)
    for (const id of ids) {
      ins.pedir(id)
      await new Promise((listo) => setTimeout(listo, 1500))
    }
    ins.abrir('poster-soda')
    await new Promise((listo) => setTimeout(listo, 6000))
    return [...ins.estado.pedidos]
  })
  posters = { quedan: posters, suma: (await p.evaluate(() => window.__vram.texturas)) - antes }
}
const v = await p.evaluate(() => ({ ...window.__vram, desconocidos: [...window.__vram.desconocidos] }))
await nav.close()
const mb = (b) => (b / 1048576).toFixed(1)
if (abiertos !== null) console.log(`la cafetera abierta suma ${(abiertos / 1048576).toFixed(2)} MB de texturas`)
if (posters) console.log(`los siete pósters, de a uno, y Soda abierto: quedan ${posters.quedan.length} (${posters.quedan.join(', ')}); suman ${(posters.suma / 1048576).toFixed(2)} MB sobre Inicio`)
if (estante) console.log(`el estante con ${estante.n} visitados, ${estante.abiertos.length} en memoria y Kaneki abierto, contra la cafetera abierta: ${(estante.suma / 1048576).toFixed(2)} MB`)
console.log(`texturas en la placa   ${mb(v.texturas)} MB  (${v.llamadas} reservas)`)
console.log(`render targets        ${mb(v.bufers)} MB`)
// El tope es por contexto: cada uno tiene su memoria y su Context Lost.
for (const [id, c] of Object.entries(v.contextos)) {
  const total = (c.texturas + c.bufers) / 1048576
  const bien = total <= TOPE_MB
  if (!bien) process.exitCode = 1
  console.log(`  contexto ${id}: ${mb(c.texturas)} de texturas + ${mb(c.bufers)} de búferes = ${total.toFixed(1)} de ${TOPE_MB} MB ${bien ? '✔' : '✘ se pasa'}`)
}
console.log(`las reservas grandes:\n  ${v.grandes.join('\n  ')}`)
if (v.desconocidos.length) console.log(`formatos sin medir: ${v.desconocidos.join(', ')} (contados como 4 bytes)`)
