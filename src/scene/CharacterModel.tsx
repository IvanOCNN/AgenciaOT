import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useAnimations, useTexture } from '@react-three/drei'
import { revelarMateriales } from './revelado'
import { CLIP_ALIASES, clipNameFromPath } from './clips'
import { clipDePose, clipPropio, sinHuesosDeMas, stripRootMotion } from './clipsDePose'
import { arrancaDe, escucharReinicio, reiniciar, repetirDesdeBucle, volverAlBucle } from './bucleDeClip'
import { PREFIJO_DE_COSA, cosasDeLasPistas } from './cosasDeClip'
import { CosaDeClip } from './DeMano'
import { ModelBoundary } from './ModelBoundary'
import { HUESO_DE_MANO } from './enLaMano'
import type { Mano } from './enLaMano'
import type { AjustesDePose } from './poses'
import ajustesDePose from '../data/ajustes-de-pose.json'
import { esCuerpoPs1, LUZ_PROPIA_PS1, PS1, texturaPs1 } from './ps1'
import { OptionalGLTFLoader, PersonajeGLTFLoader, prepararKTX2, TexturaLoader } from './cargadores'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import {
  Box3,
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { AnimationAction, AnimationClip, Material, Object3D, Texture } from 'three'

export type CharacterAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'celebrate'
  | 'switch'
  // Poses de puesto: cada uno haciendo lo suyo en el estudio.
  | 'trabajar'
  | 'cafe'
  | 'viendo'
  | 'jugando'
  | 'durmiendo'

export interface CharacterModelProps {
  /**
   * Ruta al modelo `.glb`.
   * Vacío dibuja una silueta genérica, para los integrantes cuyo modelo
   * todavía está en producción.
   */
  modelPath: string
  /** Textura de color a aplicar sobre el modelo (los FBX de Mixamo vienen sin ella). */
  texturePath?: string
  /**
   * Mapa de normales en espacio tangente.
   *
   * Es lo que devuelve el relieve que la malla perdió al bajar de un millón
   * de triángulos a cuarenta y cinco mil: los pliegues de la ropa, las
   * costuras del jean, el nacimiento del pelo. Sin esto el personaje es
   * albedo plano y la luz de la cabaña no tiene de qué agarrarse.
   */
  normalPath?: string
  /**
   * Mapa de rugosidad: qué parte de la ropa brilla y cuál no.
   *
   * Cuando está, el `roughness` del material pasa a 1 y lo manda el mapa.
   * three **multiplica** los dos, así que dejar el 0,82 de siempre lo
   * apagaría casi por completo.
   */
  roughnessPath?: string
  /**
   * Animaciones sueltas en archivos aparte, como las exporta Mixamo cuando se
   * baja cada clip "Without Skin". El nombre del clip sale del sufijo del
   * archivo: `ivan-walk.fbx` queda registrado como `walk`.
   */
  clipPaths?: string[]
  /**
   * El clip de esta persona para esta acción (`clips`, en `team.ts`). Con él no
   * se bajan los de `clipPaths`: va solo, sin ajuste, y trae sus cosas
   * (`cosasDeClip.ts`).
   */
  clipPropio?: string
  action?: CharacterAction
  /**
   * Segundos de reposo entre gesto y gesto del idle. Las animaciones de idle
   * de Mixamo son bucles cortos y con un gesto marcado; repetirlas sin pausa
   * cansa a los pocos segundos.
   */
  idleGestureInterval?: number
  /** Silueta oscura para los personajes que todavía no tienen su modelo. */
  silhouette?: boolean
  /** Altura objetivo en unidades de mundo. El modelo se escala para respetarla. */
  targetHeight?: number
  accentColor?: string
  /** Estela: copia translúcida y emisiva que se deja atrás al desplazarse. */
  ghost?: number
  /** true mientras corre, para exagerar la inclinación del dash. */
  sprinting?: boolean
  /**
   * Se llama cuando termina una animación de un solo uso (salto, saludo,
   * despedida). Permite que quien la disparó sepa cuándo volver al reposo en
   * vez de adivinar con un temporizador.
   */
  onActionComplete?: (action: CharacterAction) => void
  /**
   * Qué lleva agarrado, y en qué mano.
   *
   * La pose mueve la mano como si sostuviera algo, pero no trae el objeto. Lo
   * que venga acá se cuelga del hueso de esa mano y la sigue.
   *
   * Los objetos están en `DeMano.tsx` y quién lleva qué se decide por la pose,
   * en `Integrante.tsx`: las poses son compartidas por los cuatro, así que el
   * objeto le corresponde a la pose y no a la persona.
   */
  enLaMano?: { mano: Mano; nodo: ReactNode }
}

/** three les saca los dos puntos a los huesos de Mixamo: `mixamorig:LeftHand` es `mixamorigLeftHand`. */
const PREFIJO_DE_HUESO = 'mixamorig'

/** Para no crear un Vector3 por cuadro dentro de `Sostenido`. */
const escalaHueso = new Vector3()

/**
 * Un objeto agarrado por un hueso, medido en metros.
 *
 * **Existe por la escala.** El hueso vive dentro del FBX, que llega en
 * centímetros y al que la escena le aplica un factor de ~0,0093 para que el
 * personaje mida 1,75 m. Un celular de 7 cm colgado ahí sin más saldría de
 * 0,65 milímetros: invisible, y sin ningún error que lo delate.
 *
 * La escala se **mide sobre el hueso** en vez de deducirse del factor del
 * personaje. Es un cálculo por cuadro para un puñado de objetos, y a cambio
 * funciona igual si algún rig trae escala propia en los huesos —que pasa— o si
 * mañana el personaje se escala en otro lado.
 */
function Sostenido({ hueso, children }: { hueso: Object3D; children: ReactNode }) {
  const grupo = useRef<Group>(null)

  useFrame(() => {
    const g = grupo.current
    if (!g) return
    hueso.getWorldScale(escalaHueso)
    const factor = 1 / (escalaHueso.x || 1)
    if (Math.abs(g.scale.x - factor) > 1e-6) g.scale.setScalar(factor)
  })

  return <group ref={grupo}>{children}</group>
}

/** Animaciones que se reproducen una vez y terminan, en vez de repetirse. */
const ONE_SHOT: CharacterAction[] = ['jump', 'celebrate', 'switch']

/**
 * Personaje del juego.
 *
 * Si el modelo trae clips de animación (por ejemplo riggeado en Mixamo), se
 * reproducen. Si no —que es el caso de los modelos actuales, que son mallas
 * sólidas sin esqueleto— se cae a un desplazamiento estilo juego de pelea:
 * el personaje se despega del piso y se inclina en la dirección de avance en
 * vez de simular una caminata que no puede hacer.
 */
export function CharacterModel(props: CharacterModelProps) {
  // Sólo .glb: los .fbx de Mixamo se convierten antes de publicar, y el
  // cargador de FBX eran kilos de bundle para un formato que ya no viaja.
  if (!props.modelPath) return <PlaceholderCharacter {...props} />
  return <GlbCharacter {...props} />
}

CharacterModel.preload = (modelPath: string) => {
  if (modelPath) useLoader.preload(PersonajeGLTFLoader, modelPath)
}

/**
 * Silueta para los integrantes que todavía no tienen modelo propio.
 * Se arma con primitivas, así el juego no depende de ningún archivo.
 */
function PlaceholderCharacter({
  action = 'idle',
  targetHeight = 1.7,
  accentColor = '#10B981',
  ghost,
}: CharacterModelProps) {
  const group = useRef<Group>(null)
  const s = targetHeight / 1.7
  const opacity = ghost ?? 1

  useFrame((state) => {
    const g = group.current
    if (!g) return
    const t = state.clock.elapsedTime
    if (action === 'walk') {
      g.position.y = 0.13 + Math.sin(t * 9) * 0.035
      g.rotation.x = MathUtils.lerp(g.rotation.x, -0.19, 0.14)
    } else {
      g.position.y = MathUtils.lerp(g.position.y, Math.sin(t * 1.6) * 0.02, 0.12)
      g.rotation.x = MathUtils.lerp(g.rotation.x, 0, 0.1)
    }
  })

  const material = (
    <meshStandardMaterial
      color="#0d1216"
      emissive={accentColor}
      emissiveIntensity={ghost !== undefined ? 1.4 : 0.16}
      transparent={ghost !== undefined}
      opacity={opacity}
      depthWrite={ghost === undefined}
      roughness={0.85}
      metalness={0.1}
    />
  )

  return (
    <group ref={group} scale={s}>
      {/* Cabeza */}
      <mesh position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.16, 20, 16]} />
        {material}
      </mesh>
      {/* Torso */}
      <mesh position={[0, 1.06, 0]}>
        <capsuleGeometry args={[0.19, 0.44, 6, 16]} />
        {material}
      </mesh>
      {/* Brazos */}
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 1.06, 0]} rotation={[0, 0, x < 0 ? 0.12 : -0.12]}>
          <capsuleGeometry args={[0.062, 0.5, 4, 12]} />
          {material}
        </mesh>
      ))}
      {/* Piernas */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.4, 0]}>
          <capsuleGeometry args={[0.075, 0.56, 4, 12]} />
          {material}
        </mesh>
      ))}
      {/* Signo de interrogación flotando sobre la cabeza */}
      <mesh position={[0, 1.92, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.018, 8, 20, Math.PI * 1.3]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.75 * opacity} />
      </mesh>
      <mesh position={[0, 1.74, 0]}>
        <sphereGeometry args={[0.022, 8, 8]} />
        <meshBasicMaterial color={accentColor} transparent opacity={0.75 * opacity} />
      </mesh>
    </group>
  )
}

