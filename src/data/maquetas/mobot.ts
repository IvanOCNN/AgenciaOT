/**
 * Datos inventados para la maqueta de mobot, el CRM inmobiliario: la tarjeta
 * del carrusel y la demo de la ventana del proyecto. Nada sale del sistema
 * real: el desarrollo, la dirección, los asesores, los leads y sus teléfonos
 * son de mentira.
 */

export interface Asesor {
  nombre: string
  iniciales: string
}

export const asesores = {
  va: { nombre: 'Valeria Acosta', iniciales: 'VA' },
  jr: { nombre: 'Julián Romero', iniciales: 'JR' },
  pm: { nombre: 'Paula Maidana', iniciales: 'PM' },
} satisfies Record<string, Asesor>

export type IdAsesor = keyof typeof asesores

/** Quien tiene la sesión abierta: sus leads son «Mis leads». */
export const yo: IdAsesor = 'va'
export const usuario: Asesor = asesores[yo]

export const desarrollo = {
  nombre: 'Torre Ribera',
  direccion: 'Av. Costanera 840, Corrientes',
  entrega: '15/03/2028',
  unidades: 144,
  torres: ['Torre A', 'Torre B'] as const,
}

export type Torre = (typeof desarrollo.torres)[number]
export type EstadoUnidad = 'disponible' | 'reservada' | 'vendida' | 'bloqueada'
export type Ambientes = 'Monoambiente' | '2 ambientes' | '3 ambientes'

/** Las columnas de un piso: letra, orientación, tipo y precio de lista. */
export const columnas = [
  { letra: 'A', lado: 'Frente', tipo: '3 amb · 78 m²', ambientes: '3 ambientes', precio: 118_000 },
  { letra: 'B', lado: 'Frente', tipo: '2 amb · 56 m²', ambientes: '2 ambientes', precio: 86_000 },
  { letra: 'C', lado: 'Frente', tipo: 'Mono · 38 m²', ambientes: 'Monoambiente', precio: 59_000 },
  { letra: 'D', lado: 'Contrafrente', tipo: 'Mono · 38 m²', ambientes: 'Monoambiente', precio: 55_000 },
  { letra: 'E', lado: 'Contrafrente', tipo: '2 amb · 56 m²', ambientes: '2 ambientes', precio: 81_000 },
  { letra: 'F', lado: 'Contrafrente', tipo: '3 amb · 78 m²', ambientes: '3 ambientes', precio: 112_000 },
] satisfies Array<{ letra: string; lado: string; tipo: string; ambientes: Ambientes; precio: number }>

const CODIGO: Record<string, EstadoUnidad> = { d: 'disponible', r: 'reservada', v: 'vendida', b: 'bloqueada' }

/**
 * Los pisos de cada torre, de arriba para abajo: una letra por unidad y, para
 * las disponibles, cuántos leads la consultaron.
 */
const PISOS: Record<Torre, Array<[number, string, number[]]>> = {
  'Torre A': [
    [12, 'vvddrv', [0, 0, 9, 4, 0, 0]],
    [11, 'vdddvd', [0, 2, 6, 3, 0, 1]],
    [10, 'dvrddb', [3, 0, 0, 2, 5, 0]],
    [9, 'ddvddv', [1, 1, 0, 1, 2, 0]],
    [8, 'dddvdd', [2, 1, 1, 0, 1, 0]],
    [7, 'vdddrd', [0, 2, 1, 1, 0, 2]],
    [6, 'ddvddd', [1, 0, 0, 0, 0, 0]],
    [5, 'vdvddd', [0, 1, 0, 0, 1, 0]],
    [4, 'dvddvd', [1, 0, 0, 0, 0, 0]],
    [3, 'vddbdd', [0, 0, 1, 0, 0, 0]],
    [2, 'dvdddv', [0, 0, 0, 1, 0, 0]],
    [1, 'ddvddd', [0, 0, 0, 0, 0, 0]],
  ],
  'Torre B': [
    [12, 'ddddvd', [2, 1, 3, 0, 0, 1]],
    [11, 'dddddd', [1, 0, 2, 1, 1, 0]],
    [10, 'ddvddd', [0, 1, 0, 0, 2, 0]],
    [9, 'dddddd', [0, 0, 1, 0, 0, 1]],
    [8, 'dvdddd', [1, 0, 0, 0, 0, 0]],
    [7, 'dddddd', [0, 0, 0, 1, 0, 0]],
    [6, 'dddddb', [0, 0, 0, 0, 0, 0]],
    [5, 'dddddd', [0, 0, 0, 0, 0, 0]],
    [4, 'dddddd', [0, 0, 0, 0, 0, 0]],
    [3, 'dddddd', [0, 0, 0, 0, 0, 0]],
    [2, 'dddddd', [0, 0, 0, 0, 0, 0]],
    [1, 'dddddd', [0, 0, 0, 0, 0, 0]],
  ],
}

