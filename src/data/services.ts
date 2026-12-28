import { t } from '../idioma'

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
    description: t(
      'Tiendas online con catálogo, carrito y pagos.',
      'Online stores with a catalog, shopping cart and payments.',
      'Lojas virtuais com catálogo, carrinho e pagamentos.',
    ),
    detail:
      t(
        'Conectamos la tienda con tu stock y Mercado Pago. Desde el panel podés cargar productos, cambiar precios y gestionar cada pedido.',
        'We connect your store to your inventory and Mercado Pago. You can add products, update prices and manage orders from the dashboard.',
        'Integramos sua loja ao estoque e ao Mercado Pago. Pelo painel, você pode cadastrar produtos, alterar preços e gerenciar cada pedido.',
      ),
    incluye: [
      t('Catálogo y control de stock', 'Product catalog and inventory management', 'Catálogo e controle de estoque'),
      t('Cobros con Mercado Pago', 'Payments with Mercado Pago', 'Pagamentos com Mercado Pago'),
      t('Panel de carga para el negocio', 'Store management dashboard', 'Painel de cadastro de produtos'),
      t('Envíos y retiro en local', 'Shipping and in-store pickup', 'Entrega e retirada na loja'),
    ],
  },
  {
    title: t('Software a medida', 'Custom software', 'Software sob medida'),
    description: t(
      'Sistemas de gestión pensados para tu operación.',
      'Management software built around your workflow.',
      'Sistemas de gestão pensados para a sua operação.',
    ),
    detail:
      t(
        'Seguimos una operación con tu equipo, desde la primera consulta hasta el cierre. A partir de ese recorrido definimos qué datos necesita cada persona y qué tareas podemos automatizar.',
        'We follow a sale with your team from the first inquiry to the close. Together, we identify what information each person needs and which tasks we can automate.',
        'Acompanhamos uma venda com sua equipe, do primeiro contato ao fechamento. Assim, identificamos quais dados cada pessoa precisa consultar e quais tarefas podemos automatizar.',
      ),
    incluye: [
      t('Relevamiento de la operación', 'Workflow analysis', 'Mapeamento de processos'),
      t('Modelo de datos y migraciones', 'Data modeling and migrations', 'Modelagem e migração de dados'),
      t('Roles, permisos y auditoría', 'Roles, permissions and audit logs', 'Perfis, permissões e auditoria'),
      t('Reportes y cierres', 'Reports and period-end closing', 'Relatórios e fechamentos'),
    ],
  },
  {
    title: t('Integraciones', 'Integrations', 'Integrações'),
    description: t(
      'WhatsApp, facturación electrónica y automatizaciones.',
      'WhatsApp, electronic invoicing and automation.',
      'WhatsApp, emissão de notas fiscais eletrônicas e automações.',
    ),
    detail:
      t(
        'Conectamos tus sistemas para que cargues los datos una sola vez. Una consulta de WhatsApp puede iniciar una venta y, al cerrarla, podés emitir la factura con ARCA.',
        'We connect your systems so you only enter data once. A WhatsApp inquiry can start a sale. When you close it, you can issue an invoice through ARCA.',
        'Conectamos seus sistemas para que você insira os dados uma única vez. Uma conversa pelo WhatsApp pode iniciar uma venda. Ao fechar o pedido, você pode emitir a nota fiscal pela ARCA.',
      ),
    incluye: [
      t('WhatsApp Cloud API oficial', 'Official WhatsApp Cloud API', 'WhatsApp Cloud API oficial'),
      t('Facturación ARCA con CAE', 'ARCA invoicing with CAE authorization', 'Emissão de notas fiscais pela ARCA com CAE'),
      t('Bots y respuestas automáticas', 'Bots and automated replies', 'Bots e respostas automáticas'),
      t('Sincronización entre sistemas', 'Data sync across systems', 'Sincronização entre sistemas'),
    ],
  },
  {
    title: t('Mantenimiento', 'Maintenance', 'Manutenção'),
    description: t(
      'Soporte y mejoras para sistemas en uso.',
      'Support and improvements for live systems.',
      'Suporte e melhorias para sistemas em uso.',
    ),
    detail:
      t(
        'Monitoreamos el sistema, investigamos las alertas y publicamos mejoras en entregas cortas. También cuidamos los datos con copias de seguridad.',
        'We monitor your system, investigate alerts and roll out improvements in small releases. We also back up your data regularly.',
        'Monitoramos seu sistema, investigamos alertas e lançamos melhorias em ciclos curtos. Também protegemos seus dados com backups.',
      ),
    incluye: [
      t('Publicaciones automatizadas', 'Automated deployments', 'Implantações automatizadas'),
      t('Monitoreo y alertas', 'Monitoring and alerts', 'Monitoramento e alertas'),
      t('Copias de seguridad y migraciones', 'Backups and migrations', 'Backups e migrações'),
      t('Mejoras por entregas cortas', 'Frequent, incremental updates', 'Melhorias em ciclos curtos'),
    ],
  },
]

/** Los tres pasos, del primer relevamiento a producción. */
export const proceso = [
  {
    titulo: t('Relevamiento', 'Discovery', 'Análise'),
    texto:
      t(
        'Recorremos el trabajo diario con tu equipo y acordamos qué resolver primero.',
        'We walk through a typical day with your team and agree on what to tackle first.',
        'Acompanhamos a rotina da sua equipe e definimos juntos o que resolver primeiro.',
      ),
  },
  {
    titulo: t('Construcción', 'Development', 'Desenvolvimento'),
    texto:
      t(
        'Entregamos el sistema por partes. Quienes lo van a usar prueban cada avance y nos dicen qué ajustar.',
        'We build and deliver the system in stages. The people who will use it test each release and tell us what to adjust.',
        'Entregamos o sistema em etapas. Quem vai usá-lo testa cada versão e nos diz o que ajustar.',
      ),
  },
  {
    titulo: t('Producción', 'Launch', 'Produção'),
    texto:
      t(
        'Ponemos el sistema en marcha, acompañamos a tu equipo y seguimos su funcionamiento.',
        'We launch the system, help your team get started and monitor how it runs.',
        'Colocamos o sistema em produção, orientamos sua equipe e acompanhamos o funcionamento.',
      ),
  },
]

const email = 'otempresa@otempresa.com'

export const contact = {
  email,
  gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`,
  whatsapp: 'https://wa.me/5493624318297',
  linkedin: 'https://www.linkedin.com/company/ot-dev/',
  instagram: 'https://www.instagram.com/otdevr/',
  /** El código del sitio, a la vista de cualquiera. */
  repositorio: 'https://github.com/IvanOCNN/AgenciaOT',
}