/* ── Carga ──────────────────────────────────────────────────────────────── */

/**
 * El camino de glTF, que es el que usan los cuatro integrantes.
 *
 * **Antes esto sólo servía para un modelo con sus clips adentro** y no sabía
 * nada de `clipPaths`, así que la gente venía en FBX. Los FBX eran 15,6 MB —ver
 * `scripts/pasar-personajes.py`— y en la web eso se veía: la entrada tardaba
 * dieciséis segundos y las personas aparecían **después** del barrido, porque la
 * espera máxima de nueve segundos se rendía y dejaba entrar el color sin ellas.
 *
 * Convertidos y comprimidos con meshopt los mismos archivos pesan 1,58 MB, y el
 * reparto sigue siendo el mismo: una malla por persona y **cuatro poses
 * compartidas**, que se bajan una vez y sirven para los cuatro.
 */
function GlbCharacter(props: CharacterModelProps) {
  const { clipPropio: propio } = props
  const clipPaths = useMemo(() => (propio ? [propio] : (props.clipPaths ?? [])), [propio, props.clipPaths])

  // El modelo base sí debe fallar fuerte: sin malla no hay personaje, y el
  // ModelBoundary de arriba se encarga de dibujar la silueta.
  const base = useLoader(PersonajeGLTFLoader, props.modelPath)
  // Las animaciones son opcionales: una que falte no justifica perder al
  // personaje, así que van por el loader tolerante.
  const clipSources = useLoader(OptionalGLTFLoader, clipPaths)

  const animations = useMemo(
    () => sinHuesosDeMas(armarClips(base.animations, props.modelPath, clipSources, clipPaths, Boolean(propio)), base.scene),
    [base, clipPaths, clipSources, props.modelPath, propio],
  )

  return <Rig {...props} source={base.scene} animations={animations} />
}

