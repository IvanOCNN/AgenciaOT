import { describe, expect, it } from 'vitest'
import {
  ANCHO_AUTO,
  BORDE,
  CENTRIFUGA,
  GIRO,
  LARGO,
  LARGO_AUTO,
  PISTA,
  VMAX,
  VMAX_PASTO,
  VUELTAS,
  avanzar,
  cronometro,
  curvaEn,
  curvaPorVenir,
  distanciaEnPista,
  nuevaCarrera,
  piloto,
  puesto,
  tiemposDeVuelta,
  vueltaActual,
  type Carrera,
  type Mandos,
  type Rival,
} from './carrera'

const QUIETO: Mandos = { doblar: 0, acelera: false, frena: false }
const A_FONDO: Mandos = { doblar: 0, acelera: true, frena: false }

/** Larga y saca a los rivales del medio: para probar sólo el auto propio. */
function solo(): Carrera {
  const c = nuevaCarrera()
  avanzar(c, QUIETO, 0.1)
  for (let i = 0; i < 40; i++) avanzar(c, QUIETO, 0.1)
  c.rivales = []
  return c
}

/** avanzar() topea cada llamada en 0,1 s: para más, de a cuadros. */
function durante(c: Carrera, m: Mandos, segundos: number) {
  for (let t = 0; t < segundos - 1e-9; t += 1 / 60) avanzar(c, m, 1 / 60)
}

function correr(c: Carrera, mandos: (c: Carrera) => Mandos, segundos: number) {
  for (let t = 0; t < segundos && c.fase !== 'llegada'; t += 1 / 60) avanzar(c, mandos(c), 1 / 60)
}

describe('la ruta', () => {
  it('empieza y termina derecha, en la meta', () => {
    expect(PISTA[0]).toBe(0)
    expect(PISTA[LARGO - 1]).toBe(0)
  })

  it('las curvas entran de a poco', () => {
    for (let i = 1; i < LARGO; i++) expect(Math.abs(PISTA[i] - PISTA[i - 1])).toBeLessThan(0.06)
  })

  it('cualquier distancia cae en la ruta, también negativa', () => {
    expect(curvaEn(LARGO * 2 + 5)).toBe(PISTA[5])
    expect(curvaEn(-1)).toBe(PISTA[LARGO - 1])
  })

  it('interpola entre muestras y no salta al cambiar de tramo', () => {
    const i = PISTA.findIndex((v, k) => k > 0 && v > PISTA[k - 1] + 0.01)
    expect(curvaEn(i - 0.5)).toBeCloseTo((PISTA[i - 1] + PISTA[i]) / 2, 8)
    expect(curvaEn(i - LARGO - 0.5)).toBeCloseTo(curvaEn(i - 0.5), 8)
    expect(Math.abs(curvaEn(i - 0.001) - curvaEn(i + 0.001))).toBeLessThan(0.001)
  })
})

describe('la largada', () => {
  it('nadie se mueve hasta que se apaga el semáforo', () => {
    const c = nuevaCarrera()
    const eventos = []
    for (let i = 0; i < 28; i++) eventos.push(...avanzar(c, A_FONDO, 0.1))
    expect(c.fase).toBe('largada')
    expect(c.yo.pos).toBe(0)
    expect(c.rivales.every((r) => r.v === 0)).toBe(true)
    expect(eventos.filter((e) => e === 'cuenta')).toHaveLength(2)
    for (let i = 0; i < 4; i++) eventos.push(...avanzar(c, A_FONDO, 0.1))
    expect(c.fase).toBe('corriendo')
    expect(eventos).toContain('largada')
  })

  it('se sale último de ocho', () => {
    expect(puesto(nuevaCarrera())).toBe(8)
  })
})

