import { describe, expect, it } from 'vitest'
import { anchoLibre, centroLibre, encuadre, escalaSinCorte, luzDelVuelo, oscuridad, pasoResorte, quieto, seguirVelo, vueloPoster } from './movimiento'
import type { Resorte } from './movimiento'

/** Corre el resorte `segundos` a pasos de `dt`, y guarda el camino. */
function correr(objetivo: number, omega: number, segundos: number, dt: number, desde: Resorte = { valor: 0, velocidad: 0 }) {
  let r = desde
  const camino = [r.valor]
  for (let t = 0; t < segundos; t += dt) {
    r = pasoResorte(r, objetivo, omega, dt)
    camino.push(r.valor)
  }
  return { r, camino }
}

describe('pasoResorte', () => {
  it('llega al objetivo sin pasarse: el vuelo no rebota contra la cámara', () => {
    const { r, camino } = correr(1, 8, 2, 1 / 60)
    expect(r.valor).toBeCloseTo(1, 4)
    expect(Math.max(...camino)).toBeLessThanOrEqual(1 + 1e-9)
    // Y nunca retrocede.
    for (let i = 1; i < camino.length; i++) expect(camino[i]).toBeGreaterThanOrEqual(camino[i - 1] - 1e-12)
  })

  it('da lo mismo a 30 que a 144 cuadros por segundo', () => {
    const lento = correr(1, 8, 0.3, 1 / 30).r.valor
    const rapido = correr(1, 8, 0.3, 1 / 144).r.valor
    // 0,3 s no cae justo en un cuadro de 144: la diferencia es la del último paso.
    expect(Math.abs(lento - rapido)).toBeLessThan(0.02)
  })

  it('un cuadro de 200 ms no lo hace explotar', () => {
    const { r } = correr(1, 8, 1, 0.2)
    expect(r.valor).toBeGreaterThan(0.9)
    expect(r.valor).toBeLessThanOrEqual(1)
  })

  it('vuelve con el mismo resorte, aunque lo agarre a mitad de camino', () => {
    const ida = correr(1, 8, 0.15, 1 / 60).r
    expect(ida.valor).toBeGreaterThan(0.1)
    expect(ida.velocidad).toBeGreaterThan(0)
    const { r, camino } = correr(0, 8, 2, 1 / 60, ida)
    expect(r.valor).toBeCloseTo(0, 4)
    expect(Math.min(...camino)).toBeGreaterThanOrEqual(-1e-9)
  })

  it('omega mayor llega antes', () => {
    expect(correr(1, 14, 0.2, 1 / 60).r.valor).toBeGreaterThan(correr(1, 8, 0.2, 1 / 60).r.valor)
  })
})

describe('quieto', () => {
  it('sólo cuando ya no queda nada que ver', () => {
    expect(quieto({ valor: 1, velocidad: 0 }, 1)).toBe(true)
    expect(quieto({ valor: 0.99, velocidad: 0 }, 1)).toBe(false)
    expect(quieto({ valor: 1, velocidad: 0.5 }, 1)).toBe(false)
  })
})

describe('oscuridad', () => {
  it('va de 0 a 1, y al ir se adelanta al vuelo', () => {
    expect(oscuridad(0)).toBe(0)
    expect(oscuridad(1)).toBe(1)
    expect(oscuridad(0.45)).toBe(1)
    expect(oscuridad(0.2)).toBeGreaterThan(0.2)
  })

  it('al volver la luz entra antes de que el objeto llegue', () => {
    expect(oscuridad(0.5, true)).toBeLessThan(oscuridad(0.5))
    expect(oscuridad(0.04, true)).toBe(0)
    expect(oscuridad(1, true)).toBe(1)
  })
})

describe('luzDelVuelo', () => {
  it('en la mesada, la del estudio; frente a la cámara, entera', () => {
    expect(luzDelVuelo(0)).toBeLessThan(0.5)
    expect(luzDelVuelo(1)).toBe(1)
    expect(luzDelVuelo(0.3)).toBeGreaterThan(luzDelVuelo(0.1))
  })
})