/**
 * Junta los clips del modelo con los de los archivos de pose, ya arreglados.
 *
 * Es el mismo trabajo para FBX y para glTF —nombrar, recortar y congelar el
 * desplazamiento— y estaba escrito una sola vez, adentro del camino de FBX.
 * Pasarlo acá es lo que deja a los dos caminos dando exactamente el mismo
 * resultado, que es lo que hace que la conversión no se note.
 */
function armarClips(
  propias: AnimationClip[],
  modelPath: string,
  fuentes: { animations: AnimationClip[] }[],
  clipPaths: string[],
  propio = false,
): AnimationClip[] {
  const clips: AnimationClip[] = propias.map((clip) => {
    const named = clip.clone()
    named.name = clipNameFromPath(modelPath) ?? 'idle'
    return stripRootMotion(named)
  })

  const ajustes = (ajustesDePose as AjustesDePose)[modelPath]
  fuentes.forEach((fuente, i) => {
    const name = clipNameFromPath(clipPaths[i])
    fuente.animations.forEach((clip) => {
      const named = clip.clone()
      if (name) named.name = name
      // El propio ya es de este cuerpo: ni ajuste ni recorte.
      clips.push(propio ? clipPropio(named) : clipDePose(named, ajustes?.[named.name]))
    })
  })

  return clips
}

/* ── Presentación y animación ───────────────────────────────────────────── */

interface RigProps extends CharacterModelProps {
  source: Object3D
  animations: AnimationClip[]
}


/**
 * Cuánto más lento corren las poses de puesto que como vienen en su archivo.
 *
 * 0,55 es poco menos de la mitad, y se eligió con las de Mixamo: a velocidad de
 * fábrica el que tecleaba parecía escribir contra reloj. Las de
 * `scripts/poses-mpfb.py` son bucles de 5 o 6 s y corren igual, a esta
 * velocidad: unos 10 s por vuelta.
 */
const VELOCIDAD_POSE = 0.55

/** Un clip propio trae sus tiempos puestos, a velocidad real: no se frena. */
const VELOCIDAD_PROPIA = 1

/**
 * Las poses que necesitan otra velocidad que la de todos, y por qué.
 *
 * **Un factor único no sirve porque los clips no duran lo mismo.** Medidos
 * sobre los `.glb` de `public/models/poses/`:
 *
 * ```
 * viendo     6,00 s      tipeando    5,00 s      durmiendo   0,87 s
 * cafe       5,00 s      jugando     5,00 s
 * ```
 *
 * `durmiendo`, la única de Mixamo que queda, es el caso: 0,87 segundos, que a
 * 0,55 se repiten cada **1,6 segundos**. Una persona dormida respira cada
 * cuatro o cinco, así que lo que se veía en el sillón no era alguien durmiendo
 * sino alguien jadeando. A 0,20 el ciclo queda en 4,4 s, que es un sueño
 * tranquilo.
 */
const VELOCIDAD_POR_POSE: Partial<Record<CharacterAction, number>> = {
  durmiendo: 0.2,
}

