/**
 * El titular, al pasar el mouse, se ve como un dibujo vectorial: cerca del
 * cursor el relleno se va y queda el contorno en puntos, enmarcado por tres
 * tiradores con sus coordenadas. Sale del "Vector Wordmark" de Originkit, que
 * era un shader con el texto hecho imagen. Acá el titular sigue siendo HTML: se
 * calan dos capas con `mask-image` y no hace falta otro contexto WebGL.
 */

const TIRADORES = 3
/** El lado de cada tirador, en px. */
const LADO = 109
/** La celda de la grilla a la que se enganchan, en px: más ancha que alta. */
const CELDA = { ancho: 216, alto: 130 }
/** Cuánto flota cada uno alrededor de su celda, en px, y a qué ritmo. */
const DERIVA = { x: 17, y: 5, ritmo: 1.3 }
/** Cuánto antes de tocar el titular empieza, en px. */
const MARGEN = 48
/** Lo que el lienzo de puntos sobresale del titular; el mismo número está en `.trazado-puntos`. */
const SOBRA = 8

type Punto = { x: number; y: number }

/**
 * Los tres centros de celda más cercanos al cursor, **sin contar la celda donde
 * está**: por eso los tiradores lo enmarcan en vez de taparlo.
 */
export function enganchar(x: number, y: number): Punto[] {
  const cx = Math.floor(x / CELDA.ancho)
  const cy = Math.floor(y / CELDA.alto)
  const centros: (Punto & { d: number })[] = []
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue
      const px = (cx + i + 0.5) * CELDA.ancho
      const py = (cy + j + 0.5) * CELDA.alto
      centros.push({ x: px, y: py, d: Math.hypot(px - x, py - y) })
    }
  return centros
    .sort((a, b) => a.d - b.d)
    .slice(0, TIRADORES)
    .map(({ x, y }) => ({ x, y }))
}

/** Dibuja el contorno punteado del titular, letra por letra donde el navegador la puso. */
function puntear(titular: HTMLElement, lienzo: HTMLCanvasElement) {
  const ctx = lienzo.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const caja = titular.getBoundingClientRect()
  lienzo.width = Math.ceil((caja.width + SOBRA * 2) * dpr)
  lienzo.height = Math.ceil((caja.height + SOBRA * 2) * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, SOBRA * dpr, SOBRA * dpr)

  const estilo = getComputedStyle(titular)
  const cuerpo = parseFloat(estilo.fontSize)
  ctx.font = `${estilo.fontWeight} ${cuerpo}px ${estilo.fontFamily}`
  const ascenso = ctx.measureText('H').fontBoundingBoxAscent

  const letras: [string, number, number][] = []
  const textos = document.createTreeWalker(titular, NodeFilter.SHOW_TEXT)
  const rango = document.createRange()
  for (let nodo = textos.nextNode(); nodo; nodo = textos.nextNode()) {
    const texto = nodo.textContent ?? ''
    for (let i = 0; i < texto.length; i++) {
      if (!texto[i].trim()) continue
      rango.setStart(nodo, i)
      rango.setEnd(nodo, i + 1)
      const r = rango.getBoundingClientRect()
      letras.push([texto[i].toUpperCase(), r.left - caja.left, r.top - caja.top + ascenso])
    }
  }

  // Rayas de largo cero con punta redonda: eso son los puntos.
  ctx.strokeStyle = estilo.color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(2, cuerpo * 0.016)
  ctx.setLineDash([0, Math.max(3.5, cuerpo * 0.03)])
  for (const l of letras) ctx.strokeText(...l)
  // Borrar el relleno deja sólo el borde de afuera: las letras de Helvena se
  // cruzan consigo mismas y si no se vería el cruce.
  ctx.globalCompositeOperation = 'destination-out'
  for (const l of letras) ctx.fillText(...l)
}

interface Piezas {
  /** Donde se escucha el mouse y se dibujan los tiradores. */
  zona: HTMLElement
  titular: HTMLElement
  puntos: HTMLCanvasElement
  tiradores: SVGSVGElement
}

