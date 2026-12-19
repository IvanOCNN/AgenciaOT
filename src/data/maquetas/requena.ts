/**
 * Datos inventados para la maqueta del CRM de Repuestos Requena: la tarjeta
 * del carrusel y la ventana del proyecto. Nada sale del sistema real: nombres,
 * teléfonos, vehículos y montos son de mentira, y ningún vendedor es uno de
 * verdad.
 */

export interface Vendedor {
  id: string
  nombre: string
  iniciales: string
}

export const vendedores: Vendedor[] = [
  { id: 'lu', nombre: 'Lucía Benítez', iniciales: 'LB' },
  { id: 'ma', nombre: 'Marcos Ojeda', iniciales: 'MO' },
  { id: 'ro', nombre: 'Rocío Galarza', iniciales: 'RG' },
  { id: 'ni', nombre: 'Nicolás Ferreyra', iniciales: 'NF' },
  { id: 'ce', nombre: 'Cecilia Ruiz Díaz', iniciales: 'CR' },
]

export type Etapa = 'Nuevo' | 'Cotizando' | 'Presupuestado' | 'Ganado' | 'Perdido'
export type Provincia = 'Chaco' | 'Corrientes' | 'Formosa'

export interface Mensaje {
  de: 'cliente' | 'vendedor' | 'ia'
  texto: string
  hora: string
  /** Lo que la auditoría con IA dijo de este mensaje. */
  auditoria?: 'bien' | 'para corregir'
}

export interface Conversacion {
  id: string
  cliente: string
  telefono: string
  provincia: Provincia
  vendedor: string
  etapa: Etapa
  vehiculo: string
  sinLeer: number
  /** Desde Meta Ads. */
  ads?: boolean
  mensajes: Mensaje[]
}

export const conversaciones: Conversacion[] = [
  {
    id: 'c1',
    cliente: 'Hernán Sosa',
    telefono: '549 362 000-0100',
    provincia: 'Chaco',
    vendedor: 'lu',
    etapa: 'Cotizando',
    vehiculo: 'Fiat Palio 2012 1.4',
    sinLeer: 2,
    ads: true,
    mensajes: [
      { de: 'cliente', texto: 'Buenas, tienen kit de distribución para Palio 1.4 2012?', hora: '10:02' },
      { de: 'ia', texto: '¡Hola Hernán! Sí, tenemos en dos marcas. ¿Lo querés con bomba de agua?', hora: '10:02', auditoria: 'bien' },
      { de: 'cliente', texto: 'Sí, con bomba. Cuánto sale?', hora: '10:05' },
      { de: 'vendedor', texto: 'Te armo el presupuesto con las dos opciones y te lo mando ya.', hora: '10:07' },
    ],
  },
  {
    id: 'c2',
    cliente: 'Valeria Acosta',
    telefono: '549 379 000-0137',
    provincia: 'Corrientes',
    vendedor: 'ma',
    etapa: 'Presupuestado',
    vehiculo: 'Chevrolet Onix 2019',
    sinLeer: 0,
    mensajes: [
      { de: 'cliente', texto: 'Necesito pastillas de freno delanteras para Onix 2019', hora: '09:41' },
      { de: 'vendedor', texto: 'Te adjunto el presupuesto. 15% de descuento en efectivo o transferencia.', hora: '09:48', auditoria: 'bien' },
      { de: 'cliente', texto: 'Dale, paso a la tarde a buscarlas', hora: '09:52' },
    ],
  },
  {
    id: 'c3',
    cliente: 'Ramón Duarte',
    telefono: '549 370 000-0174',
    provincia: 'Formosa',
    vendedor: 'ro',
    etapa: 'Cotizando',
    vehiculo: 'Renault Kangoo 2008 1.6',
    sinLeer: 1,
    mensajes: [
      { de: 'cliente', texto: 'Hola, rulemanes traseros para Kangoo 2008?', hora: '11:15' },
      { de: 'vendedor', texto: 'Hola', hora: '11:58', auditoria: 'para corregir' },
      { de: 'cliente', texto: '?', hora: '12:20' },
    ],
  },
  {
    id: 'c4',
    cliente: 'Silvina Maidana',
    telefono: '549 362 000-0211',
    provincia: 'Chaco',
    vendedor: 'ni',
    etapa: 'Ganado',
    vehiculo: 'Volkswagen Gol Trend 2015',
    sinLeer: 0,
    ads: true,
    mensajes: [
      { de: 'cliente', texto: 'Ya hice la transferencia por los amortiguadores', hora: '08:30' },
      { de: 'vendedor', texto: '¡Gracias Silvina! Te los mandamos hoy por encomienda.', hora: '08:34', auditoria: 'bien' },
    ],
  },
  {
    id: 'c5',
    cliente: 'Gustavo Leiva',
    telefono: '549 362 000-0248',
    provincia: 'Chaco',
    vendedor: 'ce',
    etapa: 'Nuevo',
    vehiculo: 'Toyota Hilux 2017 2.8',
    sinLeer: 3,
    mensajes: [
      { de: 'cliente', texto: 'Buen día, filtro de gasoil y de aceite para Hilux 2.8', hora: '12:01' },
      { de: 'cliente', texto: 'Y si tienen el de aire también', hora: '12:01' },
      { de: 'cliente', texto: 'Hacen envíos a Charata?', hora: '12:03' },
    ],
  },
  {
    id: 'c6',
    cliente: 'Andrea Romero',
    telefono: '549 379 000-0285',
    provincia: 'Corrientes',
    vendedor: 'lu',
    etapa: 'Perdido',
    vehiculo: 'Peugeot 208 2020',
    sinLeer: 0,
    mensajes: [
      { de: 'cliente', texto: 'Al final lo conseguí en otro lado, gracias igual', hora: 'ayer' },
    ],
  },
]

