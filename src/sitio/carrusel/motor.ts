import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three'
import { PROPORCION, anchoTarjeta, type Portadas } from './portadas'

/**
 * El carrusel de "Lo que hicimos": una tira plana de portadas que una lente de
 * vidrio dobla en los costados. La tira se dibuja dos veces: derecho en la
 * pantalla, nítido, y en un búfer más grande que la vista —la lente trae
 * contenido de afuera del borde— que un cuadro a pantalla completa muestrea
 * deformado y pinta encima sólo donde la lente dobla. Cada tarjeta junta el
 * texto con un fondo que rota cada 3 s. El detalle, en
 * specs/contenido.md.
 */

/**
 * Cuánto se agranda el búfer de la tira por cada lado, en fracción del alto de
 * la vista: la lente desplaza a lo sumo 0,37 del alto, en x y en y.
 */
const MARGEN = 0.4
/**
 * Tope de píxeles del búfer, 11,4 MB. Sólo se ve donde la lente dobla, y ahí
 * alcanza aun en una pantalla 2x. Con 4 millones el carrusel medía 33,9 MB a
 * dpr 2, arriba del tope de 32 por contexto (specs/rendimiento.md).
 */
const AREA_MAXIMA = 3_000_000
const DPR_MAXIMO = 2
/** Tope de memoria: pasando 1280 (una tarjeta de 640 a 2x) se estira un poco, y es lo que se cede. */
const PORTADA_MAXIMA = 1280
/** Hasta dónde de la lente llega la esquina de la tarjeta del centro: de 0,6 para afuera se dibuja doblada. */
const CENTRO_QUIETO = 0.62
const GIRO = (65 * Math.PI) / 180

/** Cada cuánto cambia el fondo de una tarjeta, y lo que tarda el fundido, en segundos. */
const PERIODO = 3
const FUNDIDO = 0.6
/**
 * Lo que se adelanta a su fundido el fondo que entra al subir a la placa.
 * Hasta ahí cada proyecto tiene uno solo: con dos todo el tiempo, el segundo
 * proyecto con maqueta pasaba el tope de 32 MB a dpr 2 (specs/rendimiento.md).
 * Con el fundido no llega a PERIODO / N: las ventanas de dos proyectos
 * seguidos no se pisan.
 */
const ANTICIPO = 0.1
/**
 * El tamaño de los fondos, en fracción del de la tarjeta. Van oscurecidos
 * debajo del texto: al 80% no se nota, y a la mitad la letra chica de una
 * maqueta se borraba. Con tres maquetas, a 1:1 se pasaba el tope.
 */
const ESCALA_FONDO = 0.8

const VERTICE_TARJETA = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAGMENTO_TARJETA = /* glsl */ `
uniform sampler2D tTexto;
uniform sampler2D tFondoA;
uniform sampler2D tFondoB;
uniform float uFondos;
uniform float uMezcla;
uniform float uOpacidad;
varying vec2 vUv;

void main() {
  // Se mezcla en sRGB, como el canvas 2D: el texto sale igual que dibujado.
  vec3 color = vec3(23.0 / 255.0);
  if (uFondos > 0.5) color = texture2D(tFondoA, vUv).rgb;
  if (uFondos > 1.5) color = mix(color, texture2D(tFondoB, vUv).rgb, uMezcla);
  vec4 texto = texture2D(tTexto, vUv);
  color = texto.rgb + color * (1.0 - texto.a);
  gl_FragColor = vec4(sRGBTransferEOTF(vec4(color, 1.0)).rgb, uOpacidad);
  #include <colorspace_fragment>
}
`

type Tarjeta = Mesh<PlaneGeometry, ShaderMaterial>

/** Los fondos de un proyecto: en la placa, el que se ve y, cerca del fundido, el que entra. */
interface Rotacion {
  cuantas: number
  enPlaca: Map<number, { t: CanvasTexture; tam: string }>
  a: number
  b: number
  mezcla: number
}

