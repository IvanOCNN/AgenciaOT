import { NearestFilter, NearestMipmapNearestFilter, ShaderChunk } from 'three'
import type { Material, Texture } from 'three'

/**
 * El look de PlayStation: resolución de consola, color de 15 bits, texturas sin
 * filtrar, vértices que tiemblan, niebla y la luz en bandas. Ver
 * `specs/escena.md`, "El look es PS1", y `specs/imagen.md`.
 *
 * **Viene prendido desde el 2026-12-17.**
 *
 *   ?sinps1       apagado: el look de basement de antes
 *   ?ps1=240      otra altura objetivo del búfer (`?ps1=0` también lo apaga)
 *   ?afin=0.4     cuánto se deforma la textura sin perspectiva, de 0 a 1
 *   ?niebla=5,22  dónde empieza y dónde tapa la niebla, en metros; `no` la saca
 *   ?entero=no    el búfer al alto pedido, aunque el píxel no sea un entero de pantalla
 */
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

/**
 * **La perilla.** El alto al que se apunta con el búfer de la escena, en píxeles
 * de consola. El búfer real es el alto del canvas dividido por un entero, de 2
 * para arriba: cada píxel de consola es un cuadrado parejo de pantalla. Con
 * 540, un monitor de 1080 da 540 (×2), uno de 900 da 450 y uno de 720, 360.
 * El 2026-12-17 fue 360 y Fabri lo pidió más nítido: ver specs/escena.md.
 */
const ALTO_PS1 = 540

export const numero = (crudo: string | null | undefined, porOmision: number, minimo: number, maximo: number) => {
  const n = crudo ? Number(crudo) : NaN
  return Number.isFinite(n) ? Math.min(maximo, Math.max(minimo, n)) : porOmision
}

const ENTERO = q?.get('entero') !== 'no'
const pedido = q?.get('ps1')
const objetivo = pedido ? Number(pedido) : ALTO_PS1

/**
 * El alto del búfer para un canvas de `altoCanvas` píxeles: el más cercano al
 * objetivo que lo divide en un entero.
 */
export function altoPs1(altoCanvas: number, alto = objetivo, entero = ENTERO) {
  if (!entero) return Math.max(1, Math.min(altoCanvas, Math.round(Math.max(120, alto))))
  // Nunca ×1 sin pedirlo: en una pantalla chica el PS1 desaparecería.
  const minimo = alto >= altoCanvas ? 1 : 2
  const factor = Math.max(minimo, Math.round(altoCanvas / Math.max(120, alto)))
  return Math.max(1, Math.round(altoCanvas / factor))
}

const niebla = q?.get('niebla')
const [cerca, lejos] = (niebla ?? '').split(',')

export const PS1 = {
  activo: !q?.has('sinps1') && Number.isFinite(objetivo) && objetivo > 0,
  /** El alto objetivo; el del búfer lo da `altoPs1`. */
  objetivo: Math.max(120, objetivo || ALTO_PS1),
  /** De 0 a 1: 0 es la textura con perspectiva; 1, la consola entera. */
  afin: numero(q?.get('afin'), 0, 0, 1),
  /** La niebla de distancia, en metros, o `null` sin niebla. */
  niebla: niebla === 'no' ? null : (() => {
    const l = numero(lejos, 26, 1, 400)
    return { cerca: Math.min(numero(cerca, 6, 0, 200), l - 0.5), lejos: l }
  })(),
}

/**
 * Los vértices caen en la grilla de píxeles del búfer chico, como en la consola,
 * que no tenía precisión de subpíxel: al moverse la cámara, la geometría tiembla.
 *
 * Se parchea el chunk una vez al importar, antes de que se compile nada. El
 * aspecto sale de la propia proyección (P11 / P00), así que no hace falta
 * uniform; el alto, del canvas al cargar la página. Si la ventana cambia de
 * factor (de 1080 a 900) la grilla queda en 540 y el búfer en 450: los
 * vértices siguen temblando, ya no sobre el píxel exacto.
 *
 * Sólo con cámara en perspectiva (P33 = 0): el carrusel de proyectos usa three
 * con una ortográfica y sus tarjetas no tienen que saltar.
 *
 * Ahí mismo sale la textura afín: la coordenada por `w`, interpolada con
 * perspectiva y dividida en el fragmento, queda lineal en la pantalla.
 */
if (PS1.activo && !ShaderChunk.project_vertex.includes('grillaPs1')) {
  // Parada la pantalla, el lienzo es la franja 16:9 de `CabinScene`, no la ventana.
  const altoCanvas =
    typeof window === 'undefined'
      ? 900
      : window.innerWidth < window.innerHeight
        ? Math.round((window.innerWidth * 9) / 16)
        : window.innerHeight
  const alto = altoPs1(altoCanvas).toFixed(1)
  ShaderChunk.project_vertex += /* glsl */ `
  if (gl_Position.w > 0.0 && projectionMatrix[3][3] == 0.0) {
    vec2 grillaPs1 = vec2(${alto} * projectionMatrix[1][1] / projectionMatrix[0][0], ${alto}) * 0.5;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * grillaPs1 + 0.5) / grillaPs1 * gl_Position.w;
  }
`
  if (PS1.afin > 0) {
    // UV_AFIN marca que el shader trae `uv_pars_vertex`: el de puntos usa
    // `project_vertex` sin él y no tiene `vMapUv`.
    const varying = '\n#ifdef USE_MAP\n\tvarying vec3 vMapUvAfin;\n\t#define UV_AFIN\n#endif\n'
    ShaderChunk.uv_pars_vertex += varying
    ShaderChunk.uv_pars_fragment += varying
    ShaderChunk.project_vertex += '\n#ifdef UV_AFIN\n\tvMapUvAfin = vec3(vMapUv, 1.0) * gl_Position.w;\n#endif\n'
    ShaderChunk.map_fragment = ShaderChunk.map_fragment.replace(
      'texture2D( map, vMapUv )',
      `texture2D( map, mix( vMapUv, vMapUvAfin.xy / vMapUvAfin.z, ${PS1.afin.toFixed(3)} ) )`,
    )
  }
}

/** Si un cuerpo es de los PS1, por la carpeta de su textura (`<nombre>-ps1/`). */
export const esCuerpoPs1 = (ruta?: string) => !!ruta?.includes('-ps1/')

/**
 * Cuánto de su color se ve un cuerpo PS1 sin luz; `?propia=` lo prueba. La luz y la
 * sombra ya vienen pintadas en su textura: la del cuarto lo asienta, no le lava la cara.
 * Lo que lleva en la mano va igual (`DeMano.tsx`).
 */
export const LUZ_PROPIA_PS1 = numero(q?.get('propia'), 0.6, 0, 1)

/**
 * Una textura como la leía la consola: el téxel más cercano, sin suavizar.
 *
 * Con mipmaps, aunque la consola no los tenía: allá la textura casi siempre se
 * agrandaba, y acá, con texturas de 512 y más, se achica. Sin ellos cada píxel agarra un
 * téxel suelto y las telas hierven de ruido.
 */
export function texturaPs1(t: Texture) {
  t.magFilter = NearestFilter
  t.minFilter = NearestMipmapNearestFilter
  t.anisotropy = 1
  t.needsUpdate = true
}

/** Sin normal map: la consola iluminaba por vértice, y leídos sin filtro hacen ruido. */
export function materialPs1(m: Material) {
  const conNormal = m as Material & { normalMap?: Texture | null }
  if (!conNormal.normalMap) return
  conNormal.normalMap = null
  m.needsUpdate = true
}
