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
      'Integración con MercadoPago y medios locales, y un panel para cargar productos sin depender de nosotros. La tienda queda atada al stock real: lo que se vende es lo que hay.',
    incluye: [
      'Catálogo y control de stock',
      'Checkout con MercadoPago',
      'Panel de carga para el negocio',
      'Envíos y retiro en local',
    ],
  },
  {
    title: 'Software a medida',
    description: 'Sistemas de gestión pensados para tu operación.',
    detail:
      'Cuando ningún producto de estantería te sirve: relevamos cómo trabajás hoy y construimos exactamente eso. Primero el modelo de datos y los roles, después la pantalla.',
    incluye: [
      'Relevamiento de la operación',
      'Modelo de datos y migraciones',
      'Roles, permisos y auditoría',
      'Reportes y cierres',
    ],
  },
  {
    title: 'Integraciones',
    description: 'WhatsApp API, facturación ARCA, bots.',
    detail:
      'Conectamos lo que ya usás para que dejes de copiar datos a mano. La atención por WhatsApp queda registrada y la factura sale con CAE en el mismo acto.',
    incluye: [
      'WhatsApp Cloud API oficial',
      'Facturación ARCA con CAE',
      'Bots y respuestas automáticas',
      'Sincronización entre sistemas',
    ],
  },
  {
    title: 'Mantenimiento',
    description: 'Evolución de lo que ya está andando.',
    detail:
      'Deploys, monitoreo y mejoras continuas. El software no se termina el día que sale a producción: mientras esté prendido, alguien tiene que estar mirándolo.',
    incluye: [
      'Deploys y CI/CD',
      'Monitoreo y alertas',
      'Backups y migraciones',
      'Mejoras por entregas cortas',
    ],
  },
]

/** Los tres pasos, del primer relevamiento a producción. */
export const proceso = [
  {
    titulo: 'Relevamiento',
    texto:
      'Vemos cómo trabajás hoy y dónde se pierde el tiempo. De ahí sale el alcance.',
  },
  {
    titulo: 'Construcción',
    texto:
      'Entregas cortas, por piezas que se prueban sueltas, con la gente que las va a usar.',
  },
  {
    titulo: 'Producción',
    texto:
      'Sale a andar, se monitorea y se sigue mejorando. El soporte no termina con la entrega.',
  },
]

export const contact = {
  email: 'otempresa@otempresa.com',
  linkedin: 'https://www.linkedin.com/company/ot-dev/',
  instagram: 'https://www.instagram.com/otdevr/',
}
