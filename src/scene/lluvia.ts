import { ShaderMaterial, Vector4 } from 'three'
import type { Texture } from 'three'
import { CIUDAD } from './luz'
import { relojTopado, VIDA } from './vida'
import { VENTANAS } from './ventanasCiudad'

/** La franja de alturas del panorama, en grados: la `LAT` de `scripts/ciudad.py`. */
export const LAT: [number, number] = [-35, 45]

const reloj = relojTopado()

/** Las ventanas que cambian; sin ninguna, una vacía: un array de largo 0 no compila. */
const RECTS = VENTANAS.length ? VENTANAS : [[0, 0, 0, 0] as const]

/** Lo que anima al vidrio. Fuera de React, como `entrada`: cambia en cada cuadro. */
export const lluvia = {
  /** Se le escribe el reloj de three y da uno que no salta: ver `vida.ts`. */
  tiempo: {
    get value() {
      return reloj.t
    },
    set value(total: number) {
      reloj.llegar(total)
    },
  },
  /** De 0 a 1: la ciudad aparece cuando termina la entrada. */
  aparece: { value: 0 },
  /** Cuánto brilla la ciudad: `?ciudad=`. Sin perilla, entera. */
  brillo: { value: CIUDAD },
}

const VERTICE = /* glsl */ `
  varying vec3 vMundo;
  varying vec2 vVidrio;

  void main() {
    vec4 m = modelMatrix * vec4(position, 1.0);
    vMundo = m.xyz;
    // Metros sobre el vidrio: a lo largo de su pared y hacia arriba.
    vec3 n = normalize(mat3(modelMatrix) * normal);
    vVidrio = vec2(abs(n.z) > 0.5 ? m.x : m.z + 31.0, m.y);
    gl_Position = projectionMatrix * viewMatrix * m;
  }
`

