import { Suspense, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import {
  Box3,
  Euler,
  Group,
  Light,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import type { Material } from 'three'
import { conKTX2 } from '../cargadores'
import { disponible, objetos } from '../../data/objetos'
import type { ObjetoInspeccionable } from '../../data/objetos'
import { ANCHO_FICHA, CONSULTA_QUIETO } from './activa'
import { abrir, cerrar, girar, inspeccion, leerAbierto, leerPedidos, pedir, reiniciar, senalar, soltarSalvo, suscribir, TOPE_PEDIDOS } from './estado'
import { anchoLibre, centroLibre, encuadre, luzDelVuelo, oscuridad, pasoResorte, quieto, seguirVelo, vueloPoster } from './movimiento'
import { compilar } from '../compilar'
import { ModelBoundary } from '../ModelBoundary'
import { cosaEnUso } from '../cosasDeClip'
import { NOMBRE_ESPACIO } from '../anclas'
import type { Resorte } from './movimiento'
import { useMedia } from './useMedia'
import { enLienzo, marcas, proyectar, sePuedeMostrar } from './proyeccion'
import { llegada } from '../llegada'
import type { Lugar } from '../lugares'
import { senalEstante } from '../estudio'
import { CON_ACCION } from '../zonas'

/** La rigidez del vuelo: llega en unos 0,8 s, sin pasarse. */
const OMEGA_VUELO = 8
/** La del giro con el mouse: más firme, para que siga la mano. */
const OMEGA_GIRO = 14
/** Qué parte de la altura de la pantalla ocupa el objeto. */
const ALTO_EN_PANTALLA = 0.72
/** Cuánto sube en el medio del vuelo, en metros: un arco y no una recta. */
const ARCO = 0.12
/** Cómo se presenta: un poco de costado y con la tapa a la vista. */
const PRESENTACION = { y: 0.55, x: 0.28 }
/** Radianes por píxel de arrastre. */
const GIRO_POR_PX = 0.008
/** Menos que esto entre apretar y soltar es un clic, no un arrastre. */
const CLIC_PX = 5
/** El lado mínimo de la caja que recibe el cursor: el cubo mide 6 cm y a 4 m son 16 px. */
const ZONA_MINIMA = 0.2

/**
 * Las tres luces, en metros respecto de la cámara (mira a -Z) y en unidades
 * de π: con 1 una cara de frente muestra su textura tal cual. La textura ya
 * trae la oclusión pintada, así que el piso es alto y las luces sólo dibujan
 * el volumen. Calibradas mirando las láminas; ver `specs/inspeccion.md`.
 */
const LUCES = {
  piso: { color: '#d9dde6', fuerza: 0.3 },
  principal: { color: '#fff1de', fuerza: 1.25, desde: [-1.2, 0.9, 1.3] },
  relleno: { color: '#b9c8ff', fuerza: 0.22, desde: [1.5, -0.1, 0.9] },
  contra: { color: '#ffffff', fuerza: 1.0, desde: [1.4, 0.5, -1.4] },
} as const

const PI = Math.PI

/**
 * La vista de inspección, dentro del canvas: la caja que recibe el cursor en
 * cada objeto, y la escena suelta donde vuela el modelo con sus tres luces.
 * `Post` dibuja esa escena encima del estudio ya oscurecido.
 */
export function Inspeccion({ lugar, onIrAlEstante }: { lugar: Lugar; onIrAlEstante: () => void }) {
  const estudio = useThree((s) => s.scene)
  const escena = useMemo(() => new Scene(), [])
  const pedidos = useSyncExternalStore(suscribir, leerPedidos)
  const abierto = useSyncExternalStore(suscribir, leerAbierto)
  const mallas = useRef(new Map<string, Object3D>())
  const quietoPedido = useMedia(CONSULTA_QUIETO)
  const gl = useThree((s) => s.gl)
  const camara = useThree((s) => s.camera)
  const aca = useMemo(() => objetos.filter((o) => disponible(o, lugar)), [lugar])
  // Al cambiar de lugar, lo de antes se suelta, pero recién cuando volvió a su sitio.
  const soltar = useRef<string | null>(null)
  useEffect(() => {
    soltar.current = lugar.id
  }, [lugar])

  useEffect(() => {
    inspeccion.escena = escena
    // Para `scripts/ver-inspeccion.mjs`: el estado, y dónde cae cada objeto en pantalla.
    const ventana = window as unknown as Record<string, unknown>
    ventana.__inspeccion = {
      estado: inspeccion,
      pedir,
      abrir,
      cerrar,
      enPantalla: (id: string) => {
        const o = objetos.find((x) => x.id === id)
        if (!o) return null
        const p = new Vector3(o.lugar[0], o.lugar[1] + (o.caja[1] * (o.aumento ?? 1)) / 2, o.lugar[2]).project(camara)
        const r = gl.domElement.getBoundingClientRect()
        return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, delante: p.z < 1 }
      },
    }
    return () => {
      inspeccion.escena = null
      delete ventana.__inspeccion
      reiniciar()
    }
  }, [escena, camara, gl])

  // Con un objeto abierto: arrastrar gira, un clic afuera cierra, Esc y la rueda también.
  useEffect(() => {
    if (!abierto) return
    const lienzo = gl.domElement
    const rayo = new Raycaster()
    const puntero = new Vector2()
    let apretado: { x: number; y: number; ultX: number; ultY: number; id: number } | null = null

    const sobreElObjeto = (e: PointerEvent) => {
      const malla = mallas.current.get(abierto)
      if (!malla) return false
      const r = lienzo.getBoundingClientRect()
      puntero.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      rayo.setFromCamera(puntero, camara)
      return rayo.intersectObject(malla, true).length > 0
    }
    const abajo = (e: PointerEvent) => {
      if (e.button !== 0) return
      apretado = { x: e.clientX, y: e.clientY, ultX: e.clientX, ultY: e.clientY, id: e.pointerId }
      lienzo.setPointerCapture(e.pointerId)
    }
    const mueve = (e: PointerEvent) => {
      if (apretado) {
        girar((e.clientX - apretado.ultX) * GIRO_POR_PX, (e.clientY - apretado.ultY) * GIRO_POR_PX)
        apretado.ultX = e.clientX
        apretado.ultY = e.clientY
        lienzo.style.cursor = 'grabbing'
      } else lienzo.style.cursor = sobreElObjeto(e) ? 'grab' : 'zoom-out'
    }
    const arriba = (e: PointerEvent) => {
      if (!apretado) return
      const clic = Math.hypot(e.clientX - apretado.x, e.clientY - apretado.y) < CLIC_PX
      if (lienzo.hasPointerCapture(apretado.id)) lienzo.releasePointerCapture(apretado.id)
      apretado = null
      lienzo.style.cursor = sobreElObjeto(e) ? 'grab' : 'zoom-out'
      if (clic && !sobreElObjeto(e)) cerrar()
    }
    // Las teclas las atiende la ficha.
    const rueda = () => cerrar()

    lienzo.addEventListener('pointerdown', abajo)
    lienzo.addEventListener('pointermove', mueve)
    lienzo.addEventListener('pointerup', arriba)
    lienzo.addEventListener('pointercancel', arriba)
    lienzo.addEventListener('wheel', rueda, { passive: true })
    // El canvas sale de pantalla y deja de dibujar: abierto quedaría a medio camino.
    window.addEventListener('scroll', rueda, { passive: true })
    return () => {
      lienzo.removeEventListener('pointerdown', abajo)
      lienzo.removeEventListener('pointermove', mueve)
      lienzo.removeEventListener('pointerup', arriba)
      lienzo.removeEventListener('pointercancel', arriba)
      lienzo.removeEventListener('wheel', rueda)
      window.removeEventListener('scroll', rueda)
      lienzo.style.cursor = ''
    }
  }, [abierto, gl, camara])

  // Después de los `Suelto` (0,25) y antes de `Post` (1): todo en el mismo cuadro.
  useFrame((_, dt) => {
    // El que más voló manda: hoy hay uno solo, pero así no se pisan.
    let progreso = 0
    let poster = false
    for (const o of objetos) {
      const avance = progresos.get(o.id) ?? 0
      if (avance <= progreso) continue
      progreso = avance
      poster = o.id.startsWith('poster-')
    }
    inspeccion.progreso = progreso
    inspeccion.dibujar = progreso > 0.002
    const objetivo = oscuridad(progreso, !inspeccion.abierto)
    inspeccion.oscuro = poster ? vueloPoster(progreso).oscuro :
      quietoPedido || !inspeccion.dibujar ? objetivo : seguirVelo(inspeccion.oscuro, objetivo, dt)
    const sobran = inspeccion.pedidos.size > TOPE_PEDIDOS
    if ((soltar.current || sobran) && progreso === 0 && !inspeccion.abierto) {
      const recientes = [...inspeccion.pedidos].filter((id) => aca.some((o) => o.id === id)).slice(-TOPE_PEDIDOS)
      soltarSalvo((id) => aca.some((o) => o.id === id) && recientes.includes(id))
      soltar.current = null
    }
  }, 0.5)

  // Las señales de HTML, sobre su punto del estudio; ya con la cámara de este cuadro.
  useFrame(({ camera, size }) => {
    const momento = sePuedeMostrar({ quieta: llegada.quieta, abierto: inspeccion.abierto !== null, progreso: inspeccion.progreso })
    for (const m of marcas.values()) {
      const enSuLugar = momento && llegada.lugar === m.lugar
      const donde = enSuLugar ? enLienzo(m.punto, camera, size.width, size.height) : null
      ubicarMarca(m.nodo, donde)
      if (m.contorno) {
        const puntos = enSuLugar ? m.contorno.esquinas.map((e) => proyectar(e, camera, size.width, size.height)) : []
        const entero = puntos.length > 0 && puntos.every(Boolean)
        if (entero) m.contorno.poligono.setAttribute('points', puntos.map((p) => `${p!.x},${p!.y}`).join(' '))
        m.contorno.poligono.dataset.ve = String(entero && donde !== null)
      }
    }
  }, 0.7)

  return (
    <>
      {aca.map((o) => (
        <Zona key={o.id} objeto={o} />
      ))}
      {lugar.id === senalEstante.desde && <ZonaSenal onIr={onIrAlEstante} />}
      {createPortal(
        <>
          <LucesDeCamara />
          {objetos
            .filter((o) => pedidos.has(o.id))
            .map((o) => (
              // Si el modelo no baja, se cierra y el estudio sigue: no se cae la escena.
              <ModelBoundary key={o.id} label={o.nombre} fallback={<AlFallar id={o.id} />}>
                <Suspense fallback={null}>
                  <Suelto estudio={estudio} objeto={o} quietoPedido={quietoPedido} alMontar={(m) => (m ? mallas.current.set(o.id, m) : mallas.current.delete(o.id))} />
                </Suspense>
              </ModelBoundary>
            ))}
        </>,
        escena,
      )}
    </>
  )
}

/** Cuánto voló cada objeto: lo escribe `Suelto`, lo junta `Inspeccion`. */
const progresos = new Map<string, number>()

// Suelta: el compilador de React no deja escribirle a lo que sale de un hook.
function ponerCursor(lienzo: HTMLElement, cursor: string) {
  lienzo.style.cursor = cursor
}

/** Mueve una señal a su punto, o la esconde y la saca del Tab si no se ve. */
function ubicarMarca(nodo: HTMLElement, donde: { x: number; y: number } | null) {
  if (donde) nodo.style.transform = `translate(${donde.x}px, ${donde.y}px)`
  const ve = String(donde !== null)
  if (nodo.dataset.ve === ve) return
  nodo.dataset.ve = ve
  nodo.inert = !donde
}

/** Si el modelo no se pudo bajar: cierra cada vez que se lo abre, para que no quede la ficha sobre nada. */
function AlFallar({ id }: { id: string }) {
  const abierto = useSyncExternalStore(suscribir, leerAbierto)
  useEffect(() => {
    if (abierto === id) cerrar()
  }, [abierto, id])
  return null
}

/** Un clic que llega hasta acá después de cerrar es el mismo que cerró. */
const MISMO_CLIC_MS = 400
/** Cada cuánto se pregunta, con el cursor encima, si algo del estudio la tapa. */
const CADA_MS = 120
/** Lo que se cruza el rayo y no tapa: el vidrio y los conos de luz. */
const NO_TAPA = new Set(['vidrio', 'cono'])

const _rayo = new Raycaster()

/**
 * Si entre la cámara y la caja hay algo del estudio. El horneado fundido
 * incluye la espresso misma, que queda detrás de la cara de la caja: por eso
 * el margen.
 */
function tapada(e: ThreeEvent<PointerEvent | MouseEvent>, espacio: Object3D | undefined) {
  if (!espacio) return false
  _rayo.ray.copy(e.ray)
  _rayo.far = e.distance
  for (const hit of _rayo.intersectObject(espacio, true)) {
    const m = hit.object as Mesh
    if (!m.visible || NO_TAPA.has((m.material as Material).name)) continue
    return hit.distance < e.distance - 0.05
  }
  return false
}

/** La caja invisible donde está el objeto en el estudio: recibe el cursor y el clic. */
function Zona({ objeto }: { objeto: ObjetoInspeccionable }) {
  const [ancho, alto, fondo] = objeto.caja.map((m) => m * (objeto.aumento ?? 1))
  const [x, y, z] = objeto.lugar
  const lienzo = useThree((s) => s.gl.domElement)
  const escena = useThree((s) => s.scene)
  const ultima = useRef(0)

  // Al desmontar con el cursor encima, que no quede la mano ni la etiqueta.
  useEffect(
    () => () => {
      if (inspeccion.senalado === objeto.id) senalar(null)
      ponerCursor(lienzo, '')
    },
    [lienzo, objeto.id],
  )

  const mirar = (e: ThreeEvent<PointerEvent>, ya = false) => {
    // En viaje no: el objeto pasa por debajo del cursor sin que nadie lo busque.
    if (inspeccion.abierto || !llegada.quieta) return
    const ahora = performance.now()
    if (!ya && ahora - ultima.current < CADA_MS) return
    ultima.current = ahora
    const visible = !tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))
    if (visible) pedir(objeto.id)
    senalar(visible ? objeto.id : null)
    ponerCursor(lienzo, visible ? 'pointer' : '')
  }
  const sale = () => {
    if (inspeccion.senalado === objeto.id) senalar(null)
    if (!inspeccion.abierto) ponerCursor(lienzo, '')
  }
  const clic = (e: ThreeEvent<MouseEvent>) => {
    if (inspeccion.abierto || inspeccion.dibujar || !llegada.quieta) return
    if (performance.now() - inspeccion.cerradoEn < MISMO_CLIC_MS) return
    // La cámara pudo llegar bajo un puntero quieto, sin generar otro hover.
    if (tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))) return
    e.stopPropagation()
    pedir(objeto.id)
    abrir(objeto.id)
  }

  return (
    <mesh
      position={[x, y + Math.max(alto, ZONA_MINIMA) / 2, z]}
      rotation={[0, objeto.giro, 0]}
      userData={{ [CON_ACCION]: true }}
      onPointerOver={(e) => mirar(e, true)}
      onPointerMove={(e) => mirar(e)}
      onPointerOut={sale}
      onClick={clic}
    >
      <boxGeometry args={[Math.max(ancho, ZONA_MINIMA), Math.max(alto, ZONA_MINIMA), Math.max(fondo, ZONA_MINIMA)]} />
      {/* No se dibuja, pero el rayo la encuentra: cero llamadas. */}
      <meshBasicMaterial visible={false} />
    </mesh>
  )
}

