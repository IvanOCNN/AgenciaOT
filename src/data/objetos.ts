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
]

export function objetoPorId(id: string | null): ObjetoInspeccionable | null {
  return objetos.find((o) => o.id === id) ?? null
}

/** Si se lo toca desde ese lugar: los de `donde` sólo ahí, el resto desde los del menú. */
export function disponible(objeto: ObjetoInspeccionable, lugar: { id: string; volverA?: string }): boolean {
  return objeto.donde ? objeto.donde === lugar.id : !lugar.volverA
}
