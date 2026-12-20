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
  /** El vacío que tendría que traer `cuarto.glb` para no depender de `lugar`. */
  ancla: string
  /**
   * El lugar fuera del menú donde se lo toca, como el estante. Sin esto, se
   * toca desde los lugares del menú. Ver `disponible`.
   */
  donde?: string
  /** Cómo se presenta abierto, en radianes; sin esto, de tres cuartos y desde arriba. */
  presentacion?: { x: number; y: number }
  /** Hasta cuánto se lo deja girar para cada lado; sin esto, entero. */
  topeGiro?: number
}

/*
  La biblioteca de `armar-cuarto.py`: un vacío en (−X0 + fondo, centro_y) =
  (−7,58, −2,0) de Blender, girado −π/2, con 6 × 4 nichos de 0,861 × 0,721 m.
  Cada cosa va en `en(columna, fila, dx, dy)` de ese vacío; pasado a three es
  (−7,58 + dy − 0,2, piso de la fila, 2,0 + x de la columna + dx). Los modelos
  sueltos miran a +Z y en el estante miran a +X: de ahí el π/2 de cada giro.
*/
const BIBLIOTECA_X = -7.58
const FONDO_NICHO = -0.2
const columna = (c: number) => -2.15208 + 0.86083 * c
const fila = (f: number) => 0.115 + 0.72125 * f
function enElEstante(c: number, f: number, dx = 0, dy = 0): [number, number, number] {
  const r = (v: number) => Math.round(v * 1000) / 1000
  return [r(BIBLIOTECA_X + FONDO_NICHO + dy), r(fila(f)), r(2.0 + columna(c) + dx)]
}
const DE_FRENTE = Math.PI / 2

/*
  Los pósters de `posters()` en `armar-cuarto.py`, sueltos por
  `posters-sueltos.mjs`: el lugar es el origen de cada .glb (la base, con la
  espalda contra la pared) y el giro, su `rotacionY`, como dice su .json.
  Abiertos van de frente y giran poco: atrás no tienen nada.
*/
const COLGADO = { presentacion: { x: 0, y: 0 }, topeGiro: 0.5 }
const HACIA_ADENTRO = Math.PI
const HACIA_EL_FONDO = 0
const HACIA_LA_IZQUIERDA = 4.7124