export interface Unidad {
  /** Único en el desarrollo: la torre va adelante. */
  id: string
  torre: Torre
  piso: number
  nombre: string
  tipo: string
  ambientes: Ambientes
  lado: string
  precio: number
  estado: EstadoUnidad
  consultas: number
  /** Si está reservada: para quién y cuántas horas le quedan. */
  reserva?: { lead: string | null; horas: number }
}

export const unidades: Unidad[] = desarrollo.torres.flatMap((torre) =>
  PISOS[torre].flatMap(([numero, estados, consultas]) =>
    [...estados].map((c, k): Unidad => {
      const col = columnas[k]
      const nombre = `${numero}${col.letra}`
      const estado = CODIGO[c]
      return {
        id: `${torre.at(-1)}-${nombre}`,
        torre,
        piso: numero,
        nombre,
        tipo: col.tipo,
        ambientes: col.ambientes,
        lado: col.lado,
        // Un 1% más por piso, como una lista de precios de verdad.
        precio: Math.round((col.precio * (1 + (numero - 1) * 0.01)) / 500) * 500,
        estado,
        consultas: consultas[k],
        ...(estado === 'reservada' ? { reserva: { lead: nombre === '12E' ? 'l5' : null, horas: nombre === '12E' ? 41 : 63 } } : {}),
      }
    }),
  ),
)

/** Las unidades de una torre por piso, de arriba para abajo. */
export function pisosDe(lista: Unidad[], torre: Torre) {
  return PISOS[torre].map(([numero]) => ({
    numero,
    unidades: lista.filter((u) => u.torre === torre && u.piso === numero),
  }))
}

/** Los pisos que se ven en la tarjeta del carrusel. */
export const pisos = pisosDe(unidades, 'Torre A')

export function contarEstados(lista: Unidad[], torre: Torre) {
  const r: Record<EstadoUnidad, number> = { disponible: 0, reservada: 0, vendida: 0, bloqueada: 0 }
  for (const u of lista) if (u.torre === torre) r[u.estado]++
  return r
}

export const resumenTorre = contarEstados(unidades, 'Torre A')

export const ETAPAS = ['Nuevo', 'Contactado', 'Visita agendada', 'Negociación', 'Reserva'] as const
export type Etapa = (typeof ETAPAS)[number]
export type Temperatura = 'Frío' | 'Tibio' | 'Caliente'
export type Origen = 'WhatsApp' | 'Instagram' | 'Zonaprop' | 'Formulario web' | 'Correo'

export interface Mensaje {
  de: 'lead' | 'asesor'
  texto: string
  hora: string
}

export interface Lead {
  id: string
  nombre: string
  telefono: string
  origen: Origen
  temperatura: Temperatura
  etapa: Etapa
  asesor: IdAsesor | null
  /** Hace cuánto entró. */
  hace: string
  /** La unidad que consultó, si ya eligió una: el id de `unidades`. */
  unidad?: string
  sinLeer?: number
  mensajes: Mensaje[]
}

