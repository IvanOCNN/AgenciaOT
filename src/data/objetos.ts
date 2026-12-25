import { t } from '../idioma'

/**
 * Los objetos del estudio que se pueden mirar de cerca. Ver `specs/inspeccion.md`.
 */

export interface Dato {
  etiqueta: string
  valor: string
}

export interface ObjetoInspeccionable {
  id: string
  nombre: string
  /** Una línea: qué es. Va debajo del nombre y en la etiqueta del cursor. */
  que: string
  datos: Dato[]
  /** El párrafo de la ficha. */
  nota: string
  /** El modelo suelto, con su textura. Se baja recién al primer hover. */
  modelo: string
  /** Dónde está en `cuarto.glb`: el medio de la base, en metros de three. */
  lugar: [number, number, number]
  /** Giro sobre el eje vertical, en radianes. El modelo mira a +Z. */
  giro: number
  /** Ancho, alto y fondo, en metros: la caja que recibe el cursor. */
  caja: [number, number, number]
  /** Vacío de Blender para el origen del vuelo, cuando está disponible. */
  ancla: string
  /**
   * El lugar fuera del menú donde se lo toca, como el estante. Sin esto, se
   * toca desde los lugares del menú. Ver `disponible`.
   */
  donde?: string
  /** Escala de exhibición en el nicho, respecto del modelo de la ficha. */
  aumento?: number
  /** Cómo se presenta abierto, en radianes; sin esto, de tres cuartos y desde arriba. */
  presentacion?: { x: number; y: number }
}

/*
  La biblioteca de `armar-cuarto.py`: un vacío en (−X0 + fondo, centro_y) =
  (−7,58, −2,0) de Blender. Siete columnas, tres filas abiertas y una cerrada.
  Al girar −π/2 la biblioteca, la columna pasa al eje Z de three.
*/
function enElEstante(c: number, f: number): [number, number, number] {
  return [-7.78, 0.115 + ((3 - 0.08 - 0.035) / 4) * f, 2 + ((5.2 - 0.035) / 7) * (c - 3)]
}
const DE_FRENTE = Math.PI / 2

/*
  Los pósters de `posters()` en `armar-cuarto.py`, sueltos por
  `posters-sueltos.mjs`: el lugar es el origen de cada .glb (la base, con la
  espalda contra la pared) y el giro, su `rotacionY`, como dice su .json.
  Abiertos van de frente y pueden girarse por completo.
*/
const COLGADO = { presentacion: { x: 0, y: 0 } }
const HACIA_ADENTRO = Math.PI
const HACIA_EL_FONDO = 0
const HACIA_LA_IZQUIERDA = 4.7124

