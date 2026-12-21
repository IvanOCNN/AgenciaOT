import type { ProjectId } from './projects'

/** El caso y la explicación de cada pantalla de la demo, con datos de ejemplo. */
export interface CaseStudy {
  problem: string
  solution: string
  why: string
  initial: string
  screens: Record<string, [titulo: string, pista: string]>
}

export const caseStudies: Record<ProjectId, CaseStudy> = {
  'repuestos-requena': {
    problem:
      'Varios vendedores atendían el mismo WhatsApp. A veces dos respondían a la vez y otras consultas quedaban sin atender.',
    solution:
      'Creamos una bandeja compartida que asigna cada chat a un vendedor. El equipo puede preparar presupuestos y ver a quién le debe una respuesta.',
    why:
      'Requena ya tenía su forma de vender. La IA revisa cada conversación con esos criterios y señala en qué paso se frenó la venta.',
    initial: 'conversaciones',
    screens: {
      conversaciones: ['Conversaciones', 'Abrí un chat y escribí / para elegir una respuesta rápida. Podés cambiar la etapa de la venta desde la misma conversación.'],
      presupuestos: ['Presupuestos IA', 'Filtrá por vendedor para ver qué repuestos cotizó, por qué importe y en qué conversación.'],
      panel: ['Panel del día', 'Acá ves cómo viene la atención del día y qué conversaciones necesitan seguimiento.'],
      auditoria: ['Auditoría', 'Revisá cómo respondió cada vendedor y marcá qué mensajes están bien y cuáles conviene corregir.'],
    },
  },
  mobot: {
    problem:
      'Las inmobiliarias recibían consultas por varios canales y llevaban las reservas en una planilla. Dos asesores podían ofrecer la misma unidad.',
    solution:
      'Unificamos las consultas, asignamos un asesor a cada interesado y conectamos el seguimiento comercial con el inventario de cada torre.',
    why:
      'Cuando un asesor reserva un departamento, todo el equipo lo ve al instante. Si la reserva vence, la unidad vuelve a estar disponible.',
    initial: 'inventario',
    screens: {
      inventario: ['Inventario', 'Elegí una unidad libre y reservala para un interesado. El cambio se refleja en la torre y en la ficha del cliente.'],
      inicio: ['Mi día', 'Revisá las tareas pendientes y la actividad del equipo. Las cifras se actualizan con cada reserva y cada venta.'],
      leads: ['Consultas', 'Abrí una conversación y probá la respuesta que sugiere la IA. Podés editarla antes de enviarla.'],
      pipeline: ['Seguimiento', 'Mové una oportunidad de una etapa a otra con el selector o arrastrá su tarjeta. Cada columna muestra cuántas quedan.'],
    },
  },
  cadama: {
    problem:
      'CADAMA quería que las clientas de su local en Resistencia pudieran elegir un talle y saber cuánto iban a pagar antes de confirmar la compra.',
    solution:
      'Armamos una tienda con medidas por prenda, stock por talle y envío por código postal. Desde un panel, el local gestiona pedidos, precios y cambios.',
    why:
      'El total depende de la forma de pago y de la zona de entrega. Mostrar esas opciones juntas permite compararlas antes de decidir.',
    initial: 'inicio',
    screens: {
      inicio: ['Tienda', 'Entrá a la colección o buscá una prenda. Podés recorrer la compra hasta la confirmación sin hacer un pago real.'],
      listado: ['Catálogo', 'Filtrá por talle, color o precio para ver las prendas que coinciden con tu búsqueda.'],
      filtros: ['Filtros', 'Combiná talles, colores y disponibilidad. El botón te indica cuántas prendas coinciden antes de aplicar los filtros.'],
      producto: ['Ficha de producto', 'Elegí el color y el talle. La ficha muestra las medidas y marca qué opciones están agotadas.'],
      carrito: ['Carrito', 'Cambiá las cantidades y fijate cuánto falta para alcanzar el envío gratis en tu zona.'],
      compra: ['Pago y entrega', 'Probá un código postal y compará los totales según el envío y la forma de pago.'],
      listo: ['Confirmación', 'El recorrido termina con el detalle del pedido de ejemplo. No se envió una orden al local ni se cobró la compra.'],
    },
  },
}