/** El primer mensaje de quien escribe sin conversación cargada, según de dónde vino. */
const primero = (origen: Origen, hora: string): Mensaje[] => [
  {
    de: 'lead',
    hora,
    texto:
      origen === 'Zonaprop'
        ? 'Hola, vi la Torre Ribera en Zonaprop. ¿Me pasan precios de los monoambientes?'
        : origen === 'Correo'
          ? 'Buenas tardes, quisiera recibir la lista de precios y las formas de pago.'
          : origen === 'Formulario web'
            ? 'Completé el formulario de la web: me interesa un 3 ambientes al frente.'
            : 'Hola! ¿Qué departamentos les quedan disponibles en la torre?',
  },
]

export const leads: Lead[] = [
  {
    id: 'l1', nombre: 'Martina Quiroga', telefono: '549 379 000-0412', origen: 'WhatsApp', temperatura: 'Caliente', etapa: 'Negociación', asesor: 'va', hace: 'hace 2 h', unidad: 'A-10E', sinLeer: 2,
    mensajes: [
      { de: 'lead', texto: 'Hola! Vi la Torre Ribera en Instagram. ¿Les queda algún 2 ambientes con balcón?', hora: '10:02' },
      { de: 'asesor', texto: 'Hola Martina, soy Valeria. Sí: el 10E, contrafrente, 56 m² con balcón corrido. Te paso el plano.', hora: '10:05' },
      { de: 'lead', texto: '¿Se puede pagar una parte en cuotas en pesos?', hora: '10:11' },
      { de: 'asesor', texto: 'Sí, 30% de anticipo y el resto en 36 cuotas ajustadas por CAC. ¿Querés verlo el jueves?', hora: '10:14' },
      { de: 'lead', texto: 'Dale, el jueves a la tarde puedo. ¿Me la guardan hasta entonces?', hora: '10:31' },
    ],
  },
  {
    id: 'l2', nombre: 'Esteban Aguirre', telefono: '549 379 000-0458', origen: 'Zonaprop', temperatura: 'Tibio', etapa: 'Visita agendada', asesor: 'jr', hace: 'hace 1 día', unidad: 'A-12C',
    mensajes: [
      { de: 'lead', texto: 'Hola, vi el monoambiente del piso 12 en Zonaprop. ¿Tiene cochera?', hora: 'ayer' },
      { de: 'asesor', texto: 'Hola Esteban, la cochera se compra aparte, hay 20 en el subsuelo. ¿Te muestro el 12C hoy a las 18:30?', hora: 'ayer' },
      { de: 'lead', texto: 'Perfecto, ahí estoy.', hora: 'ayer' },
    ],
  },
  { id: 'l3', nombre: 'Lorena Benítez', telefono: '549 362 000-0471', origen: 'Instagram', temperatura: 'Frío', etapa: 'Nuevo', asesor: null, hace: 'hace 20 min', sinLeer: 1, mensajes: primero('Instagram', '11:48') },
  {
    id: 'l4', nombre: 'Facundo Ríos', telefono: '549 379 000-0503', origen: 'Formulario web', temperatura: 'Tibio', etapa: 'Contactado', asesor: 'pm', hace: 'hace 3 días',
    mensajes: [...primero('Formulario web', 'lun'), { de: 'asesor', texto: 'Hola Facundo, te mando la lista con los 3 ambientes al frente que quedan. ¿Buscás para vivir o invertir?', hora: 'lun' }],
  },
  {
    id: 'l5', nombre: 'Carla Gauna', telefono: '549 379 000-0529', origen: 'WhatsApp', temperatura: 'Caliente', etapa: 'Reserva', asesor: 'va', hace: 'hace 4 días', unidad: 'A-12E',
    mensajes: [
      { de: 'asesor', texto: 'Carla, ya quedó reservado el 12E a tu nombre hasta el lunes. Te mando el boleto para revisar.', hora: 'vie' },
      { de: 'lead', texto: 'Genial, gracias! El lunes paso con la seña.', hora: 'vie' },
    ],
  },
  { id: 'l6', nombre: 'Ramiro Toledo', telefono: '549 362 000-0547', origen: 'Correo', temperatura: 'Frío', etapa: 'Nuevo', asesor: 'jr', hace: 'hace 1 h', mensajes: primero('Correo', '11:05') },
  { id: 'l7', nombre: 'Sofía Medina', telefono: '549 379 000-0566', origen: 'Zonaprop', temperatura: 'Frío', etapa: 'Contactado', asesor: 'pm', hace: 'hace 6 días', mensajes: primero('Zonaprop', 'dom') },
  {
    id: 'l8', nombre: 'Gustavo Leiva', telefono: '549 379 000-0581', origen: 'WhatsApp', temperatura: 'Tibio', etapa: 'Negociación', asesor: 'jr', hace: 'hace 8 días', unidad: 'A-11C',
    mensajes: [
      { de: 'lead', texto: 'Me interesa el 11C pero el anticipo me queda alto.', hora: 'mié' },
      { de: 'asesor', texto: 'Gustavo, podemos bajar el anticipo al 20% con 48 cuotas. ¿Lo hablamos?', hora: 'mié' },
    ],
  },
  { id: 'l9', nombre: 'Noelia Sena', telefono: '549 362 000-0609', origen: 'Instagram', temperatura: 'Frío', etapa: 'Nuevo', asesor: null, hace: 'hace 3 h', sinLeer: 1, mensajes: primero('Instagram', '09:12') },
  {
    id: 'l10', nombre: 'Hernán Vallejos', telefono: '549 379 000-0623', origen: 'Formulario web', temperatura: 'Caliente', etapa: 'Visita agendada', asesor: 'va', hace: 'hace 2 días', unidad: 'A-9E',
    mensajes: [
      { de: 'lead', texto: 'Quiero ver el 9E con mi pareja, ¿puede ser hoy?', hora: 'ayer' },
      { de: 'asesor', texto: 'Sí Hernán, hoy a las 16 te espero en el showroom.', hora: 'ayer' },
    ],
  },
  { id: 'l11', nombre: 'Agustina Pereyra', telefono: '549 379 000-0640', origen: 'WhatsApp', temperatura: 'Tibio', etapa: 'Contactado', asesor: 'va', hace: 'hace 1 día', mensajes: primero('WhatsApp', 'ayer') },
  { id: 'l12', nombre: 'Diego Montenegro', telefono: '549 362 000-0655', origen: 'Zonaprop', temperatura: 'Frío', etapa: 'Nuevo', asesor: 'pm', hace: 'hace 5 h', mensajes: primero('Zonaprop', '07:40') },
]