/** El embudo de la bandeja: cuántas conversaciones hay en cada etapa. */
export const embudo: Record<Etapa, number> = {
  Nuevo: 21,
  Cotizando: 47,
  Presupuestado: 112,
  Ganado: 26,
  Perdido: 58,
}

export interface Presupuesto {
  hora: string
  cliente: string
  provincia: Provincia
  vehiculo: string
  detalle: string
  total: number
  vendedor: string
}

export const presupuestos: Presupuesto[] = [
  { hora: '18:12', cliente: 'Hernán Sosa', provincia: 'Chaco', vehiculo: 'Fiat Palio 2012 1.4', detalle: 'Kit de distribución con bomba de agua · N° 4120', total: 168_450, vendedor: 'lu' },
  { hora: '17:54', cliente: 'Valeria Acosta', provincia: 'Corrientes', vehiculo: 'Chevrolet Onix 2019', detalle: 'Pastillas de freno delanteras · N° 4119', total: 42_300, vendedor: 'ma' },
  { hora: '17:20', cliente: 'Marta Insaurralde', provincia: 'Chaco', vehiculo: 'Ford Ka 2016 1.5', detalle: 'Bujías y cables de encendido · N° 4118', total: 61_780, vendedor: 'ni' },
  { hora: '16:48', cliente: 'Diego Cabral', provincia: 'Formosa', vehiculo: 'Renault Sandero 2014', detalle: 'Embrague completo · N° 4117', total: 298_900, vendedor: 'ro' },
  { hora: '16:05', cliente: 'Pablo Quiroga', provincia: 'Chaco', vehiculo: 'Volkswagen Amarok 2018', detalle: 'Discos y pastillas delanteras · N° 4116', total: 214_600, vendedor: 'ce' },
  { hora: '15:31', cliente: 'Noelia Vera', provincia: 'Corrientes', vehiculo: 'Fiat Cronos 2021', detalle: 'Amortiguadores traseros · N° 4115', total: 187_250, vendedor: 'lu' },
]

/** El panel del día, arriba de todo. */
export const panelDelDia = {
  calientesEsperando: 3,
  chatsDemorados: 2,
  sinLeer: 6,
  respuestaPromedioMin: 18,
  presupuestosHoy: 41,
  sinSeguimiento: 5,
}

export interface Auditado {
  vendedor: string
  cumplimiento: number
  respuestaMin: number
  auditorias: number
}

/** La auditoría con IA, por vendedor. */
export const auditoria: Auditado[] = [
  { vendedor: 'ni', cumplimiento: 96, respuestaMin: 12, auditorias: 8 },
  { vendedor: 'lu', cumplimiento: 91, respuestaMin: 15, auditorias: 11 },
  { vendedor: 'ce', cumplimiento: 78, respuestaMin: 22, auditorias: 6 },
  { vendedor: 'ma', cumplimiento: 72, respuestaMin: 26, auditorias: 9 },
  { vendedor: 'ro', cumplimiento: 58, respuestaMin: 41, auditorias: 7 },
]

export const vendedor = (id: string) => vendedores.find((v) => v.id === id)!

/* Lo que sigue lo usa sólo la maqueta interactiva de la ventana. */

