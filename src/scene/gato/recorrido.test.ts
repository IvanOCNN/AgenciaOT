import { describe, expect, it } from 'vitest'
import {
  altoDelPiso,
  ALTO_ALFOMBRA,
  armarHorario,
  ARRANQUE,
  DURACION,
  enLaCurva,
  estadoDelGato,
  EN_BUCLE,
  FUNDIDO,
  PARADAS,
  PASO,
  sDeParada,
  VELOCIDAD,
} from './recorrido'
import type { Clip } from './recorrido'

const h = armarHorario()

/** En qué postura empieza cada clip, para encadenarlos. */
const POSTURA: Record<Clip, (reves: boolean) => string> = {
  caminar: () => 'parado',
  parado: () => 'parado',
  estirarse: () => 'parado',
  sentarse: (r) => (r ? 'sentado' : 'parado'),
  sentado: () => 'sentado',
  lamerse: () => 'sentado',
  acostarse: (r) => (r ? 'echado' : 'sentado'),
  durmiendo: () => 'echado',
}
const vuelta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

describe('la curva del gato', () => {
  it('es continua y el rumbo nunca salta', () => {
    const ds = 0.01
    let antes = enLaCurva(h.curva, 0)
    for (let s = ds; s <= h.curva.largo + 1e-9; s += ds) {
      const l = enLaCurva(h.curva, s)
      expect(Math.hypot(l.x - antes.x, l.z - antes.z)).toBeLessThan(ds * 1.01)
      // A 1 cm por paso, el arco más cerrado (17 cm de radio) gira 3,4°.
      expect(Math.abs(vuelta(l.rumbo - antes.rumbo))).toBeLessThan(0.07)
      antes = l
    }
  })

  it('cierra: el final es el principio', () => {
    const a = enLaCurva(h.curva, 0)
    const b = enLaCurva(h.curva, h.curva.largo - 1e-9)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6)
  })

  it('cada parada cae sobre una recta de la curva', () => {
    for (const p of PARADAS) expect(() => sDeParada(h.curva, p)).not.toThrow()
  })
})

