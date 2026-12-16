import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three'
import { PROPORCION } from './portadas'

/**
 * El carrusel de "Lo que hicimos": una tira plana de portadas que una lente de
 * vidrio dobla en los costados. Dos pasadas: la tira se dibuja en un búfer más
 * grande que la pantalla —la lente trae contenido de afuera del borde— y un
 * cuadro a pantalla completa lo muestrea deformado. El detalle, en
 * specs/contenido.md.
 */

/** Cuánto se agranda el búfer de la tira por cada lado, en fracción de la vista. */
const MARGEN = 0.44
/** Tope de píxeles del búfer: con el estudio en memoria, cada MB cuenta. */
const AREA_MAXIMA = 2_400_000
const DPR_MAXIMO = 1.5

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
  vec2 medio = vec2(0.565, 1.0) * max(1.0, aspecto / (1440.0 / 1028.0));
  vec2 n = q / medio;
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
  gl_FragColor = vec4(suma / pesos, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export interface Motor {
  /** Avanza o retrocede tantas tarjetas. */
  mover: (pasos: number) => void
  /** Frena la deriva mientras hay algo abierto encima. */
  quieto: (si: boolean) => void
  destruir: () => void
}

interface Opciones {
  onActivo: (indice: number) => void
  /** Tocar una tarjeta, o Enter con el foco en el carrusel. */
  onElegir: (indice: number) => void
  reducido: boolean
}

const suave = (k: number, dt: number) => 1 - Math.pow(1 - k, dt * 60)
const acotar = (x: number) => Math.min(1, Math.max(0, x))
const salida = (x: number) => 1 - Math.pow(1 - acotar(x), 3)
const ida = (x: number) => {
  const t = acotar(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function crearMotor(
  lienzo: HTMLCanvasElement,
  portadas: HTMLCanvasElement[],
  { onActivo, onElegir, reducido }: Opciones,
): Motor {
  const renderer = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: false })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(0x000000, 1)

  const N = portadas.length
  const texturas = portadas.map((p) => {
    const t = new CanvasTexture(p)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    return t
  })

  const escena = new Scene()
  const camara = new OrthographicCamera(-1, 1, 1, -1, -10, 10)
  const tarjeta = new PlaneGeometry(1, 1)
  let mallas: Mesh<PlaneGeometry, MeshBasicMaterial>[] = []

  const campo = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, depthBuffer: false })
  const lente = new ShaderMaterial({
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    uniforms: {
      tCampo: { value: campo.texture },
      uRes: { value: [1, 1] },
      uPad: { value: [0, 0] },
      uLente: { value: reducido ? 1 : 0 },
    },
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
  let ancho = 1
  let alto = 1
  let paso = 1

  // Movimiento: `objetivo` es a dónde va, `actual` por dónde va.
  let objetivo = 0
  let actual = 0
  let anterior = 0
  let velocidad = 0
  let achique = 0
  let ultimoGesto = 0
  let imantado = true
  let arrastre: { id: number; x: number; desde: number; movio: boolean; ultimaX: number } | null = null
  let encima = false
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
    const copias = Math.max(3, Math.ceil((W * (1 + 2 * MARGEN) + 2 * paso) / anchoLista))
    mallas = []
    for (let k = 0; k < N * copias; k++) {
      const m = new Mesh(tarjeta, new MeshBasicMaterial({ map: texturas[k % N], transparent: true }))
      m.userData.base = k
      escena.add(m)
      mallas.push(m)
    }
  }

  function medir() {
    const caja = lienzo.getBoundingClientRect()
    W = Math.max(1, Math.round(caja.width))
    H = Math.max(1, Math.round(caja.height))
    const celular = W < 640
    ancho = celular ? W * 0.64 : Math.min(W * 0.205, 470)
    alto = ancho / PROPORCION
    const indice = Math.round(objetivo / paso)
    paso = ancho + (celular ? 10 : 14)
    objetivo = actual = indice * paso || 0

    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO)
    renderer.setPixelRatio(dpr)
    renderer.setSize(W, H, false)

    const padX = W * MARGEN
    const padY = H * MARGEN
    const anchoCampo = W + 2 * padX
    const altoCampo = H + 2 * padY
    const escala = Math.min(dpr, Math.sqrt(AREA_MAXIMA / (anchoCampo * altoCampo)))
    campo.setSize(Math.round(anchoCampo * escala), Math.round(altoCampo * escala))

    camara.left = -anchoCampo / 2
    camara.right = anchoCampo / 2
    camara.top = altoCampo / 2
    camara.bottom = -altoCampo / 2
    camara.updateProjectionMatrix()

    lente.uniforms.uRes.value = [W, H]
    lente.uniforms.uPad.value = [padX, padY]
    armarMallas()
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
    if (reducido) actual = objetivo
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
      m.material.opacity = opacidad
      m.visible = entrada >= 0 && Math.abs(x) < W * (0.5 + MARGEN) + ancho
    }
    if (Number.isFinite(entrada)) {
      lente.uniforms.uLente.value = ida((t - 1.05) / 0.7)
      if (t > 2) entrada = Infinity
    }
  }

  function cuadroDe(dt: number) {
    reloj += dt
    const quieto = reloj - ultimoGesto

    if (!arrastre && !reducido) {
      if (Math.abs(velocidad) > 0.01) {
        objetivo += velocidad * dt * 60
        velocidad *= Math.pow(FRICCION, dt * 60)
      }
      const deriva = quieto > ESPERA_DERIVA && !encima && !enfocado && !pausado && entrada !== -1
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
    renderer.render(escena, camara)
    renderer.setRenderTarget(null)
    renderer.render(escenaLente, camara)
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
    if (visible && entrada === -1) entrada = reloj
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
    if (toco && e.type === 'pointerup') {
      velocidad = 0
      // Tocar una tarjeta la trae al centro y abre su proyecto.
      const destino = tarjetaEn(e.clientX, e.clientY)
      if (destino) {
        irA(Math.round((actual + destino.position.x) / paso) * paso)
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
    else if (e.key === 'Enter' || e.key === ' ') onElegir(activo)
    else return
    e.preventDefault()
  }
  const entrar = () => (encima = true)
  const salir = () => {
    encima = false
    gesto()
  }
  const foco = () => (enfocado = true)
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
  lienzo.addEventListener('pointerenter', entrar)
  lienzo.addEventListener('pointerleave', salir)
  lienzo.addEventListener('focus', foco)
  lienzo.addEventListener('blur', desenfoco)

  medir()

  return {
    mover: (pasos) => irA(Math.round(objetivo / paso) * paso + pasos * paso),
    quieto(si) {
      pausado = si
      if (!si) gesto()
    },
    destruir() {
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
      lienzo.removeEventListener('pointerenter', entrar)
      lienzo.removeEventListener('pointerleave', salir)
      lienzo.removeEventListener('focus', foco)
      lienzo.removeEventListener('blur', desenfoco)
      for (const m of mallas) m.material.dispose()
      tarjeta.dispose()
      cuadro.geometry.dispose()
      lente.dispose()
      for (const t of texturas) t.dispose()
      campo.dispose()
      renderer.dispose()
      // Los contextos WebGL son pocos por página: éste se devuelve ya.
      renderer.forceContextLoss()
    },
  }
}