/** Más chats para la bandeja de la maqueta; la tarjeta usa sólo los de arriba. */
export const conversacionesExtra: Conversacion[] = [
  {
    id: 'c7',
    cliente: 'Javier Benítez',
    telefono: '549 362 000-0322',
    provincia: 'Chaco',
    vendedor: 'ma',
    etapa: 'Presupuestado',
    vehiculo: 'Ford Ranger 2016 3.2',
    sinLeer: 0,
    ads: true,
    mensajes: [
      { de: 'cliente', texto: 'Precio del radiador para Ranger 3.2?', hora: '08:12' },
      { de: 'ia', texto: 'Hola Javier, te paso el presupuesto: radiador de aluminio, $ 233.900. ¿Te lo reservo?', hora: '08:12', auditoria: 'bien' },
      { de: 'cliente', texto: 'Lo pienso y te aviso', hora: '08:40' },
    ],
  },
  {
    id: 'c8',
    cliente: 'Claudia Fernández',
    telefono: '549 379 000-0359',
    provincia: 'Corrientes',
    vendedor: 'ni',
    etapa: 'Nuevo',
    vehiculo: 'Fiat Strada 2018 1.4',
    sinLeer: 1,
    mensajes: [
      { de: 'cliente', texto: 'Hola! Tienen la bomba de nafta de la Strada?', hora: '12:10' },
    ],
  },
]

export interface RespuestaRapida {
  atajo: string
  titulo: string
  texto: string
}

export const respuestasRapidas: RespuestaRapida[] = [
  { atajo: 'hola', titulo: 'Saludo', texto: '¡Hola! Gracias por escribir a Repuestos Requena. ¿Para qué vehículo buscás el repuesto?' },
  { atajo: 'envio', titulo: 'Envíos', texto: 'Hacemos envíos a todo el NEA por encomienda. Sale en el día si confirmás antes de las 16.' },
  { atajo: 'pago', titulo: 'Medios de pago', texto: 'Aceptamos transferencia, efectivo y tarjeta. Con transferencia o efectivo tenés 15% de descuento.' },
  { atajo: 'datos', titulo: 'Datos para el envío', texto: 'Para el envío necesito: nombre, dirección, localidad, DNI y un celular de contacto.' },
  { atajo: 'horario', titulo: 'Horario', texto: 'Atendemos de lunes a viernes de 8 a 19 y los sábados de 8 a 13.' },
  { atajo: 'gracias', titulo: 'Cierre', texto: '¡Gracias por tu compra! Cualquier cosa escribinos por acá.' },
]

/** Lo que propone la IA para contestar el último mensaje de cada chat. */
export const sugerenciasIA: Record<string, string> = {
  c1: 'Hernán, el kit con bomba sale $ 168.450 en SKF y $ 131.200 en Dayco. ¿Cuál te reservo?',
  c2: 'Perfecto Valeria, te las dejamos separadas a tu nombre. Te esperamos hasta las 19.',
  c3: 'Perdón la demora, Ramón. Sí, tenemos rulemanes traseros para Kangoo 2008: $ 38.900 el par. ¿Te los mando?',
  c5: 'Buen día Gustavo, tenemos los tres filtros para Hilux 2.8. Sí, enviamos a Charata en el día. ¿Te armo el presupuesto?',
  c7: 'Javier, el precio te lo mantenemos hasta el viernes. ¿Querés que te lo reserve sin compromiso?',
  c8: '¡Hola Claudia! Sí, tenemos la bomba de nafta completa para Strada 1.4. ¿Es la versión con o sin aire?',
}

/** Lo que contesta un cliente después de que le escriben, para que la demo responda. */
export const respuestasDelCliente: Record<string, string> = {
  c1: 'Dale, la SKF. Paso mañana a la mañana',
  c2: 'Genial, gracias!',
  c3: 'Ahí sí, mandámelos. Cómo pago?',
  c4: 'Gracias a ustedes!',
  c5: 'Sí, armame el presupuesto con los tres',
  c6: 'Bueno, la próxima les consulto primero',
  c7: 'Dale, reservalo',
  c8: 'Con aire',
}

/** Mensajes que entran solos, de a uno, mientras la ventana está abierta. */
export const mensajesEntrantes: Array<{ chat: string; texto: string }> = [
  { chat: 'c4', texto: 'Me llegó el número de seguimiento, gracias' },
  { chat: 'c6', texto: 'Hola de nuevo, ahora necesito un espejo para el 208' },
  { chat: 'c7', texto: 'Cuánto tarda el envío a Resistencia?' },
  { chat: 'c2', texto: 'Llego en 20 minutos' },
  { chat: 'c5', texto: 'Alguien me lee?' },
]
