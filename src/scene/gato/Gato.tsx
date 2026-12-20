import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { AnimationMixer, CanvasTexture, Color, LoopRepeat, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { AnimationAction, Group, Object3D, Texture } from 'three'
import { clone as clonarConHuesos } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { OptionalGLTFLoader, PersonajeGLTFLoader, TexturaLoader } from '../cargadores'
import { ARCHIVOS_GATO, clavado, GATO } from './archivos'
import { useCompilado } from '../compilar'
import { LUZ_PROPIA_PS1, PS1, texturaPs1 } from '../ps1'
import { revelarMateriales } from '../revelado'
import { relojTopado } from '../vida'
import { altoDelPiso, ARRANQUE, armarHorario, DURACION, estadoDelGato } from './recorrido'
import type { Clip } from './recorrido'

/**
 * El gato del estudio: da vueltas por las zonas, se sienta, se lame, duerme
 * en el gamer y se estira. Dónde está y qué hace sale entero de
 * `estadoDelGato(t)`; acá sólo se lo pone en la escena. Ver `specs/gato.md`.
 */
const horario = armarHorario()

export function Gato() {
  const [grupo, setGrupo] = useState<Group | null>(null)
  const compilado = useCompilado(grupo)
  if (!GATO) return null
  return (
    // El nombre lo busca `?medir`, que lo mide aparte de la gente.
    <group ref={setGrupo} name="gato" visible={compilado}>
      <Cuerpo />
    </group>
  )
}

function Cuerpo() {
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
      a.play()
      acciones.set(clip.name as Clip, a)
    }
    return { mezclador, acciones }
  }, [escena, animations])
  useEffect(() => () => {
    mezclador.stopAllAction()
    mezclador.uncacheRoot(escena)
  }, [mezclador, escena])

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

  // Arranca en cualquier parte de su vuelta: cada visita lo encuentra en otra cosa.
  const reloj = useMemo(() => relojTopado(), [])
  // Cada visita arranca en la parada de Inicio, que es la vista con que abre el sitio.
  const desde = horario.llegadas[ARRANQUE] ?? 0

  useFrame(({ clock }) => {
    reloj.llegar(clock.elapsedTime)
    const t = clavado ?? desde + reloj.t
    const e = estadoDelGato(horario, t)
    const g = lugar.current
    if (g) {
      g.position.set(e.x, altoDelPiso(e), e.z)
      g.rotation.y = e.rumbo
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
    <group ref={lugar}>
      <Sombra />
      <primitive object={escena} />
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
