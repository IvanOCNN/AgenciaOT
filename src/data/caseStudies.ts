/**
 * El relato de cada obra de la galería: qué problema había, cómo se resolvió
 * y por qué se tomó ese camino.
 *
 * Los de Requena, mobot y CADAMA están escritos sobre lo que cada sistema
 * realmente hace. mobot y OTPOS son productos propios y todavía les faltan
 * números de uso reales.
 */
export interface CaseStudy {
  problem: string
  solution: string
  why: string
  /** Métricas verificables. Vacío mientras no haya datos reales medidos. */
  metrics?: Array<{ value: string; label: string }>
}

export const caseStudies: Record<string, CaseStudy> = {
  'repuestos-requena': {
    problem:
      'La venta entraba toda por WhatsApp y varios vendedores atendían el mismo número. Dos personas contestaban al mismo cliente, otras consultas quedaban sin responder, y no había manera de saber si se estaba atendiendo bien ni de recuperar lo que se enfriaba.',
    solution:
      'Un CRM propio sobre la API oficial de WhatsApp: inbox en tiempo real donde tomar una conversación la asigna de forma atómica —el primero que la toma es el único que responde— y se libera sola a los 15 minutos sin actividad. Encima, un motor de auditoría con GPT-4o que puntúa cada conversación contra el protocolo de venta del negocio y marca en qué etapa se cayó.',
    why: 'Ningún CRM de estantería entiende la ventana de 24 horas de Meta ni el protocolo de venta de una casa de repuestos. Construirlo a medida permitió que las reglas del negocio vivan en el sistema en vez de en la cabeza de cada vendedor.',
  },
  mobot: {
    problem:
      'Las consultas llegaban por 5 a 10 canales y se perdían o se contestaban tarde. El estado real de cada unidad vivía en un Excel o en la cabeza del gerente: dos asesores podían ofrecer, o reservar, la misma. Y el seguimiento dependía de la memoria de cada vendedor: lo que nadie anotaba se enfriaba.',
    solution:
      'Un CRM propio y multiempresa con tres pilares. Una bandeja única con deduplicación y reparto automático. Una grilla de inventario (proyecto → torre → piso → unidad) que cambia al instante para todos, con reservas que no se pueden duplicar y que vencen solas. Y un seguimiento con tareas, «Mi día», reglas y secuencias. Encima, WhatsApp por QR dentro de la ficha, cobro con Mercado Pago e IA que resume y sugiere respuestas.',
    why: 'Un CRM genérico no entiende una torre con 108 unidades ni que una reserva tiene que vencer sola, y una planilla no le avisa a nadie. Construirlo a medida permitió que las reglas del negocio vivan en el sistema y no en la cabeza de cada asesor: quién ve qué, cuándo se libera una unidad y cuántos mensajes se pueden mandar sin perder el número.',
  },
  cadama: {
    problem:
      'CADAMA tiene una clientela fiel en su local, en su mayoría mujeres adultas que compran poco por internet. Necesitaba una tienda propia que se sintiera tan confiable como el mostrador, sin las comisiones ni las limitaciones de una plataforma genérica.',
    solution:
      'Un checkout que muestra el precio final de cada forma de pago, integrado con Mercado Pago. Envíos según el código postal: retiro en el local, moto en el Gran Resistencia o Correo Argentino. Un portal donde la clienta pide el cambio y la solicitud llega al panel y por WhatsApp. Y un panel para manejar pedidos, caja, stock por talle, tarifas y descuentos sin ayuda técnica.',
    why: 'Una plantilla no resuelve un precio distinto según cómo se paga, ni un envío gratis con umbrales por zona. Y está diseñada para quien compra poco por internet: letra base de 18 px, contraste de texto 7:1, botones de al menos 48 px de alto y textos sin tecnicismos.',
  },
  otpos: {
    problem:
      'Un comercio argentino necesita cobrar, facturar con ARCA e imprimir el ticket en el mismo acto. Cuando eso vive en tres programas distintos, cada venta se vuelve un trámite.',
    solution:
      'Una aplicación de escritorio que junta el punto de venta, la emisión de facturas A/B/C con CAE y la impresión térmica, más los reportes de cierre de caja.',
    why: 'Es de escritorio y no web porque el comercio tiene que poder seguir vendiendo aunque se le caiga internet, y porque la impresora fiscal se conecta por USB.',
  },
}
