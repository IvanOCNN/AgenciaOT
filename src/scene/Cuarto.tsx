import { Suspense, use, useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import {
  CanvasTexture,
  DataTexture,
  FloatType,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  RGBAFormat,
  SRGBColorSpace,
  Vector2,
} from 'three'
import type { Material, Object3D, Texture } from 'three'
import { entrada, revelarMateriales } from './revelado'
import { useCompilado } from './compilar'
import { NOMBRE_ESPACIO } from './anclas'
import { conKTX2, OptionalGLTFLoader } from './cargadores'
import { vigilarDescarga } from './cargaColgada'
import { aplicarStickersTermo, montarTermoMesa } from './stickersTermo'
import { crearPantallas } from './pantallasVivas'
import { crearVidrio, lluvia } from './lluvia'
import { conos, crearCono } from './conos'
import { REEMPLAZA, cosaEnUso, modeloDeCosa } from './cosasDeClip'
import { colgarPendulo, moverPendulo } from './pendulo'
import { BLOOM, CONOS, GENTE_NUEVA, HORNEADO, SIN_POST } from './luz'
import publicado from './cuarto-publicado.json'
import { cargarAtlas, ESCALA_LUZ, MaterialPorZonas, materialSuelto } from './luzPorZonas'
import { PS1, texturaPs1 } from './ps1'
import type { ManifiestoLuz } from './luzPorZonas'

/**
 * El publicado lleva el hash en el nombre (`publicar-cuarto.mjs`). Con
 * `?horneado=b`, otro horneado del mismo estudio: ver `luz.ts`.
 */
const CUARTO = HORNEADO ? `/models/escena/cuarto-${HORNEADO}.glb` : publicado.archivo

/** El KTX2 y el aviso de cada pedazo que llega: ver cargaColgada.ts. */
const extender = (cargador: unknown) => {
  conKTX2(cargador)
  vigilarDescarga(cargador, CUARTO)
}

/** La luz horneada: los atlas por zona y, por canal de UV, el que prende el `lightMap`. */
interface Luz {
  atlas: Texture[]
  manifiesto: ManifiestoLuz
  porCanal: Map<number, Texture>
}

/**
 * **Sin una sola luz: todo viene pintado.** Cada material multiplica dos
 * texturas: su color (`map`, la que se repite) y la luz horneada (el atlas de
 * su zona). Lo que brilla se muestra tal cual, y el vidrio dibuja la ciudad con
 * la lluvia. Ver `specs/escena.md`, "El estudio".
 */
function sinLuz(m: MeshStandardMaterial, pantallas: Texture, luz: Luz): Material {
  if (m.name === 'vidrio' && m.map) return crearVidrio(m.map)
  if (m.name === 'cono' && m.map) return crearCono(m.map)
  if (m.name === 'suelto' || m.name === 'suelto_bordado') {
    const suelto = materialSuelto()
    suelto.map = m.map
    return suelto
  }
  if (m.name === 'pantallas' || m.emissiveMap) {
    const fuerte = m.name === 'brilla' && BLOOM !== 'no' && !SIN_POST ? conFuerzas(m.emissiveMap, m.userData.ot_fuerzas) : null
    const b = new MeshBasicMaterial({ map: m.name === 'pantallas' ? pantallas : (fuerte ?? m.emissiveMap), toneMapped: false })
    b.name = m.name
    // La pantalla está a 2 mm del vidrio negro del monitor. El ajuste de
    // vértices PS1 mueve cada plano por su lado y de lejos se cruzan: el vidrio
    // la tapaba en cuñas que giraban con la cámara. Se la acerca según su pendiente.
    if (m.name === 'pantallas') Object.assign(b, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    return b
  }
  // El piso se mira casi de canto: sin esto la madera se borronea a dos metros.
  // Con PS1, el téxel duro de la consola.
  if (m.map && PS1.activo) texturaPs1(m.map)
  else if (m.map) m.map.anisotropy = 8
  const canal = luz.manifiesto.mallas[m.name]
  let lightMap: Texture | null = null
  if (canal !== undefined && luz.atlas.length) {
    // El `lightMap` sólo prende el UV del canal; lo que se lee es el atlas de la zona.
    lightMap = luz.porCanal.get(canal) ?? luz.atlas[0].clone()
    lightMap.channel = canal
    luz.porCanal.set(canal, lightMap)
  }
  const b = new MaterialPorZonas({ map: m.map, lightMap, lightMapIntensity: ESCALA_LUZ * Math.PI, side: m.side }, luz.atlas)
  b.name = m.name
  return b
}

/**
 * La paleta de lo que brilla, con la fuerza de cada color: `FUERZAS` en
 * `taller.py`, que viaja en el material. Va en una textura flotante y lineal,
 * no en el shader: el revelado de la entrada le pisa el `onBeforeCompile` a
 * todos los materiales. Lo que pasa del umbral dispara el halo de `Post`; sin
 * halo no se aplica, porque sería sólo más blanco.
 */
function conFuerzas(paleta: Texture | null, fuerzas: unknown) {
  const imagen = paleta?.image as CanvasImageSource & { width: number; height: number } | undefined
  if (!imagen?.width || !Array.isArray(fuerzas) || !fuerzas.every((f) => typeof f === 'number')) return null
  const { width: ancho, height: alto } = imagen
  // Safari anterior a 16.4 no tiene OffscreenCanvas.
  const lienzo =
    typeof OffscreenCanvas === 'undefined'
      ? Object.assign(document.createElement('canvas'), { width: ancho, height: alto })
      : new OffscreenCanvas(ancho, alto)
  const ctx = lienzo.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(imagen, 0, 0)
  const px = ctx.getImageData(0, 0, ancho, alto).data
  const aLineal = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const datos = new Float32Array(ancho * alto * 4)
  for (let i = 0; i < ancho * alto; i++) {
    // Cada color de la paleta ocupa una franja de columnas: `preparar_brillos`.
    const fuerza = fuerzas[Math.min(fuerzas.length - 1, Math.floor(((i % ancho) * fuerzas.length) / ancho))]
    for (let c = 0; c < 3; c++)
      datos[i * 4 + c] = (paleta?.colorSpace === SRGBColorSpace ? aLineal(px[i * 4 + c] / 255) : px[i * 4 + c] / 255) * fuerza
    datos[i * 4 + 3] = 1
  }
  const t = new DataTexture(datos, ancho, alto, RGBAFormat, FloatType)
  t.colorSpace = LinearSRGBColorSpace
  t.magFilter = t.minFilter = NearestFilter
  t.needsUpdate = true
  return t
}

// Suelta: el compilador de React no deja escribirle a lo que sale de un ref en un cuadro.
function mostrar(mallas: Mesh[], ver: boolean) {
  for (const m of mallas) m.visible = ver
}

/** Lo del cuarto que alguien lleva como cosa de su clip no se dibuja: habría dos. */
function esconderReemplazados(lista: { cosa: string; nodos: Object3D[] }[]) {
  for (const { cosa, nodos } of lista) for (const n of nodos) n.visible = !cosaEnUso(cosa)
}

/** La llegada del archivo opcional nunca detiene la entrada al estudio.
 * Se conserva el termo horneado hasta tener la misma pieza que en el sillón.
 */
function TermoMesa({ cuarto }: { cuarto: Object3D }) {
  const termo = useLoader(OptionalGLTFLoader, modeloDeCosa('termo'))
  useEffect(() => {
    const anterior = cuarto.getObjectByName('suelto_termo_equipo')
    const padre = anterior?.parent
    if (!anterior || !padre) return
    const mesa = montarTermoMesa(cuarto, termo.scene)
    if (!mesa) return
    const materiales: MeshBasicMaterial[] = []
    mesa.traverse(o => {
      if (!(o instanceof Mesh)) return
      o.material = materialSuelto()
      materiales.push(o.material)
    })
    aplicarStickersTermo(mesa, undefined, true)
    revelarMateriales(mesa, 'aparece')
    return () => {
      mesa.removeFromParent()
      padre.add(anterior)
      for (const m of materiales) {
        m.map?.dispose()
        m.dispose()
      }
    }
  }, [cuarto, termo])
  return null
}

/** El estudio, la portada: carga el .glb horneado y le pone la luz por zonas. */
export function Cuarto({ onListo, ocultarConos = false }: { onListo?: () => void; ocultarConos?: boolean }) {
  const gltf = useGLTF(CUARTO, undefined, undefined, extender)
  const { scene } = gltf
  const atlas = use(cargarAtlas(gltf))
  const modelo = useMemo(() => scene.clone(true), [scene])
  const pantallas = useMemo(() => crearPantallas(), [])
  const antes = useRef(new Vector2())
  const porSubir = useRef<Texture[]>([])
  const raiz = useRef<Object3D>(null)
  const mallasCono = useRef<Mesh[]>([])
  // El péndulo del reloj, colgado de su punta: con `?vida=no` queda quieto.
  const pendulo = useMemo(() => colgarPendulo(modelo), [modelo])
  // Los nodos que reemplaza cada cosa de un clip propio (`cosasDeClip.ts`).
  const reemplazados = useMemo(
    () => Object.entries(REEMPLAZA).map(([cosa, nombres]) => ({ cosa, nodos: nombres.flatMap((n) => modelo.getObjectByName(n) ?? []) })),
    [modelo],
  )

  useEffect(() => {
    onListo?.()
  }, [onListo])

  useEffect(() => {
    const hechos = new Map<Material, Material>()
    const luz: Luz = { atlas, manifiesto: scene.userData.ot_luz ?? { zonas: [], mallas: {} }, porCanal: new Map() }
    const originales = new Map<Mesh, Material>()
    const deCono: Mesh[] = []
    modelo.traverse((o: Object3D) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return
      const previo = hechos.get(o.material) ?? sinLuz(o.material, pantallas.textura, luz)
      hechos.set(o.material, previo)
      originales.set(o, o.material)
      o.material = previo
      if (previo.name === 'cono') {
        // Después de lo opaco, y apagado hasta el final de la entrada (o con `?conos=no`).
        o.renderOrder = 1
        o.visible = false
        deCono.push(o)
      }
    })
    mallasCono.current = deCono
    // No se revela: aparece con el frente. Hasta ahí el plano es del contorno.
    revelarMateriales(modelo, 'aparece')
    // Las texturas se suben de a una durante el plano: todas juntas en el primer
    // cuadro del barrido eran un tirón justo cuando entra el color.
    const texturas = new Set<Texture>()
    for (const m of hechos.values()) {
      const b = m as MeshBasicMaterial & { uniforms?: { uCiudad?: { value: Texture | null } } }
      const deZona = m instanceof MaterialPorZonas ? m.atlas : []
      for (const t of [b.map, b.lightMap, b.uniforms?.uCiudad?.value, ...deZona])
        if (t && !(t instanceof CanvasTexture)) texturas.add(t)
    }
    porSubir.current = [...texturas]
    // Al desmontar, vuelven los del .glb: en desarrollo el efecto corre dos veces.
    return () => {
      for (const [malla, m] of originales) malla.material = m
      for (const m of hechos.values()) {
        // La paleta con fuerzas es nuestra; las demás texturas son del .glb.
        if (m instanceof MeshBasicMaterial && m.map instanceof DataTexture) m.map.dispose()
        m.dispose()
      }
      // Las copias del atlas que prenden el `lightMap`; el atlas es del .glb.
      for (const t of luz.porCanal.values()) t.dispose()
    }
  }, [modelo, pantallas, atlas, scene])

  useEffect(() => () => pantallas.textura.dispose(), [pantallas])

  const compilado = useCompilado(modelo)

  useFrame((estado, dt) => {
    // Durante el plano no se dibuja: ni un mueble tapando las líneas.
    if (raiz.current) raiz.current.visible = compilado && (entrada.terminado || entrada.progreso.value > 0)
    const textura = porSubir.current.pop()
    if (textura) estado.gl.initTexture(textura)

    // Cuánto se movió el mouse en este cuadro: es lo que acelera las pantallas.
    const movido = estado.pointer.distanceTo(antes.current)
    antes.current.copy(estado.pointer)
    pantallas.avanzar(dt, Math.min(1, movido * 12))
    // La ciudad aparece cuando termina la entrada: el vidrio no lleva el barrido.
    lluvia.tiempo.value = estado.clock.elapsedTime
    lluvia.aparece.value = entrada.terminado ? Math.min(1, lluvia.aparece.value + dt * 1.2) : 0
    conos.aparece.value = lluvia.aparece.value
    mostrar(mallasCono.current, CONOS && entrada.terminado && !ocultarConos)
    esconderReemplazados(reemplazados)
    moverPendulo(pendulo, estado.clock.elapsedTime)
  })

  // Con el nombre del espacio: de ahí cuelgan las anclas de la gente y la cámara.
  return (
    <>
      <primitive ref={raiz} object={modelo} name={NOMBRE_ESPACIO} visible={false} />
      <Suspense fallback={null}>
        <TermoMesa cuarto={modelo} />
      </Suspense>
    </>
  )
}

/**
 * Las luces son sólo para la gente, que no está horneada: se mueve. Imitan las
 * del horneado donde hay alguien, para que las caras reciban la luz que el
 * cuarto dice tener. Salen de `armar-cuarto.py`, pasadas a three: (x, z, -y) de
 * Blender. Si se mueve un puesto allá, se mueve acá.
 */
export function CuartoLuces() {
  if (GENTE_NUEVA) return <LucesDePuesto />
  // `?gente=antes`: la luz pareja de cuando el horneado tenía todo el relleno.
  return (
    <>
      <ambientLight intensity={0.3} color="#8fa6c8" />
      <hemisphereLight args={['#2b3a55', '#1a1410', 0.55]} />
      {/* La isla: las campanas y el brillo de la pantalla. */}
      <pointLight position={[-0.6, 2.1, -0.4]} intensity={5} distance={7} decay={2} color="#ffcf9e" />
      <pointLight position={[-1.25, 0.95, -0.8]} intensity={0.5} distance={2} decay={2} color="#8fb4ff" />
      {/* El estar: la lámpara de pie, la tele y el rosa del cartel de enfrente. */}
      <pointLight position={[7.5, 1.46, -0.62]} intensity={6} distance={6} decay={2} color="#ffb070" />
      <pointLight position={[5.2, 0.8, -2.45]} intensity={3} distance={4} decay={2} color="#9fc0ff" />
      <pointLight position={[7.8, 2.0, -2.6]} intensity={2} distance={4} decay={2} color="#ff7aa8" />
      {/* La PC gamer: el LED rojo y su pantalla. */}
      <pointLight position={[0, 0.9, 4.45]} intensity={2.5} distance={3} decay={2} color="#ff5038" />
      <pointLight position={[0, 1.2, 4.6]} intensity={0.6} distance={2.5} decay={2} color="#8fb4ff" />
      {/* La cocina: los globos de la isla, y la ciudad por la ventana. */}
      <pointLight position={[-5.45, 1.86, -2.69]} intensity={7} distance={6} decay={2} color="#ffb878" />
      <pointLight position={[-5.7, 2.0, -4.85]} intensity={3} distance={4} decay={2} color="#7fa8ff" />
    </>
  )
}

/**
 * Poco relleno y, en cada puesto, la lámpara que tiene al lado como luz
 * dominante, más el azul de su pantalla. Como en el horneado, la cara la
 * alumbra su lámpara y no el cuarto entero.
 */
function LucesDePuesto() {
  return (
    <>
      <ambientLight intensity={0.1} color="#8fa6c8" />
      <hemisphereLight args={['#2b3a55', '#1a1410', 0.2]} />
      {/* La isla: las dos campanas, y su pantalla. */}
      <pointLight position={[-1.25, 2.05, -0.4]} intensity={6} distance={6} decay={2} color="#ffcf9e" />
      <pointLight position={[0.05, 2.05, -0.4]} intensity={6} distance={6} decay={2} color="#ffcf9e" />
      <pointLight position={[-1.25, 0.95, -0.8]} intensity={1.2} distance={2} decay={2} color="#8fb4ff" />
      {/* El estar: la lámpara de pie, y la tele. */}
      <pointLight position={[7.5, 1.46, -0.62]} intensity={10} distance={6} decay={2} color="#ffb070" />
      <pointLight position={[5.2, 0.8, -2.45]} intensity={2.5} distance={4} decay={2} color="#9fc0ff" />
      {/* La PC gamer: el rebote del LED rojo, que baña el piso bajo la mesa, y su pantalla.
          A 0,9 m y con 3, a 30 cm de las manos, la mano de quien juega parecía encendida;
          va contra la pared y casi en el piso, lejos también de las rodillas. La pantalla,
          en la pantalla: a 4,6 quedaba a 25 cm de la cara y el pelo de Nilo salía como una
          vincha celeste. */}
      <pointLight position={[0, 0.2, 4.8]} intensity={1.2} distance={3} decay={2} color="#ff5038" />
      <pointLight position={[0, 1.15, 4.95]} intensity={2.5} distance={2.5} decay={2} color="#8fb4ff" />
      {/* La cocina: los globos de la isla. */}
      <pointLight position={[-5.45, 1.86, -2.69]} intensity={10} distance={6} decay={2} color="#ffb878" />
    </>
  )
}
