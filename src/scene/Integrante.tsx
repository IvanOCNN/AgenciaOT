import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { CanvasTexture } from 'three'
import type { Group } from 'three'
import { useCompilado } from './compilar'
import { CharacterModel } from './CharacterModel'
import type { CharacterAction } from './CharacterModel'
import { ModelBoundary } from './ModelBoundary'
import { useAncla, useGiroDe } from './useAncla'
import { Taza, Telefono } from './DeMano'
import { TABLETA } from './enLaMano'
import type { Mano } from './enLaMano'
import type { Puesto } from './puestos'
import type { TeamMember } from '../data/team'

/**
 * Qué lleva en la mano cada pose.
 *
 * **Va por pose y no por puesto ni por persona**, y eso no es un detalle de
 * implementación: las cuatro poses son archivos compartidos por los cuatro
 * integrantes —mismo esqueleto de 65 huesos—, así que el objeto le corresponde
 * a la animación. Quien haga `telefono` lleva teléfono, sea quien sea y esté
 * donde esté.
 *
 * La mano de cada uno sale de medir la pose con `scripts/medir-pose.mjs`:
 *
 * - `telefono` levanta las dos manos a la altura del pecho (izquierda en
 *   y 1,082, derecha en 1,093) y la izquierda es la que sostiene.
 * - `cafe` es ahora `Sitting Drinking` y toma **con la derecha**: en el último
 *   segundo del clip recortado esa mano sube a y 0,934 mientras la izquierda se
 *   queda en 0,521. Con la pose anterior —parada— era al revés, y por eso la
 *   taza estaba del otro lado.
 *
 * `trabajar` no lleva nada: las dos manos están sobre el teclado, y el mouse
 * está apoyado en la mesa porque la mano derecha va y viene (ver `Detalles`).
 */
const EN_LA_MANO: Partial<
  Record<CharacterAction, { mano: Mano; nodo: ReactNode }>
> = {
  [TABLETA.pose]: { mano: TABLETA.mano, nodo: <Telefono /> },
  cafe: { mano: 'derecha', nodo: <Taza /> },
}

/**
 * Uno del equipo, parado donde manda su mueble y haciendo lo suyo.
 *
 * No se dibuja hasta saber dónde va: mientras el ancla no resuelve, no hay
 * nada. Es preferible que aparezca tarde a que aparezca flotando en el jardín,
 * que es lo que pasaba cuando las posiciones eran números escritos a mano.
 */
/**
 * La mancha de sombra que apoya a la gente en el piso.
 *
 * **Sin esto los cuatro flotan.** La escena no tiene ni una sombra: el
 * estudio trae la luz horneada y el `<Canvas>` no lleva `shadows`. Es una
 * decisión medida y no un olvido —las sombras dinámicas duplicaban el
 * trabajo de geometría por cuadro— pero el costo de no tener ninguna es que
 * las personas parecen calcadas encima del piso en vez de paradas sobre él.
 *
 * Esta es la salida barata y vieja: un degradado radial oscuro pegado al suelo,
 * **un cuadrilátero por persona**, cuatro en toda la escena. No sigue la forma
 * del cuerpo ni se mueve con la luz, y a cambio no cuesta un segundo pase de
 * render. A la distancia a la que se ve la gente, la diferencia entre esto y
 * una sombra de verdad es mucho menor que la diferencia entre esto y nada.
 *
 * El degradado se dibuja, no se descarga: son 64 × 64 píxeles de un círculo
 * borroso, y un archivo para eso sería una petición de red de más.
 */
let cacheSombra: CanvasTexture | null = null

function texturaSombra(): CanvasTexture {
  if (cacheSombra) return cacheSombra

  const lado = 64
  const lienzo = document.createElement('canvas')
  lienzo.width = lado
  lienzo.height = lado
  const g = lienzo.getContext('2d')!

  const gradiente = g.createRadialGradient(lado / 2, lado / 2, 0, lado / 2, lado / 2, lado / 2)
  // El centro no llega a negro puro: una sombra de contacto en un cuarto con
  // luz rebotada nunca apaga del todo, y al 100% se lee como un agujero.
  gradiente.addColorStop(0, 'rgba(0, 0, 0, 0.55)')
  gradiente.addColorStop(0.45, 'rgba(0, 0, 0, 0.32)')
  gradiente.addColorStop(1, 'rgba(0, 0, 0, 0)')
  g.fillStyle = gradiente
  g.fillRect(0, 0, lado, lado)

  cacheSombra = new CanvasTexture(lienzo)
  return cacheSombra
}

/** Cuánto mide la mancha, en metros. Poco más ancha que los pies separados. */
const SOMBRA = 0.85

function Sombra() {
  const textura = useMemo(() => texturaSombra(), [])
  return (
    // Un centímetro sobre el piso: al ras, las dos superficies quedan en el
    // mismo plano y titilan al moverse la cámara.
    <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[SOMBRA, SOMBRA]} />
      {/* Sin escribir profundidad: es una marca sobre el piso, no un objeto. */}
      <meshBasicMaterial map={textura} transparent depthWrite={false} />
    </mesh>
  )
}

export function Integrante({ puesto, datos }: { puesto: Puesto; datos: TeamMember }) {
  const punto = useAncla(puesto.ancla)
  const objetivo = useAncla(puesto.mirarA ? { objeto: puesto.mirarA, desde: 'centro' } : null)
  const giroAncla = useGiroDe(puesto.girarConElAncla ? puesto.ancla.objeto : null)
  // Oculto hasta tener el shader, como los objetos: si no, compila en el cuadro y traba.
  const [grupo, setGrupo] = useState<Group | null>(null)
  const compilado = useCompilado(grupo)

  if (!punto || !datos.modelPath || (puesto.girarConElAncla && giroAncla === null)) return null

  // Si el puesto dice a qué mirar, el ángulo se calcula; si no, va el directo.
  // Calcularlo es más confiable que escribir radianes a ojo.
  const giro =
    giroAncla ?? (objetivo ? Math.atan2(objetivo.x - punto.x, objetivo.z - punto.z) : (puesto.rotacionY ?? 0))

  return (
    <ModelBoundary label={datos.name} fallback={null}>
      <group ref={setGrupo} visible={compilado} position={punto.toArray()} rotation={[0, giro, 0]}>
        <Sombra />
        <CharacterModel
          modelPath={datos.modelPath}
          clipPaths={datos.clipPaths}
          texturePath={datos.texturePath}
          normalPath={datos.normalPath}
          roughnessPath={datos.roughnessPath}
          action={puesto.accion}
          enLaMano={EN_LA_MANO[puesto.accion]}
          targetHeight={1.75}
          accentColor={datos.accentColor}
        />
      </group>
    </ModelBoundary>
  )
}