export function trazar({ zona, titular, puntos, tiradores }: Piezas) {
  // Sin mouse no hay hover, y con movimiento reducido el titular queda quieto.
  if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return

  const capa = titular.parentElement ?? titular
  const lineas = tiradores.querySelector('path')
  const marcos = [...tiradores.querySelectorAll('rect')]
  const rotulos = [...tiradores.querySelectorAll('text')]

  let cursor: Punto | null = null
  const suave = { x: 0, y: 0 }
  /** De 0 a 1, cuánto del efecto está puesto. */
  let fuerza = 0
  let falta = true
  let pedido = 0
  let antes = 0
  let reloj = 0

  const cuadro = (ahora: number) => {
    const dt = antes ? Math.min(0.1, (ahora - antes) / 1000) : 0
    antes = ahora
    reloj += dt

    const z = zona.getBoundingClientRect()
    const t = titular.getBoundingClientRect()
    const cerca =
      cursor !== null &&
      cursor.x > t.left - MARGEN &&
      cursor.x < t.right + MARGEN &&
      cursor.y > t.top - MARGEN &&
      cursor.y < t.bottom + MARGEN

    if (cerca && cursor) {
      if (falta) {
        puntear(titular, puntos)
        falta = false
      }
      // Al entrar nace en el cursor; después lo sigue con un poco de demora.
      const paso = fuerza === 0 ? 1 : 1 - Math.exp(-12 * dt)
      suave.x += (cursor.x - z.left - suave.x) * paso
      suave.y += (cursor.y - z.top - suave.y) * paso
    }
    fuerza += ((cerca ? 1 : 0) - fuerza) * (1 - Math.exp(-9 * dt))

    if (!cerca && fuerza < 0.01) {
      fuerza = 0
      pedido = 0
      antes = 0
      capa.removeAttribute('data-trazado')
      tiradores.style.opacity = '0'
      return
    }

    capa.setAttribute('data-trazado', '')
    capa.style.setProperty('--tr', `${Math.min(340, z.width * 0.22) * fuerza}px`)
    capa.style.setProperty('--tx', `${suave.x + z.left - t.left}px`)
    capa.style.setProperty('--ty', `${suave.y + z.top - t.top}px`)
    tiradores.style.opacity = String(fuerza)

    if (cerca && cursor) {
      const centros = enganchar(cursor.x - z.left, cursor.y - z.top).map((c, i) => ({
        x: c.x + DERIVA.x * Math.sin(reloj * DERIVA.ritmo + i * 2.1),
        y: c.y + DERIVA.y * Math.sin(reloj * DERIVA.ritmo * 1.3 + i * 4.3),
      }))
      lineas?.setAttribute('d', `M${centros.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join('L')}Z`)
      centros.forEach((c, i) => {
        const x = (c.x - LADO / 2).toFixed(1)
        const y = (c.y - LADO / 2).toFixed(1)
        marcos[i]?.setAttribute('transform', `translate(${x} ${y})`)
        rotulos[i]?.setAttribute('transform', `translate(${x} ${y})`)
        const enPorciento = (v: number, total: number) => Math.round(Math.min(1, Math.max(0, v / total)) * 100)
        if (rotulos[i]) rotulos[i].textContent = `${enPorciento(c.x, z.width)}, ${enPorciento(c.y, z.height)}`
      })
    }
    pedido = requestAnimationFrame(cuadro)
  }

  const mover = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    cursor = { x: e.clientX, y: e.clientY }
    if (!pedido) pedido = requestAnimationFrame(cuadro)
  }
  const salir = () => {
    cursor = null
  }
  // Los puntos se dibujan recién con el primer hover, y de nuevo si cambió el tamaño.
  const cinta = new ResizeObserver(() => {
    falta = true
  })
  cinta.observe(titular)
  zona.addEventListener('pointermove', mover)
  zona.addEventListener('pointerleave', salir)

  return () => {
    cancelAnimationFrame(pedido)
    cinta.disconnect()
    zona.removeEventListener('pointermove', mover)
    zona.removeEventListener('pointerleave', salir)
    capa.removeAttribute('data-trazado')
    tiradores.style.opacity = '0'
  }
}
