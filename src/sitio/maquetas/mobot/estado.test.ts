import { describe, expect, it } from 'vitest'
import { leads, miDia, resumenTorre, unidades } from '../../../data/maquetas/mobot'
import { HORAS_RESERVA, estadoInicial, filtrarLeads, numeros, reducir, unidadDe } from './estado'

const inicio = () => estadoInicial(leads, unidades, miDia)

describe('maqueta de mobot', () => {
  it('la torre tiene 72 unidades y la tarjeta cuenta lo mismo que la grilla', () => {
    expect(unidades.filter((u) => u.torre === 'Torre A')).toHaveLength(72)
    expect(Object.values(resumenTorre).reduce((a, b) => a + b, 0)).toBe(72)
  })

  it('una reserva pasa el lead a Reserva y no se puede reservar dos veces', () => {
    const e1 = reducir(inicio(), { tipo: 'reservar', unidad: 'A-10E', lead: 'l1' })
    expect(unidadDe(e1, 'A-10E')).toMatchObject({ estado: 'reservada', reserva: { lead: 'l1', horas: HORAS_RESERVA } })
    expect(e1.leads.find((l) => l.id === 'l1')!.etapa).toBe('Reserva')
    expect(e1.actividad[0].texto).toContain('10E')
    // Otro asesor intenta lo mismo: no pasa nada.
    expect(reducir(e1, { tipo: 'reservar', unidad: 'A-10E', lead: 'l8', por: 'jr' })).toBe(e1)
  })

  it('liberar devuelve la unidad y el lead vuelve a negociar; vender sólo lo reservado', () => {
    const e1 = reducir(inicio(), { tipo: 'reservar', unidad: 'A-10E', lead: 'l1' })
    const e2 = reducir(e1, { tipo: 'liberar', unidad: 'A-10E' })
    expect(unidadDe(e2, 'A-10E')!.estado).toBe('disponible')
    expect(unidadDe(e2, 'A-10E')!.reserva).toBeUndefined()
    expect(e2.leads.find((l) => l.id === 'l1')!.etapa).toBe('Negociación')
    expect(reducir(e2, { tipo: 'vender', unidad: 'A-10E' })).toBe(e2)
    expect(unidadDe(reducir(e1, { tipo: 'vender', unidad: 'A-10E' }), 'A-10E')!.estado).toBe('vendida')
  })

  it('contestarle a un lead nuevo lo pasa a contactado y lo asigna', () => {
    const e = reducir(inicio(), { tipo: 'enviar', lead: 'l3', texto: '  hola  ' })
    const l3 = e.leads.find((l) => l.id === 'l3')!
    expect(l3).toMatchObject({ etapa: 'Contactado', asesor: 'va', sinLeer: 0 })
    expect(l3.mensajes.at(-1)).toMatchObject({ de: 'asesor', texto: 'hola', hora: '11:53' })
    const e0 = inicio()
    expect(reducir(e0, { tipo: 'enviar', lead: 'l3', texto: '   ' })).toBe(e0)
  })

  it('un mensaje del lead suma sin leer y lo deja por responder', () => {
    const e = reducir(inicio(), { tipo: 'enviar', lead: 'l4', texto: 'hola', de: 'lead' })
    expect(e.leads.find((l) => l.id === 'l4')!.sinLeer).toBe(1)
    expect(filtrarLeads(e.leads, 'responder').map((l) => l.id)).toContain('l4')
  })

  it('los filtros de la bandeja', () => {
    expect(filtrarLeads(leads, 'sinAsignar').every((l) => l.asesor === null)).toBe(true)
    expect(filtrarLeads(leads, 'mios').every((l) => l.asesor === 'va')).toBe(true)
    expect(filtrarLeads(leads, 'todos', 'quiroga').map((l) => l.id)).toEqual(['l1'])
    expect(filtrarLeads(leads, 'todos', '0412').map((l) => l.id)).toEqual(['l1'])
    expect(filtrarLeads(leads, 'todos', 'benitez').map((l) => l.id)).toEqual(['l3'])
  })

  it('los números del inicio siguen al estado', () => {
    const antes = numeros(inicio())
    const despues = numeros(reducir(inicio(), { tipo: 'tarea', tarea: 't4' }))
    const de = (n: typeof antes, k: string) => n.find((x) => x.nombre === k)!.valor
    expect(de(despues, 'Tareas abiertas')).toBe(de(antes, 'Tareas abiertas') - 1)
    expect(de(despues, 'Atrasadas')).toBe(de(antes, 'Atrasadas') - 1)
  })

  it('las unidades que nombran los leads existen', () => {
    for (const l of leads) if (l.unidad) expect(unidadDe(inicio(), l.unidad), l.unidad).toBeDefined()
  })
})