/** Cuántos leads hay en cada etapa, contando los que no entran en la tarjeta. */
export const cuantosPorEtapa: Record<Etapa, number> = {
  Nuevo: 38,
  Contactado: 21,
  'Visita agendada': 6,
  Negociación: 4,
  Reserva: 3,
}

/** La conversación que muestra la tarjeta del carrusel. */
export const conversacion = leads[0].mensajes

/** Lo que la IA resume de cada conversación y lo que sugiere contestar. */
export const iaPorLead: Record<string, { resumen: string; sugerencia: string }> = {
  l1: {
    resumen: 'Busca 2 ambientes con balcón, le interesa el 10E. Pagaría 30% y cuotas. Pide reservar hasta la visita del jueves.',
    sugerencia: 'Te la reservo hasta el viernes a las 12 sin seña. ¿Te queda bien el jueves a las 18?',
  },
  l2: { resumen: 'Visita hoy 18:30 por el 12C. Preguntó por cochera: se vende aparte.', sugerencia: 'Esteban, te confirmo la visita de hoy a las 18:30. Si querés, te muestro también las cocheras.' },
  l3: { resumen: 'Primer contacto desde Instagram. No dijo qué busca.', sugerencia: 'Hola Lorena, soy Valeria de Torre Ribera. ¿Buscás para vivir o para invertir? ¿Cuántos ambientes?' },
  l4: { resumen: 'Quiere 3 ambientes al frente. Falta saber si es para vivir o invertir.', sugerencia: 'Facundo, ¿pudiste ver la lista? El 9A y el 8A son los 3 ambientes al frente con mejor precio.' },
  l5: { resumen: 'Reservó el 12E. Paga la seña el lunes.', sugerencia: 'Carla, te espero el lunes. Recordá traer el DNI para el boleto.' },
  l8: { resumen: 'Le interesa el 11C pero el anticipo le queda alto. Se le ofreció 20% y 48 cuotas. No responde hace 3 días.', sugerencia: 'Gustavo, ¿pudiste pensar lo del 20% de anticipo? Esta semana sale la lista nueva de precios.' },
  l10: { resumen: 'Visita hoy 16:00 por el 9E, viene con su pareja. Muy interesado.', sugerencia: 'Hernán, te espero hoy a las 16 en el showroom de la torre. ¡Nos vemos!' },
}