const SUAVIZADO = 0.09
const FRICCION = 0.865
const ESPERA_IMAN = 0.12
const ESPERA_DERIVA = 1.8
const DERIVA = 0.48
const ACHIQUE = 0.07
const VELOCIDAD_TOPE = 60

const VERTICE = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

const FRAGMENTO = /* glsl */ `
uniform sampler2D tCampo;
uniform vec2 uRes;
uniform vec2 uPad;
uniform float uLente;
uniform vec2 uMedio;
varying vec2 vUv;

vec3 campo(vec2 uv) {
  return texture2D(tCampo, (uv * uRes + uPad) / (uRes + 2.0 * uPad)).rgb;
}

void main() {
  float aspecto = uRes.x / uRes.y;
  vec2 p = vUv - 0.5;
  p.x *= aspecto;

  // La lente: una elipse girada 65° en sentido horario.
  float c = cos(radians(65.0));
  float s = sin(radians(65.0));
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  vec2 n = q / uMedio;
  float d = length(n);

  float influencia = (1.0 - smoothstep(0.93, 1.0, d)) * uLente;
  float borde = smoothstep(0.578, 1.0, d);

  float largo = length(p);
  vec2 radial = largo > 1e-5 ? p / largo : vec2(0.0);
  vec2 tangente = vec2(-radial.y, radial.x);
  float azimut = atan(n.y, n.x);
  float peso = 0.55 * sin(2.0 * azimut) + 0.25 * sin(azimut);

  vec2 desplazo = tangente * peso * borde * 0.6 * min(largo, 0.7825) * influencia;
  vec2 uvLente = vec2((p.x + desplazo.x) / aspecto, p.y + desplazo.y) + 0.5;
  vec2 desplazoUv = vec2(desplazo.x / aspecto, desplazo.y);

  // Dispersión en el borde: doce muestras, cada canal con su campana.
  float dispersion = smoothstep(0.55, 1.0, d);
  vec3 suma = vec3(0.0);
  vec3 pesos = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float t = float(i) / 11.0;
    vec2 uv = uvLente + desplazoUv * (t * 11.0 * 0.004) * dispersion;
    vec3 dt = vec3(t) - vec3(0.0, 0.5, 1.0);
    vec3 w = exp(-(dt * dt) / (2.0 * 0.38 * 0.38));
    suma += campo(uv) * w;
    pesos += w;
  }
  // Hasta 0,6 casi no dobla (menos de un píxel): ahí queda la tira dibujada derecho, que es más nítida.
  gl_FragColor = vec4(suma / pesos, smoothstep(0.55, 0.6, d));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export interface Motor {
  /** Avanza o retrocede tantas tarjetas. */
  mover: (pasos: number) => void
  /** Frena la deriva al llegar a la demo o ampliarla. */
  quieto: (si: boolean) => void
  destruir: () => void
}

interface Opciones {
  /** Dibuja los textos a ese tamaño, en píxeles de dispositivo, y prepara los fondos. */
  pintar: (ancho: number, alto: number) => Promise<Portadas>
  onActivo: (indice: number) => void
  /** Tocar una tarjeta, o Enter con el foco en el carrusel. */
  onElegir: (indice: number) => void
  reducido: boolean
  /** No se pudo pintar la primera tanda de portadas: el carrusel quedaría vacío. */
  onFallo: () => void
}

const suave = (k: number, dt: number) => 1 - Math.pow(1 - k, dt * 60)
const acotar = (x: number) => Math.min(1, Math.max(0, x))
const salida = (x: number) => 1 - Math.pow(1 - acotar(x), 3)
const ida = (x: number) => {
  const t = acotar(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** El tamaño de la lente, en altos de la vista: crece con la vista apaisada y lo justo para no doblar la tarjeta del centro. */
function medioLente(W: number, H: number, ancho: number, alto: number): [number, number] {
  let tam = Math.max(1, W / H / (1440 / 1028))
  const c = Math.cos(GIRO)
  const s = Math.sin(GIRO)
  for (const lado of [1, -1]) {
    const x = ancho / 2 / H
    const y = (lado * alto) / 2 / H
    tam = Math.max(tam, Math.hypot((c * x + s * y) / 0.565, -s * x + c * y) / CENTRO_QUIETO)
  }
  return [0.565 * tam, tam]
}

export function crearMotor(
  lienzo: HTMLCanvasElement,
  N: number,
  { pintar, onActivo, onElegir, reducido, onFallo }: Opciones,
): Motor {
  // Sin antialias: son rectángulos derechos y un cuadro a pantalla completa; el MSAA sería memoria tirada.
  const renderer = new WebGLRenderer({ canvas: lienzo, antialias: false, alpha: false })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(0x000000, 1)
  renderer.autoClear = false
  const anisotropia = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  let texturas: CanvasTexture[] = []
  let portadas: Portadas | null = null
  let rotan: Rotacion[] = []
  let relojFondos = 0
  let muerto = false

  const escena = new Scene()
  const camara = new OrthographicCamera(-1, 1, 1, -1, -10, 10)
  const vista = new OrthographicCamera(-1, 1, 1, -1, -10, 10)
  const tarjeta = new PlaneGeometry(1, 1)
  let mallas: Tarjeta[] = []

  const campo = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, depthBuffer: false })
  const lente = new ShaderMaterial({
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    uniforms: {
      tCampo: { value: campo.texture },
      uRes: { value: [1, 1] },
      uPad: { value: [0, 0] },
      uLente: { value: reducido ? 1 : 0 },
      uMedio: { value: [0.565, 1] },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const cuadro = new Mesh(new PlaneGeometry(2, 2), lente)
  cuadro.frustumCulled = false
  const escenaLente = new Scene()
  escenaLente.add(cuadro)

  // Medidas, en píxeles CSS.
  let W = 1
  let H = 1
  let anchoCampo = 1
  let ancho = 1
  let alto = 1
  let paso = 1
  /** El tamaño, en píxeles de dispositivo, que deberían tener las portadas y el que tienen. */
  let pedido = ''
  let pintado = ''
  /** El de los fondos: el mismo de las portadas. */
  let tamFondo = ''
  let pintando = false
  let listo = false

  // Movimiento: `objetivo` es a dónde va, `actual` por dónde va.
  let objetivo = 0
  let actual = 0
  let anterior = 0
  let velocidad = 0
  let achique = 0
  let ultimoGesto = 0
  let imantado = true
  let arrastre: { id: number; x: number; desde: number; movio: boolean; ultimaX: number } | null = null
  let enfocado = false
  let pausado = false
  let activo = 0

  let entrada = reducido ? Infinity : -1
  let reloj = 0

  function armarMallas() {
    for (const m of mallas) {
      escena.remove(m)
      m.material.dispose()
    }
    // Tres copias como mínimo, y más si el búfer es más ancho que eso.
    const anchoLista = N * paso
    const copias = Math.max(3, Math.ceil((anchoCampo + 2 * paso) / anchoLista))
    mallas = []
    for (let k = 0; k < N * copias; k++) {
      const material = new ShaderMaterial({
        vertexShader: VERTICE_TARJETA,
        fragmentShader: FRAGMENTO_TARJETA,
        uniforms: {
          tTexto: { value: null },
          tFondoA: { value: null },
          tFondoB: { value: null },
          uFondos: { value: 0 },
          uMezcla: { value: 0 },
          uOpacidad: { value: 1 },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
      const m = new Mesh(tarjeta, material)
      m.userData.base = k
      escena.add(m)
      mallas.push(m)
    }
  }

  /** Redibuja las portadas si la tarjeta cambió de tamaño en pantalla. Una por vez. */
  function repintar() {
    if (pintando || pedido === pintado) return
    pintando = true
    const tam = pedido
    const [a, b] = tam.split('x').map(Number)
    pintar(a, b).then(
      (nuevas) => {
        pintando = false
        if (muerto) return
        const viejas = texturas
        // Premultiplicado: así lo guarda el canvas, y los mipmaps no ensucian los bordes del texto.
        texturas = nuevas.textos.map((p) => {
          const t = new CanvasTexture(p)
          t.premultiplyAlpha = true
          t.anisotropy = anisotropia
          return t
        })
        for (const t of viejas) t.dispose()
        portadas = nuevas
        if (rotan.length === 0) rotan = nuevas.fondos.map((cuantas) => ({ cuantas, enPlaca: new Map(), a: 0, b: 0, mezcla: 0 }))
        pintado = tam
        listo = true
        if (visible && entrada === -1) entrada = reloj
        if (!corriendo) cuadroDe(0)
        repintar()
      },
      () => {
        pintando = false
        if (!listo) onFallo()
      },
    )
  }

  function medir() {
    const caja = lienzo.getBoundingClientRect()
    W = Math.max(1, Math.round(caja.width))
    H = Math.max(1, Math.round(caja.height))

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO)
    renderer.setPixelRatio(dpr)
    renderer.setSize(W, H, false)
    // La vista en píxeles de dispositivo, y en CSS a partir de ellos: una unidad es justo `dpr` píxeles.
    const anchoD = lienzo.width
    const altoD = lienzo.height
    const anchoVista = anchoD / dpr
    const altoVista = altoD / dpr

    // La tarjeta en píxeles enteros y con la paridad de la vista: quieta en el
    // centro, cada píxel de la portada cae justo en uno de la pantalla.
    let anchoT = Math.round(anchoTarjeta(W, H) * dpr)
    let altoT = Math.round(anchoT / PROPORCION)
    if ((anchoD - anchoT) % 2) anchoT -= 1
    if ((altoD - altoT) % 2) altoT -= 1
    ancho = anchoT / dpr
    alto = altoT / dpr
    const indice = Math.round(objetivo / paso)
    paso = ancho + (W < 640 ? 10 : 14)
    objetivo = actual = indice * paso || 0

    const reduce = Math.min(1, PORTADA_MAXIMA / anchoT)
    pedido = `${Math.round(anchoT * reduce)}x${Math.round(altoT * reduce)}`
    tamFondo = `${Math.round(anchoT * reduce * ESCALA_FONDO)}x${Math.round(altoT * reduce * ESCALA_FONDO)}`

    // El búfer, también en píxeles enteros y con la misma paridad que la vista.
    const pad = H * MARGEN
    const escala = Math.min(dpr, Math.sqrt(AREA_MAXIMA / ((anchoVista + 2 * pad) * (altoVista + 2 * pad))))
    const padC = Math.round(pad * escala)
    const anchoC = Math.round(anchoVista * escala) + 2 * padC
    const altoC = Math.round(altoVista * escala) + 2 * padC
    campo.setSize(anchoC, altoC)
    anchoCampo = anchoC / escala
    const altoCampo = altoC / escala

    camara.left = -anchoCampo / 2
    camara.right = anchoCampo / 2
    camara.top = altoCampo / 2
    camara.bottom = -altoCampo / 2
    camara.updateProjectionMatrix()
    vista.left = -anchoVista / 2
    vista.right = anchoVista / 2
    vista.top = altoVista / 2
    vista.bottom = -altoVista / 2
    vista.updateProjectionMatrix()

    lente.uniforms.uRes.value = [anchoVista, altoVista]
    lente.uniforms.uPad.value = [(anchoCampo - anchoVista) / 2, (altoCampo - altoVista) / 2]
    lente.uniforms.uMedio.value = medioLente(anchoVista, altoVista, ancho, alto)
    armarMallas()
    repintar()
  }

  function gesto() {
    ultimoGesto = reloj
    imantado = false
  }

  function irA(destino: number) {
    gesto()
    velocidad = 0
    objetivo = destino
    imantado = true
    if (reducido || !corriendo) actual = objetivo
    // Las flechas de la ficha siguen funcionando cuando el lienzo salió de
    // vista y ya no hay un cuadro siguiente que pueda avisar el nuevo índice.
    if (!corriendo) cuadroDe(0)
  }

  function colocar(dt: number) {
    const span = mallas.length * paso
    const rapidez = Math.abs(actual - anterior) / Math.max(dt * 60, 1e-3)
    const meta = reducido ? 0 : ACHIQUE * Math.min(1, rapidez / VELOCIDAD_TOPE)
    achique += (meta - achique) * suave(meta > achique ? 0.25 : 0.06, dt)

    const t = entrada < 0 ? 0 : reloj - entrada
    for (const m of mallas) {
      let x = m.userData.base * paso - actual
      x = ((((x + span / 2) % span) + span) % span) - span / 2
      const escala = 1 - achique

      // Entrada: suben escalonadas de abajo, finitas, y después crecen.
      let y = 0
      let alzada = 1
      let opacidad = 1
      if (Number.isFinite(entrada)) {
        const orden = acotar((x + W / 2) / W)
        const sube = salida((t - orden * 0.35) / 0.6)
        y = -(1 - sube) * H * 0.45
        opacidad = sube
        alzada = 0.16 + 0.84 * ida((t - 0.75) / 0.55)
      }
      m.position.set(x, y, 0)
      m.scale.set(ancho * escala, alto * escala * alzada, 1)
      const u = m.material.uniforms
      const i = m.userData.base % N
      const r = rotan[i]
      const fa = r?.enPlaca.get(r.a)?.t ?? null
      const fb = r && r.mezcla > 0 ? (r.enPlaca.get(r.b)?.t ?? null) : null
      u.tTexto.value = texturas[i] ?? null
      u.tFondoA.value = fa
      u.tFondoB.value = fb
      u.uFondos.value = fa ? (fb ? 2 : 1) : 0
      u.uMezcla.value = r?.mezcla ?? 0
      u.uOpacidad.value = opacidad
      m.visible = listo && entrada >= 0 && Math.abs(x) < anchoCampo / 2 + ancho
    }
    if (Number.isFinite(entrada)) {
      lente.uniforms.uLente.value = ida((t - 1.05) / 0.7)
      if (t > 2) entrada = Infinity
    }
  }

  /** Sube a la placa el fondo `j` del proyecto `i`, al tamaño de ahora. */
  function subir(i: number, j: number) {
    const [a, b] = tamFondo.split('x').map(Number)
    const t = new CanvasTexture(portadas!.fondo(i, j, a, b))
    // Se ve casi a 1:1 en la tarjeta del centro: sin mipmaps, un cuarto menos de memoria.
    t.generateMipmaps = false
    t.minFilter = LinearFilter
    renderer.initTexture(t)
    rotan[i].enPlaca.get(j)?.t.dispose()
    rotan[i].enPlaca.set(j, { t, tam: tamFondo })
  }

  /**
   * Los fondos: cada proyecto cambia cada PERIODO, un N-avo de período después
   * del anterior, y sube el que viene mientras se ve el actual, de a uno por
   * cuadro. Con reducido o quieto, no corre.
   */
  function rotar(dt: number) {
    if (!portadas) return
    if (!reducido && !pausado) relojFondos += dt
    let cupo = 1
    rotan.forEach((r, i) => {
      if (r.cuantas === 0) return
      const rota = r.cuantas > 1 && !reducido
      const c = Math.max(0, relojFondos - (i * PERIODO) / N)
      const k = rota ? Math.floor(c / PERIODO) : 0
      r.a = k % r.cuantas
      r.b = (k + 1) % r.cuantas
      r.mezcla = rota ? ida((c - k * PERIODO - (PERIODO - FUNDIDO)) / FUNDIDO) : 0
      const viene = rota && c - k * PERIODO >= PERIODO - FUNDIDO - ANTICIPO
      for (const [j, x] of r.enPlaca) {
        if (j !== r.a && (!viene || j !== r.b)) {
          x.t.dispose()
          r.enPlaca.delete(j)
        }
      }
      // El que se ve sube ya, si falta: pasa sólo al arrancar.
      const actual = r.enPlaca.get(r.a)
      if (!actual) subir(i, r.a)
      else if (actual.tam !== tamFondo && cupo > 0) {
        cupo--
        subir(i, r.a)
      }
      if (viene && r.enPlaca.get(r.b)?.tam !== tamFondo && cupo > 0) {
        cupo--
        subir(i, r.b)
      }
    })
  }

  function cuadroDe(dt: number) {
    reloj += dt
    rotar(dt)
    const quieto = reloj - ultimoGesto

    if (!arrastre && !reducido) {
      if (Math.abs(velocidad) > 0.01) {
        objetivo += velocidad * dt * 60
        velocidad *= Math.pow(FRICCION, dt * 60)
      }
      // El mouse encima no la frena: sigue andando. El foco del teclado, sí.
      const deriva = quieto > ESPERA_DERIVA && !enfocado && !pausado && entrada !== -1
      if (deriva) {
        objetivo += DERIVA * dt * 60
        imantado = false
      } else if (!imantado && Math.abs(velocidad) < 0.5 && quieto > ESPERA_IMAN) {
        velocidad = 0
        objetivo = Math.round(objetivo / paso) * paso
        imantado = true
      }
    }

    anterior = actual
    actual = reducido ? objetivo : actual + (objetivo - actual) * suave(SUAVIZADO, dt)
    colocar(dt)

    const indice = ((Math.round(actual / paso) % N) + N) % N
    if (indice !== activo) {
      activo = indice
      onActivo(indice)
    }

    renderer.setRenderTarget(campo)
    renderer.clear()
    renderer.render(escena, camara)
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(escena, vista)
    renderer.render(escenaLente, vista)
  }

  // ── El ciclo: uno solo, y quieto si no se ve ─────────────────────────────
  let raf = 0
  let corriendo = false
  let visible = false
  let previo = 0

  function vuelta(ahora: number) {
    const dt = Math.min(0.05, (ahora - previo) / 1000)
    previo = ahora
    cuadroDe(dt)
    raf = requestAnimationFrame(vuelta)
  }
  function revisar() {
    const debe = visible && document.visibilityState === 'visible'
    if (debe && !corriendo) {
      corriendo = true
      previo = performance.now()
      raf = requestAnimationFrame(vuelta)
    } else if (!debe && corriendo) {
      corriendo = false
      cancelAnimationFrame(raf)
    }
  }

  const observador = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible && listo && entrada === -1) entrada = reloj
    revisar()
  })
  observador.observe(lienzo)
  document.addEventListener('visibilitychange', revisar)

  const medidor = new ResizeObserver(() => {
    medir()
    if (!corriendo) cuadroDe(0)
  })
  medidor.observe(lienzo)

  // ── Entradas ──────────────────────────────────────────────────────────────
  function bajar(e: PointerEvent) {
    if (e.button !== 0) return
    lienzo.setPointerCapture(e.pointerId)
    arrastre = { id: e.pointerId, x: e.clientX, desde: objetivo, movio: false, ultimaX: e.clientX }
    velocidad = 0
    gesto()
  }
  /** La tarjeta bajo el puntero. Mide sobre la tira plana: en el centro, donde la lente no dobla. */
  function tarjetaEn(clientX: number, clientY: number) {
    const caja = lienzo.getBoundingClientRect()
    const x = clientX - caja.left - W / 2
    const y = caja.top + H / 2 - clientY
    if (Math.abs(y) >= alto / 2) return undefined
    return mallas.find((m) => m.visible && Math.abs(m.position.x - x) < ancho / 2)
  }
  function mover(e: PointerEvent) {
    if (!arrastre) {
      if (e.pointerType === 'mouse') lienzo.style.cursor = tarjetaEn(e.clientX, e.clientY) ? 'pointer' : ''
      return
    }
    if (e.pointerId !== arrastre.id) return
    const dx = e.clientX - arrastre.x
    if (Math.abs(dx) > 5) arrastre.movio = true
    objetivo = arrastre.desde - dx
    if (reducido) actual = objetivo
    velocidad = velocidad * 0.5 + -(e.clientX - arrastre.ultimaX) * 0.5
    arrastre.ultimaX = e.clientX
    gesto()
  }
  function soltar(e: PointerEvent) {
    if (!arrastre || e.pointerId !== arrastre.id) return
    const toco = !arrastre.movio
    if (lienzo.hasPointerCapture(e.pointerId)) lienzo.releasePointerCapture(e.pointerId)
    arrastre = null
    gesto()
    if (reducido) velocidad = 0
    if (pausado && !toco) irA(Math.round(objetivo / paso) * paso)
    if (toco && e.type === 'pointerup') {
      velocidad = 0
      // Tocar una tarjeta la centra antes de bajar a la demo.
      const destino = tarjetaEn(e.clientX, e.clientY)
      if (destino) {
        actual = Math.round((actual + destino.position.x) / paso) * paso
        irA(actual)
        onElegir(destino.userData.base % N)
      }
    }
  }
  function rueda(e: WheelEvent) {
    // Sólo la rueda horizontal: la vertical es el scroll de la página.
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    e.preventDefault()
    const escala = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? W : 1
    objetivo += e.deltaX * escala
    if (reducido) actual = objetivo
    velocidad = 0
    gesto()
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') irA(Math.round(objetivo / paso) * paso + paso)
    else if (e.key === 'ArrowLeft') irA(Math.round(objetivo / paso) * paso - paso)
    else if (e.key === 'Home') irA(Math.round(actual / (N * paso)) * N * paso)
    else if (e.key === 'Enter' || e.key === ' ') {
      const indice = Math.round(objetivo / paso)
      actual = indice * paso
      irA(actual)
      onElegir(((indice % N) + N) % N)
    } else return
    e.preventDefault()
  }
  // Sólo el foco del teclado: el clic también enfoca el lienzo, y no tiene que
  // frenarlo. Tampoco el que devuelve la ventana del proyecto al cerrarse.
  const foco = () => (enfocado = !pausado && lienzo.matches(':focus-visible'))
  const desenfoco = () => {
    enfocado = false
    gesto()
  }

  lienzo.addEventListener('pointerdown', bajar)
  lienzo.addEventListener('pointermove', mover)
  lienzo.addEventListener('pointerup', soltar)
  lienzo.addEventListener('pointercancel', soltar)
  lienzo.addEventListener('lostpointercapture', soltar)
  lienzo.addEventListener('wheel', rueda, { passive: false })
  lienzo.addEventListener('keydown', tecla)
  lienzo.addEventListener('focus', foco)
  lienzo.addEventListener('blur', desenfoco)

  medir()

  return {
    mover: (pasos) => irA(Math.round(objetivo / paso) * paso + pasos * paso),
    quieto(si) {
      pausado = si
      if (si && !imantado && !arrastre) irA(Math.round(actual / paso) * paso)
      if (!si) gesto()
    },
    destruir() {
      muerto = true
      corriendo = false
      cancelAnimationFrame(raf)
      observador.disconnect()
      medidor.disconnect()
      document.removeEventListener('visibilitychange', revisar)
      lienzo.removeEventListener('pointerdown', bajar)
      lienzo.removeEventListener('pointermove', mover)
      lienzo.removeEventListener('pointerup', soltar)
      lienzo.removeEventListener('pointercancel', soltar)
      lienzo.removeEventListener('lostpointercapture', soltar)
      lienzo.removeEventListener('wheel', rueda)
      lienzo.removeEventListener('keydown', tecla)
      lienzo.removeEventListener('focus', foco)
      lienzo.removeEventListener('blur', desenfoco)
      for (const m of mallas) m.material.dispose()
      tarjeta.dispose()
      cuadro.geometry.dispose()
      lente.dispose()
      for (const t of texturas) t.dispose()
      for (const r of rotan) for (const x of r.enPlaca.values()) x.t.dispose()
      campo.dispose()
      renderer.dispose()
      // Los contextos WebGL son pocos por página: éste se devuelve ya.
      renderer.forceContextLoss()
    },
  }
}
