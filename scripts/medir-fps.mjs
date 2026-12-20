/**
 * Mide el rendimiento de la portada, con la ventana enfocada de verdad.
 *
 *   node scripts/medir-fps.mjs [url] [segundos] [cpu] [--notebook]
 *
 * **Esto era el pendiente más viejo del proyecto.** `specs/rendimiento.md` fija
 * 60 fps y el único número que había —19,1— salió de corridas sin foco, que es
 * justo cuando el navegador congela `requestAnimationFrame`: no era un dato,
 * era ruido. Y medirlo bien exigía que una persona dejara la ventana quieta sin
 * tocar nada, algo que en la práctica nunca salía.
 *
 * Con un navegador que maneja el propio script el problema desaparece: la
 * página es la única pestaña, está al frente y nadie la toca mientras mide.
 *
 * Devuelve tres cosas y las tres hacen falta:
 *
 *   fps          lo que se ve
 *   ms de render lo que cuesta despachar el cuadro en el hilo principal
 *   triángulos   y llamadas de dibujo, que es lo que se puede bajar
 *
 * Si los fps son bajos **y** el render es una fracción chica del cuadro, el
 * cuello no está en dibujar: está en las animaciones, en React o en el
 * recolector. Distinguir eso es todo el punto.
 */
import { chromium } from 'playwright'

const args = process.argv.slice(2).filter((a) => a !== '--notebook')
const URL = args[0] ?? process.env.URL ?? 'http://localhost:4173/'
const SEGUNDOS = Number(args[1] ?? 6)
// Cuántas veces más lenta la CPU: 4 se parece a una notebook de gama media.
const CPU = Number(args[2] ?? 1)

/** Cuánto se espera a que la entrada termine antes de empezar a medir. */
const ASENTARSE = 9_000

const navegador = await chromium.launch({
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
})

const contexto = await navegador.newContext({
  viewport: process.argv.includes('--notebook') ? { width: 1366, height: 768 } : { width: 1600, height: 900 },
  reducedMotion: 'no-preference',
})

const pagina = await contexto.newPage()
if (CPU > 1) await (await contexto.newCDPSession(pagina)).send('Emulation.setCPUThrottlingRate', { rate: CPU })
await pagina.goto(URL, { waitUntil: 'domcontentloaded' })

console.log(`esperando ${ASENTARSE / 1000}s a que la escena entre y se asiente…`)
await pagina.waitForTimeout(ASENTARSE)

const medida = await pagina.evaluate(async (segundos) => {
  const lienzo = document.querySelector('canvas')

  // Qué placa está dibujando: la primera pregunta cuando los números no cierran.
  const gl = lienzo?.getContext('webgl2') ?? lienzo?.getContext('webgl')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  const placa = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '(no se pudo leer)'

  const costo = window.__costoEscena
  let cuadros = 0
  let llamadas = 0
  let triangulos = 0
  let msRender = 0
  let sinFoco = 0

  const t0 = performance.now()
  await new Promise((listo) => {
    const tic = () => {
      cuadros++
      if (costo) {
        llamadas += costo.llamadas
        triangulos += costo.triangulos
        msRender += costo.ms
      }
      if (!document.hasFocus()) sinFoco++
      if (performance.now() - t0 < segundos * 1000) requestAnimationFrame(tic)
      else listo()
    }
    requestAnimationFrame(tic)
  })

  const seg = (performance.now() - t0) / 1000
  return {
    placa,
    fps: +(cuadros / seg).toFixed(1),
    cuadros,
    seg: +seg.toFixed(1),
    sinFoco,
    lienzo: lienzo ? `${lienzo.width}x${lienzo.height}` : '(sin canvas)',
    dpr: lienzo ? +(lienzo.width / Math.max(lienzo.clientWidth, 1)).toFixed(2) : 0,
    llamadas: cuadros ? Math.round(llamadas / cuadros) : 0,
    triangulos: cuadros ? Math.round(triangulos / cuadros) : 0,
    msRender: cuadros ? +(msRender / cuadros).toFixed(1) : 0,
    conCosto: Boolean(costo),
  }
}, SEGUNDOS)

await contexto.close()
await navegador.close()

console.log('')
console.log('placa            ', medida.placa)
console.log('lienzo           ', medida.lienzo, `(dpr ${medida.dpr})`)
console.log('')
console.log('fps              ', medida.fps, medida.fps >= 55 ? '✔' : medida.fps >= 30 ? '(justo)' : '✖ lejos del objetivo')
console.log('muestra          ', medida.cuadros, 'cuadros en', medida.seg + 's')
console.log('foco             ', medida.sinFoco === 0 ? 'sí (los números valen)' : `⚠ perdido en ${medida.sinFoco} cuadros`)

if (medida.conCosto) {
  const msCuadro = medida.fps ? 1000 / medida.fps : 0
  console.log('')
  console.log('llamadas/cuadro  ', medida.llamadas)
  console.log('triángulos/cuadro', medida.triangulos.toLocaleString('es-AR'))
  console.log('ms de render     ', medida.msRender, 'de', msCuadro.toFixed(1), 'del cuadro')
  const parte = msCuadro ? (medida.msRender / msCuadro) * 100 : 0
  console.log('                 ', `dibujar es el ${parte.toFixed(0)}% del cuadro`,
    parte < 40 ? '→ el cuello NO es dibujar' : '→ el cuello es lo que se dibuja')
} else {
  console.log('')
  console.log('(sin __costoEscena: no se puede separar el costo de dibujar del resto)')
}