describe('el auto', () => {
  it('acelera hasta el tope y no lo pasa', () => {
    const c = solo()
    c.yo.pos = 0
    for (let i = 0; i < 1200; i++) {
      c.yo.x = 0
      avanzar(c, A_FONDO, 1 / 60)
    }
    expect(c.yo.v).toBeGreaterThan(VMAX * 0.95)
    expect(c.yo.v).toBeLessThanOrEqual(VMAX)
  })

  it('frena', () => {
    const c = solo()
    c.yo.v = 40
    durante(c, { doblar: 0, acelera: false, frena: true }, 0.5)
    expect(c.yo.v).toBeLessThan(25)
  })

  it('en el pasto no pasa de su tope', () => {
    const c = solo()
    c.yo.v = VMAX
    c.yo.x = BORDE + 0.3
    for (let i = 0; i < 120; i++) avanzar(c, A_FONDO, 1 / 60)
    expect(c.yo.v).toBeLessThanOrEqual(VMAX_PASTO + 1e-6)
    expect(c.enPasto).toBe(true)
  })

  it('la curva lo tira para afuera', () => {
    const c = solo()
    // El medio de la curva más cerrada, a la derecha.
    const curva = PISTA.indexOf(Math.max(...PISTA))
    c.yo.pos = curva
    c.yo.v = VMAX
    c.yo.x = 0
    durante(c, A_FONDO, 0.2)
    expect(c.yo.x).toBeLessThan(-0.15)
  })

  it('doblando se compensa la curva', () => {
    const c = solo()
    // En la segunda curva a la derecha, más abierta que la cerrada.
    c.yo.pos = PISTA.findIndex((k) => k > 0.69) + 20
    expect(curvaEn(c.yo.pos)).toBeGreaterThan(0.69)
    c.yo.v = VMAX
    durante(c, { doblar: 1, acelera: true, frena: false }, 0.2)
    expect(c.yo.x).toBeGreaterThan(0)
  })

  it('en la curva más cerrada, a fondo, ni doblando todo se la sostiene', () => {
    expect(CENTRIFUGA * Math.max(...PISTA)).toBeGreaterThan(GIRO)
  })

  it('no pasa el alambrado', () => {
    const c = solo()
    c.yo.v = 30
    for (let i = 0; i < 300; i++) avanzar(c, { doblar: -1, acelera: true, frena: false }, 1 / 60)
    expect(c.yo.x).toBeGreaterThanOrEqual(-2)
  })

  it('un dt raro no rompe nada', () => {
    const c = solo()
    c.yo.v = 30
    avanzar(c, A_FONDO, -1)
    avanzar(c, A_FONDO, 50)
    expect(Number.isFinite(c.yo.pos) && Number.isFinite(c.yo.x) && Number.isFinite(c.yo.v)).toBe(true)
  })

  it('el volante conserva inercia breve al soltar y después recupera la estabilidad', () => {
    const c = solo()
    c.yo.v = 36
    durante(c, { ...A_FONDO, doblar: 1 }, 0.15)
    const giro = c.giro
    const x = c.yo.x
    durante(c, A_FONDO, 0.05)
    expect(c.giro).toBeGreaterThan(0)
    expect(c.giro).toBeLessThan(giro)
    expect(c.yo.x).toBeGreaterThan(x)
    durante(c, A_FONDO, 0.3)
    expect(c.giro).toBeLessThan(0.01)
  })

  it('el pasto tiene menos agarre que el asfalto a la misma velocidad', () => {
    const asfalto = solo()
    const pasto = solo()
    asfalto.yo.v = pasto.yo.v = 20
    const x = pasto.yo.x = 1.5
    const mando = { ...A_FONDO, doblar: -1 }
    durante(asfalto, mando, 0.12)
    durante(pasto, mando, 0.12)
    expect(Math.abs(pasto.yo.x - x)).toBeLessThan(Math.abs(asfalto.yo.x))
  })

  it('permite anticipar el frenado antes de una curva cerrada', () => {
    const inicio = PISTA.findIndex((v) => v > 0.85)
    expect(Math.abs(curvaEn(inicio - 16))).toBeLessThan(0.85)
    expect(Math.abs(curvaPorVenir(inicio - 16, 24))).toBeGreaterThan(0.85)
  })
})

