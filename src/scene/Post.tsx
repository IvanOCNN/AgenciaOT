import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three'
import type { Camera, WebGLRenderer } from 'three'
import { costoEscena } from './costo'
import { bufer, escalaBufer } from './bufer'
import { formatoDeLuz } from './formatoDeLuz'
import { ajustarGrillaPs1, buferPs1, PS1 } from './ps1'
import { entrada } from './revelado'
import { FXAA, MASCARA, TONO, TRAMA, mezclaDeTono } from './tono'
import { pintarMascara } from './mascara'
import { crearBloom } from './bloom'
import { BLOOM, GRADO_PS1, HALO, UMBRAL } from './luz'
import { inspeccion } from './inspeccion/estado'

/** ?aces: sólo ACES, sin el resto del tono. Con un tono puesto no hace nada: ya lo lleva. */
const ACES = typeof window !== 'undefined' && window.location.search.includes('aces')

/**
 * La pasada final: la escena se dibuja a un búfer aparte y de ahí a la
 * pantalla, con el antialias, el tono y el paso a 8 bits en una sola llamada.
 *
 * **El look es sin trama y con el tono `media`** desde el 2026-12-12: lo eligió
 * Fabri mirando las láminas. La trama Bayer sobre todo el cuadro era lo que nos
 * hacía ver granulados; ver `specs/imagen.md` y `tono.ts`, que tiene las
 * perillas. `?trama=1&tono=no` es la imagen de antes.
 *
 * **Sin trama igual hay que romper el banding.** La escena es nocturna, casi
 * toda en el tercio oscuro, donde 256 niveles por canal no alcanzan: queda un
 * ruido fijo de un paso de los 255, que no se ve y evita los escalones.
 *
 * **La trama sigue en el código** para `?trama=1`, para el look PS1 y para el
 * plano de la carga, que no cambió: el tono y el sin-trama entran con el color.
 * Es *dither ordenado*: reduce los tonos y disimula los saltos con un patrón
 * fijo. Todo va por `#ifdef`, así que cada variante compila sólo lo suyo.
 *
 * **El búfer es del tamaño del canvas**, salvo con PS1, que lo achica y lo
 * estira sin suavizar. Sin PS1 lleva un antialias FXAA, nueve lecturas por
 * píxel: ver `suavizado`.
 *
 * **Suma el halo** de lo que brilla (`bloom.ts`; `?bloom=no` lo saca), en luz lineal
 * y antes del tono, para que el tono lo trate como al resto de la luz.
 *
 * Se apaga con `?sinpost` en la URL: sin pasada final no hay tono ni antialias.
 */

/**
 * Cuántos escalones de brillo quedan por canal.
 *
 * Con 32 la trama se nota apenas y el banding desaparece; bajarlo a 12 o 16 da
 * el look de consola marcado, con la trama bien visible en las paredes. Es el
 * número para tocar si se quiere más o menos retro.
 */
const NIVELES = 24

/** Con PS1, 32: los 5 bits por canal del color de 15 bits de la consola. */
const NIVELES_PS1 = 32

/**
 * Tamaño de la celda del patrón, en píxeles del framebuffer.
 *
 * A 1 cada celda es un píxel del búfer —dos de pantalla a media resolución—,
 * que es la escala del dither real de consola. A 2 la trama se vuelve un motivo
 * gráfico evidente, más cerca de una serigrafía que de un juego.
 */
const ESCALA_TRAMA = 1

/**
 * Cuánta trama queda en las zonas claras, de 0 a 1.
 *
 * El banding es un problema de los oscuros, y en una zona bien iluminada la
 * trama sólo ensucia. Con 0,3 el patrón manda en las sombras y casi desaparece
 * en la nieve y en la luna, que es exactamente lo que pasa en las capturas de
 * basement: la trama se ve en la alfombra y en el sofá, no en las lámparas.
 */
const TRAMA_EN_CLAROS = 0.3

/**
 * Con PS1, cuánto más oscuro que sus vecinos (en luz lineal) tiene que ser un
 * píxel del búfer para contarlo como muerto. `?muertos` los deja, para
 * comparar. Con 0,4 se iba la pupila de un píxel, que está en 0,3 de la piel;
 * los muertos de verdad quedan casi todos debajo de 0,2. Ver specs/imagen.md,
 * "Los píxeles muertos".
 */
const PUNTO_SUELTO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('muertos') ? null : 0.2

