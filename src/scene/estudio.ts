import type { Lugar } from './lugares'
import type { Puesto } from './puestos'

/**
 * **El estudio es la portada desde el 2026-11-28.** Se arma en Blender con
 * `scripts/armar-cuarto.py`, se hornea con `hornear-cuarto.py` y se publica con
 * `publicar-cuarto.mjs`; ver `specs/escena.md`, "El estudio".
 */

/**
 * **Los puestos no se escriben acá: se leen del .glb.** Cada `puesto_*` es un
 * Empty que en Blender lleva colgado su mueble, así que la posición y el giro
 * salen de ahí. Moverlo en Blender mueve a la persona en el sitio. Lo único que
 * se escribe es qué hace cada uno, que tiene que coincidir con el `ot_pose` del
 * Empty: `armar-cuarto.py` chequea el traspaso con esa pose.
 */
export const puestosCuarto: Puesto[] = [
  { id: 'puesto_isla', ancla: { objeto: 'puesto_isla' }, girarConElAncla: true, accion: 'trabajar', haciendo: 'Trabajando en la isla' },
  { id: 'puesto_sillon', ancla: { objeto: 'puesto_sillon' }, girarConElAncla: true, accion: 'viendo', haciendo: 'En el sillón, mirando la tele' },
  { id: 'puesto_gamer', ancla: { objeto: 'puesto_gamer' }, girarConElAncla: true, accion: 'trabajar', haciendo: 'En la PC gamer' },
  { id: 'puesto_cafe', ancla: { objeto: 'puesto_cafe' }, girarConElAncla: true, accion: 'telefono', haciendo: 'Haciéndose un café' },
]

/*
  Las tres vistas, una por sección del sitio. Cada una mira a un `vista_*` del
  .glb; la distancia, la altura y el giro los imprime `armar-cuarto.py` en
  `informe.txt`, a partir de sus `VISTAS`.
*/
export const lugaresCuarto: Lugar[] = [
  {
    id: 'inicio',
    nombre: 'Inicio',
    detalle: 'El estudio entero, con la ciudad al fondo',
    ancla: { objeto: 'vista_inicio' },
    distancia: 8.556,
    altura: 1.3,
    giro: -0.7937,
    miraHorneada: [1.5, 1.0, -1.5],
  },
  {
    id: 'servicios',
    nombre: 'Servicios',
    detalle: 'El estar, con la tele',
    seccion: 'servicios',
    ancla: { objeto: 'vista_servicios' },
    distancia: 3.833,
    altura: 0.85,
    giro: -0.264,
    miraHorneada: [6.3, 0.75, -2.6],
  },
  {
    id: 'equipo',
    nombre: 'Equipo',
    detalle: 'La oficina, con la cocina atrás',
    seccion: 'equipo',
    ancla: { objeto: 'vista_equipo' },
    distancia: 3.667,
    altura: 0.8,
    giro: 0.4515,
    miraHorneada: [-1.8, 0.95, -0.6],
  },
]
