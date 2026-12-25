import { t } from '../idioma'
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
  { id: 'puesto_isla', ancla: { objeto: 'puesto_isla' }, girarConElAncla: true, accion: 'trabajar' },
  { id: 'puesto_sillon', ancla: { objeto: 'puesto_sillon' }, girarConElAncla: true, accion: 'viendo' },
  { id: 'puesto_gamer', ancla: { objeto: 'puesto_gamer' }, girarConElAncla: true, accion: 'jugando' },
  { id: 'puesto_cafe', ancla: { objeto: 'puesto_cafe' }, girarConElAncla: true, accion: 'cafe' },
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
    nombre: t('Inicio', 'Home', 'Início'),
    detalle: t('El estudio entero, con la ciudad al fondo', 'The studio with the city in the background', 'O estúdio com a cidade ao fundo'),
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
    nombre: t('Servicios', 'Services', 'Serviços'),
    detalle: t('El estar, con la tele', 'The lounge and TV', 'A sala com a TV'),
    seccion: 'servicios',
    ancla: { objeto: 'puesto_sillon', offset: [-0.54, 0.83, -0.1] },
    distancia: 3.538,
    altura: 0.35,
    giro: -0.7454,
    fov: 38,
    // Misma posición de cámara, con la mirada sobre el mate y el termo.
    parado: { ancla: { objeto: 'puesto_sillon', offset: [-0.202, 0.83, 0.212] }, distancia: 3.568, giro: -0.8747, fov: 26 },
  },
  {
    // De frente, por sobre los monitores, con la cocina y quien se hace el café atrás.
    // 60 cm más alta y mirando 10 cm más abajo: a la altura de antes los brazos se
    // perdían detrás de la laptop y el monitor de adelante tapaba medio cuerpo.
    id: 'equipo',
    nombre: t('Equipo', 'Team', 'Equipe'),
    detalle: t('La isla, con la cocina atrás', 'The island with the kitchen behind it', 'A ilha com a cozinha ao fundo'),
    seccion: 'equipo',
    ancla: { objeto: 'puesto_isla', offset: [-0.15, 0.85, -0.12] },
    distancia: 3.397,
    altura: 0.95,
    giro: 0.7438,
    fov: 40,
    parado: { fov: 26 },
  },
  {
    // De perfil, con el pool, el estar y la ciudad detrás. 405 px/m. 70 cm
    // más alta que antes: desde abajo el respaldo de la silla le tapaba el brazo.
    // Parada mira a la persona: apaisada está en el tercio derecho y no entraba.
    id: 'gamer',
    nombre: 'Gamer',
    detalle: t('La PC gamer, con la ciudad al fondo', 'The gaming PC overlooking the city', 'O PC gamer com a cidade ao fundo'),
    seccion: 'inicio',
    // Desde el mismo punto, mirar más hacia la PC para incluir el cuadro entero.
    ancla: { objeto: 'puesto_gamer', offset: [0.8, 1.07, -0.42] },
    distancia: 3.545,
    altura: 0.662,
    giro: -1.416,
    fov: 42,
    aspectoMinimo: 1.65,
    parado: { ancla: { objeto: 'puesto_gamer', offset: [0.389, 0.63, 0.509] }, distancia: 3.213, altura: 1.05, giro: -1.9464, fov: 37 },
  },
  {
    // Desde el lado del estar, por sobre la mesa de pool: quien juega y la
    // biblioteca al fondo. Del rincón de enfrente se veía todo el estudio, pero
    // el viaje desde Gamer le pasaba por encima a quien juega.
    id: 'pool',
    nombre: t('Pool', 'Pool', 'Sinuca'),
    detalle: t('La mesa de pool, bajo sus lámparas', 'The pool table under the lights', 'A mesa de sinuca sob as luminárias'),
    seccion: 'inicio',
    ancla: { objeto: 'vista_inicio', offset: [3.3, -0.15, 4.5] },
    distancia: 3.111,
    altura: 1.05,
    giro: 2.3562,
    fov: 55,
    parado: { ancla: { objeto: 'vista_inicio', offset: [3.555, -0.15, 4.755] }, distancia: 3.132, giro: 2.4714, fov: 45 },
  },
  {
    // Desde el estar, a la altura de los ojos y con lente largo: la barra, las
    // banquetas y quien se hace el café, con los globos por encima de su cabeza.
    // Desde arriba, parado en la cafetera, un globo le tapaba la cara.
    id: 'cocina',
    nombre: t('Cocina', 'Kitchen', 'Cozinha'),
    detalle: t('La cocina, con el café en marcha', 'The kitchen, with coffee brewing', 'A cozinha com o café passando'),
    seccion: 'inicio',
    ancla: { objeto: 'puesto_cafe', offset: [-0.28, 1.0, 0.326] },
    distancia: 5.089,
    altura: 0.62,
    // Abrir el ángulo para que la heladera no tape la cafetera de filtro.
    giro: 0.49,
    fov: 38,
    parado: { fov: 30 },
  },
]

/*
  La biblioteca entera, de frente y a la altura del pecho. Está en el menú y también
  se llega desde Pool por la señal. El ancla es
  `vista_inicio` corrida hasta el frente de la biblioteca —x −7,58, z 2—, que
  en `armar-cuarto.py` no tiene vacío propio. Ver `specs/inspeccion.md`.
*/
export const lugarEstante: Lugar = {
  id: 'estante',
  nombre: t('Estante', 'Shelf', 'Estante'),
  detalle: t('La biblioteca, con lo que guardamos', 'Our bookshelf and collection', 'A estante com a nossa coleção'),
  seccion: 'inicio',
  volverA: 'inicio',
  ancla: { objeto: 'vista_inicio', offset: [-9.08, 0.65, 3.5] },
  distancia: 4.0,
  altura: 0.3,
  giro: Math.PI / 2,
  fov: 46,
  aspectoMinimo: 1.72,
}

/**
 * La señal que lleva al estante, desde Pool: un contorno rayado sobre todo el
 * frente de la biblioteca (x −7,58, de z −0,6 a 4,6 y del piso a 3 m) y el
 * texto sobre la punta que se ve, porque la otra queda fuera de cuadro.
 */
export const senalEstante = {
  desde: 'pool',
  punto: [-7.58, 1.6, 3.4] as [number, number, number],
  esquinas: [
    [-7.58, 3.0, 4.6],
    [-7.58, 3.0, -0.6],
    [-7.58, 0, -0.6],
    [-7.58, 0, 4.6],
  ] as [number, number, number][],
}
