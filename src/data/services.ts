export interface Service {
  title: string
  description: string
  /** Cómo lo resolvemos: el párrafo largo de la tarjeta. */
  detail: string
  /** Qué incluye: lo concreto que se entrega. */
  incluye: string[]
}

export const services: Service[] = [
  {
    title: 'E-commerce',
    description: 'Tiendas online con catálogo, carrito y pagos.',
    detail:
      'Conectamos la tienda con tu stock y Mercado Pago. Desde el panel podés cargar productos, cambiar precios y gestionar cada pedido.',
    incluye: [
      'Catálogo y control de stock',
      'Cobros con Mercado Pago',
      'Panel de carga para el negocio',
      'Envíos y retiro en local',
    ],
  },
  {
    title: 'Software a medida',
    description: 'Sistemas de gestión pensados para tu operación.',
    detail:
      'Seguimos una operación con tu equipo, desde la primera consulta hasta el cierre. A partir de ese recorrido definimos qué datos necesita cada persona y qué tareas podemos automatizar.',
    incluye: [
      'Relevamiento de la operación',
      'Modelo de datos y migraciones',
      'Roles, permisos y auditoría',
      'Reportes y cierres',
    ],
  },
  {
    title: 'Integraciones',
    description: 'WhatsApp, facturación electrónica y automatizaciones.',
    detail:
      'Conectamos tus sistemas para que cargues los datos una sola vez. Una consulta de WhatsApp puede iniciar una venta y, al cerrarla, podés emitir la factura con ARCA.',
    incluye: [
      'WhatsApp Cloud API oficial',
      'Facturación ARCA con CAE',
      'Bots y respuestas automáticas',
      'Sincronización entre sistemas',
    ],
  },
  {
    title: 'Mantenimiento',
    description: 'Soporte y mejoras para sistemas en uso.',
    detail:
      'Monitoreamos el sistema, investigamos las alertas y publicamos mejoras en entregas cortas. También cuidamos los datos con copias de seguridad.',
    incluye: [
      'Publicaciones automatizadas',
      'Monitoreo y alertas',
      'Copias de seguridad y migraciones',
      'Mejoras por entregas cortas',
    ],
  },
]

/** Los tres pasos, del primer relevamiento a producción. */
export const proceso = [
  {
    titulo: 'Relevamiento',
    texto:
      'Recorremos el trabajo diario con tu equipo y acordamos qué resolver primero.',
  },
  {
    titulo: 'Construcción',
    texto:
      'Entregamos el sistema por partes. Quienes lo van a usar prueban cada avance y nos dicen qué ajustar.',
  },
  {
    titulo: 'Producción',
    texto:
      'Ponemos el sistema en marcha, acompañamos a tu equipo y seguimos su funcionamiento.',
  },
]

const email = 'otempresa@otempresa.com'

export const contact = {
  email,
  gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`,
  whatsapp: 'https://wa.me/5493624560824',
  linkedin: 'https://www.linkedin.com/company/ot-dev/',
  instagram: 'https://www.instagram.com/otdevr/',
}