export const objetos: ObjetoInspeccionable[] = [
  {
    id: 'espresso',
    nombre: 'Máquina de espresso',
    que: 'Tres grupos, sobre la mesada de la cocina',
    datos: [
      { etiqueta: 'Diseño', valor: 'Propio, sin marca' },
      { etiqueta: 'Grupos', valor: '3' },
      { etiqueta: 'Triángulos', valor: '4.864' },
      { etiqueta: 'Textura', valor: 'Una de 1024², pintada' },
      { etiqueta: 'Hecha en', valor: 'Blender' },
    ],
    nota:
      'La armamos pieza por pieza para la barra del estudio, y la marca de la chapa es la nuestra. El metal, la mugre y los cantos gastados no son luz: están pintados en una sola textura.',
    modelo: '/models/objetos/espresso-ot.glb',
    // `cocina.py`: (x0 + 1,76, Y - 0,33) sobre la mesada de 0,92, pasado a
    // three como (x, z, -y). La x la confirma `puesto_cafe` del .glb.
    lugar: [-5.62, 0.92, -4.67],
    giro: 0,
    caja: [1.051, 0.471, 0.597],
    ancla: 'ancla_espresso',
  },

  // De la cocina, del equipo y de la barra: como los pósters, el lugar y el giro
  // salen del .json de cada uno.
  {
    id: 'cafetera-filtro',
    nombre: 'Cafetera de filtro',
    que: 'La de goteo, en la mesada izquierda de la cocina',
    datos: [
      { etiqueta: 'Tipo', valor: 'Cafetera de goteo' },
      { etiqueta: 'Filtro de papel', valor: 'Inventado en 1908' },
      { etiqueta: 'Jarras', valor: 'Dos, de vidrio, sobre sus placas' },
    ],
    nota:
      'La espresso es para lucirse; esta es **la que trabaja de verdad**. El agua caliente gotea sobre el café molido y salen dos jarras, sin presión ni ceremonia. Se prende a la mañana y se apaga cuando alguien se acuerda.',
    modelo: '/models/objetos/cafetera-filtro.glb',
    lugar: [-7.67, 0.92, -2.75],
    giro: 1.5708,
    caja: [0.384, 0.45, 0.493],
    ancla: 'ancla_cafetera_filtro',
  },
  {
    id: 'mate-equipo',
    nombre: 'Mate',
    que: 'El de la mesa del rincón, cebado y con la bombilla puesta',
    datos: [
      { etiqueta: 'Tipo', valor: 'Infusión' },
      { etiqueta: 'Nombre científico', valor: 'Ilex paraguariensis' },
    ],
    nota:
      'La yerba sale de la tierra colorada de **Misiones y Corrientes**, a unas horas de este estudio. Se comparte, va pasando de mano en mano y nadie lleva la cuenta de los cebados. Lo único que no se negocia: **la bombilla no se mueve**.',
    modelo: '/models/objetos/mate-equipo.glb',
    lugar: [0.5247, 0.74, -0.8439],
    giro: 3.6652,
    caja: [0.156, 0.253, 0.141],
    ancla: 'ancla_mate_equipo',
    // De tres cuartos y desde arriba: la yerba y la bombilla a la vista.
    presentacion: { x: 0.6, y: 0.55 },
  },
  {
    id: 'taza-latte',
    nombre: 'Latte',
    que: 'Una taza con rosetta, recién servida en la barra',
    datos: [
      { etiqueta: 'Tipo', valor: 'Café con leche texturizada' },
      { etiqueta: 'Dibujo', valor: 'Rosetta' },
      { etiqueta: 'Cómo sale', valor: 'Moviendo la jarra al verter' },
    ],
    nota:
      'La leche se calienta con vapor hasta que la espuma queda fina como pintura, y el dibujo se hace en el momento de servir. **Dura lo que tarda en enfriarse**: por eso en la barra la vas a ver roja y lisa, que es como queda cuando alguien se distrae con el código.',
    modelo: '/models/objetos/taza-latte.glb',
    lugar: [-7.01, 0.92, -4.61],
    giro: 3.7416,
    caja: [0.168, 0.073, 0.152],
    ancla: 'ancla_taza_latte',
    // Desde arriba: la rosetta es lo que hay que ver.
    presentacion: { x: 0.8, y: 0.45 },
  },

  // La biblioteca. Abajo, de izquierda a derecha mirándola: la cámara, la
  // portátil, el pato y el tocadiscos; al medio, el cubo y Suzanne.
  {
    id: 'pato',
    nombre: 'Pato de goma',
    que: 'El que más bugs encontró en este estudio',
    datos: [
      { etiqueta: 'Tipo', valor: 'Herramienta de depuración' },
      { etiqueta: 'Aparece en', valor: '«The Pragmatic Programmer», 1999' },
      { etiqueta: 'Bugs encontrados', valor: 'Más que cualquiera de nosotros' },
    ],
    nota:
      'Cuando algo no anda, se lo explicamos línea por línea. A mitad de camino **el error aparece solo**: contarlo en voz alta obliga a leer lo que escribiste y no lo que creés que escribiste. Nunca interrumpe y nunca cobra.',
    modelo: '/models/objetos/estante-pato.glb',
    lugar: enElEstante(2, 1, 0.22),
    giro: DE_FRENTE + 0.4,
    caja: [0.107, 0.126, 0.165],
    ancla: 'ancla_pato',
    donde: 'estante',
  },
  {
    id: 'suzanne',
    nombre: 'Suzanne',
    que: 'La mona de Blender, en arcilla y sobre un pedestal',
    datos: [
      { etiqueta: 'Tipo', valor: 'Malla de prueba' },
      { etiqueta: 'Viene con', valor: 'Blender, desde 2002' },
      { etiqueta: 'Caras', valor: '500' },
    ],
    nota:
      'La mona que trae Blender para probar una luz antes de tener algo que iluminar. Este estudio salió del mismo programa: **paredes, muebles y espresso, modelados y horneados por nosotros**, sin un solo modelo comprado. Ella estuvo primero.',
    modelo: '/models/objetos/estante-suzanne.glb',
    lugar: enElEstante(1, 2),
    giro: DE_FRENTE,
    caja: [0.11, 0.143, 0.11],
    ancla: 'ancla_suzanne',
    donde: 'estante',
  },
  {
    id: 'rubik',
    nombre: 'Cubo de Rubik',
    que: 'Un 3 × 3, mezclado y sin apuro por armarlo',
    datos: [
      { etiqueta: 'Tipo', valor: 'Rompecabezas' },
      { etiqueta: 'Creador', valor: 'Ernő Rubik' },
      { etiqueta: 'Año', valor: '1974' },
      { etiqueta: 'Posiciones', valor: 'Unos 43 trillones' },
    ],
    nota:
      'Cualquier mezcla se arma en **20 movimientos o menos**, y se demostró en 2010 partiendo el problema en pedazos que una computadora pudiera revisar de a uno. Con un sistema grande hacemos lo mismo. Este cubo, igual, sigue mezclado desde que llegó.',
    modelo: '/models/objetos/estante-rubik.glb',
    lugar: enElEstante(3, 2, 0.22, 0.05),
    giro: DE_FRENTE + 0.3,
    caja: [0.061, 0.059, 0.061],
    ancla: 'ancla_rubik',
    donde: 'estante',
  },
  {
    id: 'consola',
    nombre: 'Consola portátil',
    que: 'Una de cartuchos, de las de antes',
    datos: [
      { etiqueta: 'Tipo', valor: 'Consola portátil' },
      { etiqueta: 'Pantalla', valor: 'Verde, sin luz propia' },
      { etiqueta: 'Funciona con', valor: 'Cuatro pilas AA' },
    ],
    nota:
      'De acá viene el look de este sitio: **pocos píxeles, pocos colores** y nada que lo disimule. Lo hacemos a propósito y midiendo, porque una imagen chica también es una página que carga rápido. Las pilas, como siempre, se acaban en el mejor momento.',
    modelo: '/models/objetos/estante-consola.glb',
    lugar: enElEstante(3, 1, -0.2, -0.05),
    giro: DE_FRENTE,
    caja: [0.09, 0.151, 0.06],
    ancla: 'ancla_consola',
    donde: 'estante',
  },
  {
    id: 'tocadiscos',
    nombre: 'Tocadiscos',
    que: 'Una bandeja de vinilo, siempre con algo sonando',
    datos: [
      { etiqueta: 'Tipo', valor: 'Bandeja de vinilo' },
      { etiqueta: 'Velocidad', valor: '33 y 1/3 vueltas por minuto' },
      { etiqueta: 'Cada lado', valor: 'Unos veinte minutos' },
    ],
    nota:
      'Un disco se pone y se escucha entero. Es lo más parecido que tenemos a una regla para concentrarnos: **un lado sin mirar el teléfono** y, cuando hay que darlo vuelta, una pausa para ver lo que hicimos. Quién elige el disco es otra discusión.',
    modelo: '/models/objetos/estante-tocadiscos.glb',
    lugar: enElEstante(0, 1),
    giro: DE_FRENTE,
    caja: [0.42, 0.122, 0.33],
    ancla: 'ancla_tocadiscos',
    donde: 'estante',
  },
  {
    id: 'camara',
    nombre: 'Cámara de rollo',
    que: 'De 35 mm, de las que te hacen pensar cada foto',
    datos: [
      { etiqueta: 'Tipo', valor: 'Cámara de rollo' },
      { etiqueta: 'Formato', valor: '35 mm' },
      { etiqueta: 'Rollo', valor: '36 fotos' },
    ],
    nota:
      'A Iván, Joaquín y Nilo **los armamos desde una foto**: la pasamos a un modelo 3D, le pusimos esqueleto y lo sentamos a trabajar en este estudio. Fabricio todavía espera las suyas.',
    modelo: '/models/objetos/estante-camara.glb',
    lugar: enElEstante(5, 1, 0.2, 0.08),
    giro: DE_FRENTE - 0.3,
    caja: [0.137, 0.103, 0.091],
    ancla: 'ancla_camara',
    donde: 'estante',
  },

  // Los pósters. Los de artistas los eligió Fabri; los datos y las notas son nuestros.
  {
    id: 'poster-soda',
    nombre: 'Soda Stereo',
    que: 'El más grande del estudio, con luz propia',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster enmarcado' },
      { etiqueta: 'Banda', valor: 'Trío de Buenos Aires, 1982' },
      { etiqueta: 'Medidas', valor: '90 × 90 cm' },
      { etiqueta: 'Marco', valor: 'Grafito' },
    ],
    nota:
      'Lo colgamos donde había cuatro pósters de programación, y nadie los extrañó. Tres personas que se ponían de acuerdo y llenaban estadios: **nosotros somos cuatro** y todavía discutimos qué disco va en el tocadiscos.',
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
    que: 'Michael Jackson, junto a la mesa de pool',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster enmarcado' },
      { etiqueta: 'Artista', valor: 'Michael Jackson' },
      { etiqueta: 'Disco', valor: '«Thriller», 1982, el más vendido' },
      { etiqueta: 'Marco', valor: 'Latón, 78 × 114 cm' },
    ],
    nota:
      'Va donde antes había un cuadro, al lado del pool, y es el que mira cada tiro. **Nadie juega peor por tenerlo enfrente**, pero tampoco mejor. El marco de latón lo eligió Fabri, y la luz de arriba también.',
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
    que: 'En un pilar del fondo, al lado del ventanal',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster enmarcado' },
      { etiqueta: 'Banda', valor: 'Aberdeen, Washington, 1987' },
      { etiqueta: 'Disco', valor: '«Nevermind», 1991' },
      { etiqueta: 'Medidas', valor: '40 × 59 cm' },
    ],
    nota:
      'Para los días en que el código no compila y hace falta algo **ruidoso de fondo**. Comparte pilar con la ciudad que se ve por el vidrio, que de noche es lo más parecido a Seattle que tenemos en Chaco.',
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
    que: 'En el otro pilar del fondo, con marco de nogal',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster enmarcado' },
      { etiqueta: 'Banda', valor: 'Liverpool, 1960' },
      { etiqueta: 'Integrantes', valor: 'Cuatro' },
      { etiqueta: 'Marco', valor: 'Nogal, 40 × 59 cm' },
    ],
    nota:
      'Cuatro, como nosotros. Ahí se termina el parecido, pero **la cuenta da justa** y nos alcanza para tenerlo colgado frente a Nirvana, del otro lado del ventanal.',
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
    que: 'En el machón de la derecha, al lado del sillón',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster enmarcado' },
      { etiqueta: 'Artista', valor: 'Canadiense, nacido en 1994' },
      { etiqueta: 'Empezó', valor: 'Subiendo videos a YouTube' },
      { etiqueta: 'Marco', valor: 'Blanco, 40 × 59 cm' },
    ],
    nota:
      'Lo eligió Fabri y no se discute. Lo descubrieron por los videos que su mamá subía a YouTube: **lo mismo esperamos de este sitio**, con menos coreografía.',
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
    que: 'Nuestra jornada, en cinco renglones de código',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster propio' },
      { etiqueta: 'Lenguaje', valor: 'C, más o menos' },
      { etiqueta: 'Termina', valor: 'Nunca: no tiene break' },
      { etiqueta: 'Medidas', valor: '50 × 73 cm' },
    ],
    nota:
      'Café, código, mate y pool, en ese orden y **sin condición de salida**. Lo diseñamos nosotros con la misma letra de las pantallas del estudio, y cuelga arriba de la mesa gamer para que nadie se olvide de la última línea.',
    modelo: '/models/objetos/poster-bucle.glb',
    lugar: [-0.45, 1.653, 4.983],
    giro: HACIA_ADENTRO,
    caja: [0.504, 0.734, 0.034],
    ancla: 'ancla_poster_bucle',
    ...COLGADO,
  },
  {
    id: 'poster-funciona',
    nombre: 'Funciona en mi máquina',
    que: 'Un certificado que nadie pidió',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster propio' },
      { etiqueta: 'Emitido por', valor: 'OT Web' },
      { etiqueta: 'Garantía', valor: 'Ninguna' },
      { etiqueta: 'Marco', valor: 'Blanco, 50 × 73 cm' },
    ],
    nota:
      'La frase más vieja del oficio, con sello y todo. La colgamos como recordatorio: **si sólo anda en nuestra compu, no anda**. Por eso cada cambio de este sitio pasa por pruebas antes de publicarse.',
    modelo: '/models/objetos/poster-funciona.glb',
    lugar: [0.5, 1.583, 4.983],
    giro: HACIA_ADENTRO,
    caja: [0.504, 0.734, 0.034],
    ancla: 'ancla_poster_funciona',
    ...COLGADO,
  },
  {
    id: 'poster-binario',
    nombre: '0x4F 0x54',
    que: 'Cinco bytes, y dos que se prenden',
    datos: [
      { etiqueta: 'Tipo', valor: 'Póster propio' },
      { etiqueta: 'En binario', valor: '01001111 01010100' },
      { etiqueta: 'En ASCII', valor: 'OT' },
      { etiqueta: 'Medidas', valor: '39 × 39 cm' },
    ],
    nota:
      'Los dos renglones verdes son **nuestro nombre en ASCII**: 0x4F es la O y 0x54 la T. Los otros tres están de relleno, para que no sea tan fácil. Si lo leíste antes de llegar acá, sos de los nuestros.',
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