/**
 * La biblioteca entera vista desde Pool: tocarla lleva al estante. En la
 * escena y no en el contorno de HTML, para que lo que tenga adelante la tape.
 */
function ZonaSenal({ onIr }: { onIr: () => void }) {
  const lienzo = useThree((s) => s.gl.domElement)
  const escena = useThree((s) => s.scene)
  const ultima = useRef(0)
  const encima = useRef(false)
  const xs = senalEstante.esquinas.map((e) => e[0])
  const ys = senalEstante.esquinas.map((e) => e[1])
  const zs = senalEstante.esquinas.map((e) => e[2])
  const alto = Math.max(...ys) - Math.min(...ys)
  const ancho = Math.max(...zs) - Math.min(...zs)

  useEffect(() => () => ponerCursor(lienzo, ''), [lienzo])

  const mirar = (e: ThreeEvent<PointerEvent>, ya = false) => {
    const ahora = performance.now()
    if (!ya && ahora - ultima.current < CADA_MS) return
    ultima.current = ahora
    encima.current = llegada.quieta && !inspeccion.abierto && !tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))
    ponerCursor(lienzo, encima.current ? 'pointer' : '')
  }
  const sale = () => {
    encima.current = false
    ponerCursor(lienzo, '')
  }
  const clic = (e: ThreeEvent<MouseEvent>) => {
    if (!llegada.quieta || inspeccion.abierto || tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))) return
    e.stopPropagation()
    onIr()
  }

  // La biblioteca tiene 42 cm de fondo: la caja va del frente a la pared.
  return (
    <mesh
      position={[xs[0] - FONDO_BIBLIOTECA / 2, Math.min(...ys) + alto / 2, Math.min(...zs) + ancho / 2]}
      userData={{ [CON_ACCION]: true }}
      onPointerOver={(e) => mirar(e, true)}
      onPointerMove={(e) => mirar(e)}
      onPointerOut={sale}
      onClick={clic}
    >
      <boxGeometry args={[FONDO_BIBLIOTECA, alto, ancho]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  )
}

