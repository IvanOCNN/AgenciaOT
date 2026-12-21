import { describe, expect, it } from 'vitest'
import { PACIENCIA, QUIETA, VIGILANCIA_INICIAL, colgada, leerAvances, leerAvancesModelos, progresoModelo, tic, vigilarDescarga } from './cargaColgada'
import type { Vigilancia } from './cargaColgada'

function correr(segundos: number, visible: boolean, avanzo: (s: number) => boolean, desde = VIGILANCIA_INICIAL) {
  let v: Vigilancia = desde
  for (let s = 0; s < segundos; s++) v = tic(v, visible, avanzo(s))
  return v
}

describe('la carga colgada', () => {
  it('los bytes de los personajes no disfrazan una descarga colgada del cuarto', () => {
    const cuarto = leerAvances()
    const modelos = leerAvancesModelos()
    const evento = new Event('progress') as ProgressEvent
    const vistos: ProgressEvent[] = []
    progresoModelo((e) => vistos.push(e))(evento)
    progresoModelo()(evento)
    expect(vistos).toEqual([evento])
    expect(leerAvancesModelos()).toBe(modelos + 2)
    expect(leerAvances()).toBe(cuarto)
  })

  it('una descarga quieta se rinde recién a la PACIENCIA', () => {
    expect(colgada(correr(PACIENCIA - 1, true, () => false))).toBe(false)
    expect(colgada(correr(PACIENCIA, true, () => false))).toBe(true)
  })

  it('una red lenta que avanza no se rinde nunca', () => {
    expect(colgada(correr(600, true, (s) => s % (QUIETA - 1) === 0))).toBe(false)
  })

  it('se rinde cuando se queda quieta, aunque antes haya avanzado', () => {
    const v = correr(PACIENCIA, true, (s) => s < PACIENCIA - QUIETA + 1)
    expect(colgada(v)).toBe(false)
    expect(colgada(correr(1, true, () => false, v))).toBe(true)
  })

  it('con la pestaña oculta no cuenta', () => {
    expect(correr(600, false, () => false)).toEqual(VIGILANCIA_INICIAL)
  })

  it('el aviso cuenta sólo los pedazos del estudio, una vez por cargador', () => {
    const pedidos: Array<(e: ProgressEvent) => void> = []
    const cargador = {
      load: (_url: string, _onLoad: unknown, onProgress?: (e: ProgressEvent) => void) => {
        if (onProgress) pedidos.push(onProgress)
      },
    }
    vigilarDescarga(cargador, '/cuarto.glb')
    vigilarDescarga(cargador, '/cuarto.glb')
    const antes = leerAvances()
    let llegaron = 0
    cargador.load('/cuarto.glb', null, () => llegaron++)
    cargador.load('/contorno.glb', null)
    for (const avisar of pedidos) avisar(new Event('progress') as ProgressEvent)
    expect(leerAvances() - antes).toBe(1)
    expect(llegaron).toBe(1)
  })
})
