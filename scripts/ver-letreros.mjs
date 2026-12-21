// URL=http://localhost:4173/ node scripts/ver-letreros.mjs [carpeta]
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const salida = process.argv[2] ?? 'blender/salida/letreros'
mkdirSync(salida, { recursive: true })
const navegador = await chromium.launch({ headless: false, args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 } })
  const errores = []
  pagina.on('pageerror', e => errores.push(e.message))
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()) })
  const foto = async id => {
    await pagina.screenshot({ path: join(salida, `${id}.png`) })
    console.log(id)
  }
  const menu = pagina.getByRole('navigation', { name: 'Secciones', exact: true })
  const botonLugar = id => menu.locator(`button[data-lugar="${id}"]`)
  const destino = async id => {
    await pagina.waitForFunction(id => window.__inspeccion.enDestino(id), id, { timeout: 15_000 })
    assert.equal(await botonLugar(id).getAttribute('aria-current'), 'true', `El menú debe marcar ${id}`)
  }
  const ir = async id => {
    await botonLugar(id).click()
    await destino(id)
  }

  // Se comprueba el elemento, sus hijos y sus pseudoelementos: la placa
  // también podría estar en el contenedor de las dos ofertas.
  const sinPlaca = async (caja, nombre) => {
    const placas = await caja.evaluate(elemento => {
      const transparente = color => color === 'transparent' || color === 'rgba(0, 0, 0, 0)'
      return [elemento, ...elemento.querySelectorAll('*')].flatMap(nodo =>
        [null, '::before', '::after'].flatMap(pseudo => {
          const estilo = getComputedStyle(nodo, pseudo)
          if (pseudo && ['none', 'normal'].includes(estilo.content)) return []
          const borde = ['top', 'right', 'bottom', 'left'].some(lado =>
            parseFloat(estilo.getPropertyValue(`border-${lado}-width`)) > 0 &&
            !transparente(estilo.getPropertyValue(`border-${lado}-color`)),
          )
          const contorno = !nodo.matches(':focus-visible') && estilo.outlineStyle !== 'none' &&
            parseFloat(estilo.outlineWidth) > 0 && !transparente(estilo.outlineColor)
          return transparente(estilo.backgroundColor) && estilo.backgroundImage === 'none' && !borde && !contorno && estilo.boxShadow === 'none'
            ? [] : [{ nodo: nodo.tagName, pseudo, fondo: estilo.backgroundColor, imagen: estilo.backgroundImage, borde, contorno, sombra: estilo.boxShadow }]
        }),
      )
    })
    assert.deepEqual(placas, [], `${nombre}: quedan fondos, bordes o sombras de caja`)
  }
  const conSombra = async rotulo => {
    assert.notEqual(await rotulo.evaluate(nodo => getComputedStyle(nodo).textShadow), 'none', 'Falta la sombra de los glifos')
  }

  const { width, height } = pagina.viewportSize()
  const enPantalla = ({ x, y }) => x > 0 && y > 0 && x < width && y < height
  const jugarPool = pagina.getByRole('button', { name: /^jugar al pool$/i }).and(pagina.locator('.pool-oferta'))
  const irPool = pagina.getByRole('button', { name: /^ir a pool$/i }).and(pagina.locator('.pool-oferta-ir'))
  const ofertaPool = async () => {
    const mesa = await pagina.evaluate(() => window.__pool.enPantalla())
    assert.ok(enPantalla(mesa), 'La mesa de pool debe quedar en cuadro desde Gamer')
    await pagina.mouse.move(mesa.x, mesa.y, { steps: 3 })
    await pagina.waitForTimeout(250)
    const punto = await pagina.evaluate(() => window.__pool.enPantalla())
    assert.ok(enPantalla(punto), 'La mesa salió de cuadro antes del toque')
    await pagina.mouse.click(punto.x, punto.y)
    await jugarPool.waitFor({ state: 'visible' })
    await irPool.waitFor({ state: 'visible' })
  }
  const cerrarJuego = async (nombre, clave) => {
    const juego = pagina.getByRole('dialog', { name: nombre, exact: true })
    await juego.waitFor({ state: 'visible' })
    await pagina.waitForFunction(clave => Boolean(window[clave]), clave)
    await pagina.keyboard.press('Escape')
    await juego.waitFor({ state: 'hidden' })
    await pagina.waitForFunction(clave => !window[clave], clave)
  }

  await pagina.goto(process.env.URL ?? 'http://localhost:4173/', { waitUntil: 'domcontentloaded' })
  await pagina.bringToFront()
  await pagina.waitForFunction(() => window.__inspeccion && window.__zonas && window.__pool && window.__ruta, null, { timeout: 60_000 })
  await pagina.evaluate(async () => { await document.fonts.ready })

  // #10: desde Gamer, la mesa ofrece jugar o viajar a Pool.
  await ir('gamer')
  await ofertaPool()
  await foto('10-oferta-pool')
  await sinPlaca(jugarPool.locator('xpath=..'), 'Oferta de Pool')
  await conSombra(jugarPool)
  await conSombra(irPool)
  await jugarPool.click()
  await cerrarJuego('Pool: bola ocho', '__juegoPool')
  await destino('gamer')
  await ofertaPool()
  await irPool.click()
  await destino('pool')

  // #11: buscar la zona proyectada de la PC gamer. Si el monitor o un mueble
  // tapa el centro de la caja, probar alrededor, en otras vistas si hace falta.
  const etiqueta = pagina.getByText('[Ir a Gamer]', { exact: true })
  const buscarGamer = async () => {
    const paso = Math.min(width, height) / 40
    const desplazamientos = [0, -1, 1, -2, 2, -3, 3]
    for (const lugar of ['pool', 'inicio', 'servicios', 'equipo', 'cocina']) {
      if (lugar !== 'pool') await ir(lugar)
      const centro = await pagina.evaluate(() => window.__zonas.enPantalla().find(z => z.lugar === 'gamer'))
      if (!centro?.delante) continue
      for (const dy of desplazamientos) {
        for (const dx of desplazamientos) {
          const punto = { x: centro.x + dx * paso, y: centro.y + dy * paso }
          if (!enPantalla(punto)) continue
          await pagina.mouse.move(punto.x, punto.y, { steps: 3 })
          await pagina.waitForTimeout(200)
          if (!(await pagina.evaluate(() => window.__zonas.senalada() === 'gamer'))) continue
          const caja = await etiqueta.boundingBox()
          if (caja && enPantalla(caja) && enPantalla({ x: caja.x + caja.width, y: caja.y + caja.height })) return punto
        }
      }
    }
    assert.fail('No apareció [Ir a Gamer] sobre la zona de la PC gamer')
  }
  const gamer = await buscarGamer()
  await foto('11-ir-a-gamer')
  await sinPlaca(etiqueta, 'Etiqueta de Gamer')
  await conSombra(etiqueta)
  await pagina.mouse.click(gamer.x, gamer.y)
  await destino('gamer')

  // Señal fija de RUTA 12: llegar tocando la zona y abrir el juego desde ella.
  const fija = pagina.getByRole('button', { name: /^jugar a ruta 12$/i }).and(pagina.locator('.ruta-oferta-fija'))
  await botonLugar('gamer').hover()
  await fija.waitFor({ state: 'visible' })
  await foto('12-gamer-fija')
  await sinPlaca(fija, 'Oferta fija de Gamer')
  await conSombra(fija)
  await fija.click()
  await cerrarJuego('RUTA 12: carreras', '__juegoRuta')
  await destino('gamer')
  assert.deepEqual(errores, [])
  console.log('Letreros sin placas y acciones verificadas')
} finally {
  await navegador.close()
}