/**
 * Le pone velocidad y fase a una pose recién elegida.
 *
 * Va en una función suelta y no adentro del efecto porque el compilador de
 * React no deja escribirle propiedades a un valor que viene del render —y
 * `actions` viene de `useAnimations`—. Acá adentro la acción es un parámetro
 * cualquiera y la regla no aplica.
 */
/** `?clip=12.6` clava los clips propios en ese segundo: una captura se compara con el render de Blender. */
const CLIP_FIJO = (() => {
  const s = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('clip')
  return s !== null && s !== '' && Number.isFinite(Number(s)) ? Number(s) : null
})()

function acomodarPose(accion: AnimationAction, pose: CharacterAction, propio: boolean) {
  const velocidad = propio ? VELOCIDAD_PROPIA : (VELOCIDAD_POR_POSE[pose] ?? VELOCIDAD_POSE)
  // Un clip propio va a su velocidad: el agua y el mate están medidos a ese ritmo.
  accion.setEffectiveTimeScale(propio ? velocidad : velocidad * (0.9 + Math.random() * 0.2))
}

/**
 * Después del `reset()`, que vuelve el tiempo a cero: antes iba antes, y el
 * punto al azar se perdía siempre. Una pose compartida arranca en cualquier
 * punto; un clip propio, en su principio (o en su `arranca`): cuenta algo.
 */
function ponerArranque(accion: AnimationAction, propio: boolean) {
  accion.time = propio ? arrancaDe(accion) : Math.random() * accion.getClip().duration
}

/** Va después del `reset()`, que vuelve el tiempo a cero. En una función suelta por lo mismo que `acomodarPose`. */
function clavarClip(accion: AnimationAction) {
  if (CLIP_FIJO === null) return
  accion.setEffectiveTimeScale(0)
  accion.time = Math.min(CLIP_FIJO, accion.getClip().duration)
}

/** Las que la gente del estudio tiene en bucle, y las únicas que se frenan. */
const POSES_DE_PUESTO: CharacterAction[] = [
  'trabajar',
  'cafe',
  'viendo',
  'jugando',
  'durmiendo',
]

/**
 * Prepara un mapa que lleva **datos y no color**: normales y rugosidad.
 *
 * La diferencia con el albedo es el espacio de color. Un normal map guarda
 * una dirección en sus tres canales, no un color que alguien vaya a mirar:
 * si se lo marca como sRGB, three le aplica la curva de gamma al leerlo y
 * las normales salen torcidas — el relieve queda plano o dado vuelta, sin un
 * solo error en consola.
 */
function mapaDeDatos(fuente: Texture, modelPath: string, anisotropia: number) {
  const copia = fuente.clone()
  copia.colorSpace = NoColorSpace
  // El mismo criterio que el color: FBX y glTF guardan la V al revés.
  copia.flipY = !modelPath.toLowerCase().endsWith('.glb')
  copia.anisotropy = anisotropia
  copia.needsUpdate = true
  if (PS1.activo) texturaPs1(copia)
  return copia
}

/**
 * La textura de color, lista **antes** de subirse: configurarla después la
 * hacía viajar dos veces a la placa. La V va sin dar vuelta porque la malla es
 * glTF; el `.ktx2` ya se codifica así, que una comprimida no admite `flipY`.
 */
function prepararColor(x: Texture) {
  // Filtrada aun en un PS1: el téxel entero, sólo con `?ps1`.
  x.colorSpace = SRGBColorSpace
  x.flipY = false
  // three la recorta al máximo que dé la placa.
  x.anisotropy = 16
  if (PS1.activo) texturaPs1(x)
}

/** PNG transparente de 1×1: useTexture no puede llamarse condicionalmente. */
const NO_TEXTURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

/**
 * La textura de color de un cuerpo. Va en KTX2, que llega comprimida a la
 * placa: 0,35 MB contra los 1,4 de un WebP de 512, que sube descomprimido.
 * Hace lo que `useTexture`: la configura y la sube apenas carga.
 */
function useColor(ruta: string | undefined) {
  const gl = useThree((s) => s.gl)
  // Idempotente: sin esto un `.ktx2` no se puede transcodificar, y el
  // `<Canvas>` que monte a alguien puede no haberlo llamado.
  prepararKTX2(gl)
  const textura = useLoader(TexturaLoader, ruta || NO_TEXTURE)
  useLayoutEffect(() => prepararColor(textura), [textura])
  useEffect(() => gl.initTexture(textura), [gl, textura])
  return textura
}

