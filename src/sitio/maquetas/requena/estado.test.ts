import { describe, expect, it } from 'vitest'
import { conversaciones, embudo, respuestasRapidas } from '../../../data/maquetas/requena'
import { embudoVivo, estadoInicial, filtrarRapidas, hora, reducir } from './estado'

describe('maqueta de Requena', () => {
  it('abrir un chat lo marca leído', () => {
    const e = reducir(estadoInicial(conversaciones), { tipo: 'abrir', chat: 'c1' })
    expect(e.chats.find((c) => c.id === 'c1')!.sinLeer).toBe(0)
  })

  it('mandar un mensaje lo agrega, lo sube y avanza el reloj', () => {
    const e0 = estadoInicial(conversaciones, 12 * 60 + 59)
    const e = reducir(e0, { tipo: 'enviar', chat: 'c6', texto: '  hola  ' })
    const c6 = e.chats.find((c) => c.id === 'c6')!
    expect(c6.mensajes.at(-1)).toMatchObject({ de: 'vendedor', texto: 'hola', hora: '13:00' })
    expect(c6.orden).toBeGreaterThan(Math.max(...e0.chats.map((c) => c.orden)))
    expect(reducir(e0, { tipo: 'enviar', chat: 'c6', texto: '   ' })).toBe(e0)
  })

  it('un mensaje del cliente suma sin leer', () => {
    const e = reducir(estadoInicial(conversaciones), { tipo: 'enviar', chat: 'c2', texto: 'hola', de: 'cliente' })
    expect(e.chats.find((c) => c.id === 'c2')!.sinLeer).toBe(1)
  })

  it('cambiar la etapa mueve el embudo', () => {
    const e = reducir(estadoInicial(conversaciones), { tipo: 'etapa', chat: 'c5', etapa: 'Ganado' })
    const r = embudoVivo(embudo, e.chats)
    expect(r.Nuevo).toBe(embudo.Nuevo - 1)
    expect(r.Ganado).toBe(embudo.Ganado + 1)
  })

  it('las respuestas rápidas filtran por atajo y por título', () => {
    expect(filtrarRapidas(respuestasRapidas, '/env').map((r) => r.atajo)).toEqual(['envio', 'datos'])
    expect(filtrarRapidas(respuestasRapidas, '/')).toHaveLength(respuestasRapidas.length)
  })

  it('la hora da la vuelta a medianoche', () => {
    expect(hora(24 * 60 + 5)).toBe('00:05')
  })
})
