import { describe, expect, it, vi } from 'vitest'
import { escucharInicio, volverAlInicio } from './saltos'
import { publicarSeccion, seccionActual } from './seccionActiva'

describe('Volver al estudio desde el logo', () => {
  it('elige el contenido de Inicio aunque no haya una escena montada', () => {
    publicarSeccion('equipo')
    volverAlInicio()
    expect(seccionActual()).toBe('inicio')
  })

  it('pide el encuadre inicial incluso desde un rincón que ya muestra Inicio', () => {
    publicarSeccion('inicio')
    const encuadrar = vi.fn()
    const dejarDeEscuchar = escucharInicio(encuadrar)
    volverAlInicio()
    expect(encuadrar).toHaveBeenCalledTimes(1)

    dejarDeEscuchar()
    volverAlInicio()
    expect(encuadrar).toHaveBeenCalledTimes(1)
  })
})