describe('los choques', () => {
  it('darle de atrás a un rival frena y no lo atraviesa', () => {
    const c = solo()
    c.rivales = [{ pos: 101, x: 0, v: 30, base: 30, carril: 0, color: '#fff' }]
    c.yo.pos = 100
    c.yo.v = 55
    const eventos = avanzar(c, A_FONDO, 0.05)
    expect(eventos).toContain('choque')
    expect(c.yo.v).toBeLessThan(30)
    expect(c.yo.pos).toBeLessThanOrEqual(c.rivales[0].pos - LARGO_AUTO + 1e-6)
  })

  it('al costado no hay choque', () => {
    const c = solo()
    c.rivales = [{ pos: 100.5, x: 0.6, v: 30, base: 30, carril: 0.6, color: '#fff' }]
    c.yo.pos = 100
    c.yo.v = 30
    expect(avanzar(c, QUIETO, 1 / 60)).not.toContain('choque')
    expect(ANCHO_AUTO).toBeLessThan(0.6)
  })

  it('un rival trabado detrás del propio se abre de carril', () => {
    const c = solo()
    c.rivales = [{ pos: 97, x: 0, v: 40, base: 45, carril: 0, color: '#fff' }]
    c.yo.pos = 100
    c.yo.x = 0.1
    c.yo.v = 30
    durante(c, A_FONDO, 0.5)
    expect(Math.abs(c.rivales[0].x)).toBeGreaterThan(0.2)
  })

  it('un roce lateral no invierte el orden de los autos', () => {
    const c = solo()
    c.yo.pos = 80
    c.yo.v = 40
    c.rivales = [{ pos: 80.4, x: 0.36, v: 40, base: 40, carril: 0.36, color: '#fff' }]
    expect(avanzar(c, QUIETO, 1 / 120)).toContain('choque')
    expect(c.rivales[0].pos - c.yo.pos).toBeGreaterThan(0)
    expect(c.rivales[0].pos - c.yo.pos).toBeLessThan(LARGO_AUTO)
    expect(Math.abs(c.yo.x - c.rivales[0].x)).toBeGreaterThanOrEqual(ANCHO_AUTO)
  })

  it('el tráfico de otra vuelta está en la misma ruta física', () => {
    expect(distanciaEnPista(LARGO + 99, 100)).toBe(1)
    expect(distanciaEnPista(100, LARGO + 99)).toBe(-1)
    const c = solo()
    c.yo.pos = LARGO + 99
    c.yo.v = 50
    c.rivales = [{ pos: 100, x: 0, v: 30, base: 30, carril: 0, color: '#fff' }]
    expect(avanzar(c, A_FONDO, 0.05)).toContain('choque')
    expect(distanciaEnPista(c.yo.pos, c.rivales[0].pos)).toBeGreaterThanOrEqual(LARGO_AUTO - 1e-6)
    expect(puesto(c)).toBe(1)
  })

  it('los rivales mantienen la separación aunque se invierta el orden de actualización', () => {
    const rivales: Rival[] = [
      { pos: 100, x: 0, v: 57, base: 57, carril: 0, color: '#a' },
      { pos: 100 + LARGO_AUTO, x: 0, v: 5, base: 5, carril: 0, color: '#b' },
    ]
    const correr = (orden: Rival[]) => {
      const c = solo()
      c.yo.pos = 50
      c.rivales = orden.map((r) => ({ ...r }))
      avanzar(c, QUIETO, 1 / 120)
      const [atras, delante] = [...c.rivales].sort((a, b) => a.color.localeCompare(b.color))
      expect(distanciaEnPista(atras.pos, delante.pos)).toBeGreaterThanOrEqual(LARGO_AUTO - 1e-9)
      return [atras, delante]
    }
    expect(correr(rivales)).toEqual(correr([...rivales].reverse()))
  })

  it('resuelve en cadena tres rivales juntos, también si la fila cruza la meta', () => {
    const rivales: Rival[] = [
      { pos: LARGO - LARGO_AUTO, x: 0, v: 57, base: 57, carril: 0, color: '#a' },
      { pos: 0, x: 0, v: 40, base: 40, carril: 0, color: '#b' },
      { pos: LARGO_AUTO, x: 0, v: 5, base: 5, carril: 0, color: '#c' },
    ]
    const correr = (orden: Rival[]) => {
      const c = solo()
      c.yo.pos = 50
      c.rivales = orden.map((r) => ({ ...r }))
      avanzar(c, QUIETO, 1 / 120)
      const fila = [...c.rivales].sort((a, b) => a.color.localeCompare(b.color))
      for (let i = 1; i < fila.length; i++) {
        expect(distanciaEnPista(fila[i - 1].pos, fila[i].pos)).toBeGreaterThanOrEqual(LARGO_AUTO - 1e-9)
      }
      return fila
    }
    expect(correr(rivales)).toEqual(correr([rivales[2], rivales[0], rivales[1]]))
  })

  it('la grilla y los adelantamientos respetan la separación tras varios segundos', () => {
    const a = nuevaCarrera()
    const b = nuevaCarrera()
    b.rivales.reverse()
    const sortear = (c: Carrera) => [...c.rivales].sort((r, s) => r.color.localeCompare(s.color))
    let menorDistancia = Infinity
    for (let i = 0; i < 12 * 120; i++) {
      expect(avanzar(a, piloto(a), 1 / 120)).toEqual(avanzar(b, piloto(b), 1 / 120))
      const autos = [a.yo, ...a.rivales]
      for (let j = 0; j < autos.length; j++) {
        for (let k = j + 1; k < autos.length; k++) {
          if (Math.abs(autos[j].x - autos[k].x) >= ANCHO_AUTO) continue
          menorDistancia = Math.min(menorDistancia, Math.abs(distanciaEnPista(autos[j].pos, autos[k].pos)))
        }
      }
    }
    expect(menorDistancia).toBeGreaterThanOrEqual(LARGO_AUTO - 1e-9)
    expect(a.yo).toEqual(b.yo)
    expect(sortear(a)).toEqual(sortear(b))
    expect(b.rivales.map((r) => r.color)).toEqual([...a.rivales].reverse().map((r) => r.color))
  })
})

