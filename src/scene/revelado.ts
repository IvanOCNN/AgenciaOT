import { Vector2 } from 'three'

/** Sólo el plano lee estos uniformes. El estudio conserva sus materiales definitivos. */
export const entrada = {
  progreso: { value: 0 },
  tiempo: { value: 0 },
  contorno: { value: 0 },
  resolucion: { value: new Vector2(1, 1) },
  escala: { value: 1 },
  franja: { value: new Vector2(0, 1) },
  terminado: false,
}

// R8 para el gris y 16 bits de profundidad. Reutilizar hasta 1,5 MiB en franjas
// horizontales a resolución completa, sin reducir el tamaño de los trazos.
export function tamanoPlano(ancho: number, alto: number) {
  const escala = Math.min(1, Math.sqrt((1920 * 1080) / Math.max(1, ancho * alto)))
  const w = Math.max(1, Math.round(ancho * escala))
  const h = Math.max(1, Math.round(alto * escala))
  const filas = Math.max(1, Math.floor((512 * 1024) / w))
  const franjas = Math.ceil(h / filas)
  return { ancho: w, alto: h, altoFranja: Math.ceil(h / franjas) }
}

/** Reloj del barrido. Un cuadro lento de carga no se puede comer la animación. */
export function avanzarBarrido(segundos: number, delta: number) {
  const duracion = 0.64
  const tiempo = Math.min(duracion, segundos + Math.min(delta, 0.05))
  const progreso = 1 - Math.pow(1 - tiempo / duracion, 1.6)
  return { tiempo, progreso }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.defineProperty(window, '__entrada', { value: { estado: entrada }, configurable: true })
}

/** La obra del plano se dibuja con las coordenadas originales, sin redondeo PS1. */
export const VERTICE_OBRA = /* glsl */ `
  varying vec3 vLugar;
  void main() {
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    vLugar = mundo.xyz;
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }
`

export const ONDAS = /* glsl */ `
  varying vec3 vLugar;
  uniform float uEscala;
  uniform float uTiempo;

  float hashCuad(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  float ruidoCuad(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hashCuad(i), hashCuad(i + vec2(1.0, 0.0)), f.x),
      mix(hashCuad(i + vec2(0.0, 1.0)), hashCuad(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec3 n = abs(cross(dFdx(vLugar), dFdy(vLugar)));
    bool horizontal = n.y > max(n.x, n.z);
    vec2 cara = horizontal ? vLugar.xz : n.x > n.z ? vLugar.zy : vLugar.xy;

    // La grilla original de 7 cm sólo cambia de octava fuera de 4 a 36 px CSS.
    float pixel = max(fwidth(cara.y), 1e-5) * uEscala;
    float pxFijo = 0.07 / pixel;
    float octava = clamp(0.0, ceil(log2(4.0 / pxFijo)), floor(log2(36.0 / pxFijo)));
    float lado = 0.07 * exp2(clamp(octava, -6.0, 8.0));
    mat2 paso = mat2(dFdx(cara), dFdy(cara));
    float frontal = 2.0 * abs(determinant(paso)) / max(dot(paso[0], paso[0]) + dot(paso[1], paso[1]), 1e-12);
    float legible = smoothstep(1.5, 3.5, lado / pixel) * smoothstep(0.25, 0.5, frontal);
    vec2 celda = floor(cara / lado);
    vec2 centro = (celda + 0.5) * lado;

    // La ola sube en diagonal por las paredes y se aleja por el piso.
    // La dirección y la curva se miden en los dos ejes de cada superficie.
    vec2 direccion = horizontal ? vec2(0.92, -0.39) : vec2(0.78, 0.63);
    float transversal = dot(centro, vec2(-direccion.y, direccion.x));
    float curva = horizontal
      ? 0.85 * sin(transversal * 1.06) + 3.12
      : 0.90 * sin(transversal * 1.24 - 1.8) + 0.80;
    float avance = (dot(centro, direccion) + curva) * (6.2831853 / 2.6) - uTiempo * 1.35;

    // Cada cuadrado conserva el desfase, las dos ondas y los claros del plano original.
    float fase = avance + hashCuad(celda) * 2.2;
    float ola = (0.5 + 0.5 * sin(fase)) * 0.62 + (0.5 + 0.5 * sin(fase * 0.41 + 1.7)) * 0.38;
    float nube = ruidoCuad(centro * 0.313 + vec2(1.0, -1.0) + uTiempo * 0.22);
    // Limitar la banda alrededor del desfase medio (2,2 / 2) deja la cresta fina
    // y permite que los cuadrados sueltos se sigan apagando dentro de ella.
    float cresta = smoothstep(0.67, 0.995, sin(avance + 1.1));
    float brillo = cresta * smoothstep(0.60, 0.86, ola * 0.62 + nube * 0.38);
    brillo *= (0.28 + 0.72 * hashCuad(celda + 19.7)) * 0.8 * legible;

    // Aclarar la pared después de elegir el tono conserva el pulso de cada cuadrado.
    float gris = floor(brillo * 7.0) / 7.0 * (horizontal ? 0.30 : 0.42);
    gl_FragColor = sRGBTransferOETF(vec4(vec3(gris), 1.0));
  }
`