/** Lo que mide de fondo la biblioteca de `armar-cuarto.py`. */
const FONDO_BIBLIOTECA = 0.42

/** Las tres luces y el piso, pegados a la cámara. */
function LucesDeCamara() {
  const grupo = useRef<Group>(null)

  const objetivo = useMemo(() => {
    const o = new Object3D()
    o.position.set(0, 0, -1.2)
    return o
  }, [])

  useFrame(({ camera }) => {
    const g = grupo.current
    if (!g) return
    g.position.copy(camera.position)
    g.quaternion.copy(camera.quaternion)
    // En la mesada tiene la luz del estudio, no la de estudio fotográfico: sin
    // esto, al despegar era una calcomanía blanca sobre la cocina en penumbra.
    const escala = luzDelVuelo(inspeccion.progreso)
    for (const luz of g.children) if (luz instanceof Light) luz.intensity = luz.userData.fuerza * escala
  }, 0.6)

  return (
    <group ref={grupo}>
      <primitive object={objetivo} />
      <ambientLight color={LUCES.piso.color} userData={{ fuerza: LUCES.piso.fuerza * PI }} />
      {(['principal', 'relleno', 'contra'] as const).map((nombre) => (
        <directionalLight
          key={nombre}
          color={LUCES[nombre].color}
          userData={{ fuerza: LUCES[nombre].fuerza * PI }}
          position={LUCES[nombre].desde as unknown as [number, number, number]}
          target={objetivo}
        />
      ))}
    </group>
  )
}