export const objetos: ObjetoInspeccionable[] = [
  // De la cocina, del equipo y de la barra: como los pósters, el lugar y el giro
  // salen del .json de cada uno.
  {
    id: 'cafetera-filtro',
    nombre: t('Cafetera de filtro', 'Drip coffee maker', 'Cafeteira de filtro'),
    que: t('La de goteo, en la mesada izquierda de la cocina', 'The drip brewer on the left kitchen counter', 'A de filtro, na bancada esquerda da cozinha'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Cafetera de goteo', 'Drip coffee maker', 'Cafeteira elétrica de filtro') },
      { etiqueta: t('Filtro de papel', 'Paper filter', 'Filtro de papel'), valor: t('Inventado en 1908', 'Invented in 1908', 'Inventado em 1908') },
      { etiqueta: t('Jarras', 'Carafes', 'Jarras'), valor: t('Dos, de vidrio, sobre sus placas', 'Two glass carafes on warming plates', 'Duas de vidro, sobre as bases aquecedoras') },
    ],
    nota: t(
      'La espresso es para lucirse; esta es **la que trabaja de verdad**. El agua caliente gotea sobre el café molido y salen dos jarras, sin presión ni ceremonia. Se prende a la mañana y se apaga cuando alguien se acuerda.',
      'The espresso machine is for showing off. This is **the one that does the work**. Hot water drips over the grounds and fills two carafes, no pressure or ceremony required. We turn it on in the morning and off when someone remembers.',
      'A máquina de espresso é pra fazer bonito. Esta é **a que trabalha de verdade**. A água quente pinga sobre o café moído e enche duas jarras, sem pressão nem cerimônia. A gente liga de manhã e desliga quando alguém lembra.',
    ),
    modelo: '/models/objetos/cafetera-filtro.glb',
    lugar: [-7.67, 0.92, -2.75],
    giro: 1.5708,
    caja: [0.384, 0.45, 0.493],
    ancla: 'ancla_cafetera_filtro',
  },
  {
    id: 'mate-equipo',
    nombre: 'Mate',
    que: t('El de la mesa del rincón, cebado y con la bombilla puesta', 'On the corner table, freshly poured with the straw in place', 'Na mesa do canto, já servido e com a bomba no lugar'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Infusión', 'Herbal infusion', 'Infusão') },
      { etiqueta: t('Nombre científico', 'Scientific name', 'Nome científico'), valor: 'Ilex paraguariensis' },
    ],
    nota: t(
      'La yerba sale de la tierra colorada de **Misiones y Corrientes**, a unas horas de este estudio. Se comparte, va pasando de mano en mano y nadie lleva la cuenta de los cebados. Lo único que no se negocia: **la bombilla no se mueve**.',
      'The yerba mate grows in the red soil of **Misiones and Corrientes**, a few hours from our studio. We pass the gourd around and nobody keeps track of the refills. There’s just one rule: **don’t move the straw**.',
      'A erva-mate vem da terra vermelha de **Misiones e Corrientes**, a algumas horas do estúdio. A cuia passa de mão em mão e ninguém conta quantas vezes a gente serve. Uma coisa é sagrada: **não se mexe na bomba**.',
    ),
    modelo: '/models/objetos/mate-equipo.glb',
    lugar: [0.4479, 0.74, -0.7616],
    giro: 3.6652,
    caja: [0.114, 0.252, 0.1064],
    ancla: 'ancla_mate_equipo',
    // De tres cuartos y desde arriba: la yerba y la bombilla a la vista.
    presentacion: { x: 0.52, y: -0.42 },
  },
  {
    id: 'termo-equipo',
    nombre: t('Termo', 'Thermos', 'Garrafa térmica'),
    que: t('Negro mate, con pico rojo y siete stickers', 'Matte black with a red spout and seven stickers', 'Preta fosca, com bico vermelho e sete adesivos'),
    datos: [
      { etiqueta: t('Altura', 'Height', 'Altura'), valor: '36 cm' },
      { etiqueta: t('Pico', 'Spout', 'Bico'), valor: t('Cebador', 'For pouring mate', 'Para servir mate') },
      { etiqueta: t('Color', 'Color', 'Cor'), valor: t('Negro mate', 'Matte black', 'Preto fosco') },
    ],
    nota: t(
      'Dale una vuelta y contá los **siete stickers**. En el otro termo de la ronda hay siete más.',
      'Spin it around and count the **seven stickers**. The other thermos we pass around has seven more.',
      'Gire a garrafa e conte os **sete adesivos**. Na outra garrafa da roda de mate tem mais sete.',
    ),
    modelo: '/models/objetos/prop-termo.glb',
    lugar: [0.6041, 0.74, -0.7584],
    giro: 0.5236,
    caja: [0.086, 0.3603, 0.1162],
    ancla: 'ancla_termo_equipo',
    presentacion: { x: 0.41, y: 3.72 },
  },
  {
    id: 'taza-latte',
    nombre: 'Latte',
    que: t('Una taza con rosetta, recién servida en la barra', 'Freshly poured at the bar with a rosetta on top', 'Uma xícara com uma rosetta, servida agora no balcão'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Café con leche texturizada', 'Espresso with steamed milk', 'Café com leite vaporizado') },
      { etiqueta: t('Dibujo', 'Pattern', 'Desenho'), valor: 'Rosetta' },
      { etiqueta: t('Cómo sale', 'Technique', 'Como se faz'), valor: t('Moviendo la jarra al verter', 'Move the pitcher as you pour', 'Movendo a leiteira ao servir') },
    ],
    nota: t(
      'La leche se calienta con vapor hasta que la espuma queda fina como pintura, y el dibujo se hace en el momento de servir. **Dura lo que tarda en enfriarse**: por eso en la barra la vas a ver roja y lisa, que es como queda cuando alguien se distrae con el código.',
      'We steam the milk until the foam is as smooth as paint, then draw the pattern as we pour. **It only lasts until the latte cools**. That’s why the cup on the counter is plain red. Someone got caught up in the code.',
      'A gente aquece o leite no vapor até a espuma ficar fina como tinta e faz o desenho na hora de servir. **Dura só até o café esfriar**. Por isso a xícara no balcão é toda vermelha, sem desenho. Alguém se distraiu com o código.',
    ),
    modelo: '/models/objetos/taza-latte.glb',
    lugar: [-7.01, 0.92, -4.61],
    giro: 3.7416,
    caja: [0.168, 0.073, 0.152],
    ancla: 'ancla_taza_latte',
    // Desde arriba: la rosetta es lo que hay que ver.
    presentacion: { x: 0.8, y: 0.45 },
  },

  // Arriba, Kaneki, la consola y el cubo. El pato ocupa el centro.
  {
    id: 'pato',
    nombre: t('Pato de goma', 'Rubber duck', 'Pato de borracha'),
    que: t('El que más bugs encontró en este estudio', 'Our studio’s top bug finder', 'Quem mais encontrou bugs no estúdio'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Herramienta de depuración', 'Debugging tool', 'Ferramenta de depuração') },
      { etiqueta: t('Aparece en', 'Featured in', 'Aparece em'), valor: '«The Pragmatic Programmer», 1999' },
      { etiqueta: t('Bugs encontrados', 'Bugs found', 'Bugs encontrados'), valor: t('Más que cualquiera de nosotros', 'More than any of us', 'Mais que qualquer um de nós') },
    ],
    nota: t(
      'Cuando algo no anda, se lo explicamos línea por línea. A mitad de camino **el error aparece solo**: contarlo en voz alta obliga a leer lo que escribiste y no lo que creés que escribiste. Nunca interrumpe y nunca cobra.',
      'When something breaks, we explain it to the duck line by line. Halfway through, **the bug reveals itself**. Saying it out loud makes you read what you wrote instead of what you think you wrote. The duck never interrupts and never sends a bill.',
      'Quando algo não funciona, a gente explica pro pato, linha por linha. No meio do caminho, **o erro aparece sozinho**. Falar em voz alta obriga você a ler o que escreveu em vez do que acha que escreveu. O pato nunca interrompe e nunca cobra.',
    ),
    modelo: '/models/objetos/estante-pato.glb',
    lugar: enElEstante(3, 2),
    aumento: 2.1,
    giro: DE_FRENTE + 0.4,
    caja: [0.114, 0.1261, 0.1595],
    ancla: 'ancla_pato',
    donde: 'estante',
  },
  {
    id: 'kaneki',
    nombre: t('Peluche de Kaneki', 'Kaneki plush', 'Pelúcia do Kaneki'),
    que: t('El guardián del turno noche', 'Guardian of the night shift', 'O guardião do turno da noite'),
    datos: [
      { etiqueta: t('Personaje', 'Character', 'Personagem'), valor: 'Ken Kaneki' },
      { etiqueta: t('Serie', 'Series', 'Série'), valor: 'Tokyo Ghoul' },
      { etiqueta: t('Altura', 'Height', 'Altura'), valor: t('36 cm, sentado', '36 cm seated', '36 cm, sentado') },
    ],
    nota: t(
      'Desde su nicho le hace compañía al pato en las guardias. Cuando el pato ya escuchó el mismo problema tres veces, **Kaneki lo mira con otros ojos**.',
      'From his spot on the shelf, Kaneki keeps the duck company on the night shift. Once the duck has heard the same problem three times, **Kaneki takes a fresh look**.',
      'Do seu nicho na estante, Kaneki faz companhia ao pato nos plantões. Quando o pato já ouviu o mesmo problema três vezes, **Kaneki olha com outros olhos**.',
    ),
    modelo: '/models/objetos/estante-kaneki.glb',
    lugar: enElEstante(0, 3),
    aumento: 1.22,
    giro: DE_FRENTE + 0.14,
    presentacion: { x: 0.08, y: -0.12 },
    caja: [0.291, 0.36, 0.2485],
    ancla: 'ancla_kaneki',
    donde: 'estante',
  },
  {
    id: 'rubik',
    nombre: t('Cubo de Rubik', 'Rubik’s Cube', 'Cubo mágico'),
    que: t('Un 3 × 3, mezclado y sin apuro por armarlo', 'A scrambled 3 × 3. We’re in no rush to solve it.', 'Um 3 × 3 embaralhado, sem pressa para resolver'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Rompecabezas', 'Puzzle', 'Quebra-cabeça') },
      { etiqueta: t('Creador', 'Inventor', 'Criador'), valor: 'Ernő Rubik' },
      { etiqueta: t('Año', 'Year', 'Ano'), valor: '1974' },
      { etiqueta: t('Posiciones', 'Positions', 'Posições'), valor: t('Unos 43 trillones', 'About 43 quintillion', 'Cerca de 43 quintilhões') },
    ],
    nota: t(
      'Cualquier mezcla se arma en **20 movimientos o menos**, y se demostró en 2010 partiendo el problema en pedazos que una computadora pudiera revisar de a uno. Con un sistema grande hacemos lo mismo. Este cubo, igual, sigue mezclado desde que llegó.',
      'Any scramble can be solved in **20 moves or fewer**. In 2010, researchers proved it by breaking the problem into pieces a computer could check one at a time. We do the same with large systems. This cube, though, has been scrambled since it got here.',
      'Dá pra resolver qualquer combinação em **20 movimentos ou menos**. A prova veio em 2010, quando dividiram o problema em partes que um computador pudesse verificar uma a uma. Fazemos o mesmo com sistemas grandes. Este cubo, porém, continua embaralhado desde que chegou.',
    ),
    modelo: '/models/objetos/estante-rubik.glb',
    lugar: enElEstante(6, 3),
    aumento: 4.5,
    giro: DE_FRENTE + 0.3,
    caja: [0.061, 0.059, 0.061],
    ancla: 'ancla_rubik',
    donde: 'estante',
  },
  {
    id: 'consola',
    nombre: t('Consola portátil', 'Handheld console', 'Console portátil'),
    que: t('Una de cartuchos, de las de antes', 'An old-school handheld that takes cartridges', 'Daqueles de antigamente, com cartucho'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Consola portátil', 'Handheld console', 'Console portátil') },
      { etiqueta: t('Pantalla', 'Display', 'Tela'), valor: t('Verde, sin luz propia', 'Green, no backlight', 'Verde, sem luz própria') },
      { etiqueta: t('Funciona con', 'Power source', 'Alimentação'), valor: t('Cuatro pilas AA', 'Four AA batteries', 'Quatro pilhas AA') },
    ],
    nota: t(
      'De acá viene el look de este sitio: **pocos píxeles, pocos colores** y nada que lo disimule. Lo hacemos a propósito y midiendo, porque una imagen chica también es una página que carga rápido. Las pilas, como siempre, se acaban en el mejor momento.',
      'This is where the site gets its look: **a handful of pixels, a handful of colors** and nothing to hide it. We do it deliberately and measure the results, because smaller images make pages load faster. As always, the batteries die just when it’s getting good.',
      'Daqui vem o visual do site: **poucos pixels, poucas cores** e nada pra disfarçar. Fazemos isso de propósito e medimos o resultado, porque imagens menores ajudam a página a carregar mais rápido. Como sempre, as pilhas acabam na melhor hora.',
    ),
    modelo: '/models/objetos/estante-consola.glb',
    lugar: enElEstante(3, 3),
    aumento: 2.8,
    giro: DE_FRENTE,
    caja: [0.09, 0.151, 0.0612],
    ancla: 'ancla_consola',
    donde: 'estante',
  },
  {
    id: 'tocadiscos',
    nombre: t('Tocadiscos', 'Record player', 'Toca-discos'),
    que: t('Una bandeja de vinilo, siempre con algo sonando', 'A turntable that’s always playing something', 'Um toca-discos sempre tocando alguma coisa'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Bandeja de vinilo', 'Turntable', 'Toca-discos') },
      { etiqueta: t('Velocidad', 'Speed', 'Velocidade'), valor: t('33 y 1/3 vueltas por minuto', '33⅓ rpm', '33⅓ rpm') },
      { etiqueta: t('Cada lado', 'Per side', 'Cada lado'), valor: t('Unos veinte minutos', 'About 20 minutes', 'Cerca de vinte minutos') },
    ],
    nota: t(
      'Un disco se pone y se escucha entero. Es lo más parecido que tenemos a una regla para concentrarnos: **un lado sin mirar el teléfono** y, cuando hay que darlo vuelta, una pausa para ver lo que hicimos. Quién elige el disco es otra discusión.',
      'When we put on a record, we play it all the way through. It’s the closest thing we have to a rule for staying focused: **one side without checking our phones**, then a break to look over our work when it’s time to flip the record. Who picks the album is another matter.',
      'Quando a gente põe um disco, escuta até o fim. É o mais perto que chegamos de uma regra pra manter o foco: **um lado sem olhar o celular** e, na hora de virar o disco, uma pausa pra rever o que fizemos. Quem escolhe o disco é outra discussão.',
    ),
    modelo: '/models/objetos/estante-tocadiscos.glb',
    lugar: enElEstante(1, 1),
    aumento: 1.1,
    giro: DE_FRENTE,
    caja: [0.42, 0.122, 0.33],
    ancla: 'ancla_tocadiscos',
    donde: 'estante',
  },
  {
    id: 'camara',
    nombre: t('Cámara de rollo', 'Film camera', 'Câmera analógica'),
    que: t('De 35 mm, de las que te hacen pensar cada foto', 'A 35 mm camera that makes you think about every shot', 'Uma de 35 mm, daquelas que fazem você pensar em cada foto'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Cámara de rollo', 'Film camera', 'Câmera analógica') },
      { etiqueta: t('Formato', 'Format', 'Formato'), valor: '35 mm' },
      { etiqueta: t('Rollo', 'Film roll', 'Filme'), valor: t('36 fotos', '36 exposures', '36 fotos') },
    ],
    nota: t(
      'El aro estriado sirve para enfocar a mano. Con **36 fotos por rollo**, antes de apretar el disparador había que elegir bien el encuadre. En el estudio también nos tomamos ese tiempo con cada cámara.',
      'Turn the ridged ring to focus by hand. With **36 shots per roll**, you had to get the framing right before pressing the shutter. Here in the studio, we take that same care with every camera.',
      'O anel ranhurado serve para ajustar o foco à mão. Com **36 fotos por rolo**, era preciso escolher bem o enquadramento antes de apertar o disparador. Aqui no estúdio também dedicamos esse tempo a cada câmera.',
    ),
    modelo: '/models/objetos/estante-camara.glb',
    lugar: enElEstante(5, 1),
    aumento: 2.8,
    giro: DE_FRENTE - 0.3,
    caja: [0.142, 0.103, 0.0935],
    ancla: 'ancla_camara',
    donde: 'estante',
  },

  // Los pósters. Los de artistas los eligió Fabri; los datos y las notas son nuestros.
  {
    id: 'poster-soda',
    nombre: 'Soda Stereo',
    que: t('El más grande del estudio, con luz propia', 'The biggest poster in the studio, with its own light', 'O maior pôster do estúdio, com luz própria'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster enmarcado', 'Framed poster', 'Pôster emoldurado') },
      { etiqueta: t('Banda', 'Band', 'Banda'), valor: t('Trío de Buenos Aires, 1982', 'Buenos Aires trio, 1982', 'Trio de Buenos Aires, 1982') },
      { etiqueta: t('Medidas', 'Dimensions', 'Dimensões'), valor: '90 × 90 cm' },
      { etiqueta: t('Marco', 'Frame', 'Moldura'), valor: t('Grafito', 'Graphite', 'Grafite') },
    ],
    nota: t(
      'Lo colgamos donde había cuatro pósters de programación, y nadie los extrañó. Tres personas que se ponían de acuerdo y llenaban estadios: **nosotros somos cuatro** y todavía discutimos qué disco va en el tocadiscos.',
      'We hung it where four programming posters used to be. Nobody missed them. Three people got on the same page and filled stadiums. **There are four of us** and we still argue about which record to play.',
      'Penduramos o pôster onde antes havia quatro de programação. Ninguém sentiu falta deles. Três pessoas entravam em acordo e lotavam estádios. **Nós somos quatro** e ainda discutimos qual disco vai pro toca-discos.',
    ),
    modelo: '/models/objetos/poster-soda.glb',
    lugar: [-3.2125, 1.41, 4.983],
    giro: HACIA_ADENTRO,
    caja: [0.9, 0.9, 0.034],
    ancla: 'ancla_poster_soda',
    ...COLGADO,
  },
  {
    id: 'poster-king-of-pop',
    nombre: 'King of Pop',
    que: t('Michael Jackson, junto a la mesa de pool', 'Michael Jackson by the pool table', 'Michael Jackson ao lado da mesa de sinuca'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster enmarcado', 'Framed poster', 'Pôster emoldurado') },
      { etiqueta: t('Artista', 'Artist', 'Artista'), valor: 'Michael Jackson' },
      { etiqueta: t('Disco', 'Album', 'Álbum'), valor: t('«Thriller», 1982, el más vendido', 'Thriller, 1982, the best seller', 'Thriller, 1982, o mais vendido') },
      { etiqueta: t('Marco', 'Frame', 'Moldura'), valor: t('Latón, 78 × 114 cm', 'Brass, 78 × 114 cm', 'Latão, 78 × 114 cm') },
    ],
    nota: t(
      'Va donde antes había un cuadro, al lado del pool, y es el que mira cada tiro. **Nadie juega peor por tenerlo enfrente**, pero tampoco mejor. El marco de latón lo eligió Fabri, y la luz de arriba también.',
      'He took the place of a painting by the pool table and now watches every shot. **Nobody plays any worse with him watching**, or any better, either. Fabri picked the brass frame and the light above it.',
      'Ele ficou no lugar de um quadro ao lado da mesa de sinuca e acompanha cada tacada. **Ninguém joga pior com ele olhando**, nem melhor. Fabri escolheu a moldura de latão e a luz de cima também.',
    ),
    modelo: '/models/objetos/poster-king-of-pop.glb',
    lugar: [6.35, 1.352, 4.983],
    giro: HACIA_ADENTRO,
    caja: [0.776, 1.136, 0.034],
    ancla: 'ancla_poster_king_of_pop',
    ...COLGADO,
  },
  {
    id: 'poster-nirvana',
    nombre: 'Nirvana',
    que: t('En un pilar del fondo, al lado del ventanal', 'On a pillar at the back, by the window', 'Em um pilar ao fundo, ao lado da janela'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster enmarcado', 'Framed poster', 'Pôster emoldurado') },
      { etiqueta: t('Banda', 'Band', 'Banda'), valor: 'Aberdeen, Washington, 1987' },
      { etiqueta: t('Disco', 'Album', 'Álbum'), valor: '«Nevermind», 1991' },
      { etiqueta: t('Medidas', 'Dimensions', 'Dimensões'), valor: '40 × 59 cm' },
    ],
    nota: t(
      'Para los días en que el código no compila y hace falta algo **ruidoso de fondo**. Comparte pilar con la ciudad que se ve por el vidrio, que de noche es lo más parecido a Seattle que tenemos en Chaco.',
      'For those days when the code won’t compile and we need **something loud in the background**. Right next to it, through the glass, you can see the city. At night it’s the closest thing to Seattle we have in Chaco.',
      'Para os dias em que o código não compila e a gente precisa de **barulho de fundo**. Ao lado do pilar dá pra ver a cidade pelo vidro. À noite, é o mais perto de Seattle que temos no Chaco.',
    ),
    modelo: '/models/objetos/poster-nirvana.glb',
    lugar: [-1.6, 1.6565, -4.843],
    giro: HACIA_EL_FONDO,
    caja: [0.402, 0.587, 0.034],
    ancla: 'ancla_poster_nirvana',
    ...COLGADO,
  },
  {
    id: 'poster-beatles',
    nombre: 'The Beatles',
    que: t('En el otro pilar del fondo, con marco de nogal', 'On the other pillar at the back, in a walnut frame', 'No outro pilar ao fundo, com moldura de nogueira'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster enmarcado', 'Framed poster', 'Pôster emoldurado') },
      { etiqueta: t('Banda', 'Band', 'Banda'), valor: 'Liverpool, 1960' },
      { etiqueta: t('Integrantes', 'Members', 'Integrantes'), valor: t('Cuatro', 'Four', 'Quatro') },
      { etiqueta: t('Marco', 'Frame', 'Moldura'), valor: t('Nogal, 40 × 59 cm', 'Walnut, 40 × 59 cm', 'Nogueira, 40 × 59 cm') },
    ],
    nota: t(
      'Cuatro, como nosotros. Ahí se termina el parecido, pero **la cuenta da justa** y nos alcanza para tenerlo colgado frente a Nirvana, del otro lado del ventanal.',
      'Four of them, four of us. That’s where the resemblance ends, but **the numbers line up**. Good enough for us to hang them across from Nirvana, on the other side of the window.',
      'Quatro, como nós. A semelhança acaba aí, mas **a conta fecha**. Pra gente já é motivo suficiente pra pendurar o pôster em frente ao do Nirvana, do outro lado da janela.',
    ),
    modelo: '/models/objetos/poster-beatles.glb',
    lugar: [1.6, 1.6565, -4.843],
    giro: HACIA_EL_FONDO,
    caja: [0.402, 0.587, 0.034],
    ancla: 'ancla_poster_beatles',
    ...COLGADO,
  },
  {
    id: 'poster-bieber',
    nombre: 'Justin Bieber',
    que: t('En el machón de la derecha, al lado del sillón', 'On the pillar to the right, next to the couch', 'No pilar da direita, ao lado do sofá'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster enmarcado', 'Framed poster', 'Pôster emoldurado') },
      { etiqueta: t('Artista', 'Artist', 'Artista'), valor: t('Canadiense, nacido en 1994', 'Canadian, born in 1994', 'Canadense, nascido em 1994') },
      { etiqueta: t('Empezó', 'Got started', 'Começou'), valor: t('Subiendo videos a YouTube', 'Posting videos on YouTube', 'Postando vídeos no YouTube') },
      { etiqueta: t('Marco', 'Frame', 'Moldura'), valor: t('Blanco, 40 × 59 cm', 'White, 40 × 59 cm', 'Branca, 40 × 59 cm') },
    ],
    nota: t(
      'Lo eligió Fabri y no se discute. Lo descubrieron por los videos que su mamá subía a YouTube: **lo mismo esperamos de este sitio**, con menos coreografía.',
      'Fabri picked this one, and that’s final. He was discovered through videos his mom posted on YouTube. **We’re hoping this site does the same for us**, with less choreography.',
      'Foi o Fabri que escolheu e pronto. Descobriram o Justin pelos vídeos que a mãe dele postava no YouTube. **Esperamos o mesmo deste site**, com menos coreografia.',
    ),
    modelo: '/models/objetos/poster-bieber.glb',
    lugar: [7.943, 1.6565, -1.65],
    giro: HACIA_LA_IZQUIERDA,
    caja: [0.402, 0.587, 0.034],
    ancla: 'ancla_poster_bieber',
    ...COLGADO,
  },
  {
    id: 'poster-bucle',
    nombre: 'while (1)',
    que: t('Nuestra jornada, en cinco renglones de código', 'Our workday in five lines of code', 'Nosso dia de trabalho em cinco linhas de código'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster propio', 'In-house poster', 'Pôster autoral') },
      { etiqueta: t('Lenguaje', 'Language', 'Linguagem'), valor: t('C, más o menos', 'C, more or less', 'C, mais ou menos') },
      { etiqueta: t('Termina', 'Ends', 'Termina'), valor: t('Nunca: no tiene break', 'Never. There’s no break.', 'Nunca. Não tem break.') },
      { etiqueta: t('Medidas', 'Dimensions', 'Dimensões'), valor: '50 × 73 cm' },
    ],
    nota: t(
      'Café, código, mate y pool, en ese orden y **sin condición de salida**. Lo diseñamos nosotros con la misma letra de las pantallas del estudio, y cuelga arriba de la mesa gamer para que nadie se olvide de la última línea.',
      'Coffee, code, mate and pool, in that order and **with no exit condition**. We designed it using the same typeface as our studio screens. It hangs above the gaming desk so nobody forgets the last line.',
      'Café, código, mate e sinuca, nessa ordem e **sem condição de saída**. Criamos o pôster com a mesma fonte das telas do estúdio e penduramos acima da mesa gamer pra ninguém esquecer a última linha.',
    ),
    modelo: '/models/objetos/poster-bucle.glb',
    lugar: [0, 1.653, 4.983],
    giro: HACIA_ADENTRO,
    caja: [0.504, 0.734, 0.034],
    ancla: 'ancla_poster_bucle',
    ...COLGADO,
  },
  {
    id: 'poster-binario',
    nombre: '0x4F 0x54',
    que: t('Cinco bytes, y dos que se prenden', 'Five bytes, two of them lit up', 'Cinco bytes, dois deles acesos'),
    datos: [
      { etiqueta: t('Tipo', 'Type', 'Tipo'), valor: t('Póster propio', 'In-house poster', 'Pôster autoral') },
      { etiqueta: t('En binario', 'In binary', 'Em binário'), valor: '01001111 01010100' },
      { etiqueta: t('En ASCII', 'In ASCII', 'Em ASCII'), valor: 'OT' },
      { etiqueta: t('Medidas', 'Dimensions', 'Dimensões'), valor: '39 × 39 cm' },
    ],
    nota: t(
      'Los dos renglones verdes son **nuestro nombre en ASCII**: 0x4F es la O y 0x54 la T. Los otros tres están de relleno, para que no sea tan fácil. Si lo leíste antes de llegar acá, sos de los nuestros.',
      'The two green lines spell **our name in ASCII**: 0x4F is O and 0x54 is T. The other three are there to make it a little harder. If you figured it out before you got here, you’re one of us.',
      'As duas linhas verdes mostram **nosso nome em ASCII**: 0x4F é a letra O e 0x54 é a letra T. As outras três estão aí pra dificultar um pouco. Se você decifrou antes de chegar aqui, é dos nossos.',
    ),
    modelo: '/models/objetos/poster-binario.glb',
    lugar: [-4.825, 1.804, -4.843],
    giro: HACIA_EL_FONDO,
    caja: [0.392, 0.392, 0.034],
    ancla: 'ancla_poster_binario',
    ...COLGADO,
  },
]

export function objetoPorId(id: string | null): ObjetoInspeccionable | null {
  return objetos.find((o) => o.id === id) ?? null
}

/** Si se lo toca desde ese lugar: los de `donde` sólo ahí, el resto desde los del menú. */
export function disponible(objeto: ObjetoInspeccionable, lugar: { id: string; volverA?: string }): boolean {
  return objeto.donde ? objeto.donde === lugar.id : !lugar.volverA
}

/** Fuera de escritorio: lo del estante, y el termo que Joaquín tiene en la mano en Servicios. */
export function enCelular(objeto: ObjetoInspeccionable, lugar: { id: string }): boolean {
  return objeto.donde ? objeto.donde === lugar.id : objeto.id === 'termo-equipo' && lugar.id === 'servicios'
}