const FRAGMENTO = /* glsl */ `
  uniform sampler2D uCiudad;
  uniform float uTiempo;
  uniform float uAparece;
  uniform float uBrillo;
  #ifdef VIDA
  uniform vec4 uVentanas[${RECTS.length}];
  #endif
  varying vec3 vMundo;
  varying vec2 vVidrio;

  const float PI = 3.141592653589793;
  const vec2 LAT = vec2(${LAT[0].toFixed(1)}, ${LAT[1].toFixed(1)});

  float azar(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float nube(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(azar(i), azar(i + vec2(1.0, 0.0)), f.x), mix(azar(i + vec2(0.0, 1.0)), azar(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // Hacia dónde se mira → punto del panorama. La cuenta la comprueba ciudad.py.
  vec2 aCiudad(vec3 d) {
    float u = 0.5 - atan(-d.z, d.x) / (2.0 * PI);
    float v = (degrees(atan(d.y, length(d.xz))) - LAT.x) / (LAT.y - LAT.x);
    return vec2(u, 1.0 - clamp(v, 0.004, 0.996));
  }

  // Una gota de menos de dos píxeles de radio se lee como un píxel muerto: se apaga antes.
  float aLaVista(float radio, float pixel) {
    return smoothstep(1.0, 2.5, radio / max(pixel, 1e-6));
  }

  // Gotas que bajan a los tirones y dejan estela: (desvío, cuánto limpian).
  vec3 chorreo(vec2 p, float t, float semilla, float pixel) {
    vec2 celda = vec2(0.085, 0.42);
    vec2 g = p / celda;
    float columna = floor(g.x);
    float rc = azar(vec2(columna, semilla));
    float y = t * mix(0.18, 0.5, azar(vec2(columna, semilla + 3.1))) + rc * 20.0;
    g.y += y + 0.9 * sin(y * 8.17) / 8.17;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float r = azar(id + semilla * 7.3);
    if (r < 0.5) return vec3(0.0);
    float cx = (azar(id + 11.7) - 0.5) * 0.45 + sin((p.y + rc * 3.0) * 34.0) * 0.07;
    vec2 d = vec2(f.x - cx, f.y + 0.3) * celda;
    float radio = 0.008 + 0.009 * r;
    float gota = 1.0 - smoothstep(radio * 0.45, radio, length(d * vec2(1.0, 0.72)));
    float ancho = radio * (0.75 - 0.4 * clamp(d.y / 0.3, 0.0, 1.0));
    float estela = (1.0 - smoothstep(ancho * 0.35, ancho, abs(d.x))) * step(0.0, d.y) * (1.0 - smoothstep(0.12, 0.32, d.y));
    return vec3(d / radio * gota, max(gota, estela * 0.85)) * aLaVista(radio, pixel);
  }

  // Gotitas quietas, que nacen, crecen y se van.
  vec3 gotitas(vec2 p, float t, float pixel) {
    vec2 g = p * 30.0;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float vida = fract(t * 0.05 + azar(id) * 9.0);
    float radio = (0.1 + 0.2 * azar(id + 5.5)) * smoothstep(0.0, 0.2, vida) * (1.0 - smoothstep(0.8, 1.0, vida));
    vec2 d = f - (vec2(azar(id + 1.3), azar(id + 2.9)) - 0.5) * 0.55;
    // Con radio 0 los dos bordes coinciden y la celda entera destellaba un cuadro.
    float m = radio > 1e-4 ? 1.0 - smoothstep(radio * 0.5, radio, length(d)) : 0.0;
    return vec3(d / max(radio, 0.001) * m, m) * aLaVista(radio / 30.0, pixel);
  }

  // La lluvia que cae afuera: rayas finas.
  float cae(vec2 p, float t) {
    vec2 g = vec2(p.x * 38.0, p.y * 2.2 + t * 7.0);
    vec2 f = fract(g);
    // La fila crece con el tiempo: sin el mod el azar pierde precisión y la lluvia se repite.
    vec2 id = vec2(floor(g.x), mod(floor(g.y), 256.0));
    return step(0.8, azar(id)) * (1.0 - smoothstep(0.0, 0.09, abs(f.x - 0.5))) * smoothstep(0.0, 0.3, f.y) * (1.0 - smoothstep(0.6, 1.0, f.y));
  }

  #ifdef VIDA
  // Un texel del panorama, en radianes: la textura viaja de 2048 de ancho.
  const float TEXEL = 2.0 * PI / 2048.0;

  // Las luces de un auto vistas desde la cámara del panorama: un punto que se
  // ensancha con la distancia mínima de un texel y con lo empañado del vidrio.
  float faro(vec3 d, vec3 x, float desenfoque) {
    float lejos = dot(d, x);
    if (lejos <= 0.0) return 0.0;
    float angulo = length(cross(d, x)) / lejos;
    float propio = max(0.4 / lejos, TEXEL * 0.8);
    float s2 = propio * propio + desenfoque * desenfoque;
    // Empañado, la misma luz se reparte en más vidrio: baja el pico.
    return exp(-0.5 * angulo * angulo / s2) * propio * propio / s2;
  }

  // Un carril: autos que van de o a o + r * largo, en metros de Blender desde la
  // cámara del panorama. Sale de \`ciudad.py\`: si cambia la ciudad, cambia acá.
  vec3 carril(vec3 d, vec3 o, vec3 r, float largo, float vel, float hueco, float hay, vec3 tinte, float t, float desenfoque, float semilla) {
    // El punto del carril más cerca del rayo.
    float b = dot(d, r);
    float s = clamp((dot(r, -o) - b * dot(d, -o)) / max(1.0 - b * b, 1e-4), 0.0, largo);
    vec3 lado = normalize(vec3(-r.y, r.x, 0.0)) * 0.75;
    float celda = floor((s - vel * t) / hueco);
    vec3 suma = vec3(0.0);
    // El de la celda y los dos vecinos: de lejos y empañados, los halos se pisan.
    for (int k = -1; k <= 1; k++) {
      float n = celda + float(k);
      // Con el mod el azar no pierde precisión tras horas abiertas.
      float id = mod(n, 256.0);
      if (azar(vec2(id, semilla)) > hay) continue;
      float pos = (n + 0.5 + (azar(vec2(id, semilla + 1.7)) - 0.5) * 0.4) * hueco + vel * t;
      // Entran y salen de a poco en las puntas, como desde una curva.
      float puntas = smoothstep(0.0, 40.0, pos) * (1.0 - smoothstep(largo - 40.0, largo, pos));
      vec3 x = o + r * pos;
      // Más abajo que la franja del panorama no hay foto: no se dibuja.
      float enFoto = step(LAT.x, degrees(atan(x.z, length(x.xy))));
      float luz = faro(d, x + lado, desenfoque) + faro(d, x - lado, desenfoque);
      suma += tinte * luz * puntas * enFoto * clamp(260.0 / length(x), 0.35, 1.0);
    }
    return suma;
  }

  // Los autos: cruzan el puente y bajan por las dos avenidas que bordean el
  // baldío de atrás. A la derecha, como acá: se alejan las colas rojas.
  vec3 autos(vec3 mira, float t, float lod) {
    vec3 d = vec3(mira.x, -mira.z, mira.y);
    float desenfoque = TEXEL * 0.5 * exp2(lod);
    const vec3 FARO = vec3(1.0, 0.86, 0.66) * 1.2;
    const vec3 COLA = vec3(1.0, 0.16, 0.07) * 0.7;
    // El puente: PUENTE en ciudad.py, el tablero a RIO + 35 y la cámara a 1,7.
    const vec3 R = vec3(0.4472, 0.8944, 0.0);
    const vec3 L = vec3(-0.8944, 0.4472, 0.0);
    vec3 o = vec3(40.0, 175.0, 5.95) - R * 60.0;
    vec3 c = carril(d, o - L * 3.5, R, 1210.0, 11.0, 95.0, 0.6, COLA, t, desenfoque, 1.0);
    c += carril(d, o + L * 3.5 + R * 1210.0, -R, 1210.0, 10.0, 110.0, 0.55, FARO, t, desenfoque, 2.0);
    // Las avenidas: la calle está 26 m abajo y los faros a 0,7 de ella.
    c += carril(d, vec3(17.0, 19.5, -27.0), vec3(-1.0, 0.0, 0.0), 650.0, 9.0, 80.0, 0.4, COLA, t, desenfoque, 3.0);
    c += carril(d, vec3(-633.0, 14.5, -27.0), vec3(1.0, 0.0, 0.0), 650.0, 8.0, 90.0, 0.4, FARO, t, desenfoque, 4.0);
    c += carril(d, vec3(14.5, 17.0, -27.0), vec3(0.0, -1.0, 0.0), 650.0, 9.0, 85.0, 0.4, COLA, t, desenfoque, 5.0);
    c += carril(d, vec3(19.5, -633.0, -27.0), vec3(0.0, 1.0, 0.0), 650.0, 8.5, 95.0, 0.4, FARO, t, desenfoque, 6.0);
    return c;
  }

  // Una ventana del panorama: 0 como en la foto, 1 apagada. Las pares viven
  // prendidas y se apagan un rato; las impares, al revés. Algunas prenden como
  // un tubo, con dos parpadeos.
  float apagada(float i, float t) {
    float periodo = mix(55.0, 140.0, azar(vec2(i, 3.7)));
    float fase = fract(t / periodo + azar(vec2(i, 9.1)));
    float rato = mix(0.25, 0.55, azar(vec2(i, 1.3)));
    bool par = mod(i, 2.0) < 0.5;
    float fuera = par ? step(fase, rato) : 1.0 - step(fase, rato);
    float prendio = (par ? fase - rato : fase) * periodo;
    if (fuera < 0.5 && prendio < 0.32 && azar(vec2(i, 5.9)) < 0.5)
      fuera = (prendio > 0.06 && prendio < 0.14) || (prendio > 0.2 && prendio < 0.26) ? 1.0 : 0.0;
    return fuera;
  }

  float ventanas(vec2 uv, float t, float lod) {
    vec2 borde = vec2(1.0 / 2048.0, 1.0 / 512.0) * (0.5 + 0.5 * exp2(lod));
    float queda = 1.0;
    for (int i = 0; i < ${RECTS.length}; i++) {
      vec4 r = uVentanas[i];
      vec2 medio = (r.zw - r.xy) * 0.5;
      vec2 k = (abs(uv - (r.xy + r.zw) * 0.5) - medio) / borde;
      if (max(k.x, k.y) > 1.0) continue;
      float a = apagada(float(i), t);
      if (a <= 0.0) continue;
      // Borroso, la luz de la ventana se reparte: se saca en proporción.
      float cubre = (1.0 - smoothstep(-1.0, 1.0, k.x)) * (1.0 - smoothstep(-1.0, 1.0, k.y));
      float parte = medio.x * medio.y / ((medio.x + borde.x) * (medio.y + borde.y));
      queda *= 1.0 - 0.88 * a * cubre * mix(parte, 1.0, 0.5);
    }
    return queda;
  }
  #endif

  void main() {
    vec3 mira = normalize(vMundo - cameraPosition);
    // Cuánto mide un píxel sobre el vidrio: cada gota se apaga según su tamaño en pantalla.
    float pixel = max(fwidth(vVidrio.x), fwidth(vVidrio.y));
    vec3 a = chorreo(vVidrio, uTiempo, 1.7, pixel);
    vec3 b = chorreo(vVidrio * 1.37 + 3.1, uTiempo * 1.15, 5.3, pixel * 1.37);
    vec3 c = gotitas(vVidrio, uTiempo, pixel);
    vec2 desvio = a.xy + b.xy * 0.7 + c.xy * 0.6;
    float limpio = clamp(max(max(a.z, b.z), c.z), 0.0, 1.0);

    // Cada gota es una lente: da vuelta lo que hay detrás.
    vec3 derecha = normalize(cross(mira, vec3(0.0, 1.0, 0.0)));
    vec3 torcida = normalize(mira - (derecha * desvio.x + cross(derecha, mira) * desvio.y) * 0.22);

    // Empañado: la ciudad borrosa, nítida sólo por donde pasó el agua.
    float empanado = 0.5 + 2.1 * nube(vVidrio * 1.3);
    float lod = mix(empanado, 0.0, limpio);
    vec2 uv = aCiudad(torcida);
    vec3 color = textureLod(uCiudad, uv, lod).rgb;
    #ifdef VIDA
    color = color * ventanas(uv, uTiempo, lod) + autos(torcida, uTiempo, lod);
    #endif
    vec3 velo = textureLod(uCiudad, aCiudad(mira), 5.5).rgb;
    color = mix(color, velo + vec3(0.01, 0.012, 0.018), (1.0 - limpio) * 0.22);
    color += velo * length(desvio) * 0.3;
    color += (velo + 0.03) * (cae(vVidrio, uTiempo) + 0.6 * cae(vVidrio * 1.7 + 7.7, uTiempo * 1.25)) * 0.5;

    gl_FragColor = vec4(color * uAparece * uBrillo, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/**
 * El vidrio de los ventanales: la ciudad detrás y la lluvia encima, en una sola
 * pasada. `ciudad` es el panorama de `ciudad.py`. Ver `specs/escena.md`.
 */
export function crearVidrio(ciudad: Texture) {
  const material = new ShaderMaterial({
    name: 'vidrio',
    uniforms: {
      uCiudad: { value: ciudad },
      uTiempo: lluvia.tiempo,
      uAparece: lluvia.aparece,
      uBrillo: lluvia.brillo,
      uVentanas: { value: RECTS.map(([a, b, c, d]) => new Vector4(a, b, c, d)) },
    },
    defines: VIDA ? { VIDA: '' } : {},
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
  })
  return material
}
