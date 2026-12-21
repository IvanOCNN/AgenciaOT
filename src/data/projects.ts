export interface ProjectFeature {
  /** Nombre del icono. La libreria que lo dibuje es decision de la vista. */
  icon: string
  text: string
}

export interface Project {
  id: string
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
  /** Protagonista de la sección: queda fijo mientras el resto scrollea al lado. */
  featured?: boolean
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
    tagline: 'Toda la atención por WhatsApp, ordenada y auditada.',
    description:
      'CRM a medida sobre la API oficial de WhatsApp. El equipo atiende desde un inbox en tiempo real con asignación automática, y cada conversación se audita con IA contra el protocolo de venta del negocio.',
    features: [
      { icon: 'MessageSquare', text: 'Inbox de WhatsApp en tiempo real' },
      { icon: 'Bot', text: 'Auditoría de conversaciones con GPT-4o' },
      { icon: 'Users', text: 'Equipos, roles y presencia en vivo' },
      { icon: 'BarChart3', text: 'Embudo, seguimientos y reporte diario' },
    ],
    stack: ['Java 21', 'Spring Boot 3.5', 'React', 'TypeScript', 'PostgreSQL', 'Flyway', 'WebSocket', 'OpenAI', 'Railway', 'Cloudflare'],
    url: 'https://crmrequena.com',
    client: 'Repuestos Requena',
    featured: true,
    maqueta: 'requena',
    browserUrl: 'crmrequena.com',
  },
  {
    id: 'mobot',
    name: 'mobot',
    category: 'SaaS · CRM inmobiliario',
    accentColor: '#00E5A0',
    tagline: 'Cada consulta con dueño. Cada unidad con su estado real.',
    description:
      'CRM SaaS para inmobiliarias y desarrolladoras. Los leads de WhatsApp, correo, formularios y portales entran a una sola bandeja, se reparten solos y se siguen hasta la venta, con el inventario de unidades actualizado en vivo para todo el equipo.',
    // La portada del carrusel muestra las primeras cuatro.
    features: [
      { icon: 'Inbox', text: 'Bandeja única de leads con deduplicación' },
      { icon: 'CalendarClock', text: 'Reservas sin duplicados que vencen solas' },
      { icon: 'Kanban', text: 'Pipeline kanban y puntaje frío / tibio / caliente' },
      { icon: 'Building2', text: 'Grilla de unidades en tiempo real' },
      { icon: 'MessageSquare', text: 'WhatsApp por QR y correo en la ficha' },
      { icon: 'ListChecks', text: 'Tareas, «Mi día», reglas y secuencias' },
      { icon: 'Bot', text: 'IA que resume, puntúa y sugiere respuestas' },
      { icon: 'CreditCard', text: 'Planes, prueba de 14 días y cobro mensual' },
    ],
    stack: ['Java 25', 'Spring Boot 4', 'Spring Modulith', 'PostgreSQL + PostGIS', 'Row-Level Security', 'Flyway', 'Keycloak', 'Redis', 'WebSocket / STOMP', 'JobRunr', 'S3', 'Evolution API', 'React 19', 'TypeScript', 'Vite', 'Tailwind 4', 'TanStack Query', 'Playwright', 'GitHub Actions', 'Railway'],
    maqueta: 'mobot',
    browserUrl: 'mobot · Web',
  },
  {
    id: 'cadama',
    name: 'CADAMA',
    category: 'E-commerce · Ropa y bijouterie',
    accentColor: '#B8894A',
    tagline: 'Una tienda online tan confiable como el mostrador.',
    description:
      'Tienda online propia para un local de Resistencia, Chaco, con una clientela que compra poco por internet. Precio según la forma de pago, envíos por zona, cambios desde la web y un panel que la dueña maneja sola.',
    features: [
      { icon: 'CreditCard', text: 'Cuatro formas de pago con el precio final' },
      { icon: 'Truck', text: 'Envíos por código postal y gratis por zona' },
      { icon: 'RefreshCcw', text: 'Portal de cambios y devoluciones' },
      { icon: 'LayoutDashboard', text: 'Panel de pedidos, stock por talle y caja' },
      { icon: 'ShoppingBag', text: 'Carrito lateral con lo que falta para el envío gratis' },
      { icon: 'FileText', text: 'Datos para factura A con CUIT validado' },
    ],
    stack: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'PostgreSQL', 'Prisma', 'Mercado Pago', 'Railway', 'Cloudflare', 'Resend', 'Sentry'],
    client: 'CADAMA',
    maqueta: 'cadama',
    browserUrl: 'CADAMA · Tienda online',
  },
  {
    id: 'otpos',
    name: 'OTPOS',
    category: 'Desktop · POS + Facturación',
    accentColor: '#8B5CF6',
    tagline: 'Punto de venta y facturación electrónica.',
    description:
      'App de escritorio para negocios argentinos. POS completo con emisión de facturas A/B/C vía ARCA, impresión térmica y reportes de cierre de caja.',
    features: [
      { icon: 'ShoppingCart', text: 'POS con carrito y gestión de stock' },
      { icon: 'FileText', text: 'Facturas A/B/C con CAE vía ARCA' },
      { icon: 'Printer', text: 'Impresión térmica USB (ESC/POS)' },
      { icon: 'BarChart3', text: 'Reportes de cierre de caja' },
    ],
    stack: ['Electron', 'React', 'Vite', 'Tailwind', 'Express', 'Prisma', 'PostgreSQL', 'JWT'],
    browserUrl: 'OTPOS · Escritorio',
  },
]