/** Cuánto entran el tono y el sin-trama de `tono.ts`, de 0 a 1. Uniform compartido: se escribe por cuadro. */
const mezcla = { value: 0 }

const VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    // El rectángulo ya viene en coordenadas de pantalla (-1 a 1): no hay nada
    // que proyectar, así que la cámara no interviene.
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uEscena;
  uniform float uNiveles;
  uniform float uEscala;
  uniform float uTramaEnClaros;
  uniform float uTramaPs1;
  uniform vec2 uTamano;
  // Cuánto entran el tono y el sin-trama: 0 durante el plano de la carga.
  uniform float uMezcla;
  uniform float uExposicion;
  uniform float uGamma;
  uniform float uVineta;
  #ifdef PS1
  uniform float uContraste;
  uniform float uSaturacion;
  #endif
  #ifdef BLOOM
  uniform sampler2D uBloom;
  uniform float uHalo;
  // Se lee una vez por píxel en main: es de baja frecuencia y FXAA llama nueve veces a muestra.
  vec3 gHalo = vec3(0.0);
  #endif

  varying vec2 vUv;

  #if defined(ACES) || defined(TONO)
  // El ACES filmic de three, con exposición 1.
  vec3 aces(vec3 color) {
    const mat3 entradaAces = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 salidaAces = mat3(
      vec3(1.60475, -0.10208, -0.00327),
      vec3(-0.53108, 1.10813, -0.07276),
      vec3(-0.07367, -0.00605, 1.07602)
    );
    color = entradaAces * (color / 0.6);
    vec3 a = color * (color + 0.0245786) - 0.000090537;
    vec3 b = color * (0.983729 * color + 0.4329510) + 0.238081;
    return clamp(salidaAces * (a / b), 0.0, 1.0);
  }
  #endif

  /**
   * Matriz de Bayer de 8x8, sin textura.
   *
   * La versión de 2x2 sale de una cuenta con la posición; las de 4 y 8 se
   * arman con la misma función a media escala. Devuelve un umbral entre 0 y 1
   * distinto para cada píxel, siempre el mismo para el mismo píxel: eso es lo
   * que hace que el patrón se vea quieto y ordenado en vez de ruidoso.
   */
  float bayer2(vec2 a) {
    a = floor(a);
    return fract(a.x * 0.5 + a.y * a.y * 0.75);
  }
  #define bayer4(a) (bayer2(0.5 * (a)) * 0.25 + bayer2(a))
  #define bayer8(a) (bayer4(0.5 * (a)) * 0.25 + bayer2(a))

  /**
   * De luz a pantalla.
   *
   * El búfer guarda luz lineal —el doble de número es el doble de fotones—,
   * pero el ojo no funciona así y las pantallas tampoco. La conversión va acá,
   * a mano, porque la trama tiene que aplicarse sobre los valores que se van a
   * mostrar: ditherar en lineal reparte mal los puntos y deja los oscuros
   * igual de escalonados que antes.
   */
  vec3 aPantalla(vec3 c) {
    c = max(c, vec3(0.0));
    return mix(c * 12.92, 1.055 * pow(c, vec3(0.4166667)) - 0.055, step(vec3(0.0031308), c));
  }

  #ifdef PS1
  /**
   * El grado PS1: saturado y con contraste, sin ACES, que lleva lo saturado al
   * blanco. El hombro va sobre el canal más alto: una lámpara se pasa de
   * brillo sin perder el color. Ver specs/imagen.md.
   */
  vec3 gradoPs1(vec3 lineal) {
    vec3 c = max(lineal, vec3(0.0)) * uExposicion;
    float m = max(c.r, max(c.g, c.b));
    c *= (1.0 + m * 0.25) / (1.0 + m);
    vec3 p = aPantalla(c);
    p = mix(vec3(dot(p, vec3(0.2126, 0.7152, 0.0722))), p, uSaturacion);
    // El contraste sobre 0,3 es recto arriba; abajo es una curva que llega a 0 en 0:
    // recto, todo lo de menos de 0,04 se hacía negro y lo oscuro no se leía.
    vec3 pie = 0.3 * pow(max(p, vec3(0.0)) / 0.3, vec3(uContraste));
    p = mix(pie, (p - 0.3) * uContraste + 0.3, step(0.3, p));
    return clamp(p, 0.0, 1.0);
  }
  #endif

  #ifdef PUNTO_SUELTO
  // Los pares y las rayas muy finas se hacen sombra entre sí en el 3×3.
  // Estimar su cobertura con la corona exterior. Un borde recto ocupa al
  // menos media corona y debe quedar intacto. Cada vecino muy brillante
  // aporta como máximo la luz de un tono medio, para no arrastrar neones.
  vec3 cobertura(ivec2 p, ivec2 borde, vec3 c, float luz) {
    if (luz >= 0.025) return c;
    const vec3 pesos = vec3(0.2126, 0.7152, 0.0722);
    float umbral = max(0.0085, luz * 3.34);
    float claros = 0.0;
    vec3 fondo = vec3(0.0);
    for (int i = -2; i <= 2; i++) {
      for (int j = -2; j <= 2; j++) {
        if (abs(i) < 2 && abs(j) < 2) continue;
        vec3 v = texelFetch(uEscena, clamp(p + ivec2(i, j), ivec2(0), borde), 0).rgb;
        float lv = dot(v, pesos);
        float peso = smoothstep(umbral, 1.35 * umbral, lv);
        claros += peso;
        fondo += v * (peso * 0.12 / max(lv, 0.12));
      }
    }
    // La corrección se apaga gradualmente en las sombras y conserva el
    // centro oscuro de un trazo para que las teclas sigan separadas.
    float peso = smoothstep(8.0, 11.0, claros) * (1.0 - smoothstep(0.012, 0.025, luz));
    return mix(c, fondo / max(1.0, claros), 0.28 * peso);
  }

  // El filtro 3×3 rellena un punto aislado. Si hay otro oscuro al lado,
  // queda la corrección parcial de cobertura, sin borrar el trazo.
  vec3 escena(vec2 uv) {
    ivec2 borde = ivec2(uTamano) - 1;
    ivec2 p = ivec2(uv * uTamano);
    vec3 c = texelFetch(uEscena, p, 0).rgb;
    const vec3 pesos = vec3(0.2126, 0.7152, 0.0722);
    float luz = dot(c, pesos);
    const float limite = PUNTO_SUELTO + 0.05;
    float l1 = 1e9;
    vec3 c1 = c;
    for (int i = -1; i <= 1; i++) {
      for (int j = -1; j <= 1; j++) {
        if (i == 0 && j == 0) continue;
        ivec2 vecino = clamp(p + ivec2(i, j), ivec2(0), borde);
        vec3 v = texelFetch(uEscena, vecino, 0).rgb;
        float lv = dot(v, pesos);
        if (luz >= lv * limite) return cobertura(p, borde, c, luz);
        if (lv < l1) { l1 = lv; c1 = v; }
      }
    }
    vec3 limpio = mix(c1, c, smoothstep(PUNTO_SUELTO * l1, limite * l1, luz));
    return cobertura(p, borde, limpio, dot(limpio, pesos));
  }
  #endif

  /** Un píxel de la escena, ya en valores de pantalla. */
  vec3 muestra(vec2 uv) {
    #ifdef PUNTO_SUELTO
    vec3 lineal = escena(uv);
    #else
    vec3 lineal = texture2D(uEscena, uv).rgb;
    #endif
    #ifdef BLOOM_SOLO
    lineal = gHalo;
    #elif defined(BLOOM)
    // El halo entra con el color: el plano de la carga no brilla.
    lineal += gHalo * uMezcla;
    #endif
    #ifdef TONO
    // Exposición, gamma, ACES y viñeta, en ese orden y sobre luz lineal.
    vec3 expuesto = pow(max(lineal, vec3(0.0)) * uExposicion, vec3(uGamma));
    vec3 tono = aces(expuesto);
    #ifdef BLOOM
    // ACES corre lo saturado y brillante hacia el blanco y el amarillo: un LED
    // rojo salía naranja. Ahí se toma la curva sobre el canal más alto, que
    // deja el matiz. Lo gris y lo oscuro no cambian: ver specs/imagen.md.
    float alto = max(expuesto.r, max(expuesto.g, expuesto.b));
    float saturado = (alto - min(expuesto.r, min(expuesto.g, expuesto.b))) / max(alto, 1e-4);
    vec3 conTinte = expuesto / max(alto, 1e-4) * aces(vec3(alto)).g;
    tono = mix(tono, conTinte, saturado * smoothstep(0.5, 2.0, alto) * 0.85);
    #endif
    tono *= 1.0 - uVineta * smoothstep(0.4, 1.4, length(uv - 0.5) * 2.0);
    return mix(aPantalla(lineal), aPantalla(tono), uMezcla);
    #elif defined(PS1)
    return mix(aPantalla(lineal), gradoPs1(lineal), uMezcla);
    #else
    #ifdef ACES
    lineal = aces(lineal);
    #endif
    return aPantalla(lineal);
    #endif
  }

  #ifdef SIN_TRAMA
  /** Ruido blanco fijo por píxel, de 0 a 1. */
  float azar(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * 0.1031);
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  #endif

  #ifndef PS1
  /**
   * Antialias FXAA, el de Lottes en su versión corta: nueve lecturas por
   * píxel y ninguna memoria de más. Sin PS1 la escena va a resolución completa
   * y sin antialias, y los bordes de las sillas y las líneas quedaban
   * escalonados; basement los tiene lisos. MSAA sobre este búfer de luz
   * flotante eran unos 70 MB de placa.
   */
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  vec3 suavizado(vec2 uv) {
    vec2 px = 1.0 / uTamano;
    vec3 nw = muestra(uv + vec2(-1.0, -1.0) * px);
    vec3 ne = muestra(uv + vec2(1.0, -1.0) * px);
    vec3 sw = muestra(uv + vec2(-1.0, 1.0) * px);
    vec3 se = muestra(uv + vec2(1.0, 1.0) * px);
    vec3 m = muestra(uv);
    float lNw = luma(nw), lNe = luma(ne), lSw = luma(sw), lSe = luma(se), lM = luma(m);
    float lMin = min(lM, min(min(lNw, lNe), min(lSw, lSe)));
    float lMax = max(lM, max(max(lNw, lNe), max(lSw, lSe)));

    vec2 dir = vec2(-((lNw + lNe) - (lSw + lSe)), (lNw + lSw) - (lNe + lSe));
    float reducir = max((lNw + lNe + lSw + lSe) * 0.03125, 1.0 / 128.0);
    float escala = 1.0 / (min(abs(dir.x), abs(dir.y)) + reducir);
    dir = clamp(dir * escala, vec2(-8.0), vec2(8.0)) * px;

    vec3 a = 0.5 * (muestra(uv + dir * (1.0 / 3.0 - 0.5)) + muestra(uv + dir * (2.0 / 3.0 - 0.5)));
    vec3 b = a * 0.5 + 0.25 * (muestra(uv - dir * 0.5) + muestra(uv + dir * 0.5));
    float lB = luma(b);
    return (lB < lMin || lB > lMax) ? a : b;
  }
  #endif

  void main() {
    #ifdef MASCARA
    gl_FragColor = vec4(aPantalla(texture2D(uEscena, vUv).rgb), 1.0);
    return;
    #endif

    #ifdef PS1
    // Todo al centro del píxel gordo: halo, grado y trama, un valor por píxel de consola.
    vec2 pixel = floor(vUv * uTamano);
    vec2 uv = (pixel + 0.5) / uTamano;
    #else
    vec2 uv = vUv;
    #endif

    #ifdef BLOOM
    gHalo = texture2D(uBloom, uv).rgb * uHalo;
    #endif

    #if defined(PS1) || defined(SIN_FXAA)
    vec3 color = muestra(uv);
    #else
    vec3 color = suavizado(uv);
    #endif

    float luz = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float fuerza = mix(1.0, uTramaEnClaros, smoothstep(0.0, 0.6, luz));

    // De 0 a 1 pasa a -0,5 a 0,5: el umbral empuja cada píxel al escalón de
    // arriba o al de abajo, y el promedio de la zona queda donde estaba.
    #ifdef PS1
    // La trama de la consola: 4×4 y un punto por píxel del búfer chico, no de la pantalla.
    // A media trama: a 540 la entera se leía como grano en los oscuros.
    float umbral = (bayer4(pixel) - 0.5) * fuerza * uTramaPs1;
    #else
    float umbral = (bayer8(gl_FragCoord.xy / uEscala) - 0.5) * fuerza;
    #endif

    vec3 tramado = floor(color * uNiveles + umbral + 0.5) / uNiveles;

    #ifdef SIN_TRAMA
    // Sin escalones ni patrón: sólo un ruido de un paso de los 255, que es lo
    // que evita el banding al pasar a 8 bits. Triangular, para que no module.
    vec3 liso = color + (azar(gl_FragCoord.xy) + azar(gl_FragCoord.xy + 71.0) - 1.0) / 255.0;
    gl_FragColor = vec4(mix(tramado, liso, uMezcla), 1.0);
    #else
    gl_FragColor = vec4(tramado, 1.0);
    #endif
  }
