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
  { id: 'puesto_gamer', ancla: { objeto: 'puesto_gamer' }, girarConElAncla: true, accion: 'jugando', haciendo: 'En la PC gamer' },
  { id: 'puesto_cafe', ancla: { objeto: 'puesto_cafe' }, girarConElAncla: true, accion: 'cafe', haciendo: 'Haciéndose un café' },
]

/*
  Las vistas del estudio. Las tres primeras abren una sección del sitio; las
  otras son rincones y abren la de Inicio. Cada una cuelga de un `puesto_*` o
  una `vista_*` del .glb: si el puesto se corre al rehornear, la cámara se corre
  con él y `encuadres.test.ts` vuelve a medir el aire. Al lado, los píxeles por
  metro que deja sobre la persona a 1600 × 900. Criterio y medidas en
  `specs/camaras.md`.
*/
export const lugaresCuarto: Lugar[] = [
  {
    // El estudio a 1,3 m y casi horizontal, desde la pared del frente y pasada la
    // biblioteca: los escritorios, el estar, el pool y la PC gamer. La cocina
    // queda a la izquierda, fuera de cuadro, con su isla y quien hace el café.
    id: 'inicio',
    nombre: 'Inicio',
    detalle: 'El estudio entero, con la ciudad al fondo',
    ancla: { objeto: 'vista_inicio', offset: [1.49, 0.4, 1.3] },
    distancia: 8.996,
    altura: -0.1,
    giro: -1.047,
    fov: 58,
    miraHorneada: [2.99, 1.4, -0.2],
    // Parado, de lejos la gente quedaba de 60 px por metro: más cerca y mirando a la isla de trabajo, no a la de la cocina.
    parado: { ancla: { objeto: 'vista_inicio', offset: [-0.8, 0, -0.5] }, distancia: 5.982, altura: 0.3, giro: -0.9039, fov: 46, miraHorneada: [0.7, 1.0, -2.0] },
  },
  {
    // El sillón entero de tres cuartos, desde al lado de la tele. 352 px/m.
    id: 'servicios',
    nombre: 'Servicios',
    detalle: 'El estar, con la tele',
    seccion: 'servicios',
    ancla: { objeto: 'puesto_sillon', offset: [-0.54, 0.83, -0.1] },
    distancia: 3.538,
    altura: 0.35,
    giro: -0.7454,
    fov: 38,
    parado: { fov: 26 },
  },
  {
    // De frente, por sobre los monitores, con la cocina y quien se hace el café atrás.
    // 60 cm más alta y mirando 10 cm más abajo: a la altura de antes los brazos se
    // perdían detrás de la laptop y el monitor de adelante tapaba medio cuerpo.
    id: 'equipo',
    nombre: 'Equipo',
    detalle: 'La isla, con la cocina atrás',
    seccion: 'equipo',
    ancla: { objeto: 'puesto_isla', offset: [-0.15, 0.85, -0.12] },
    distancia: 3.397,
    altura: 0.95,
    giro: 0.7438,
    fov: 40,
    parado: { fov: 26 },
  },
  {
    // De perfil, con el pool, el estar y la ciudad detrás. 443 px/m.
    // Parada mira a la persona: apaisada está en el tercio derecho y no entraba.
    id: 'gamer',
    nombre: 'Gamer',
    detalle: 'La PC gamer, con la ciudad al fondo',
    seccion: 'inicio',
    ancla: { objeto: 'puesto_gamer', offset: [0.8, 0.79, -0.97] },
    distancia: 3.669,
    altura: 0.25,
    giro: -1.2663,
    fov: 42,
    parado: { ancla: { objeto: 'puesto_gamer', offset: [0.5, 0.69, -0.02] }, distancia: 3.167, altura: 0.3, giro: -1.7775, fov: 36 },
  },
  {
    // Desde el lado del estar, por sobre la mesa de pool: quien juega y la
    // biblioteca al fondo. Del rincón de enfrente se veía todo el estudio, pero
    // el viaje desde Gamer le pasaba por encima a quien juega.
    id: 'pool',
    nombre: 'Pool',
    detalle: 'La mesa de pool, bajo sus lámparas',
    seccion: 'inicio',
    ancla: { objeto: 'vista_inicio', offset: [3.3, -0.15, 4.5] },
    distancia: 3.111,
    altura: 1.05,
    giro: 2.3562,
    fov: 55,
    parado: { fov: 40 },
  },
  {
    // Desde arriba y por detrás de la barra, con lente largo: la cocina entera y
    // quien se hace el café, entre los globos. De la esquina de antes no se
    // llegaba viajando sin pasar junto a las lámparas del escritorio. Mira 50 cm
    // más abajo desde la misma altura y 5° más a la izquierda: sentado en la
    // banqueta entra con los pies, y parado el globo ya no le tapa la cara.
    id: 'cocina',
    nombre: 'Cocina',
    detalle: 'La cocina, con el café en marcha',
    seccion: 'inicio',
    ancla: { objeto: 'puesto_cafe', offset: [-0.28, 0.45, -0.221] },
    distancia: 5.677,
    altura: 2.75,
    giro: 0.36,
    fov: 35,
    parado: { fov: 26 },
  },
]
