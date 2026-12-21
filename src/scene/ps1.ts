import { NearestFilter, NearestMipmapLinearFilter, ShaderChunk, ShaderLib } from 'three'
import type { Texture } from 'three'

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
 * 768, un monitor de 1440 da 720 (×2), uno de 1080, 540 y uno de 768, 768.
 * Fue 360 y después 540, que a 1440 daba 480: ver specs/escena.md.
 */
const ALTO_PS1 = 768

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
  return tamanoPs1(1, altoCanvas, alto, entero).alto
}

/** Dividir los dos ejes antes de redondear: la franja 16:9 de 390 × 219,375
 * perdería una columna si calculáramos el ancho a partir de 219. */
export function tamanoPs1(anchoCss: number, altoCss: number, alto = objetivo, entero = ENTERO) {
  // Nunca ×1 sin pedirlo: en una pantalla chica el PS1 desaparecería.
  const minimo = alto >= altoCss ? 1 : 2
  // En ultrapanorámicas, el alto solo no alcanza para limitar la memoria.
  const porArea = pedido ? 1 : Math.ceil(Math.sqrt(anchoCss * altoCss / (1366 * 768)))
  const factor = entero
    ? Math.max(minimo, porArea, Math.round(altoCss / Math.max(120, alto)))
    : Math.max(1, altoCss / Math.max(120, Math.round(alto)))
  return {
    ancho: Math.max(1, Math.round(anchoCss / factor)),
    alto: Math.max(1, Math.round(altoCss / factor)),
  }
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

// UniformsUtils.clone conserva la referencia a un objeto plano. Con Vector2
// cada material se quedaría con una copia del tamaño que tenía al compilar.
const grillaPs1: { x: number; y: number } = ShaderLib.basic.uniforms.uGrillaPs1?.value ?? { x: 1, y: 1 }

export function ajustarGrillaPs1(ancho: number, alto: number) {
  grillaPs1.x = Math.max(1, ancho)
  grillaPs1.y = Math.max(1, alto)
}

/**
 * Los vértices caen en la grilla de píxeles del búfer chico, como en la consola,
 * que no tenía precisión de subpíxel: al moverse la cámara, la geometría tiembla.
 *
 * El uniform sigue al búfer sin recompilar. Se redondea desde la esquina:
 * con un ancho impar el centro de la pantalla cae a medio píxel del borde.
 *
 * Sólo con cámara en perspectiva (P33 = 0): el carrusel de proyectos usa three
 * con una ortográfica y sus tarjetas no tienen que saltar.
 *
 * Ahí mismo sale la textura afín: la coordenada por `w`, interpolada con
 * perspectiva y dividida en el fragmento, queda lineal en la pantalla.
 */
if (PS1.activo && !ShaderLib.basic.uniforms.uGrillaPs1) {
  const proyeccion = /* glsl */ `
  #include <project_vertex>
  #ifndef INSPECCION_DETALLE
  if (gl_Position.w > 0.0 && projectionMatrix[3][3] == 0.0) {
    vec2 pixelPs1 = (gl_Position.xy / gl_Position.w * 0.5 + 0.5) * uGrillaPs1;
    gl_Position.xy = (floor(pixelPs1 + 0.5) / uGrillaPs1 * 2.0 - 1.0) * gl_Position.w;
  }
  #endif
`
  // Sólo los programas de three que proyectan vértices. El revelado y el
  // contorno siguen encontrando el include en su onBeforeCompile.
  for (const shader of Object.values(ShaderLib)) {
    if (!shader.vertexShader.includes('#include <project_vertex>')) continue
    shader.uniforms.uGrillaPs1 = { value: grillaPs1 }
    shader.vertexShader = 'uniform vec2 uGrillaPs1;\n' + shader.vertexShader.replace('#include <project_vertex>', proyeccion)
  }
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
 * téxel suelto y las telas hierven de ruido. Se mezcla sólo entre niveles para
 * que el detalle no salte al moverse la cámara.
 */
export function texturaPs1(t: Texture) {
  t.magFilter = NearestFilter
  t.minFilter = t.generateMipmaps || t.mipmaps.length > 1 ? NearestMipmapLinearFilter : NearestFilter
  t.anisotropy = 1
  t.needsUpdate = true
}

