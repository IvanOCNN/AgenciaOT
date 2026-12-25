import { t } from '../idioma'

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
      t(
        'Varios vendedores atendían el mismo WhatsApp. A veces dos respondían a la vez y otras consultas quedaban sin atender.',
        'Several sales reps shared one WhatsApp account. Sometimes two replied at once, while other inquiries went unanswered.',
        'Vários vendedores usavam a mesma conta do WhatsApp. Às vezes, dois respondiam ao mesmo tempo e outras consultas ficavam sem resposta.',
      ),
    solution:
      t(
        'Creamos una bandeja compartida que asigna cada chat a un vendedor. El equipo puede preparar presupuestos y ver a quién le debe una respuesta.',
        'We built a shared inbox that assigns each chat to a sales rep. The team can prepare quotes and see who is still waiting for a reply.',
        'Criamos uma caixa de entrada compartilhada que atribui cada conversa a um vendedor. A equipe pode preparar orçamentos e ver quem ainda aguarda uma resposta.',
      ),
    why:
      t(
        'Requena ya tenía su forma de vender. La IA revisa cada conversación con esos criterios y señala en qué paso se frenó la venta.',
        'Requena already had a sales process. AI reviews each conversation against those criteria and flags where the sale stalled.',
        'A Requena já tinha um processo de vendas. A IA avalia cada conversa com base nesses critérios e aponta em que etapa a venda parou.',
      ),
    initial: 'conversaciones',
    screens: {
      conversaciones: [
        t('Conversaciones', 'Conversations', 'Conversas'),
        t(
          'Cada consulta tiene un vendedor asignado. Usá los accesos marcados a la izquierda para recorrer el CRM.',
          'Each inquiry goes to a sales rep. Use the highlighted shortcuts on the left to explore the CRM.',
          'Cada consulta tem um vendedor responsável. Use os atalhos destacados à esquerda para explorar o CRM.',
        ),
        { ...crm, 'conversacion-valeria': [19, 95, 28, 9] },
      ],
      'presupuestos-ia': [
        t('Presupuestos IA', 'AI-generated quotes', 'Orçamentos com IA'),
        t(
          'El equipo puede revisar las cotizaciones preparadas a partir de los mensajes de WhatsApp.',
          'The team can review quotes generated from WhatsApp messages.',
          'A equipe pode revisar os orçamentos gerados a partir das mensagens do WhatsApp.',
        ),
        { ...crm, 'conversacion-valeria': [93.36, 36.17, 7, 3.33] },
      ],
      'conversacion-valeria': [
        t('Chat de Valeria', 'Chat with Valeria', 'Conversa com Valeria'),
        t(
          'Desde un presupuesto se puede volver al chat para leer el pedido y consultar la respuesta del vendedor.',
          'Open the chat from a quote to see the original request and the sales rep’s reply.',
          'A partir de um orçamento, você pode voltar à conversa para ler o pedido e a resposta do vendedor.',
        ),
        { ...crm, conversaciones: [19, 70, 28, 10] },
      ],
      'panel-del-dia': [
        t('Panel del día', 'Daily dashboard', 'Painel do dia'),
        t(
          'El panel reúne la actividad de los vendedores y las consultas que requieren seguimiento.',
          'The dashboard shows sales team activity and inquiries that need follow-up.',
          'O painel mostra a atividade dos vendedores e as consultas que precisam de acompanhamento.',
        ),
        crm,
      ],
    },
  },
  mobot: {
    problem:
      t(
        'Las inmobiliarias recibían consultas por varios canales y llevaban las reservas en una planilla. Dos asesores podían ofrecer la misma unidad.',
        'Real estate agencies received inquiries through several channels and tracked reservations in a spreadsheet. Two agents could offer the same unit.',
        'As imobiliárias recebiam consultas por vários canais e controlavam as reservas em uma planilha. Dois corretores podiam oferecer a mesma unidade.',
      ),
    solution:
      t(
        'Unificamos las consultas, asignamos un asesor a cada interesado y conectamos el seguimiento comercial con el inventario de cada torre.',
        'We brought all inquiries together, assigned an agent to each lead and linked sales follow-up to the inventory for each tower.',
        'Reunimos as consultas, atribuímos um corretor a cada interessado e integramos o acompanhamento das vendas ao estoque de cada torre.',
      ),
    why:
      t(
        'Cuando un asesor reserva un departamento, todo el equipo lo ve al instante. Si la reserva vence, la unidad vuelve a estar disponible.',
        'When an agent reserves an apartment, the whole team sees it immediately. If the reservation expires, the unit becomes available again.',
        'Quando um corretor reserva um apartamento, toda a equipe vê a atualização na hora. Se a reserva expira, a unidade volta a ficar disponível.',
      ),
    initial: 'torre',
    screens: {
      torre: [
        t('Portada', 'Home', 'Início'),
        t(
          'La portada muestra una torre en vivo. Tocá la 4C, que está reservada, para leer la charla con su interesada.',
          'The home screen shows live availability in a tower. Tap the reserved unit 4C to read the conversation with the prospective buyer.',
          'A tela inicial mostra a disponibilidade da torre em tempo real. Toque na unidade 4C, já reservada, para ler a conversa com a interessada.',
        ),
        { leads: [83.8, 48.7, 6.4, 6.8], grilla: [65, 26, 8, 5], edificio: [21.6, 64.4, 13.8, 6] },
      ],
      edificio: [
        t('Desarrolladoras', 'Developers', 'Incorporadoras'),
        t(
          'Cada negocio ve lo suyo. Tocá «Desarrolladora» para entrar al inventario de un edificio.',
          'Each business sees its own data. Tap “Desarrolladora” to open the inventory for a building.',
          'Cada empresa vê seus próprios dados. Toque em “Desarrolladora” para acessar o estoque de um edifício.',
        ),
        { ...inicioMobot, grilla: [12.9, 47.4, 17, 5.4], bandeja: [34, 19.7, 60, 13] },
      ],
      grilla: [
        t('Inventario', 'Inventory', 'Estoque'),
        t(
          'La torre entera, piso por piso. La 4C está en naranja porque Lucía la reservó: si no se confirma en 48 horas, se libera sola. Tocala para leer la charla.',
          'Explore the tower floor by floor. Unit 4C is orange because Lucía reserved it. It becomes available again automatically unless confirmed within 48 hours. Tap it to read the conversation.',
          'Veja a torre andar por andar. A unidade 4C está em laranja porque Lucía a reservou. Sem confirmação em 48 horas, ela volta a ficar disponível automaticamente. Toque nela para ler a conversa.',
        ),
        { torre: [2.8, 21, 3.2, 5.2], leads: [48.2, 66.7, 13.4, 7.4] },
      ],
      bandeja: [
        t('Consultas', 'Inquiries', 'Consultas'),
        t(
          'WhatsApp, formularios, correo y planillas llegan a una sola bandeja. Tocá la consulta de Lucía para seguirla.',
          'WhatsApp messages, forms, emails and spreadsheets all feed into one inbox. Tap Lucía’s inquiry to follow it.',
          'Mensagens do WhatsApp, formulários, e-mails e planilhas chegam a uma única caixa de entrada. Toque na consulta de Lucía para acompanhá-la.',
        ),
        { ...inicioMobot, leads: [74.3, 36.3, 43, 9] },
      ],
      leads: [
        'Leads',
        t(
          'A la izquierda, los interesados; al medio, el WhatsApp con Lucía; a la derecha, su ficha con el resumen de la IA y la etapa de la venta. Tocá el mensaje de la 4C para ver el inventario.',
          'Leads appear on the left, Lucía’s WhatsApp chat in the center and her profile with the AI summary and sales stage on the right. Tap the message about 4C to see the inventory.',
          'À esquerda ficam os interessados, ao centro a conversa com Lucía pelo WhatsApp e à direita a ficha dela com o resumo da IA e a etapa da venda. Toque na mensagem sobre a unidade 4C para ver o estoque.',
        ),
        { torre: [2.8, 21, 3.2, 5.2], grilla: [56.4, 36.4, 32, 9.2] },
      ],
    },
  },
  cadama: {
    problem:
      t(
        'CADAMA quería que las clientas de su local en Resistencia pudieran elegir un talle y saber cuánto iban a pagar antes de confirmar la compra.',
        'CADAMA wanted shoppers at its Resistencia store to be able to choose a size and see the full price before placing an order.',
        'A CADAMA queria que as clientes da loja em Resistencia pudessem escolher um tamanho e saber quanto pagariam antes de confirmar a compra.',
      ),
    solution:
      t(
        'Armamos una tienda con medidas por prenda, stock por talle y envío por código postal. Desde un panel, el local gestiona pedidos, precios y cambios.',
        'We built a store with measurements for each garment, stock by size and shipping rates by postal code. The team manages orders, prices and exchanges from a dashboard.',
        'Criamos uma loja com medidas por peça, estoque por tamanho e frete por código postal. Pelo painel, a equipe gerencia pedidos, preços e trocas.',
      ),
    why:
      t(
        'El total depende de la forma de pago y de la zona de entrega. Mostrar esas opciones juntas permite compararlas antes de decidir.',
        'The total depends on the payment method and delivery area. Showing these options together lets shoppers compare costs before deciding.',
        'O total varia conforme a forma de pagamento e a região de entrega. Ver as opções lado a lado ajuda a comparar os valores antes de decidir.',
      ),
    initial: 'inicio',
    screens: {
      inicio: [
        t('Tienda', 'Store', 'Loja'),
        t(
          'Entrá a la colección para ver cómo se presenta el catálogo de CADAMA.',
          'Open the collection to see how CADAMA displays its catalog.',
          'Entre na coleção para ver como a CADAMA apresenta seu catálogo.',
        ),
        { catalogo: [18.02, 76.64, 17.7, 7.42] },
      ],
      catalogo: [
        t('Catálogo', 'Catalog', 'Catálogo'),
        t(
          'Abrí la primera prenda para consultar los talles y el precio. El catálogo de prueba usa artículos sin fotos.',
          'Open the first item to check sizes and pricing. The demo catalog uses items without photos.',
          'Abra a primeira peça para consultar os tamanhos e o preço. Os produtos do catálogo de demonstração aparecem sem fotos.',
        ),
        { ficha: [14.69, 93.55, 21.6, 4.8] },
      ],
      ficha: [
        t('Producto', 'Product', 'Produto'),
        t(
          'La ficha muestra el talle elegido. Tocá Agregar al carrito para ver el resumen del pedido.',
          'The product page shows the selected size. Tap “Agregar al carrito” to view the order summary.',
          'A página do produto mostra o tamanho escolhido. Toque em “Agregar al carrito” para ver o resumo do pedido.',
        ),
        { carrito: [73.89, 87.68, 38.89, 6.48] },
      ],
      'carrito-pagina': [
        t('Resumen', 'Summary', 'Resumo'),
        t(
          'La página del carrito permite repasar el pedido y volver al catálogo antes de pagar.',
          'Shoppers can review their order and return to the catalog before paying.',
          'A página do carrinho permite revisar o pedido e voltar ao catálogo antes de pagar.',
        ),
        { catalogo: [31.67, 76.45, 55.56, 7.2] },
      ],
      carrito: [
        t('Carrito', 'Cart', 'Carrinho'),
        t(
          'Antes de pagar, la clienta puede revisar el talle, la cantidad y el subtotal. El recorrido termina acá.',
          'Before checkout, shoppers can review the size, quantity and subtotal. The tour ends here.',
          'Antes de pagar, a cliente pode conferir o tamanho, a quantidade e o subtotal. O passeio termina aqui.',
        ),
        { ficha: [84.03, 95.6, 29.17, 4.8] },
      ],
    },
  },
}
