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

  // Se comprueba el elemento, sus hijos y sus pseudoelementos.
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
  const conPlacaDeJuego = async rotulo => {
    const rgba = await rotulo.evaluate(nodo => {
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.fillStyle = getComputedStyle(nodo).backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      return [...ctx.getImageData(0, 0, 1, 1).data]
    })
    assert.deepEqual(rgba.slice(0, 3), [0, 0, 0], 'El fondo del juego debe ser negro')
    assert.ok(Math.abs(rgba[3] - 255 * .65) <= 1, 'El fondo del juego debe tener un 65 % de opacidad')
    await conSombra(rotulo)
  }

  const { width, height } = pagina.viewportSize()
  const enPantalla = ({ x, y }) => x > 0 && y > 0 && x < width && y < height
  const jugarPool = pagina.getByRole('button', { name: /^jugar al pool$/i }).and(pagina.locator('.pool-oferta'))
  const fijoPool = pagina.locator('.pool-oferta-fija')
  const fijoRuta = pagina.locator('.ruta-oferta-fija')
  const ofertaUnica = async clase => {
    const clases = await pagina.locator('[data-oferta]').evaluateAll(bs => bs.map(b => b.dataset.oferta))
    assert.deepEqual(clases, clase ? [clase] : [])
    assert.equal(await pagina.getByRole('button', { name: /^ir a (pool|gamer)$/i }).count(), 0)
  }
  const ofertaPool = async () => {
    await pagina.waitForFunction(() => window.__pool)
    const mesa = await pagina.evaluate(() => window.__pool.enPantalla())
    assert.ok(enPantalla(mesa), 'La mesa de pool debe quedar en cuadro desde Pool')
    await pagina.mouse.move(mesa.x, mesa.y, { steps: 3 })
    await pagina.waitForTimeout(250)
    const punto = await pagina.evaluate(() => window.__pool.enPantalla())
    assert.ok(enPantalla(punto), 'La mesa salió de cuadro antes del toque')
    await pagina.mouse.click(punto.x, punto.y)
    await jugarPool.waitFor({ state: 'visible' })
    await ofertaUnica('pool-oferta')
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
  await pagina.waitForFunction(() => window.__inspeccion && window.__zonas, null, { timeout: 60_000 })
  await pagina.evaluate(async () => { await document.fonts.ready })

  // #10: sólo se puede jugar en el lugar elegido en el menú.
  await ir('gamer')
  await pagina.waitForFunction(() => window.__ruta && !window.__pool)
  await ofertaUnica('ruta-oferta')
  await ir('pool')
  await pagina.waitForFunction(() => window.__pool && !window.__ruta)
  await fijoPool.waitFor({ state: 'visible' })
  await ofertaUnica('pool-oferta')
  await conPlacaDeJuego(fijoPool)
  await ofertaPool()
  await foto('10-oferta-pool')
  await conPlacaDeJuego(jugarPool)
  await jugarPool.click()
  await cerrarJuego('Pool: bola ocho', '__juegoPool')
  await destino('pool')
  await pagina.waitForFunction(() => document.activeElement?.dataset.oferta === 'pool-oferta')
  await ofertaUnica('pool-oferta')

  // #11: buscar la zona proyectada de los escritorios. Si un mueble tapa el
  // centro de la caja, probar alrededor, en otras vistas si hace falta.
  const etiqueta = pagina.getByText('[Ir a Equipo]', { exact: true })
  const buscarEquipo = async () => {
    const paso = Math.min(width, height) / 40
    const desplazamientos = [0, -1, 1, -2, 2, -3, 3]
    for (const lugar of ['pool', 'inicio', 'servicios', 'cocina', 'gamer']) {
      if (lugar !== 'pool') await ir(lugar)
      const centro = await pagina.evaluate(() => window.__zonas.enPantalla().find(z => z.lugar === 'equipo'))
      if (!centro?.delante) continue
      for (const dy of desplazamientos) {
        for (const dx of desplazamientos) {
          const punto = { x: centro.x + dx * paso, y: centro.y + dy * paso }
          if (!enPantalla(punto)) continue
          await pagina.mouse.move(punto.x, punto.y, { steps: 3 })
          await pagina.waitForTimeout(200)
          if (!(await pagina.evaluate(() => window.__zonas.senalada() === 'equipo'))) continue
          const caja = await etiqueta.boundingBox()
          if (caja && enPantalla(caja) && enPantalla({ x: caja.x + caja.width, y: caja.y + caja.height })) return punto
        }
      }
    }
    assert.fail('No apareció [Ir a Equipo] sobre la zona de los escritorios')
  }
  const equipo = await buscarEquipo()
  await foto('11-ir-a-equipo')
  await sinPlaca(etiqueta, 'Etiqueta de Equipo')
  await conSombra(etiqueta)
  await pagina.mouse.click(equipo.x, equipo.y)
  await destino('equipo')
  await ofertaUnica()

  // Señal fija de RUTA 12: llegar por el menú y abrir el juego desde ella.
  await ir('gamer')
  await botonLugar('gamer').hover()
  await fijoRuta.waitFor({ state: 'visible' })
  await ofertaUnica('ruta-oferta')
  await foto('12-gamer-fija')
  await conPlacaDeJuego(fijoRuta)
  await fijoRuta.click()
  await cerrarJuego('RUTA 12: carreras', '__juegoRuta')
  await destino('gamer')
  await pagina.waitForFunction(() => document.activeElement?.dataset.oferta === 'ruta-oferta')
  assert.deepEqual(errores, [])
  console.log('Letreros, placas de juegos y navegación verificados')
} finally {
  await navegador.close()
}
