import { FrontSide, ShaderMaterial } from 'three'
import type { Material, Texture } from 'three'
import { escalaBufer } from './bufer'

/** De 0 a 1: los conos aparecen cuando termina la entrada. */
export const conos = { aparece: { value: 0 } }

const VERTICE = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vVista;

  void main() {
    vUv = uv;
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    vVista = v.xyz;
    vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * v;
  }
`

const FRAGMENTO = /* glsl */ `
  uniform sampler2D uPaleta;
  uniform float uEscala;
  uniform float uAparece;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vVista;

  float bayer2(vec2 a) {
    a = floor(a);
    return fract(a.x * 0.5 + a.y * a.y * 0.75);
  }
  #define bayer4(a) (bayer2(0.5 * (a)) * 0.25 + bayer2(a))

  void main() {
    // u elige el color de la paleta de brillos. El glTF da vuelta la v: acá vale
    // 1 en la boca y 0 en la punta, así que el punteado se espesa hacia el piso.
    vec3 color = texture2D(uPaleta, vec2(vUv.x, 0.5)).rgb;
    float densidad = 0.2 * pow(1.0 - vUv.y, 2.0);
    // De perfil el cono se ve por la cara: más ralo, y la silueta no queda dura.
    densidad *= smoothstep(0.05, 0.7, abs(dot(normalize(vNormal), normalize(-vVista))));
    // Cerca de la lente se apaga: un cono entre la cámara y alguien le punteaba la cara.
    densidad *= smoothstep(2.0, 3.6, length(vVista));
    // Un punto por píxel CSS; con PS1, donde el píxel del búfer es más grande, uno por píxel del búfer.
    if (bayer4(gl_FragCoord.xy / max(uEscala, 1.0)) >= densidad * uAparece) discard;
    gl_FragColor = vec4(color * mix(0.8, 0.3, vUv.y), 1.0);
    #include <colorspace_fragment>
  }
`

/**
 * El cono de luz bajo una lámpara: un punteado de píxeles CSS, sin mezcla, que
 * se espesa hacia el piso. El charco ya lo pinta el atlas; esto es el
 * aire iluminado. La malla sale de `taller.cono_de_luz` y no se hornea.
 *
 * Lleva `discard`, que apaga el early-Z, pero sólo en su llamada: son pocos
 * píxeles y van al final.
 */
export function crearCono(paleta: Texture): Material {
  const m = new ShaderMaterial({
    name: 'cono',
    uniforms: { uPaleta: { value: paleta }, uEscala: escalaBufer, uAparece: conos.aparece },
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    side: FrontSide,
    depthWrite: false,
  })
  return m
}
