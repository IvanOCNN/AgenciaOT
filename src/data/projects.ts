export interface ProjectFeature {
  /** Nombre del icono. La libreria que lo dibuje es decision de la vista. */
  icon: string
  text: string
}

export type ProjectId = 'repuestos-requena' | 'mobot' | 'cadama'

export interface Project {
  id: ProjectId
  name: string
  category: string
  accentColor: string
  tagline: string
  description: string
  features: ProjectFeature[]
  stack: string[]
  url?: string
  /** Cliente para el que se construyó. Ausente = producto propio. */
  client?: string
  /**
   * Capturas reales, en public/img/proyectos/<id>/01.webp, 02.webp…: van de
   * fondo en la portada del carrusel y rotan cada 3 s. Sin ninguna, la portada
   * es sólo tipográfica.
   */
  images?: string[]
  /** Una maqueta dibujada en código (src/sitio/carrusel/maquetas/): sus pantallas rotan de fondo en lugar de `images`. */
  maqueta?: 'requena' | 'cadama' | 'mobot'
  /** URL que se muestra en la barra del mockup. */
  browserUrl: string
}

export const projects: Project[] = [
  {
    id: 'repuestos-requena',
    name: 'Repuestos Requena',
    category: 'CRM a medida · WhatsApp + IA',
    accentColor: '#10B981',
    tagline: 'Un solo WhatsApp para todo el equipo de ventas.',
    description:
      'El equipo atiende consultas, prepara presupuestos y sigue cada venta en una bandeja compartida. La IA revisa la atención según los criterios de Requena.',
    features: [
      { icon: 'MessageSquare', text: 'Bandeja compartida de WhatsApp' },
      { icon: 'Bot', text: 'Auditoría de conversaciones con IA' },
      { icon: 'Users', text: 'Un vendedor a cargo de cada chat' },
      { icon: 'BarChart3', text: 'Presupuestos y seguimiento de ventas' },
    ],
    stack: ['React', 'Spring Boot', 'PostgreSQL', 'WhatsApp Cloud API', 'WebSocket'],
    client: 'Repuestos Requena',
    images: ['/img/recorrido/repuestos-requena/conversaciones.webp'],
    browserUrl: 'Repuestos Requena · CRM privado',
  },
  {
    id: 'mobot',
    name: 'mobot',
    category: 'SaaS · CRM inmobiliario',
    accentColor: '#00E5A0',
    tagline: 'Cada consulta tiene un asesor y cada unidad muestra su disponibilidad en tiempo real.',
    description:
      'Un CRM para inmobiliarias y desarrolladoras que reúne las consultas de WhatsApp, correo y portales, las reparte entre asesores y mantiene las reservas al día.',
    // La portada del carrusel muestra las primeras cuatro.
    features: [
      { icon: 'Inbox', text: 'Consultas de todos los canales' },
      { icon: 'Building2', text: 'Disponibilidad por torre y piso' },
      { icon: 'CalendarClock', text: 'Reservas sin duplicados' },
      { icon: 'Kanban', text: 'Seguimiento de cada oportunidad' },
    ],
    stack: ['React', 'Spring Boot', 'PostgreSQL', 'PostGIS', 'Redis', 'WebSocket'],
    url: 'https://web-production-5216d6d6.up.railway.app/',
    images: ['/img/recorrido/mobot/torre.webp', '/img/recorrido/mobot/edificio.webp', '/img/recorrido/mobot/grilla.webp'],
    browserUrl: 'mobot · Web',
  },
  {
    id: 'cadama',
    name: 'CADAMA',
    category: 'E-commerce · Ropa y bijouterie',
    accentColor: '#B8894A',
    tagline: 'Del talle al envío, todo lo que necesitás saber antes de comprar.',
    description:
      'Una tienda de ropa y bijouterie de Resistencia con stock por talle, envíos por zona y precios según la forma de pago. El local administra los pedidos y cambios desde un panel propio.',
    features: [
      { icon: 'CreditCard', text: 'Precio final por forma de pago' },
      { icon: 'Truck', text: 'Envíos por código postal' },
      { icon: 'RefreshCcw', text: 'Portal de cambios y devoluciones' },
      { icon: 'LayoutDashboard', text: 'Panel de pedidos, stock por talle y caja' },
    ],
    stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'Prisma', 'Mercado Pago'],
    url: 'https://cadamafrontend-production.up.railway.app/',
    client: 'CADAMA',
    images: ['/img/recorrido/cadama/inicio.webp'],
    browserUrl: 'CADAMA · Tienda online',
  },
]