const _origen = new Vector3()
const _destino = new Vector3()
const _qOrigen = new Quaternion()
const _qDestino = new Quaternion()
const _qGiro = new Quaternion()
const _euler = new Euler()

/** El modelo suelto. Arranca donde está en el estudio y vuela a la cámara. */
function Suelto({
  estudio,
  objeto,
  quietoPedido,
  alMontar,
}: {
  objeto: ObjetoInspeccionable
  quietoPedido: boolean
  estudio: Scene
  alMontar: (malla: Object3D | null) => void
}) {
  const { scene } = useGLTF(objeto.modelo, undefined, undefined, conKTX2)
  const gl = useThree((s) => s.gl)
  const grupo = useRef<Group>(null)
  // El original queda en su sitio durante la descarga. La taza y el filtro
  // central también pueden estar en las manos de Fabricio.
  const origen = useRef<{ mostrar: (visible: boolean) => void; base: Vector3 } | null>(null)
  useEffect(() => {
    const cuarto = estudio.getObjectByName(NOMBRE_ESPACIO)
    if (!cuarto) return
    const nombres = objeto.id === 'espresso'
      ? ['espresso', 'portafiltro_0', 'portafiltro_1', 'portafiltro_2']
      : [objeto.id === 'taza-latte' ? 'taza_barra' : objeto.id.replaceAll('-', '_')]
    const piezas = nombres.flatMap((n) => cuarto.getObjectByName(`suelto_${n}`) ?? [])
    if (!piezas.length) return
    const base = cuarto.getObjectByName(objeto.ancla)?.getWorldPosition(new Vector3()) ?? new Vector3(...objeto.lugar)
    if (objeto.donde === 'estante') {
      // El pico del pato y el lente desplazan el centro respecto del origen de Blender.
      const centro = new Box3().setFromObject(piezas[0], true).getCenter(new Vector3())
      base.x = centro.x
      base.z = centro.z
    }
    const mostrar = (visible: boolean) => {
      for (const m of piezas) {
        const enMano = (m.name === 'suelto_taza_barra' && cosaEnUso('taza')) ||
          (m.name === 'suelto_portafiltro_1' && cosaEnUso('portafiltro'))
        m.visible = visible && !enMano
      }
    }
    origen.current = { mostrar, base }
    return () => {
      mostrar(true)
      origen.current = null
    }
  }, [estudio, objeto])
  const vuelo = useRef<Resorte>({ valor: 0, velocidad: 0 })
  const giroY = useRef<Resorte>({ valor: 0, velocidad: 0 })
  const giroX = useRef<Resorte>({ valor: 0, velocidad: 0 })

  // Centrado en su volumen, para girar sobre el medio; y con luz en lugar del horneado.
  const { modelo, radio, materiales } = useMemo(() => {
    const m = scene.clone(true)
    const mats: Material[] = []
    m.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const antes = o.material as MeshStandardMaterial
      // Las caras separadas por décimas de milímetro (las pegatinas del cubo)
      // se cruzan si cada vértice salta por separado. El píxel final sigue siendo PS1.
      const nuevo = new MeshStandardMaterial({ map: antes.map, roughness: 0.55, metalness: 0 })
      nuevo.onBeforeCompile = (shader) => {
        shader.vertexShader = '#define INSPECCION_DETALLE\n' + shader.vertexShader
      }
      o.material = nuevo
      mats.push(nuevo)
    })
    const caja = new Box3().setFromObject(m)
    const centro = caja.getCenter(new Vector3())
    m.position.sub(centro)
    return { modelo: m, radio: caja.getSize(new Vector3()).length() / 2, materiales: mats }
  }, [scene])

  // Al soltarlo, la textura sale de la placa. El modelo queda en la caché: si se lo vuelve a pedir, se sube de nuevo sin bajarlo.
  useEffect(
    () => () => {
      for (const m of materiales) {
        ;(m as MeshStandardMaterial).map?.dispose()
        m.dispose()
      }
    },
    [materiales],
  )
  useEffect(() => {
    if (grupo.current) alMontar(grupo.current)
    return () => alMontar(null)
  }, [alMontar])

  // Compila ya, con el primer hover: abrir no tiene que esperar al shader.
  // Dentro del portal, la escena es la suelta; `compilar` usa el destino de `Post`.
  const escena = useThree((s) => s.scene)
  const camara = useThree((s) => s.camera)
  useEffect(() => {
    void compilar(gl, modelo, camara, escena)
  }, [gl, modelo, escena, camara])

  useFrame(({ camera, size }, dt) => {
    const g = grupo.current
    if (!g) return
    const abierto = inspeccion.abierto === objeto.id
    const paso = Math.min(dt, 0.1)
    const objetivo = abierto ? 1 : 0

    vuelo.current = quietoPedido ? { valor: objetivo, velocidad: 0 } : pasoResorte(vuelo.current, objetivo, OMEGA_VUELO, paso)
    if (quieto(vuelo.current, objetivo)) vuelo.current = { valor: objetivo, velocidad: 0 }
    giroY.current = pasoResorte(giroY.current, inspeccion.giro.y, OMEGA_GIRO, paso)
    giroX.current = pasoResorte(giroX.current, inspeccion.giro.x, OMEGA_GIRO, paso)

    const avance = vuelo.current.valor
    progresos.set(objeto.id, avance)
    const s = objeto.id.startsWith('poster-') ? vueloPoster(avance).viaje : avance
    g.visible = s > 0.002
    const original = origen.current
    original?.mostrar(!g.visible)
    if (!g.visible) return

    // De dónde sale: su lugar en el estudio, por el medio de su volumen.
    if (original) _origen.copy(original.base)
    else _origen.fromArray(objeto.lugar)
    const aumento = objeto.aumento ?? 1
    _origen.y += (objeto.caja[1] * aumento) / 2
    g.scale.setScalar(1 + (aumento - 1) * (1 - s))
    _qOrigen.setFromEuler(_euler.set(0, objeto.giro, 0))

    // A dónde va: delante de la cámara, en el medio de lo que no tapa la ficha.
    const fov = camera instanceof PerspectiveCamera ? camera.fov : 75
    const aspecto = size.width / Math.max(1, size.height)
    const libre = anchoLibre(size.width, ANCHO_FICHA)
    const e = encuadre(fov, aspecto, radio, ALTO_EN_PANTALLA, centroLibre(size.width, ANCHO_FICHA), libre)
    _destino.set(e.x, 0, -e.distancia).applyQuaternion(camera.quaternion).add(camera.position)
    const p = objeto.presentacion ?? PRESENTACION
    _qGiro.setFromEuler(_euler.set(p.x + giroX.current.valor, p.y + giroY.current.valor, 0, 'XYZ'))
    _qDestino.copy(camera.quaternion).multiply(_qGiro)

    g.position.lerpVectors(_origen, _destino, s)
    g.position.y += Math.sin(Math.PI * s) * ARCO
    g.quaternion.slerpQuaternions(_qOrigen, _qDestino, s)
  }, 0.25)

  useEffect(() => () => void progresos.delete(objeto.id), [objeto.id])

  return (
    <group ref={grupo} visible={false}>
      <primitive object={modelo} />
    </group>
  )
}
