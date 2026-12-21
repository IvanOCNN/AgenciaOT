import {
  asesores,
  contarEstados,
  yo,
  type EstadoUnidad,
  type Etapa,
  type IdAsesor,
  type Lead,
  type Tarea,
  type Temperatura,
  type Torre,
  type Unidad,
} from '../../../data/maquetas/mobot'

/** Lo que pasó, para la actividad del inicio. */
export interface Hecho {
  texto: string
  hora: string
}

export interface Estado {
  leads: Lead[]
  unidades: Unidad[]
  tareas: Tarea[]
  actividad: Hecho[]
  /** Minutos desde la medianoche: cada cosa que pasa lo corre uno. */
  reloj: number
}

/** Las horas que dura una reserva nueva antes de liberarse sola. */
export const HORAS_RESERVA = 72

export const estadoInicial = (leads: Lead[], unidades: Unidad[], tareas: Tarea[], reloj = 11 * 60 + 52): Estado => ({
  leads,
  unidades,
  tareas,
  actividad: [],
  reloj,
})

export const hora = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export type Accion =
  | { tipo: 'abrir'; lead: string }
  | { tipo: 'enviar'; lead: string; texto: string; de?: 'lead' | 'asesor' }
  | { tipo: 'mover'; lead: string; etapa: Etapa }
  | { tipo: 'asignar'; lead: string; asesor: IdAsesor | null }
  | { tipo: 'temperatura'; lead: string; temperatura: Temperatura }
  | { tipo: 'reservar'; unidad: string; lead: string | null; por?: IdAsesor }
  | { tipo: 'liberar'; unidad: string }
  | { tipo: 'vender'; unidad: string }
  | { tipo: 'tarea'; tarea: string }

const conLead = (e: Estado, id: string, f: (l: Lead) => Lead): Lead[] => e.leads.map((l) => (l.id === id ? f(l) : l))
const conUnidad = (e: Estado, id: string, f: (u: Unidad) => Unidad): Unidad[] => e.unidades.map((u) => (u.id === id ? f(u) : u))
const anotar = (e: Estado, texto: string): Pick<Estado, 'actividad' | 'reloj'> => ({
  actividad: [{ texto, hora: hora(e.reloj + 1) }, ...e.actividad].slice(0, 8),
  reloj: e.reloj + 1,
})
const nombreDe = (e: Estado, id: string | null) => e.leads.find((l) => l.id === id)?.nombre

export function reducir(e: Estado, a: Accion): Estado {
  switch (a.tipo) {
    case 'abrir':
      return { ...e, leads: conLead(e, a.lead, (l) => ({ ...l, sinLeer: 0 })) }

    case 'enviar': {
      const texto = a.texto.trim()
      if (!texto) return e
      const de = a.de ?? 'asesor'
      const reloj = e.reloj + 1
      return {
        ...e,
        reloj,
        leads: conLead(e, a.lead, (l) => ({
          ...l,
          mensajes: [...l.mensajes, { de, texto, hora: hora(reloj) }],
          sinLeer: de === 'lead' ? (l.sinLeer ?? 0) + 1 : 0,
          // Contestarle a un lead nuevo lo pasa a contactado.
          etapa: de === 'asesor' && l.etapa === 'Nuevo' ? 'Contactado' : l.etapa,
          asesor: de === 'asesor' && !l.asesor ? yo : l.asesor,
        })),
      }
    }

    case 'mover': {
      const l = e.leads.find((x) => x.id === a.lead)
      if (!l || l.etapa === a.etapa) return e
      return { ...e, leads: conLead(e, a.lead, (x) => ({ ...x, etapa: a.etapa })), ...anotar(e, `${l.nombre} pasó a ${a.etapa}`) }
    }

    case 'asignar':
      return { ...e, leads: conLead(e, a.lead, (l) => ({ ...l, asesor: a.asesor })) }

    case 'temperatura':
      return { ...e, leads: conLead(e, a.lead, (l) => ({ ...l, temperatura: a.temperatura })) }

    case 'reservar': {
      const u = e.unidades.find((x) => x.id === a.unidad)
      // Una unidad se reserva una sola vez: si no está disponible, no pasa nada.
      if (!u || u.estado !== 'disponible') return e
      const por = asesores[a.por ?? yo].nombre.split(' ')[0]
      const para = nombreDe(e, a.lead)
      return {
        ...e,
        unidades: conUnidad(e, a.unidad, (x) => ({ ...x, estado: 'reservada', reserva: { lead: a.lead, horas: HORAS_RESERVA } })),
        leads: a.lead ? conLead(e, a.lead, (l) => ({ ...l, etapa: 'Reserva', unidad: a.unidad, temperatura: 'Caliente' })) : e.leads,
        ...anotar(e, `${por} reservó el ${u.nombre} · ${u.torre}${para ? ` para ${para}` : ''}`),
      }
    }

    case 'liberar': {
      const u = e.unidades.find((x) => x.id === a.unidad)
      if (!u || u.estado !== 'reservada') return e
      const lead = u.reserva?.lead
      return {
        ...e,
        unidades: conUnidad(e, a.unidad, (x) => ({ ...x, estado: 'disponible', reserva: undefined })),
        // Quien la tenía vuelve a negociar.
        leads: lead ? conLead(e, lead, (l) => (l.etapa === 'Reserva' ? { ...l, etapa: 'Negociación' } : l)) : e.leads,
        ...anotar(e, `Se liberó el ${u.nombre} · ${u.torre}`),
      }
    }

    case 'vender': {
      const u = e.unidades.find((x) => x.id === a.unidad)
      if (!u || u.estado !== 'reservada') return e
      return {
        ...e,
        unidades: conUnidad(e, a.unidad, (x) => ({ ...x, estado: 'vendida' })),
        ...anotar(e, `Se vendió el ${u.nombre} · ${u.torre}${nombreDe(e, u.reserva?.lead ?? null) ? ` a ${nombreDe(e, u.reserva!.lead)}` : ''}`),
      }
    }

    case 'tarea':
      return { ...e, tareas: e.tareas.map((t) => (t.id === a.tarea ? { ...t, hecha: !t.hecha } : t)) }
  }
}

