import { t } from '../idioma'

export interface ProjectFeature {
  /** Nombre del icono. La libreria que lo dibuje es decision de la vista. */
  icon: string
  text: string
}

export type ProjectId = 'repuestos-requena' | 'mobot' | 'cadama'

export interface Captura {
  src: string
  alt: string
}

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
  /** El año en que se hizo. Sin confirmar no se muestra: no se inventa. */
  year?: string
  /** Las imágenes de su página, en orden: dos a la mitad y una entera. La primera es la de la lista. */
  gallery: Captura[]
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
    year: '2026',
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
    gallery: [
      { src: '/img/proyectos/repuestos-requena/01.webp', alt: t('Frente del local de Repuestos Requena', 'Repuestos Requena storefront', 'Fachada da loja Repuestos Requena') },
      { src: '/img/proyectos/repuestos-requena/02.webp', alt: t('Bandeja compartida de conversaciones de WhatsApp', 'Shared inbox of WhatsApp conversations', 'Caixa de entrada compartilhada de conversas do WhatsApp') },
      { src: '/img/proyectos/repuestos-requena/03.webp', alt: t('Auditoría de la atención con los hallazgos de la IA', 'Customer service audit with AI findings', 'Auditoria do atendimento com os achados da IA') },
      { src: '/img/proyectos/repuestos-requena/04.webp', alt: t('Contactos con su etapa y su vendedor', 'Contacts with their stage and salesperson', 'Contatos com a etapa e o vendedor') },
      { src: '/img/proyectos/repuestos-requena/05.webp', alt: t('Seguimientos programados por vendedor', 'Scheduled follow-ups by salesperson', 'Acompanhamentos programados por vendedor') },
      { src: '/img/proyectos/repuestos-requena/06.webp', alt: t('Respuestas rápidas del equipo', 'The team’s quick replies', 'Respostas rápidas da equipe') },
    ],
    images: ['/img/recorrido/repuestos-requena/conversaciones.webp'],
    browserUrl: t('Repuestos Requena · CRM privado', 'Repuestos Requena · Private CRM', 'Repuestos Requena · CRM privado'),
  },
  {
    id: 'mobot',
    name: 'mobot',
    year: '2026',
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
    gallery: [
      { src: '/img/recorrido/mobot/torre.webp', alt: t('Portada con la disponibilidad de una torre', 'Home screen with tower availability', 'Início com a disponibilidade de uma torre') },
      { src: '/img/recorrido/mobot/bandeja.webp', alt: t('Bandeja con las consultas de todos los canales', 'Inbox with inquiries from every channel', 'Caixa de entrada com consultas de todos os canais') },
      { src: '/img/recorrido/mobot/grilla.webp', alt: t('Inventario de unidades piso por piso', 'Unit inventory floor by floor', 'Estoque de unidades andar por andar') },
      { src: '/img/recorrido/mobot/leads.webp', alt: t('Interesados, chat y ficha de una clienta', 'Leads, chat and customer profile', 'Interessados, conversa e ficha de uma cliente') },
      { src: '/img/recorrido/mobot/edificio.webp', alt: t('Sección para desarrolladoras', 'Section for developers', 'Seção para incorporadoras') },
    ],
    images: ['/img/recorrido/mobot/torre.webp', '/img/recorrido/mobot/edificio.webp', '/img/recorrido/mobot/grilla.webp'],
    browserUrl: 'mobot · Web',
  },
  {
    id: 'cadama',
    name: 'CADAMA',
    year: '2026',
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
    gallery: [
      { src: '/img/proyectos/cadama/01.webp', alt: t('Portada de la tienda', 'Store home page', 'Página inicial da loja') },
      { src: '/img/proyectos/cadama/02.webp', alt: t('Catálogo de remeras', 'T-shirt catalog', 'Catálogo de camisetas') },
      { src: '/img/proyectos/cadama/03.webp', alt: t('Ficha de un producto con sus talles', 'Product page with sizes', 'Página de um produto com os tamanhos') },
      { src: '/img/proyectos/cadama/04.webp', alt: t('Carrito abierto sobre la tienda', 'Cart open over the store', 'Carrinho aberto sobre a loja') },
      { src: '/img/proyectos/cadama/05.webp', alt: t('Datos de envío y resumen de la compra', 'Shipping details and order summary', 'Dados de entrega e resumo da compra') },
    ],
    images: ['/img/recorrido/cadama/inicio.webp'],
    browserUrl: t('CADAMA · Tienda online', 'CADAMA · Online store', 'CADAMA · Loja virtual'),
  },
]