describe('el horario del gato', () => {
  it('se repite con su período', () => {
    for (const t of [3, 61.2, 140.7]) {
      const a = estadoDelGato(h, t)
      const b = estadoDelGato(h, t + h.periodo)
      expect(b.x).toBeCloseTo(a.x, 6)
      expect(b.z).toBeCloseTo(a.z, 6)
      expect(b.capas.length).toBe(a.capas.length)
      a.capas.forEach((c, i) => {
        expect(b.capas[i].clip).toBe(c.clip)
        expect(b.capas[i].tiempo).toBeCloseTo(c.tiempo, 9)
        expect(b.capas[i].peso).toBeCloseTo(c.peso, 9)
      })
    }
  })

  it('no pasa de la velocidad con la que las patas no patinan', () => {
    for (let t = 0; t < h.periodo; t += 0.05) expect(estadoDelGato(h, t).velocidad).toBeLessThanOrEqual(VELOCIDAD + 1e-6)
  })

  it('no se teletransporta: de un instante al siguiente se mueve lo que camina', () => {
    const dt = 0.05
    let antes = estadoDelGato(h, 0)
    for (let t = dt; t < h.periodo * 1.01; t += dt) {
      const e = estadoDelGato(h, t)
      expect(Math.hypot(e.x - antes.x, e.z - antes.z)).toBeLessThan(VELOCIDAD * dt * 1.05 + 1e-9)
      antes = e
    }
  })

  it('caminando, el ciclo del clip avanza con la distancia: un PASO por vuelta del clip', () => {
    const caminando = h.tramos.filter((t) => t.s0 !== undefined)
    expect(caminando.length).toBe(PARADAS.length)
    for (const tramo of caminando) {
      const dt = 0.02
      for (let t = tramo.t0 + 0.1; t < tramo.t1 - 0.1; t += 0.37) {
        const a = estadoDelGato(h, t)
        const b = estadoDelGato(h, t + dt)
        const metros = Math.hypot(b.x - a.x, b.z - a.z)
        const ciclo = (b.capas[0].tiempo - a.capas[0].tiempo + DURACION.caminar) % DURACION.caminar
        // Sobre un arco la cuerda es apenas más corta que lo recorrido.
        expect(ciclo).toBeCloseTo((metros / PASO) * DURACION.caminar, 3)
      }
    }
  })

  it('los pesos de los clips suman uno y los tiempos caen dentro de cada clip', () => {
    for (let t = 0; t < h.periodo; t += 0.1) {
      const { capas } = estadoDelGato(h, t)
      expect(capas.reduce((a, c) => a + c.peso, 0)).toBeCloseTo(1, 9)
      for (const c of capas) {
        expect(c.tiempo).toBeGreaterThanOrEqual(0)
        expect(c.tiempo).toBeLessThanOrEqual(DURACION[c.clip])
      }
    }
  })

  it('sale caminando desde Inicio y pasa más de tres cuartos de la vuelta en marcha', () => {
    const t = h.salidas[ARRANQUE]
    expect(estadoDelGato(h, t + .5).velocidad).toBeGreaterThan(.2)
    const a = estadoDelGato(h, t)
    const b = estadoDelGato(h, t + 5)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(.6)
    const caminando = h.tramos.filter(p => p.clip === 'caminar')
    expect(caminando.reduce((s, p) => s + p.t1 - p.t0, 0)).toBeGreaterThan(.75 * h.periodo)
  })

  it('frena y arranca en cada parada sin lamerse por su cuenta', () => {
    expect(h.tramos.some(t => t.clip === 'lamerse')).toBe(false)
    for (const p of PARADAS) {
      expect(h.salidas[p.id] - h.llegadas[p.id]).toBeLessThan(14)
      expect(p.programa[0].clip).toBe('parado')
      const final = h.tramos.find(t => t.t1 === h.salidas[p.id])!
      expect(final.clip).toBe('parado')
      expect(final.t1 - final.t0).toBeGreaterThanOrEqual(2 * FUNDIDO)
    }
    for (const tramo of h.tramos.filter((t) => t.s0 !== undefined)) {
      expect(estadoDelGato(h, tramo.t0 + 1e-6).velocidad).toBeLessThan(0.02)
      expect(estadoDelGato(h, tramo.t1 - 1e-6).velocidad).toBeLessThan(0.02)
    }
  })

  it('una transición que no da la vuelta termina donde empieza la que sigue', () => {
    // sentarse al derecho deja sentado; al revés, parado.
    for (let i = 0; i < h.tramos.length; i++) {
      const t = h.tramos[i]
      if (EN_BUCLE[t.clip]) continue
      const sig = h.tramos[(i + 1) % h.tramos.length]
      const final = estadoDelGato(h, t.t1 - 1e-6).capas[0]
      expect(final.tiempo).toBeCloseTo(t.reves ? 0 : DURACION[t.clip], 3)
      // Lo que sigue tiene que arrancar en la postura en que ésta termina.
      const termina = { sentarse: t.reves ? 'parado' : 'sentado', acostarse: t.reves ? 'sentado' : 'echado', estirarse: 'parado' }[t.clip as 'sentarse' | 'acostarse' | 'estirarse']
      expect(POSTURA[sig.clip](sig.reves), `${t.clip} → ${sig.clip}`).toBe(termina)
    }
  })
})

describe('el piso bajo el gato', () => {
  it('sube a la alfombra de a poco y se queda arriba', () => {
    expect(altoDelPiso({ x: -8, z: 4 })).toBe(0)
    expect(altoDelPiso({ x: 5.5, z: -2.5 })).toBeCloseTo(ALTO_ALFOMBRA, 9)
    let antes = altoDelPiso({ x: 3.5, z: -2 })
    for (let x = 3.5; x < 4.5; x += 0.01) {
      const a = altoDelPiso({ x, z: -2 })
      expect(Math.abs(a - antes)).toBeLessThan(0.0015)
      antes = a
    }
  })
})