describe('las vueltas y el puesto', () => {
  it('cada cruce de meta cierra una vuelta', () => {
    const c = solo()
    c.yo.pos = LARGO - 1
    c.yo.v = 30
    expect(avanzar(c, A_FONDO, 0.1)).toContain('vuelta')
    expect(c.vueltas).toHaveLength(1)
    expect(vueltaActual(c)).toBe(2)
  })

  it('la última vuelta termina la carrera y congela el puesto', () => {
    const c = solo()
    c.rivales = [{ pos: 99999, x: 0, v: 50, base: 50, carril: 0, color: '#fff' }]
    c.vueltas = [20, 41]
    c.yo.pos = LARGO * VUELTAS - 0.5
    c.yo.v = 30
    expect(avanzar(c, A_FONDO, 0.1)).toContain('llegada')
    expect(c.fase).toBe('llegada')
    expect(c.final).toBe(2)
    c.rivales[0].pos = 0
    expect(puesto(c)).toBe(2)
    expect(tiemposDeVuelta(c)[0]).toBe(20)
  })

  it('el puesto cuenta a los que van adelante', () => {
    const c = nuevaCarrera()
    c.yo.pos = 6
    expect(puesto(c)).toBe(4)
  })

  it('manejando bien se termina la carrera y se pasa a rivales', () => {
    const c = nuevaCarrera()
    correr(c, piloto, 200)
    expect(c.fase).toBe('llegada')
    expect(c.vueltas).toHaveLength(VUELTAS)
    expect(c.final).toBeLessThan(8)
    // Cada vuelta, entre 20 y 40 segundos.
    for (const t of tiemposDeVuelta(c)) {
      expect(t).toBeGreaterThan(20)
      expect(t).toBeLessThan(40)
    }
  })

  it('sin doblar se termina en el pasto y más lento', () => {
    const bien = nuevaCarrera()
    const mal = nuevaCarrera()
    correr(bien, piloto, 30)
    correr(mal, () => A_FONDO, 30)
    expect(mal.yo.pos).toBeLessThan(bien.yo.pos * 0.8)
  })
})

describe('el cronómetro', () => {
  it('escribe minutos, segundos y centésimas', () => {
    expect(cronometro(83.456)).toBe('1:23.46')
    expect(cronometro(5)).toBe('0:05.00')
  })
})

describe('un choque justo en la meta', () => {
  it('no cuenta la vuelta dos veces', () => {
    const c = solo()
    c.yo.pos = LARGO - 0.2
    c.yo.v = 30
    avanzar(c, A_FONDO, 1 / 60)
    expect(c.vueltas).toHaveLength(1)
    // Lo tiran atrás de la meta y la vuelve a cruzar.
    c.yo.pos = LARGO - 0.5
    durante(c, A_FONDO, 0.2)
    expect(c.vueltas).toHaveLength(1)
  })
})
