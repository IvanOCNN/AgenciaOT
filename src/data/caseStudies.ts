import type { ProjectId } from './projects'

/** El caso y la explicación de cada pantalla de la demo, con datos de ejemplo. */
// Centro, ancho y alto en porcentajes de la captura original.
type Zonas = Record<string, [number, number, number, number]>
const crm: Zonas = {
  conversaciones: [2.22, 11.78, 4.44, 4.89],
  'presupuestos-ia': [2.22, 26.44, 4.44, 4.89],
  'panel-del-dia': [2.22, 33.33, 4.44, 4.89],
}
// El logo de mobot, arriba a la izquierda, vuelve a la portada.
const inicioMobot: Zonas = { torre: [8.4, 4.5, 9.6, 5.4] }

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
      torre: ['Portada', 'La portada muestra una torre en vivo. Tocá la 4C, que está reservada, para leer la charla con su interesada.', { leads: [83.8, 48.7, 6.4, 6.8], grilla: [65, 26, 8, 5], edificio: [21.6, 64.4, 13.8, 6] }],
      edificio: ['Desarrolladoras', 'Cada negocio ve lo suyo. Tocá «Desarrolladora» para entrar al inventario de un edificio.', { ...inicioMobot, grilla: [12.9, 47.4, 17, 5.4], bandeja: [34, 19.7, 60, 13] }],
      grilla: ['Inventario', 'La torre entera, piso por piso. La 4C está en naranja porque Lucía la reservó: si no se confirma en 48 horas, se libera sola. Tocala para leer la charla.', { torre: [2.8, 21, 3.2, 5.2], leads: [48.2, 66.7, 13.4, 7.4] }],
      bandeja: ['Consultas', 'WhatsApp, formularios, correo y planillas llegan a una sola bandeja. Tocá la consulta de Lucía para seguirla.', { ...inicioMobot, leads: [74.3, 36.3, 43, 9] }],
      leads: ['Leads', 'A la izquierda, los interesados; al medio, el WhatsApp con Lucía; a la derecha, su ficha con el resumen de la IA y la etapa de la venta. Tocá el mensaje de la 4C para ver el inventario.', { torre: [2.8, 21, 3.2, 5.2], grilla: [56.4, 36.4, 32, 9.2] }],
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
