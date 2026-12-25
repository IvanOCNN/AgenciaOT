import { t } from '../idioma'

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
    category: t('CRM a medida · WhatsApp + IA', 'Custom CRM · WhatsApp + AI', 'CRM sob medida · WhatsApp + IA'),
    accentColor: '#10B981',
    tagline: t(
      'Un solo WhatsApp para todo el equipo de ventas.',
      'One WhatsApp account for the entire sales team.',
      'Um só WhatsApp para toda a equipe de vendas.',
    ),
    description:
      t(
        'El equipo atiende consultas, prepara presupuestos y sigue cada venta en una bandeja compartida. La IA revisa la atención según los criterios de Requena.',
        'The team answers inquiries, prepares quotes and tracks each sale in a shared inbox. AI reviews the service against Requena’s own criteria.',
        'A equipe responde a consultas, prepara orçamentos e acompanha cada venda em uma caixa de entrada compartilhada. A IA avalia o atendimento com base nos critérios da Requena.',
      ),
    features: [
      { icon: 'MessageSquare', text: t(
        'Bandeja compartida de WhatsApp',
        'Shared WhatsApp inbox',
        'Caixa de entrada compartilhada do WhatsApp',
      ) },
      { icon: 'Bot', text: t('Auditoría de conversaciones con IA', 'AI conversation reviews', 'Auditoria de conversas com IA') },
      { icon: 'Users', text: t('Un vendedor a cargo de cada chat', 'One sales rep per chat', 'Um vendedor responsável por conversa') },
      { icon: 'BarChart3', text: t(
        'Presupuestos y seguimiento de ventas',
        'Quotes and sales follow-up',
        'Orçamentos e acompanhamento de vendas',
      ) },
    ],
    stack: ['React', 'Spring Boot', 'PostgreSQL', 'WhatsApp Cloud API', 'WebSocket'],
    client: 'Repuestos Requena',
    images: ['/img/recorrido/repuestos-requena/conversaciones.webp'],
    browserUrl: t('Repuestos Requena · CRM privado', 'Repuestos Requena · Private CRM', 'Repuestos Requena · CRM privado'),
  },
  {
    id: 'mobot',
    name: 'mobot',
    category: t('SaaS · CRM inmobiliario', 'SaaS · Real estate CRM', 'SaaS · CRM imobiliário'),
    accentColor: '#00E5A0',
    tagline: t(
      'Cada consulta tiene un asesor y cada unidad muestra su disponibilidad en tiempo real.',
      'Every inquiry has an agent. Every unit shows its availability in real time.',
      'Cada consulta tem um corretor responsável e cada unidade mostra sua disponibilidade em tempo real.',
    ),
    description:
      t(
        'Un CRM para inmobiliarias y desarrolladoras que reúne las consultas de WhatsApp, correo y portales, las reparte entre asesores y mantiene las reservas al día.',
        'A CRM for real estate agencies and developers that brings together inquiries from WhatsApp, email and listing sites, assigns them to agents and keeps reservations up to date.',
        'Um CRM para imobiliárias e incorporadoras que reúne consultas do WhatsApp, de e-mails e de portais imobiliários, distribui os contatos entre corretores e mantém as reservas em dia.',
      ),
    // La portada del carrusel muestra las primeras cuatro.
    features: [
      { icon: 'Inbox', text: t('Consultas de todos los canales', 'Inquiries from every channel', 'Consultas de todos os canais') },
      { icon: 'Building2', text: t('Disponibilidad por torre y piso', 'Availability by tower and floor', 'Disponibilidade por torre e andar') },
      { icon: 'CalendarClock', text: t('Reservas sin duplicados', 'No double bookings', 'Reservas sem duplicidade') },
      { icon: 'Kanban', text: t(
        'Seguimiento de cada oportunidad',
        'Tracking for every sales opportunity',
        'Acompanhamento de cada oportunidade',
      ) },
    ],
    stack: ['React', 'Spring Boot', 'PostgreSQL', 'PostGIS', 'Redis', 'WebSocket'],
    url: 'https://web-production-5216d6d6.up.railway.app/',
    images: ['/img/recorrido/mobot/torre.webp', '/img/recorrido/mobot/edificio.webp', '/img/recorrido/mobot/grilla.webp'],
    browserUrl: 'mobot · Web',
  },
  {
    id: 'cadama',
    name: 'CADAMA',
    category: t('E-commerce · Ropa y bijouterie', 'E-commerce · Clothing and jewelry', 'E-commerce · Roupas e bijuterias'),
    accentColor: '#B8894A',
    tagline: t(
      'Del talle al envío, todo lo que necesitás saber antes de comprar.',
      'From sizing to shipping, everything you need to know before you buy.',
      'Do tamanho ao frete, tudo o que você precisa saber antes de comprar.',
    ),
    description:
      t(
        'Una tienda de ropa y bijouterie de Resistencia con stock por talle, envíos por zona y precios según la forma de pago. El local administra los pedidos y cambios desde un panel propio.',
        'An online store for a clothing and jewelry shop in Resistencia, with stock by size, shipping by area and prices by payment method. The shop manages orders and exchanges from its own dashboard.',
        'Uma loja de roupas e bijuterias de Resistencia com estoque por tamanho, frete por região e preços por forma de pagamento. A equipe gerencia pedidos e trocas em um painel próprio.',
      ),
    features: [
      { icon: 'CreditCard', text: t('Precio final por forma de pago', 'Final price by payment method', 'Preço final por forma de pagamento') },
      { icon: 'Truck', text: t('Envíos por código postal', 'Shipping by postal code', 'Frete por código postal') },
      { icon: 'RefreshCcw', text: t('Portal de cambios y devoluciones', 'Exchanges and returns portal', 'Portal de trocas e devoluções') },
      { icon: 'LayoutDashboard', text: t(
        'Panel de pedidos, stock por talle y caja',
        'Orders, stock by size and cash register',
        'Painel de pedidos, estoque por tamanho e caixa',
      ) },
    ],
    stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'Prisma', 'Mercado Pago'],
    url: 'https://cadamafrontend-production.up.railway.app/',
    client: 'CADAMA',
    images: ['/img/recorrido/cadama/inicio.webp'],
    browserUrl: t('CADAMA · Tienda online', 'CADAMA · Online store', 'CADAMA · Loja virtual'),
  },
]
