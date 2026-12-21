import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber'
import { AnimationMixer, CanvasTexture, Color, LoopRepeat, Mesh, MeshStandardMaterial, Ray, SRGBColorSpace, Vector3 } from 'three'
import type { AnimationAction, Group, Object3D, Texture } from 'three'
import { clone as clonarConHuesos } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { OptionalGLTFLoader, PersonajeGLTFLoader, TexturaLoader } from '../cargadores'
import { ARCHIVOS_GATO, clavado, GATO } from './archivos'
import { useCompilado } from '../compilar'
import { LUZ_PROPIA_PS1, PS1, texturaPs1 } from '../ps1'
import { revelarMateriales } from '../revelado'
import { topear } from '../vida'
import { NOMBRE_ESPACIO } from '../anclas'
import { llegada } from '../llegada'
import { inspeccionando } from '../inspeccion/estado'
import { ARRASTRE_PX, CON_ACCION, senalarZona } from '../zonas'
import { ponerCursor, tapada } from '../../juegos/tapada'
import { isMuted, prepararRonroneo, ronronear } from '../audio/sfx'
import { paseo } from './caricia'
import { altoDelPiso, ARRANQUE, armarHorario, DURACION } from './recorrido'
import type { Clip } from './recorrido'

/**
 * El gato del estudio: da vueltas por las zonas, se sienta, se lame, duerme
 * en el gamer y se estira. Dónde está y qué hace sale entero de
 * `estadoDelGato(t)`. La caricia pausa ese recorrido. Ver `specs/gato.md`.
 */
const horario = armarHorario()

interface Props { interactivo: boolean }

export function Gato({ interactivo }: Props) {
  const [grupo, setGrupo] = useState<Group | null>(null)
  const compilado = useCompilado(grupo)
  if (!GATO) return null
  return (
    // El nombre lo busca `?medir`, que lo mide aparte de la gente.
    <group ref={setGrupo} name="gato" visible={compilado}>
      <Cuerpo interactivo={interactivo && compilado} />
    </group>
  )
}