/** Lo que la IA dice si no hay nada cargado para ese lead. */
export const iaGenerica = {
  resumen: 'Pidió información general. Todavía no eligió unidad.',
  sugerencia: '¡Hola! Te paso la lista de precios de Torre Ribera. ¿Qué cantidad de ambientes buscás?',
}

export const ia = iaPorLead.l1

/** Lo que contesta cada lead la primera vez que le escriben en la demo. */
export const respuestasDelLead: Record<string, string> = {
  l1: 'Perfecto, el jueves a las 18 estoy. ¡Gracias por guardarla!',
  l2: 'Dale, me interesa ver las cocheras también.',
  l3: 'Para vivir, busco un 2 ambientes. ¿Qué precio tienen?',
  l4: 'Para vivir. ¿El 9A tiene balcón?',
  l6: 'Gracias, la reviso y les escribo.',
  l7: '¿Aceptan auto como parte de pago?',
  l8: 'Sí, me sirve. ¿Cuándo lo firmamos?',
  l9: 'Hola, ¿tienen monoambientes?',
  l10: '¡Ahí estaremos!',
  l11: 'Busco 3 ambientes, ¿qué piso me recomendás?',
  l12: 'Me interesa el monoambiente más barato.',
}

/** Lo que pasa solo en la grilla: otros asesores reservando y vendiendo. */
export const movimientosDeOtros: Array<{ unidad: string; estado: EstadoUnidad; asesor: IdAsesor }> = [
  { unidad: 'A-8B', estado: 'reservada', asesor: 'jr' },
  { unidad: 'B-11C', estado: 'reservada', asesor: 'pm' },
  { unidad: 'A-7F', estado: 'vendida', asesor: 'pm' },
  { unidad: 'B-12A', estado: 'reservada', asesor: 'jr' },
]

export const kpis = [
  { nombre: 'Leads abiertos', valor: 72, nota: '+9 esta semana' },
  { nombre: 'Sin contactar', valor: 5, nota: 'El más viejo, hace 3 h' },
  { nombre: 'Calientes', valor: 7, nota: '' },
  { nombre: 'Tareas abiertas', valor: 12, nota: '' },
  { nombre: 'Atrasadas', valor: 2, nota: '' },
  { nombre: 'Visitas (7 días)', valor: 9, nota: '' },
]

export interface Tarea {
  id: string
  hora: string
  texto: string
  hecha: boolean
  atrasada?: boolean
  lead?: string
}

export const miDia: Tarea[] = [
  { id: 't1', hora: '09:30', texto: 'Llamar a Facundo Ríos por la financiación', hecha: true, lead: 'l4' },
  { id: 't2', hora: '11:00', texto: 'Mandar el plano del 12C a Esteban Aguirre', hecha: true, lead: 'l2' },
  { id: 't3', hora: '15:00', texto: 'Confirmar la visita de Hernán Vallejos', hecha: false, lead: 'l10' },
  { id: 't4', hora: '17:30', texto: 'Seguimiento: Gustavo Leiva no contesta hace 3 días', hecha: false, atrasada: true, lead: 'l8' },
]

export const visitasDeHoy = [
  { hora: '16:00', lead: 'Hernán Vallejos', id: 'l10', unidad: '9E', asesor: 'va' as const },
  { hora: '18:30', lead: 'Esteban Aguirre', id: 'l2', unidad: '12C', asesor: 'jr' as const },
]
