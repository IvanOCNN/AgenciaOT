import { LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three'
import { formatoDeLuz } from './formatoDeLuz'
import type { Texture, WebGLRenderer } from 'three'

const VERTICE = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/**
 * Lo que pasa del umbral en el canal más alto, no en la luma: un rojo puro
 * tiene luma 0,2 y con la luma no brillaba nunca. Se escala el color entero,
 * así el halo conserva el tono del emisor.
 */
const UMBRAL = /* glsl */ `
  uniform sampler2D uFuente;
  uniform float uUmbral;
  uniform vec2 uMediaMuestra;
  varying vec2 vUv;
  vec3 emision(vec2 uv) {
    vec3 c = texture2D(uFuente, uv).rgb;
    float m = max(c.r, max(c.g, c.b));
    return c * max(m - uUmbral, 0.0) / max(m, 1e-4);
  }
  void main() {
    // Tomar los cuatro emisores antes de reducir para conservar los LED de un píxel.
    vec2 d = uMediaMuestra;
    vec2 e = vec2(d.x, -d.y);
    vec3 halo = d.x == 0.0 ? emision(vUv) :
      (emision(vUv-d) + emision(vUv+d) + emision(vUv-e) + emision(vUv+e)) * 0.25;
    gl_FragColor = vec4(halo, 1.0);
  }
`

/** Desenfoque gaussiano en una dirección: cinco lecturas con filtro lineal valen nueve. */
const DESENFOQUE = /* glsl */ `
  uniform sampler2D uFuente;
  uniform vec2 uPaso;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uFuente, vUv).rgb * 0.2270270;
    c += (texture2D(uFuente, vUv + uPaso * 1.3846154).rgb + texture2D(uFuente, vUv - uPaso * 1.3846154).rgb) * 0.3162162;
    c += (texture2D(uFuente, vUv + uPaso * 3.2307692).rgb + texture2D(uFuente, vUv - uPaso * 3.2307692).rgb) * 0.0702703;
    gl_FragColor = vec4(c, 1.0);
  }
`

/**
 * El halo de lo que brilla, a media resolución: umbral, y dos vueltas de
 * desenfoque horizontal y vertical, la segunda con el doble de paso: cinco
 * pasadas. Son dos búferes de luz (`formatoDeLuz`) a la mitad del canvas en píxeles
 * CSS, así el halo mide lo mismo con cualquier dpr y con PS1. `Post` lo suma
 * a la escena antes del tono.
 */
export function crearBloom(umbral: number, gl: WebGLRenderer) {
  const opciones = { ...formatoDeLuz(gl), minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }
  const a = new WebGLRenderTarget(1, 1, opciones)
  const b = new WebGLRenderTarget(1, 1, opciones)
  const material = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
    new ShaderMaterial({ vertexShader: VERTICE, fragmentShader, uniforms, depthTest: false, depthWrite: false })
  const mediaMuestra = new Vector2()
  const umbralM = material(UMBRAL, { uFuente: { value: null }, uUmbral: { value: umbral }, uMediaMuestra: { value: mediaMuestra } })
  const desenfoque = material(DESENFOQUE, { uFuente: { value: null }, uPaso: { value: new Vector2() } })
  const cuadro = new Mesh(new PlaneGeometry(2, 2), umbralM)
  const escena = new Scene().add(cuadro)
  const camara = new OrthographicCamera()
  const radio = new Vector2()
  const tamano = new Vector2(1, 1)

  const pasada = (gl: WebGLRenderer, m: ShaderMaterial, destino: WebGLRenderTarget) => {
    cuadro.material = m
    gl.setRenderTarget(destino)
    gl.render(escena, camara)
  }

  return {
    textura: a.texture as Texture,
    ajustar(ancho: number, alto: number, reducir = false) {
      mediaMuestra.set(reducir ? 0.5 / ancho : 0, reducir ? 0.5 / alto : 0)
      tamano.set(Math.max(1, Math.round(ancho / 2)), Math.max(1, Math.round(alto / 2)))
      // Con el halo reducido conservamos el paso en píxeles de la escena.
      if (reducir) radio.set(ancho, alto)
      else radio.copy(tamano)
      a.setSize(tamano.x, tamano.y)
      b.setSize(tamano.x, tamano.y)
    },
    dibujar(gl: WebGLRenderer, fuente: Texture) {
      umbralM.uniforms.uFuente.value = fuente
      pasada(gl, umbralM, a)
      for (const paso of [1, 2]) {
        desenfoque.uniforms.uFuente.value = a.texture
        desenfoque.uniforms.uPaso.value.set(paso / radio.x, 0)
        pasada(gl, desenfoque, b)
        desenfoque.uniforms.uFuente.value = b.texture
        desenfoque.uniforms.uPaso.value.set(0, paso / radio.y)
        pasada(gl, desenfoque, a)
      }
    },
    dispose() {
      a.dispose()
      b.dispose()
      umbralM.dispose()
      desenfoque.dispose()
      cuadro.geometry.dispose()
    },
  }
}
