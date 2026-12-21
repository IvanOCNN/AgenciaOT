import { Vector2 } from 'three'

/** Sólo el plano lee estos uniformes. El estudio conserva sus materiales definitivos. */
export const entrada = {
  progreso: { value: 0 },
  tiempo: { value: 0 },
  contorno: { value: 0 },
  resolucion: { value: new Vector2(1, 1) },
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
  uniform vec2 uResolucion;
  uniform vec2 uFranja;
  uniform float uTiempo;

  void main() {
    // Apoyar la grilla en cada cara de la obra, incluso en el techo y el piso.
    vec3 n = abs(cross(dFdx(vLugar), dFdy(vLugar)));
    vec2 cara = n.x > max(n.y, n.z) ? vLugar.zy : n.y > n.z ? vLugar.xz : vLugar.xy;
    mat2 paso = mat2(dFdx(cara), dFdy(cara));
    float area = abs(determinant(paso));
    float frontal = 2.0 * area / max(dot(paso[0], paso[0]) + dot(paso[1], paso[1]), 1e-10);
    // En superficies de canto un punto se estira hasta parecer otra arista.
    if (frontal < 0.15) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Paso en metros, por octavas para mantener los puntos separados a distancia.
    float pixel = sqrt(area);
    float minimo = clamp(uResolucion.y / 130.0, 3.5, 6.0);
    float lado = 0.05 * exp2(ceil(log2(minimo * pixel / 0.05)));
    vec2 local = fract(cara / lado) - 0.5;
    vec2 centro = gl_FragCoord.xy + vec2(0.0, uFranja.x) - inverse(paso) * (local * lado);

    // El reloj y los arcos son comunes a todas las caras. Sólo se evalúa la
    // cresta en el centro de la celda, así cada punto respira entero.
    vec2 p = (centro - uResolucion * vec2(0.42, 0.50)) / uResolucion.y;
    float radio = length(p * vec2(0.64, 1.0));
    float distancia = abs(fract(radio / 0.345 - uTiempo * 0.40 + 0.5) - 0.5);
    float cresta = 1.0 - smoothstep(0.015, 0.12, distancia);
    vec2 borde = (abs(local) - 0.205) * lado / max(abs(paso[0]) + abs(paso[1]), vec2(1e-7));
    float punto = 1.0 - smoothstep(-0.5, 0.5, max(borde.x, borde.y));
    float gris = 0.58 * punto * cresta * smoothstep(0.15, 0.42, frontal);
    gl_FragColor = vec4(vec3(gris), 1.0);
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
