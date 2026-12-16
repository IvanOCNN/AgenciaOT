import { NearestFilter, NearestMipmapNearestFilter, ShaderChunk } from 'three'
import type { Material, Texture } from 'three'

/**
 * El look de PlayStation: resolución de consola, texturas sin filtrar y
 * vértices que tiemblan. Ver `specs/escena.md`.
 *
 * **Viene apagado.** La referencia volvió a ser basement: resolución completa,
 * y lo retro sólo en la trama de `Post`.
 *
 *   ?ps1        el look con la altura por omisión (240, la de la consola)
 *   ?ps1=360    el look con otra altura del búfer: más alto, menos pixelado
 *   ?sinps1     apagado aunque ALTO_PS1 diga otra cosa
 */
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null

/**
 * **La perilla.** Alto en píxeles del búfer en el que se dibuja la escena.
 *
 * 0 lo apaga. 240 es la consola, con píxeles de unos cuatro de pantalla; 360 o
 * 480 son un punto medio. Menos de 120 no se acepta.
 */
const ALTO_PS1 = 0

const pedido = q?.get('ps1')
const alto = pedido === null || pedido === undefined ? ALTO_PS1 : Number(pedido) || 240

export const PS1 = {
  activo: !q?.has('sinps1') && alto > 0,
  /** Alto del búfer en el que se dibuja la escena, en píxeles de consola. */
  alto: Math.max(120, alto),
}

/**
 * Los vértices caen en la grilla de píxeles del búfer chico, como en la consola,
 * que no tenía precisión de subpíxel: al moverse la cámara, la geometría tiembla.
 *
 * Se parchea el chunk una vez al importar, antes de que se compile nada. El
 * aspecto sale de la propia proyección (P11 / P00), así que no hace falta uniform.
 */
if (PS1.activo && !ShaderChunk.project_vertex.includes('grillaPs1')) {
  const alto = PS1.alto.toFixed(1)
  ShaderChunk.project_vertex += /* glsl */ `
  if (gl_Position.w > 0.0) {
    vec2 grillaPs1 = vec2(${alto} * projectionMatrix[1][1] / projectionMatrix[0][0], ${alto}) * 0.5;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * grillaPs1 + 0.5) / grillaPs1 * gl_Position.w;
  }
`
}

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
