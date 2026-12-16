/**
 * Los objetos del estudio que se pueden mirar de cerca: `?inspeccion`.
 * Ver `specs/inspeccion.md`.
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
}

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
]

export function objetoPorId(id: string | null): ObjetoInspeccionable | null {
  return objetos.find((o) => o.id === id) ?? null
}