/** Una tira por segmento. El ancho y la cobertura se calculan en píxeles del plano. */
export const VERTICE_LINEA = /* glsl */ `
  attribute vec3 inicio;
  attribute vec3 fin;
  uniform vec2 uResolucion;
  varying float vLado;
  varying float vDistancia;

  void main() {
    vec4 a = projectionMatrix * modelViewMatrix * vec4(inicio, 1.0);
    vec4 b = projectionMatrix * modelViewMatrix * vec4(fin, 1.0);
    // Recortar antes de dividir por w. Una viga puede pasar por detrás de la cámara.
    float da = a.z + a.w;
    float db = b.z + b.w;
    if (da < 0.0 && db < 0.0) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (da < 0.0) a = mix(a, b, da / (da - db));
    else if (db < 0.0) b = mix(b, a, db / (db - da));
    vec2 eje = (b.xy / b.w - a.xy / a.w) * uResolucion;
    vec2 normal = vec2(-eje.y, eje.x) / max(length(eje), 1e-5);
    vec4 vertice = position.x < 0.0 ? a : b;
    float lado = position.y * 1.5;
    vertice.xy += normal * lado * 2.0 / uResolucion * vertice.w;
    // Traer sólo la profundidad un 0,3% hacia la cámara para evitar guiones.
    vertice.z += projectionMatrix[3][2] * (1.0 / 0.997 - 1.0);
    gl_Position = vertice;
    vLado = lado * vertice.w;
    vDistancia = vertice.w;
  }
`

export const LINEA = /* glsl */ `
  varying float vLado;
  varying float vDistancia;
  uniform vec2 uResolucion;
  void main() {
    float semiancho = smoothstep(350.0, 900.0, uResolucion.y) * 0.16 + 0.48;
    float distancia = abs(vLado * gl_FragCoord.w);
    float cobertura = 1.0 - smoothstep(semiancho - 0.5, semiancho + 0.5, distancia);
    float brillo = mix(1.0, 0.62, smoothstep(7.0, 18.0, vDistancia));
    gl_FragColor = vec4(vec3(brillo), cobertura);
  }
`

/** Todo el plano, incluidos los huecos negros de los vidrios, se retira a la vez. */
export const BARRIDO = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uPlano;
  uniform vec2 uResolucion;
  uniform vec2 uFranja;
  uniform float uProgreso;
  uniform float uContorno;

  void main() {
    vec2 px = vec2(vUv.x * uResolucion.x, uFranja.x + vUv.y * uFranja.y);
    float paso = clamp(uResolucion.y / 65.0, 6.0, 14.0);
    vec2 celda = floor(px / paso);
    vec2 centro = min((celda + 0.5) * paso, uResolucion);
    vec2 mitad = uResolucion * 0.5;
    float radio = length(centro - mitad) / length(mitad);
    float demora = fract(sin(dot(celda, vec2(12.9898, 78.233))) * 43758.5453);
    if (uProgreso * 1.33 > radio + demora * 0.32) discard;
    float gris = texture2D(uPlano, vUv).r * uContorno;
    gl_FragColor = vec4(vec3(gris), 1.0);
  }
`