function Cuerpo({ interactivo }: Props) {
  const fuente = useLoader(PersonajeGLTFLoader, ARCHIVOS_GATO.cuerpo)
  const { animations } = useLoader(OptionalGLTFLoader, ARCHIVOS_GATO.clips)
  const textura = useLoader(TexturaLoader, ARCHIVOS_GATO.textura)

  // Con su esqueleto: `Object3D.clone` pierde el enlace de los huesos.
  const escena = useMemo(() => clonarConHuesos(fuente.scene) as Object3D, [fuente])
  const lugar = useRef<Group>(null)

  const { mezclador, acciones } = useMemo(() => {
    const mezclador = new AnimationMixer(escena)
    const acciones = new Map<Clip, AnimationAction>()
    for (const clip of animations) {
      if (!(clip.name in DURACION)) continue
      const a = mezclador.clipAction(clip)
      // El tiempo lo pone el horario en cada cuadro: el mezclador no lo avanza.
      a.setLoop(LoopRepeat, Infinity)
      a.setEffectiveWeight(0)
      acciones.set(clip.name as Clip, a)
    }
    return { mezclador, acciones }
  }, [escena, animations])
  useEffect(() => {
    for (const a of acciones.values()) a.play()
    return () => { mezclador.stopAllAction() }
  }, [mezclador, acciones])

  // Como la gente PS1 (`CharacterModel`): la luz del cuarto lo asienta y parte de su color es propio.
  useLayoutEffect(() => {
    const color = prepararColor(textura)
    const material = new MeshStandardMaterial({
      map: color,
      color: new Color(1, 1, 1).multiplyScalar(PS1.activo ? 1 - LUZ_PROPIA_PS1 : 1),
      roughness: 1,
      metalness: 0,
      ...(PS1.activo && { emissiveMap: color, emissive: new Color('#ffffff'), emissiveIntensity: LUZ_PROPIA_PS1 }),
    })
    escena.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.material = material
      // La esfera de un SkinnedMesh es la de la pose de reposo: echado o estirado se sale.
      o.frustumCulled = false
    })
    revelarMateriales(escena, true)
    return () => {
      material.dispose()
      color.dispose()
    }
  }, [escena, textura])

  const vuelta = useMemo(() => paseo(horario, horario.llegadas[ARRANQUE] ?? 0, clavado), [])
  const pantalla = useMemo(() => new Vector3(), [])
  const rayo = useMemo(() => new Ray(), [])
  const tapado = useRef(false)
  const vistaComprobada = useRef<string | null>(null)
  useEffect(prepararRonroneo, [])
  const lienzo = useThree(s => s.gl.domElement)
  const estudio = useThree(s => s.scene)
  const parar = useRef<(() => void) | null>(null)
  const encima = useRef(false)
  const salir = () => {
    if (encima.current) ponerCursor(lienzo, '')
    encima.current = false
  }
  const libre = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
    interactivo && llegada.quieta && !inspeccionando() && !tapada(e, estudio.getObjectByName(NOMBRE_ESPACIO))
  const tocar = (e: ThreeEvent<MouseEvent>) => {
    if (e.button !== 0 || e.delta > ARRASTRE_PX || !libre(e)) return
    e.stopPropagation()
    senalarZona(null)
    vuelta.tocar()
    // El toque ya comprobó la visibilidad sobre el punto exacto de la malla.
    vistaComprobada.current = llegada.lugar
    tapado.current = false
    parar.current?.()
    parar.current = vuelta.activo ? ronronear() : null
  }
  const entrar = (e: ThreeEvent<PointerEvent>) => {
    if (e.pointerType !== 'mouse' || !libre(e)) return
    e.stopPropagation()
    senalarZona(null)
    encima.current = true
    ponerCursor(lienzo, 'pointer')
  }

  useEffect(() => {
    const callar = () => {
      parar.current?.()
      parar.current = null
    }
    const ocultar = () => { if (document.hidden) callar() }
    if (!interactivo) callar()
    document.addEventListener('visibilitychange', ocultar)
    return () => {
      document.removeEventListener('visibilitychange', ocultar)
      if (encima.current) ponerCursor(lienzo, '')
      encima.current = false
      callar()
    }
  }, [interactivo, lienzo])

  useFrame(({ camera }, dt) => {
    const e = vuelta.avanzar(topear(dt))
    if (vuelta.activo) {
      pantalla.set(e.x, altoDelPiso(e) + .17, e.z).project(camera)
      const visible = interactivo && llegada.quieta && !document.hidden && !inspeccionando()
        && Math.max(Math.abs(pantalla.x), Math.abs(pantalla.y), Math.abs(pantalla.z)) <= 1
      // El gato acariciado no se traslada. Sólo hay que lanzar otro
      // rayo al volver o al llegar a otra cámara, una vez por viaje.
      // Con movimiento reducido se llega por corte, sin cuadros en viaje.
      if (!visible) vistaComprobada.current = null
      else if (vistaComprobada.current !== llegada.lugar) {
        vistaComprobada.current = llegada.lugar
        camera.getWorldPosition(rayo.origin)
        rayo.direction.set(e.x, altoDelPiso(e) + .17, e.z).sub(rayo.origin)
        const distance = rayo.direction.length()
        rayo.direction.normalize()
        tapado.current = tapada({ ray: rayo, distance }, estudio.getObjectByName(NOMBRE_ESPACIO))
      }
      if (!visible || tapado.current || isMuted()) {
        parar.current?.()
        parar.current = null
      } else if (!parar.current) parar.current = ronronear()
    }
    const g = lugar.current
    if (g) {
      g.position.set(e.x, altoDelPiso(e), e.z)
      g.rotation.y = e.rumbo
      g.userData.acariciado = vuelta.activo
      g.userData.gesto = e.capas[0].clip
    }
    for (const a of acciones.values()) a.setEffectiveWeight(0)
    for (const capa of e.capas) {
      const a = acciones.get(capa.clip)
      if (!a) continue
      a.time = Math.min(Math.max(capa.tiempo, 0), DURACION[capa.clip] - 1e-4)
      a.setEffectiveWeight(a.getEffectiveWeight() + capa.peso)
    }
    mezclador.update(0)
  })

  return (
    <group ref={lugar} name="recorrido_gato">
      <Sombra />
      {/* El rayo usa la piel animada. La sombra y el aire junto a la cola no reciben toques. */}
      <group userData={{ [CON_ACCION]: true }} onClick={tocar} onPointerOver={entrar} onPointerOut={salir}>
        <primitive object={escena} />
      </group>
    </group>
  )
}

function prepararColor(fuente: Texture) {
  const x = fuente.clone()
  x.colorSpace = SRGBColorSpace
  x.flipY = false
  x.anisotropy = 16
  x.needsUpdate = true
  if (PS1.activo) texturaPs1(x)
  return x
}

let cacheSombra: CanvasTexture | null = null

/** La misma mancha que apoya a la gente (`Integrante`), estirada a lo largo del gato. */
function texturaSombra() {
  if (cacheSombra) return cacheSombra
  const lado = 64
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = lado
  const g = lienzo.getContext('2d')!
  const gradiente = g.createRadialGradient(lado / 2, lado / 2, 0, lado / 2, lado / 2, lado / 2)
  gradiente.addColorStop(0, 'rgba(0, 0, 0, 0.5)')
  gradiente.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)')
  gradiente.addColorStop(1, 'rgba(0, 0, 0, 0)')
  g.fillStyle = gradiente
  g.fillRect(0, 0, lado, lado)
  cacheSombra = new CanvasTexture(lienzo)
  return cacheSombra
}

function Sombra() {
  const textura = useMemo(() => texturaSombra(), [])
  return (
    // Centrada en el cuerpo, que va un poco detrás del origen; un centímetro sobre el piso.
    <mesh position={[0, 0.011, -0.03]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.3, 0.62]} />
      <meshBasicMaterial map={textura} transparent depthWrite={false} />
    </mesh>
  )
}
