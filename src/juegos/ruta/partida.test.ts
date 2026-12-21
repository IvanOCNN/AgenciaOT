import { describe, expect, it } from 'vitest'
import { LARGO, VUELTAS } from './carrera'
import { Partida } from './partida'

/** De a cuadros: avanzar() topea cada llamada en 0,1 s. */
function durante(p: Partida, segundos: number) {
  for (let t = 0; t < segundos - 1e-9; t += 1 / 60) p.avanzar(1 / 60)
}

describe('la partida', () => {
  it('arranca en el menú, con la carrera de muestra andando', () => {
    const p = new Partida()
    expect(p.fase).toBe('menu')
    durante(p, 6)
    expect(p.muestra.yo.pos).toBeGreaterThan(0)
    expect(p.enPantalla).toBe(p.muestra)
  })

  it('correr larga una carrera nueva y avisa', () => {
    const p = new Partida()
    let avisos = 0
    p.suscribir(() => avisos++)
    p.correr()
    expect(p.fase).toBe('carrera')
    expect(p.enPantalla).toBe(p.carrera)
    expect(avisos).toBe(1)
  })

  it('en pausa la carrera no avanza', () => {
    const p = new Partida()
    p.correr()
    durante(p, 4)
    p.pausar()
    const t = p.carrera.t
    const reloj = p.carrera.reloj
    durante(p, 1)
    expect(p.carrera.t).toBe(t)
    expect(p.carrera.reloj).toBe(reloj)
    p.seguir()
    durante(p, 0.5)
    expect(p.carrera.t).toBeGreaterThan(t)
    expect(p.carrera.reloj).toBeCloseTo(reloj + 0.5)
  })

  it('la carrera nueva reinicia el reloj del dibujo', () => {
    const p = new Partida()
    durante(p, 2)
    expect(p.muestra.reloj).toBeCloseTo(2)
    p.correr()
    expect(p.carrera.reloj).toBe(0)
    durante(p, 1)
    expect(p.carrera.t).toBe(0)
    expect(p.carrera.reloj).toBeCloseTo(1)
  })

  it('el volante va de a poco hacia lo que piden las teclas', () => {
    const p = new Partida()
    p.correr()
    p.apretar('tecla:arrowright', 'der')
    p.avanzar(1 / 60)
    expect(p.mandos.doblar).toBeGreaterThan(0)
    expect(p.mandos.doblar).toBeLessThan(0.2)
    durante(p, 0.5)
    expect(p.mandos.doblar).toBe(1)
  })

  it('el auto gira igual con cuadros de 30 y de 120 Hz', () => {
    const correr = (hz: number) => {
      const p = new Partida()
      p.correr()
      p.carrera.fase = 'corriendo'
      p.carrera.rivales = []
      p.carrera.yo.v = 40
      p.apretar('tecla:arrowright', 'der')
      for (let i = 0; i < hz / 2; i++) p.avanzar(1 / hz)
      return p.carrera.yo
    }
    const lento = correr(30)
    const rapido = correr(120)
    expect(lento.x).toBeCloseTo(rapido.x, 10)
    expect(lento.pos).toBeCloseTo(rapido.pos, 10)
  })

  it('un mando sigue mientras quede algo apretado', () => {
    const p = new Partida()
    p.apretar('tecla:arrowup', 'acelera')
    p.apretar('dedo:3', 'acelera')
    p.soltar('tecla:arrowup')
    expect(p.pedido.acelera).toBe(true)
    p.soltar('dedo:3')
    expect(p.pedido.acelera).toBe(false)
  })

  it('izquierda y derecha juntas se anulan', () => {
    const p = new Partida()
    p.apretar('tecla:arrowleft', 'izq')
    p.apretar('tecla:arrowright', 'der')
    expect(p.pedido.doblar).toBe(0)
  })

  it('con el dedo acelera solo, salvo frenando', () => {
    const p = new Partida()
    p.correr()
    p.usarDedo(true)
    p.avanzar(1 / 60)
    expect(p.mandos.acelera).toBe(true)
    p.apretar('dedo:1', 'frena')
    p.avanzar(1 / 60)
    expect(p.mandos.acelera).toBe(false)
  })

  it('soltar todo no deja nada apretado', () => {
    const p = new Partida()
    p.apretar('tecla:arrowleft', 'izq')
    p.apretar('tecla:arrowup', 'acelera')
    p.soltarTodo()
    expect(p.pedido).toEqual({ doblar: 0, acelera: false, frena: false })
    expect(p.mandos).toEqual({ doblar: 0, acelera: false, frena: false })
  })

  it('después de la llegada vienen los resultados y el mejor tiempo', () => {
    const p = new Partida()
    p.correr()
    durante(p, 3.2)
    p.carrera.rivales = []
    p.carrera.vueltas = [25, 50]
    p.carrera.t = 74
    p.carrera.yo.pos = LARGO * VUELTAS - 0.2
    p.carrera.yo.v = 40
    durante(p, 1)
    expect(p.carrera.fase).toBe('llegada')
    expect(p.fase).toBe('carrera')
    durante(p, 2)
    expect(p.fase).toBe('fin')
    expect(p.carrera.final).toBe(1)
    expect(p.mejor).toBeCloseTo(74, 0)
    expect(p.record).toBe(true)
  })
})

describe('al cambiar de pantalla', () => {
  it('correr de nuevo suelta lo que quedó apretado', () => {
    const p = new Partida()
    p.apretar('dedo:7', 'izq')
    p.correr()
    expect(p.pedido.doblar).toBe(0)
  })
})