describe('encuadre', () => {
  it('ocupa la parte pedida de la altura de la pantalla', () => {
    const radio = 0.65
    const { distancia } = encuadre(75, 16 / 9, radio, 0.72, 0)
    const altoVisible = 2 * distancia * Math.tan((75 * Math.PI) / 360)
    expect((2 * radio) / altoVisible).toBeCloseTo(0.72, 6)
  })

  it('el corrimiento cae donde se pidió en pantalla', () => {
    const aspecto = 16 / 9
    const { distancia, x } = encuadre(75, aspecto, 0.65, 0.72, -0.25)
    const anchoMedio = distancia * Math.tan((75 * Math.PI) / 360) * aspecto
    expect(x / anchoMedio).toBeCloseTo(-0.25, 6)
  })

  it('en una ventana angosta y alta se aleja para no meterse bajo la ficha', () => {
    const radio = 0.65
    const aspecto = 1024 / 1200
    const libre = anchoLibre(1024, 400)
    const { distancia } = encuadre(75, aspecto, radio, 0.72, 0, libre)
    const anchoLibreMetros = libre * 2 * distancia * Math.tan((75 * Math.PI) / 360) * aspecto
    expect((2 * radio) / anchoLibreMetros).toBeCloseTo(0.72, 6)
    expect(distancia).toBeGreaterThan(encuadre(75, aspecto, radio, 0.72, 0).distancia)
  })

  it('con la ficha apoyada abajo sube al medio de lo libre y no la pisa', () => {
    const radio = 0.2
    const libreAlto = 0.6
    const { distancia, y } = encuadre(75, 390 / 565, radio, 0.72, 0, 1, libreAlto)
    const medio = distancia * Math.tan((75 * Math.PI) / 360)
    expect(y / medio).toBeCloseTo(1 - libreAlto, 6)
    expect((y - radio) / medio).toBeGreaterThan(1 - 2 * libreAlto)
    expect((y + radio) / medio).toBeLessThan(1)
  })

  it('con más FOV se acerca, para ocupar lo mismo', () => {
    expect(encuadre(100, 16 / 9, 0.65, 0.72, 0).distancia).toBeLessThan(encuadre(75, 16 / 9, 0.65, 0.72, 0).distancia)
  })
})

it('un objeto chico con lente ancha no cruza el plano de corte', () => {
  // El cubo de Rubik en un teléfono parado: 5 cm de radio a 7 de la cámara.
  const { distancia } = encuadre(98, 390 / 565, 0.052, 0.72, 0, 1, 0.65)
  expect(distancia - 0.052).toBeLessThan(0.1)
  const k = escalaSinCorte(distancia, 0.052, 0.1)
  expect((distancia - 0.052) * k).toBeGreaterThan(0.1)
  expect(escalaSinCorte(1, 0.2, 0.1)).toBe(1)
})

describe('centroLibre', () => {
  it('con la ficha de 400 en 1600, el medio de lo que queda', () => {
    // Lo libre va de -1 a 0,5 en NDC: su medio es -0,25.
    expect(centroLibre(1600, 400)).toBeCloseTo(-0.25)
  })

  it('no se va de la pantalla con una ficha enorme ni con ancho cero', () => {
    expect(centroLibre(500, 400)).toBe(-0.6)
    expect(centroLibre(0, 400)).toBe(0)
  })
})

it('el póster de cerca nunca se superpone al del estudio, incluso al invertir el viaje', () => {
  expect(vueloPoster(0)).toEqual({ oscuro: 0, viaje: 0 })
  expect(vueloPoster(1)).toEqual({ oscuro: 1, viaje: 1 })
  for (let i = 0; i <= 100; i++) {
    const { oscuro, viaje } = vueloPoster(i / 100)
    if (viaje > 0) expect(oscuro).toBe(1)
  }
})

describe('seguirVelo', () => {
  it('no salta cuando el vuelo da la vuelta a mitad de camino', () => {
    // Cerrar con progreso 0,3: la curva de vuelta da mucho menos negro que la de ida.
    const ida = oscuridad(0.3)
    const vuelta = oscuridad(0.3, true)
    expect(ida - vuelta).toBeGreaterThan(0.3)
    const siguiente = seguirVelo(ida, vuelta, 1 / 60)
    expect(ida - siguiente).toBeLessThan(0.2)
  })

  it('llega y se queda exacto, para que Post sepa que es negro entero', () => {
    let v = 0
    for (let i = 0; i < 60; i++) v = seguirVelo(v, 1, 1 / 60)
    expect(v).toBe(1)
  })
})