/** Lo que muestra el inicio, sacado del estado: cambia con lo que se hace. */
export function numeros(e: Estado, torre: Torre = 'Torre A') {
  const estados = contarEstados(e.unidades, torre)
  return [
    { nombre: 'Leads abiertos', valor: e.leads.length },
    { nombre: 'Sin contactar', valor: e.leads.filter((l) => l.etapa === 'Nuevo').length },
    { nombre: 'Calientes', valor: e.leads.filter((l) => l.temperatura === 'Caliente').length },
    { nombre: 'Tareas abiertas', valor: e.tareas.filter((t) => !t.hecha).length },
    { nombre: 'Atrasadas', valor: e.tareas.filter((t) => !t.hecha && t.atrasada).length, alerta: true },
    { nombre: `Disponibles · ${torre}`, valor: estados.disponible },
  ]
}

export type Filtro = 'todos' | 'responder' | 'mios' | 'sinAsignar' | 'calientes'

export const FILTROS: Array<{ id: Filtro; nombre: string }> = [
  { id: 'todos', nombre: 'Todos' },
  { id: 'responder', nombre: 'Por responder' },
  { id: 'mios', nombre: 'Mis leads' },
  { id: 'sinAsignar', nombre: 'Sin asignar' },
  { id: 'calientes', nombre: 'Calientes' },
]

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Los leads de la bandeja: por filtro y por nombre, teléfono u origen. */
export function filtrarLeads(lista: Lead[], filtro: Filtro, texto = '') {
  const q = sinTildes(texto.trim())
  const digitos = q.replace(/\D/g, '')
  return lista.filter((l) => {
    if (filtro === 'responder' && l.mensajes.at(-1)?.de !== 'lead') return false
    if (filtro === 'mios' && l.asesor !== yo) return false
    if (filtro === 'sinAsignar' && l.asesor !== null) return false
    if (filtro === 'calientes' && l.temperatura !== 'Caliente') return false
    if (!q) return true
    return sinTildes(`${l.nombre} ${l.origen}`).includes(q) || (digitos.length > 2 && l.telefono.replace(/\D/g, '').includes(digitos))
  })
}

export const unidadDe = (e: Estado, id: string | undefined) => e.unidades.find((u) => u.id === id)

/** Cuántos días u horas le quedan a una reserva, dicho como en el sistema. */
export const vence = (horas: number) => (horas > 48 ? `vence en ${Math.round(horas / 24)} días` : `vence en ${horas} h`)

export const COLOR_ESTADO: Record<EstadoUnidad, string> = {
  disponible: 'border-[#3a4b6e] bg-transparent hover:border-[#9fb0c9]',
  reservada: 'border-[#f2a33a] bg-[#f2a33a]/15 hover:bg-[#f2a33a]/25',
  vendida: 'border-transparent bg-[#45567a] hover:bg-[#51648b]',
  bloqueada: 'border-[#3a4b6e] bg-[#26344f] bg-[repeating-linear-gradient(135deg,transparent_0_6px,#3d4f74_6px_8px)]',
}