function Rig({
  source,
  animations,
  modelPath,
  texturePath,
  normalPath,
  roughnessPath,
  action = 'idle',
  idleGestureInterval = 10,
  silhouette = false,
  targetHeight = 1.7,
  accentColor = '#10B981',
  ghost,
  sprinting = false,
  onActionComplete,
  enLaMano,
  clipPropio: propio,
}: RigProps) {
  const groupRef = useRef<Group>(null)
  const innerRef = useRef<Group>(null)
  const activeAction = useRef<AnimationAction | null>(null)
  const restTimer = useRef(0)
  /** Si ya entró alguna vez: la primera pose va sin fundido. */
  const yaEntro = useRef(false)

  // Las cosas del clip: una por cada `prop_*` de sus pistas.
  const cosas = useMemo(() => cosasDeLasPistas(animations.flatMap((c) => c.tracks.map((t) => t.name))), [animations])

  // SkeletonUtils.clone preserva el binding de huesos; Object3D.clone no.
  // Cada cosa, con su nodo ya puesto: el mixer lo busca por nombre al enlazar, y
  // si no está la pista queda muerta sin un error. Va al lado del esqueleto, en
  // los ejes del modelo.
  const { scene, nodos, delCuerpo } = useMemo(() => {
    const scene = cloneSkinned(source) as Object3D
    // Las mallas del cuerpo, antes de colgarle nada: sólo a ellas se les cambia el material.
    const delCuerpo = new Set<Object3D>()
    scene.traverse((o) => void delCuerpo.add(o))
    const nodos = cosas.map((nombre) => {
      const nodo = new Group()
      nodo.name = PREFIJO_DE_COSA + nombre
      scene.add(nodo)
      return { nombre, nodo }
    })
    return { scene, nodos, delCuerpo }
  }, [source, cosas])

  // Rodin mete los cinco LOD en el mismo archivo y nada elige uno: se dibujan
  // superpuestos, y en las manos eso se lee como dedos de más. Queda LOD0.
  //
  // **De layout y no común:** un `useEffect` corre después de que el navegador
  // pintó, así que había un cuadro con los cinco LOD encimados a la vista.
  useLayoutEffect(() => {
    const grupos = new Map<string, Object3D[]>()
    scene.traverse((child) => {
      const m = /^(.*)_LOD(\d+)$/i.exec(child.name)
      if (!m) return
      const grupo = grupos.get(m[1]) ?? []
      grupo.push(child)
      grupos.set(m[1], grupo)
    })
    for (const grupo of grupos.values()) {
      if (grupo.length < 2) continue
      grupo.sort((a, b) => {
        const na = Number(/_LOD(\d+)$/i.exec(a.name)![1])
        const nb = Number(/_LOD(\d+)$/i.exec(b.name)![1])
        return na - nb
      })
      grupo.forEach((o, i) => {
        o.visible = i === 0
      })
    }

    // Acá **no** se revela: los efectos de más abajo todavía no reemplazaron
    // los materiales del FBX por los definitivos, y revelar ahora inyectaría el
    // barrido en materiales que están por tirarse. Es lo que dejaba a la gente
    // fuera del efecto: aparecían de golpe en vez de materializarse con el
    // resto. Cada efecto que asigna materiales llama a `revelarMateriales`
    // cuando termina, que es cuando existe el material que hay que tocar.
  }, [scene])

  /**
   * El hueso del que cuelga lo que tenga en la mano.
   *
   * Depende de `enLaMano?.mano` y no de `enLaMano`: el objeto se escribe
   * inline en `Integrante`, así que su identidad cambia en cada render y el
   * memo no serviría de nada.
   */
  const huesoMano = useMemo(() => {
    if (!enLaMano) return null
    return scene.getObjectByName(PREFIJO_DE_HUESO + HUESO_DE_MANO[enLaMano.mano]) ?? null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, enLaMano?.mano])

  const { actions, names, mixer } = useAnimations(animations, groupRef)
  const hasClips = names.length > 0

  // Escala y apoyo en el piso, calculados sobre la caja real del modelo
  const { scale, yOffset } = useMemo(() => {
    const box = new Box3().setFromObject(source)
    const size = box.getSize(new Vector3())
    const s = size.y > 0 ? targetHeight / size.y : 1
    return { scale: s, yOffset: -box.min.y * s }
  }, [source, targetHeight])

  // Lo pregunta la placa, no lo suponemos: en una integrada vieja puede ser 2.
  const maxAnisotropia = useThree((s) => s.gl.capabilities.getMaxAnisotropy())

  // Color: los .glb de la gente viajan sin textura; va aparte, en KTX2.
  const colorMap = useColor(texturePath)

  // Los dos mapas que le dan relieve y brillo. Van por el mismo camino que el
  // color —hook incondicional con el PNG de 1×1 como relleno— porque
  // `useTexture` tampoco se puede llamar según haya ruta o no.
  const loadedNormal = useTexture(normalPath || NO_TEXTURE)
  const loadedRoughness = useTexture(roughnessPath || NO_TEXTURE)
  const normalMap = useMemo(
    () => mapaDeDatos(loadedNormal, modelPath, maxAnisotropia),
    [loadedNormal, modelPath, maxAnisotropia],
  )
  const roughnessMap = useMemo(
    () => mapaDeDatos(loadedRoughness, modelPath, maxAnisotropia),
    [loadedRoughness, modelPath, maxAnisotropia],
  )
  useEffect(() => () => normalMap.dispose(), [normalMap])
  useEffect(() => () => roughnessMap.dispose(), [roughnessMap])

  // Al desmontar se suelta de la placa: una textura colgada por cada cambio de
  // personaje termina en `Context Lost`, con la escena entera en negro.
  useEffect(() => () => colorMap.dispose(), [colorMap])

  /**
   * **De layout, y esto se ve.**
   *
   * Los FBX de Rodin llegan con su material propio, que es blanco. Con un
   * `useEffect` común, React deja pintar el cuadro **antes** de correrlo: el
   * personaje entraba un cuadro entero de blanco liso y recién después se le
   * ponía la textura. Es el "sale blanco y después aparece" de la entrada, y no
   * se arreglaba precargando, porque el archivo ya estaba: lo que faltaba era
   * que el material estuviera puesto antes de dibujar.
   *
   * `useLayoutEffect` corre en el mismo cuadro, antes de pintar. El personaje
   * no existe en pantalla hasta que ya está hecho.
   */
  useLayoutEffect(() => {
    if (!texturePath || silhouette || ghost !== undefined) return

    const applied: Array<{ mesh: Mesh; original: Material | Material[] }> = []
    const ps1 = esCuerpoPs1(texturePath)
    scene.traverse((child) => {
      // Lo que cuelga del cuerpo —la taza, las cosas del clip— trae su material.
      if (child instanceof Mesh && delCuerpo.has(child)) {
        applied.push({ mesh: child, original: child.material })

        // Recibe la luz de la cabaña. Antes era `MeshBasicMaterial` —unlit— y
        // tenía sentido cuando el personaje se veía sobre un fondo plano: así
        // salía limpio, sin degradés ni brillos.
        //
        // Adentro de un cuarto iluminado se da vuelta el argumento. Un
        // personaje que no reacciona a la luz no comparte el espacio con lo
        // que lo rodea: la madera se tiñe de naranja con la estufa y él no, y
        // el ojo lo lee como una calcomanía pegada encima de la escena.
        //
        // `roughness` alto y `metalness` cero porque la textura de Rodin ya
        // trae el sombreado pintado; lo único que agregamos es que la luz del
        // ambiente lo alcance.
        child.material = new MeshStandardMaterial({
          map: colorMap,
          normalMap: normalPath ? normalMap : null,
          roughnessMap: roughnessPath ? roughnessMap : null,
          // Un PS1 se lee por lo pintado: parte de su color no depende de la luz.
          color: new Color(1, 1, 1).multiplyScalar(ps1 ? 1 - LUZ_PROPIA_PS1 : 1),
          // Con mapa de rugosidad, este número es un multiplicador: va en 1
          // para que mande el mapa. Sin mapa sigue siendo el 0,82 de antes,
          // alto porque la textura de Rodin ya trae el sombreado pintado.
          roughness: roughnessPath || ps1 ? 1 : 0.82,
          metalness: 0,
          ...(ps1 && { emissiveMap: colorMap, emissive: new Color('#ffffff'), emissiveIntensity: LUZ_PROPIA_PS1 }),
        })

        // El bounding sphere de un SkinnedMesh se calcula sobre la pose de
        // bind, no sobre la pose animada. Sentado ocupa otro volumen, y con la
        // cámara cerca three lo descarta por fuera del frustum y el personaje
        // desaparece de golpe. Son cinco mallas: no vale la pena el recorte.
        child.frustumCulled = false
      }
    })

    // Recién ahora, con el material definitivo puesto. Si la entrada todavía
    // corre, el personaje se materializa con el barrido como todo lo demás; si
    // ya pasó, esto no hace nada y entra derecho.
    revelarMateriales(scene, true)

    return () => {
      for (const { mesh, original } of applied) {
        const current = mesh.material
        mesh.material = original
        if (Array.isArray(current)) current.forEach((m) => m.dispose())
        else current.dispose()
      }
    }
  }, [
    scene,
    delCuerpo,
    colorMap,
    normalMap,
    roughnessMap,
    texturePath,
    normalPath,
    roughnessPath,
    silhouette,
    ghost,
  ])

  // Materiales especiales: silueta (personaje sin modelo propio) y estela.
  // De layout por lo mismo que el de arriba: si no, se ve un cuadro del
  // material crudo del FBX antes de que entre el de la silueta.
  useLayoutEffect(() => {
    if (!silhouette && ghost === undefined) return

    const applied: Array<{ mesh: Mesh; original: Material | Material[] }> = []
    scene.traverse((child) => {
      if (child instanceof Mesh && delCuerpo.has(child)) {
        applied.push({ mesh: child, original: child.material })
        child.material =
          ghost !== undefined
            ? new MeshStandardMaterial({
                color: new Color('#04120c'),
                emissive: new Color(accentColor),
                emissiveIntensity: 1.6,
                transparent: true,
                opacity: ghost,
                depthWrite: false,
                roughness: 1,
                metalness: 0,
              })
            : new MeshStandardMaterial({
                color: new Color('#0d1216'),
                emissive: new Color(accentColor),
                emissiveIntensity: 0.05,
                roughness: 0.9,
                metalness: 0,
              })
      }
    })

    // Con el material ya puesto, como en el efecto de la textura.
    revelarMateriales(scene, true)

    return () => {
      for (const { mesh, original } of applied) {
        const current = mesh.material
        mesh.material = original
        if (Array.isArray(current)) current.forEach((m) => m.dispose())
        else current.dispose()
      }
    }
  }, [scene, delCuerpo, silhouette, ghost, accentColor])

  /**
   * El caso que no toca ninguno de los dos efectos de arriba: sin textura, sin
   * silueta y sin estela. Se queda con el material del FBX, y aun así tiene que
   * entrar con el barrido como todo lo demás.
   */
  useLayoutEffect(() => {
    if (texturePath || silhouette || ghost !== undefined) return
    revelarMateriales(scene, true)
  }, [scene, texturePath, silhouette, ghost])

  /**
   * Reproducir el clip que corresponda cuando el modelo sí tiene animaciones.
   *
   * **De layout, y sin fundido la primera vez.** Con un `useEffect` común, el
   * primer cuadro se pintaba con el esqueleto en su pose de reposo —de pie, con
   * los brazos abiertos— porque la animación todavía no se había aplicado. Y
   * encima el `fadeIn(0.25)` interpolaba *desde* esa pose, así que no era un
   * cuadro suelto: se veía a la persona llegar parada y sentarse a la vista.
   *
   * Ahora la primera pose entra ya puesta —`mixer.update(0)` deja el esqueleto
   * en el cuadro cero antes de que se dibuje nada— y el fundido queda para los
   * cambios de pose posteriores, que es donde sí se quiere.
   */
  useLayoutEffect(() => {
    if (!hasClips) return

    // Mixamo exporta habitualmente un único clip llamado "mixamo.com".
    // Con un solo clip lo usamos siempre; con varios, buscamos por nombre.
    const pick = () => {
      if (names.length === 1) return names[0]
      const wanted = CLIP_ALIASES[action]
      // Si el clip pedido no existe, se cae al idle antes que a cualquier otro
      const found = names.find((n) => wanted.some((w) => n.toLowerCase().includes(w)))
      if (found) return found
      return names.find((n) => n.toLowerCase().includes('idle')) ?? names[0]
    }

    const current = actions[pick()] ?? null
    activeAction.current = current
    restTimer.current = 0

    /*
      **Las poses de puesto corren más lento que como vienen, y desfasadas.**

      Mixamo exporta pensando en un personaje jugable: el tecleo es nervioso y
      el que duerme respira rápido. En una cabaña de noche, vista de lejos y en
      bucle, eso se lee como gente acelerada. Fabricio lo pidió directo: "dale
      menos rapidez a la velocidad de los gestos".

      El desfase resuelve otra cosa que se veía y nadie había nombrado: **dos
      personas con la misma pose arrancaban en el mismo instante** —el reparto
      es al azar y hay dos que tipean— así que tecleaban sincronizadas, como un
      espejo. Cada una arranca ahora en un punto distinto del clip y a una
      velocidad apenas distinta, y con eso dejan de parecer la misma persona
      repetida.

      Va sólo sobre las poses de puesto. El idle, la caminata y el salto son
      del selector de personaje, donde responde a una tecla y tiene que ir a
      tiempo.
    */
    const dePuesto = POSES_DE_PUESTO.includes(action)
    if (current && dePuesto) acomodarPose(current, action, Boolean(propio))

    if (current && propio) repetirDesdeBucle(current)

    if (yaEntro.current) {
      current?.reset().fadeIn(0.25).play()
      if (current && dePuesto) ponerArranque(current, Boolean(propio))
      if (current && propio) clavarClip(current)
    } else {
      // La primera: sin fundido y aplicada ya, para que no exista el cuadro en
      // pose de reposo. `update(0)` corre el mixer sin avanzar el tiempo, que
      // es lo que escribe la pose sobre los huesos.
      yaEntro.current = true
      current?.reset().play()
      if (current && dePuesto) ponerArranque(current, Boolean(propio))
      if (current && propio) clavarClip(current)
      mixer.update(0)
    }

    return () => {
      current?.fadeOut(0.25)
      if (activeAction.current === current) activeAction.current = null
    }
  }, [actions, names, hasClips, action, mixer, propio])

  // Avisa cuando termina una animación de un solo uso, para que quien la
  // disparó no tenga que adivinar cuánto dura.
  const completed = useRef(false)
  useFrame(() => {
    const current = activeAction.current
    if (!current || !ONE_SHOT.includes(action) || completed.current) return
    const duration = current.getClip().duration
    if (duration > 0 && current.time >= duration - 0.05) {
      completed.current = true
      onActionComplete?.(action)
    }
  })

  useEffect(() => {
    completed.current = false
  }, [action])

  useFrame(() => {
    if (activeAction.current && propio) volverAlBucle(activeAction.current)
  })

  // Al entrar la gente a la vista, y al elegir el lugar donde está, su clip vuelve a empezar.
  useEffect(
    () =>
      escucharReinicio((cual) => {
        const current = activeAction.current
        if (!current || !propio || CLIP_FIJO !== null || (cual !== 'todos' && cual !== action)) return
        reiniciar(current)
        mixer.update(0)
      }),
    [action, propio, mixer],
  )

  // Ciclo del idle: hace el gesto una vez, se congela en el primer fotograma
  // —que es la pose de pie natural— y espera antes de repetirlo.
  useFrame((_, delta) => {
    const current = activeAction.current
    if (!current || action !== 'idle' || idleGestureInterval <= 0) return

    if (current.paused) {
      restTimer.current += delta
      if (restTimer.current >= idleGestureInterval) {
        restTimer.current = 0
        current.time = 0
        current.paused = false
      }
      return
    }

    const duration = current.getClip().duration
    if (duration > 0 && current.time >= duration - 0.03) {
      current.time = 0
      current.paused = true
    }
  })

  // Animación procedural — sólo cuando el modelo no trae clips propios
  const walkPhase = useRef(0)
  useFrame((state, delta) => {
    const inner = innerRef.current
    if (!inner) return

    const t = state.clock.elapsedTime

    // Con clips propios, lo único procedural que queda es la respiración
    // mientras el idle está en pausa, para que no parezca una estatua.
    if (hasClips) {
      const resting = action === 'idle' && activeAction.current?.paused === true
      if (resting) {
        inner.position.y = Math.sin(t * 1.5) * 0.012
        inner.rotation.z = Math.sin(t * 0.7) * 0.006
      } else {
        inner.position.y = MathUtils.lerp(inner.position.y, 0, 0.1)
        inner.rotation.z = MathUtils.lerp(inner.rotation.z, 0, 0.1)
      }
      return
    }

    if (action === 'walk') {
      // Desplazamiento estilo juego de pelea: el personaje se despega del
      // piso, se inclina en la dirección de avance y oscila apenas. Sin
      // esqueleto no hay pasos que animar, así que en vez de simular una
      // caminata a medias se asume el dash como lenguaje visual.
      walkPhase.current += delta * (sprinting ? 13 : 9)
      const lift = sprinting ? 0.2 : 0.13
      const tilt = sprinting ? -0.3 : -0.19

      inner.position.y = lift + Math.sin(walkPhase.current) * 0.035
      inner.rotation.x = MathUtils.lerp(inner.rotation.x, tilt, 0.14)
      inner.rotation.z = Math.sin(walkPhase.current * 0.5) * (sprinting ? 0.1 : 0.06)
      inner.scale.y = 1 + Math.sin(walkPhase.current) * 0.018
    } else if (action === 'celebrate') {
      inner.position.y = Math.abs(Math.sin(t * 7)) * 0.18
      inner.rotation.z = Math.sin(t * 7) * 0.09
      inner.rotation.x = MathUtils.lerp(inner.rotation.x, 0, 0.1)
      inner.scale.y = 1
    } else {
      // Respiración en reposo. La inclinación vuelve de a poco para que el
      // frenado después de un dash no sea un corte seco.
      walkPhase.current = 0
      inner.position.y = MathUtils.lerp(inner.position.y, Math.sin(t * 1.6) * 0.022, 0.12)
      inner.rotation.x = MathUtils.lerp(inner.rotation.x, 0, 0.1)
      inner.rotation.z = Math.sin(t * 0.8) * 0.012
      inner.scale.y = MathUtils.lerp(inner.scale.y, 1, 0.12)
    }
  })

  return (
    <group ref={groupRef}>
      <group ref={innerRef}>
        <primitive object={scene} scale={scale} position={[0, yOffset, 0]} />
        {/*
          Va por portal y no como hijo del <primitive>: el destino no es este
          nodo del árbol de React sino un hueso que vive adentro del esqueleto
          clonado, varios niveles más abajo. Es la forma que tiene r3f de meter
          algo dentro de un Object3D que no creó él.
        */}
        {huesoMano && enLaMano
          ? createPortal(<Sostenido hueso={huesoMano}>{enLaMano.nodo}</Sostenido>, huesoMano)
          : null}
        {/* Las cosas del clip, cada una en su nodo. Si su `.glb` falla, la persona sigue. */}
        {nodos.map(({ nombre, nodo }) => (
          <Fragment key={nombre}>
            {createPortal(
              <ModelBoundary label={nombre} fallback={null}>
                <CosaDeClip nombre={nombre} ps1={esCuerpoPs1(texturePath)} />
              </ModelBoundary>,
              nodo,
            )}
          </Fragment>
        ))}
      </group>
    </group>
  )
}
