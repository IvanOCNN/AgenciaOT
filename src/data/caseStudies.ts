import type { ProjectId } from './projects'

/** El caso y la explicación de cada pantalla de la demo, con datos de ejemplo. */
// Centro, ancho y alto en porcentajes de la captura original.
type Zonas = Record<string, [number, number, number, number]>
const crm: Zonas = {
  conversaciones: [2.22, 11.78, 4.44, 4.89],
  'presupuestos-ia': [2.22, 26.44, 4.44, 4.89],
  'panel-del-dia': [2.22, 33.33, 4.44, 4.89],
}
const torre: Zonas = {
  torre: [83.8, 48.7, 6.4, 6.8],
  libre: [83.8, 40.8, 6.4, 6.8],
  vendida: [76.7, 40.8, 6.4, 6.8],
  bloqueada: [83.8, 64.3, 6.4, 6.8],
}

export interface CaseStudy {
  problem: string
  solution: string
  why: string
  initial: string
  screens: Record<string, [titulo: string, pista: string, zonas: Zonas]>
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
      conversaciones: ['Conversaciones', 'Cada consulta tiene un vendedor asignado. Usá los accesos marcados a la izquierda para recorrer el CRM.', { ...crm, 'conversacion-valeria': [19, 95, 28, 9] }],
      'presupuestos-ia': ['Presupuestos IA', 'El equipo puede revisar las cotizaciones preparadas a partir de los mensajes de WhatsApp.', { ...crm, 'conversacion-valeria': [93.36, 36.17, 7, 3.33] }],
      'conversacion-valeria': ['Chat de Valeria', 'Desde un presupuesto se puede volver al chat para leer el pedido y consultar la respuesta del vendedor.', { ...crm, conversaciones: [19, 70, 28, 10] }],
      'panel-del-dia': ['Panel del día', 'El panel reúne la actividad de los vendedores y las consultas que requieren seguimiento.', crm],
    },
  },
  mobot: {
    problem:
      'Las inmobiliarias recibían consultas por varios canales y llevaban las reservas en una planilla. Dos asesores podían ofrecer la misma unidad.',
    solution:
      'Unificamos las consultas, asignamos un asesor a cada interesado y conectamos el seguimiento comercial con el inventario de cada torre.',
    why:
      'Cuando un asesor reserva un departamento, todo el equipo lo ve al instante. Si la reserva vence, la unidad vuelve a estar disponible.',
    initial: 'torre',
    screens: {
      torre: ['4C · Reservada', 'Tocá las unidades marcadas de la torre. La 4C tiene una reserva que vence en 48 horas si no se confirma.', torre],
      libre: ['5C · Disponible', 'Tres personas consultaron por esta unidad. Sigue disponible hasta que un asesor registre la reserva.', torre],
      vendida: ['5B · Vendida', 'La venta quedó confirmada. El asesor conserva los contactos para ofrecerles otras unidades.', torre],
      bloqueada: ['2C · Bloqueada', 'El equipo retiró esta unidad de la venta. Los asesores ven que todavía no pueden ofrecerla.', torre],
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
      inicio: ['Tienda', 'Entrá a la colección para ver cómo se presenta el catálogo de CADAMA.', { catalogo: [18.02, 76.64, 17.7, 7.42] }],
      catalogo: ['Catálogo', 'Abrí la primera prenda para consultar los talles y el precio. El catálogo de prueba usa artículos sin fotos.', { ficha: [14.69, 93.55, 21.6, 4.8] }],
      ficha: ['Producto', 'La ficha muestra el talle elegido. Tocá Agregar al carrito para ver el resumen del pedido.', { carrito: [73.89, 87.68, 38.89, 6.48] }],
      'carrito-pagina': ['Resumen', 'La página del carrito permite repasar el pedido y volver al catálogo antes de pagar.', { catalogo: [31.67, 76.45, 55.56, 7.2] }],
      carrito: ['Carrito', 'Antes de pagar, la clienta puede revisar el talle, la cantidad y el subtotal. El recorrido termina acá.', { ficha: [84.03, 95.6, 29.17, 4.8] }],
    },
  },
}
