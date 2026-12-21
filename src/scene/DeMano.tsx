/**
 * Lo que la gente tiene agarrado: la taza del café, el mate del sillón y el
 * mouse de la PC gamer.
 *
 * **Van colgados del hueso de la mano, no apoyados en un mueble**: se mueven
 * con la persona. El mecanismo está en `CharacterModel`, en la prop `enLaMano`.
 *
 * Los `.glb` los deja `scripts/poses-mpfb.py` junto con la pose, en los ejes
 * del hueso y con el origen en su centro: alcanza con ponerlos en `centro`.
 * Rutas y medidas, en `enLaMano.ts`.
 */
import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import { Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import type { Group, Material } from 'three'
import { aplicarStickersTermo } from './stickersTermo'
import { OptionalGLTFLoader } from './cargadores'
import { modeloDeCosa, usarCosas } from './cosasDeClip'
import { MATE, RATON, TAZA } from './enLaMano'
import { materialSuelto } from './luzPorZonas'
import { LUZ_PROPIA_PS1 } from './ps1'
import { useRevelar } from './revelado'

interface Props {
  /** Si quien lo lleva es un cuerpo PS1: el objeto se ilumina como él. */
  ps1: boolean
}

/**
 * El material de un objeto con el trato de quien lo lleva. En un PS1 parte del
 * color no depende de la luz, como en su cuerpo (`CharacterModel`); si no, el
 * del `.glb`. Siempre una copia: el barrido de la entrada escribe sobre él.
 *
 * Lo que es del cuarto (`suelto`, como el mouse) trae la luz del cuarto en
 * los vértices y se dibuja como lo suelto del cuarto, lo lleve quien lo lleve.
 */
function comoQuienLoLleva(m: MeshStandardMaterial, ps1: boolean): Material {
  if (m.name === 'suelto') return materialSuelto()
  if (!ps1) return m.clone()
  return new MeshStandardMaterial({
    name: m.name,
    color: m.color.clone().multiplyScalar(1 - LUZ_PROPIA_PS1),
    // La textura, si trae, en las dos mitades: la que alumbra y la propia.
    map: m.map,
    emissive: m.color,
    emissiveMap: m.map,
    emissiveIntensity: LUZ_PROPIA_PS1,
    roughness: 1,
    metalness: 0,
    side: m.side,
  })
}

/**
 * El `.glb` de un objeto, listo para colgar. Con el cargador tolerante: si el
 * archivo falla la persona se queda con la mano vacía, no desaparece. Es la
 * clase con que lo baja `precarga.ts`: con otra, la precarga se tira.
 */
function useModelo(ruta: string, ps1: boolean) {
  const { scene } = useLoader(OptionalGLTFLoader, ruta)
  const { modelo, materiales } = useMemo(() => {
    // Una copia: la escena del caché es una sola, y la geometría se comparte.
    const modelo = scene.clone(true)
    const materiales: Material[] = []
    const termo = ruta === modeloDeCosa('termo')
    modelo.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const nuevo = termo ? materialSuelto() : comoQuienLoLleva(o.material as MeshStandardMaterial, ps1)
      o.material = nuevo
      materiales.push(nuevo)
    })
    if (termo) aplicarStickersTermo(modelo)
    return { modelo, materiales }
  }, [scene, ps1, ruta])
  useEffect(() => () => materiales.forEach((m) => {
    if (m instanceof MeshBasicMaterial && m.map?.name === 'impresion-termo') m.map.dispose()
    m.dispose()
  }), [materiales])
  return modelo
}

/** La taza, en la mano que espera bajo el pico de la espresso. */
export function Taza({ ps1 }: Props) {
  // Con el barrido, como quien la lleva: si no, se enciende a color en el aire.
  const grupo = useRevelar<Group>(true)
  const modelo = useModelo(TAZA.modelo, ps1)
  return (
    <group ref={grupo} position={TAZA.centro}>
      <primitive object={modelo} />
    </group>
  )
}

/** El mouse, bajo la mano derecha de quien juega: va con ella sobre el pad. */
export function Raton({ ps1 }: Props) {
  const grupo = useRevelar<Group>(true)
  const modelo = useModelo(RATON.modelo, ps1)
  return (
    <group ref={grupo} position={RATON.centro} quaternion={RATON.giro}>
      <primitive object={modelo} />
    </group>
  )
}

/**
 * Una cosa de un clip propio (`cosasDeClip.ts`): va tal cual, sin lugar ni
 * giro, en el nodo `prop_<nombre>` que mueve el clip. `CharacterModel` la monta.
 */
export function CosaDeClip({ nombre, ps1 }: Props & { nombre: string }) {
  const grupo = useRevelar<Group>(true)
  const modelo = useModelo(modeloDeCosa(nombre), ps1)
  // Lo del cuarto que reemplaza se esconde recién con ésta montada (`Cuarto.tsx`):
  // si su .glb falla, el termo del cuarto sigue a la vista y no queda ninguno.
  useEffect(() => modelo.children.length ? usarCosas([nombre]) : undefined, [modelo, nombre])
  return (
    <group ref={grupo}>
      <primitive object={modelo} />
    </group>
  )
}

/** El mate, en la mano de quien mira la tele. */
export function Mate({ ps1 }: Props) {
  const grupo = useRevelar<Group>(true)
  const modelo = useModelo(MATE.modelo, ps1)
  return (
    <group ref={grupo} position={MATE.centro}>
      <primitive object={modelo} />
    </group>
  )
}