`

/**
 * El velo de la inspección: un negro de pantalla completa con la opacidad de
 * `inspeccion.oscuro`. Multiplica el estudio ya dibujado; no lo redibuja.
 */
function crearVelo() {
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uOscuro;
      void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uOscuro); }
    `,
    uniforms: { uOscuro: { value: 0 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const escena = new Scene()
  escena.add(new Mesh(new PlaneGeometry(2, 2), material))
  return { escena, material }
}

/** Pasada la mitad del vuelo el objeto ya está delante de todo: se le borra la profundidad. */
const LIMPIAR_PROFUNDIDAD = 0.5

/** La inspección, sobre el búfer de la escena: el estudio baja a negro y el objeto suelto va encima. */
function dibujarInspeccion(gl: WebGLRenderer, camara: Camera, velo: ReturnType<typeof crearVelo>, plana: Camera) {
  if (!inspeccion.escena || !inspeccion.dibujar) return
  const limpiar = gl.autoClear
  gl.autoClear = false
  // En negro entero el estudio ni se dibujó: el velo sobra.
  const velando = inspeccion.oscuro < 1
  try {
    if (velando) {
      velo.material.uniforms.uOscuro.value = inspeccion.oscuro
      gl.render(velo.escena, plana)
    }
    if (inspeccion.progreso > LIMPIAR_PROFUNDIDAD) gl.clearDepth()
    gl.render(inspeccion.escena, camara)
  } finally {
    gl.autoClear = limpiar
  }
  costoEscena.llamadas += (velando ? 1 : 0) + gl.info.render.calls
  costoEscena.triangulos += (velando ? 2 : 0) + gl.info.render.triangles
}

// Suelta y no en el efecto: el compilador de React no deja escribirle a lo que sale de un memo.
function ajustarBufer(
  destino: WebGLRenderTarget,
  material: ShaderMaterial,
  ancho: number,
  alto: number,
  altoCss: number,
) {
  destino.setSize(ancho, alto)
  if (PS1.activo) ajustarGrillaPs1(ancho, alto)
  material.uniforms.uTamano.value.set(ancho, alto)
  bufer.ancho = ancho
  bufer.alto = alto
  escalaBufer.value = alto / Math.max(1, altoCss)
}

export function Post() {
  const gl = useThree((s) => s.gl)
  const escena = useThree((s) => s.scene)
  const camara = useThree((s) => s.camera)
  const tamano = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)

  const { destino, pantalla, camaraPlana, material, bloom, velo } = useMemo(() => {
    // La máscara no lleva halo: mide clases, no luz.
    const bloom = BLOOM !== 'no' && !MASCARA ? crearBloom(UMBRAL, gl) : null
    // Flotante y no 8 bits por canal: el búfer guarda luz lineal, y en lineal
    // los 256 pasos de un byte se amontonan todos en la parte clara. Una escena
    // de noche vive en el otro extremo, así que con 8 bits llegaría rota a la
    // pasada que justamente viene a arreglar el banding. R11G11B10 alcanza: ver
    // `formatoDeLuz`.
    // Con PS1 el búfer es chico y se estira sin suavizar: cada téxel, un píxel gordo.
    const filtro = PS1.activo ? NearestFilter : LinearFilter
    const destino = new WebGLRenderTarget(1, 1, {
      ...formatoDeLuz(gl),
      minFilter: filtro,
      magFilter: filtro,
      depthBuffer: true,
      stencilBuffer: false,
    })

    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      defines: {
        ...(PS1.activo ? { PS1: '' } : {}),
        ...(PS1.activo && PUNTO_SUELTO ? { PUNTO_SUELTO: PUNTO_SUELTO.toFixed(2) } : {}),
        ...(ACES ? { ACES: '' } : {}),
        ...(TONO ? { TONO: '' } : {}),
        ...(TRAMA ? {} : { SIN_TRAMA: '' }),
        ...(FXAA ? {} : { SIN_FXAA: '' }),
        ...(MASCARA ? { MASCARA: '' } : {}),
        ...(bloom ? { BLOOM: '' } : {}),
        ...(bloom && BLOOM === 'solo' ? { BLOOM_SOLO: '' } : {}),
      },
      uniforms: {
        uEscena: { value: destino.texture },
        uNiveles: { value: PS1.activo ? NIVELES_PS1 : NIVELES },
        uEscala: { value: ESCALA_TRAMA },
        uTramaEnClaros: { value: TRAMA_EN_CLAROS },
        uTramaPs1: { value: GRADO_PS1.trama },
        uTamano: { value: new Vector2(1, 1) },
        uMezcla: mezcla,
        uExposicion: { value: TONO?.exposicion ?? (PS1.activo ? GRADO_PS1.exposicion : 1) },
        uContraste: { value: GRADO_PS1.contraste },
        uSaturacion: { value: GRADO_PS1.saturacion },
        uGamma: { value: TONO?.gamma ?? 1 },
        uVineta: { value: TONO?.vineta ?? 0 },
        uBloom: { value: bloom?.textura ?? null },
        uHalo: { value: HALO },
      },
    })

    const pantalla = new Scene()
    pantalla.add(new Mesh(new PlaneGeometry(2, 2), material))

    return { destino, pantalla, camaraPlana: new OrthographicCamera(), material, bloom, velo: crearVelo() }
  }, [gl])

  useEffect(() => {
    return () => {
      destino.dispose()
      material.dispose()
      bloom?.dispose()
      velo.material.dispose()
      for (const plano of [pantalla, velo.escena])
        plano.traverse((o) => {
          if (o instanceof Mesh) o.geometry.dispose()
        })
    }
  }, [destino, material, pantalla, bloom, velo])

  // El búfer sigue al canvas. Va en un efecto y no en el cuadro para no
  // reservar memoria de video sesenta veces por segundo.
  useLayoutEffect(() => {
    // El costo de la escena PS1 depende del formato real, nunca del dpr.
    if (PS1.activo) {
      const bytes = destino.texture.type === HalfFloatType ? 8 : 4
      const { ancho, alto, reducir } = buferPs1(tamano.width, tamano.height, bytes)
      ajustarBufer(destino, material, ancho, alto, tamano.height)
      // ajustar divide por dos cada dimensión.
      bloom?.ajustar(reducir ? ancho : ancho * 2, reducir ? alto : alto * 2, reducir)
      return
    }
    const ancho = Math.max(1, Math.round(tamano.width * dpr))
    const alto = Math.max(1, Math.round(tamano.height * dpr))
    ajustarBufer(destino, material, ancho, alto, tamano.height)
    // El halo se calibró en píxeles CSS y no tiene que achicarse a dpr 2.
    bloom?.ajustar(tamano.width, tamano.height)
  }, [destino, material, bloom, tamano.width, tamano.height, dpr])

  // Prioridad 1: r3f deja de dibujar solo y el orden lo manejamos acá. Los
  // demás `useFrame` —cámara, entrada, personajes— corren antes, sin prioridad,
  // así que para cuando llega este cuadro la escena ya está acomodada.
  useFrame(() => {
    const t0 = performance.now()

    // El tono y el sin-trama entran con el color: el plano de la carga no cambia.
    mezcla.value = entrada.terminado ? 1 : mezclaDeTono(entrada.progreso.value)

    const deshacer = MASCARA ? pintarMascara(escena) : null
    // Con un objeto abierto el estudio está en negro entero: no se dibuja.
    const tapado = !MASCARA && inspeccion.dibujar && inspeccion.oscuro >= 1
    gl.setRenderTarget(destino)
    try {
      if (tapado) gl.clear()
      else gl.render(escena, camara)
    } finally {
      // Aunque el dibujo falle: si no, la escena queda pintada de máscara.
      deshacer?.()
    }

    // Acá, y no después: el `render` de abajo reinicia los contadores.
    costoEscena.llamadas = tapado ? 0 : gl.info.render.calls
    costoEscena.triangulos = tapado ? 0 : gl.info.render.triangles

    if (!MASCARA) dibujarInspeccion(gl, camara, velo, camaraPlana)

    bloom?.dibujar(gl, destino.texture)

    gl.setRenderTarget(null)
    gl.render(pantalla, camaraPlana)

    costoEscena.ms = performance.now() - t0
  }, 1)

  return null
}
