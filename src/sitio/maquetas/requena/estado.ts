import type { Conversacion, Etapa, Mensaje } from '../../../data/maquetas/requena'

/** Lo que marca una persona sobre un mensaje auditado. */
export type Marca = 'bien' | 'para corregir'

export interface MensajeVivo extends Mensaje {
  id: string
  marca?: Marca
}

export interface Chat extends Omit<Conversacion, 'mensajes'> {
  mensajes: MensajeVivo[]
  /** Más alto, más arriba en la bandeja. */
  orden: number
  /** La etapa con que arrancó, para corregir el embudo. */
  etapaInicial: Etapa
  /** La sugerencia de la IA ya se usó o se descartó. */
  sugerenciaVista?: boolean
}

export interface Estado {
  chats: Chat[]
  /** El reloj de la demo, en minutos desde las 00:00. */
  minutos: number
  contador: number
}

export type Accion =
  | { tipo: 'abrir'; chat: string }
  | { tipo: 'enviar'; chat: string; texto: string; de?: 'vendedor' | 'cliente' }
  | { tipo: 'etapa'; chat: string; etapa: Etapa }
  | { tipo: 'marcar'; chat: string; mensaje: string; marca: Marca | undefined }
  | { tipo: 'sugerencia'; chat: string }

export const ETAPAS: Etapa[] = ['Nuevo', 'Cotizando', 'Presupuestado', 'Ganado', 'Perdido']

export const hora = (minutos: number) =>
  `${String(Math.floor(minutos / 60) % 24).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`

export function estadoInicial(conversaciones: Conversacion[], minutos = 12 * 60 + 24): Estado {
  const chats = conversaciones.map<Chat>((c, i) => ({
    ...c,
    etapaInicial: c.etapa,
    orden: conversaciones.length - i,
    mensajes: c.mensajes.map((m, j) => ({ ...m, id: `${c.id}-${j}` })),
  }))
  return { chats, minutos, contador: 0 }
}

const cambiar = (e: Estado, id: string, f: (c: Chat) => Chat): Chat[] =>
  e.chats.map((c) => (c.id === id ? f(c) : c))

export function reducir(e: Estado, a: Accion): Estado {
  switch (a.tipo) {
    case 'abrir':
      return { ...e, chats: cambiar(e, a.chat, (c) => (c.sinLeer ? { ...c, sinLeer: 0 } : c)) }
    case 'enviar': {
      const texto = a.texto.trim()
      if (!texto) return e
      const de = a.de ?? 'vendedor'
      const minutos = e.minutos + 1
      const contador = e.contador + 1
      const orden = Math.max(...e.chats.map((c) => c.orden)) + 1
      const chats = cambiar(e, a.chat, (c) => ({
        ...c,
        orden,
        sinLeer: de === 'cliente' ? c.sinLeer + 1 : 0,
        // La sugerencia sale una vez por chat: al contestar ya no hace falta.
        sugerenciaVista: de === 'vendedor' || c.sugerenciaVista,
        mensajes: [...c.mensajes, { id: `${c.id}-n${contador}`, de, texto, hora: hora(minutos) }],
      }))
      return { chats, minutos, contador }
    }
    case 'etapa':
      return { ...e, chats: cambiar(e, a.chat, (c) => ({ ...c, etapa: a.etapa })) }
    case 'marcar':
      return {
        ...e,
        chats: cambiar(e, a.chat, (c) => ({
          ...c,
          mensajes: c.mensajes.map((m) => (m.id === a.mensaje ? { ...m, marca: a.marca } : m)),
        })),
      }
    case 'sugerencia':
      return { ...e, chats: cambiar(e, a.chat, (c) => ({ ...c, sugerenciaVista: true })) }
  }
}

/** El embudo de la base, corrido por las etapas que se cambiaron en la demo. */
export function embudoVivo(base: Record<Etapa, number>, chats: Chat[]): Record<Etapa, number> {
  const r = { ...base }
  for (const c of chats) {
    if (c.etapa === c.etapaInicial) continue
    r[c.etapaInicial] -= 1
    r[c.etapa] += 1
  }
  return r
}

/** Las respuestas rápidas que calzan con lo escrito después de la barra. */
export function filtrarRapidas<T extends { atajo: string; titulo: string }>(lista: T[], escrito: string): T[] {
  const q = escrito.replace(/^\//, '').toLowerCase()
  return lista.filter((r) => r.atajo.startsWith(q) || r.titulo.toLowerCase().includes(q))
}
