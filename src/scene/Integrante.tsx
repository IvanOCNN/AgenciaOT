import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentType } from 'react'
import { CanvasTexture } from 'three'
import type { Group } from 'three'
import { useCompilado } from './compilar'
import { CharacterModel } from './CharacterModel'
import type { CharacterAction } from './CharacterModel'
import { ModelBoundary } from './ModelBoundary'
import { useAncla, useGiroDe } from './useAncla'
import { Mate, Raton, Taza } from './DeMano'
import { MATE, RATON, TAZA } from './enLaMano'
import type { Mano } from './enLaMano'
import { esCuerpoPs1 } from './ps1'
import type { Puesto } from './puestos'
import { ALTURA } from '../data/team'
import type { TeamMember } from '../data/team'

/**
 * Qué lleva en la mano cada pose.
 *
 * **Va por pose y no por puesto ni por persona**: las poses son archivos
 * compartidos por los cuatro, así que el objeto le corresponde a la animación.
 * Quien haga `cafe` lleva la taza, sea quien sea.
 *
 * La pose y la mano salen de `enLaMano.ts`, que es lo que dice
 * `scripts/poses-mpfb.py` al hacer cada pose: la taza y el mate van en la
 * izquierda, y el mouse del gamer en la derecha, que lo mueve. Al tipear no
 * se lleva nada: el teclado es del mueble.
 */
const EN_LA_MANO: Partial<Record<CharacterAction, { mano: Mano; Cosa: ComponentType<{ ps1: boolean }> }>> = {
  [TAZA.pose]: { mano: TAZA.mano, Cosa: Taza },
  [MATE.pose]: { mano: MATE.mano, Cosa: Mate },
  [RATON.pose]: { mano: RATON.mano, Cosa: Raton },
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

/** Un modelo fallido cuenta como resuelto apenas se monta el respaldo. */
function SinModelo({ onListo }: { onListo: () => void }) {
  useEffect(onListo, [onListo])
  return null
}

export function Integrante({ puesto, datos, cafeActivo, onListo }: {
  puesto: Puesto
  datos: TeamMember
  cafeActivo: boolean
  onListo: (puesto: string) => void
}) {
  const punto = useAncla(puesto.ancla)
  const anclaObjetivo = useMemo(() => puesto.mirarA ? { objeto: puesto.mirarA, desde: 'centro' as const } : null, [puesto.mirarA])
  const objetivo = useAncla(anclaObjetivo)
  const giroAncla = useGiroDe(puesto.girarConElAncla ? puesto.ancla.objeto : null)
  // Oculto hasta tener el shader, como los objetos: si no, compila en el cuadro y traba.
  const [grupo, setGrupo] = useState<Group | null>(null)
  const compilado = useCompilado(grupo)

  const marcarListo = useCallback(() => onListo(puesto.id), [onListo, puesto.id])
  // Suspense deja montar el grupo recién con el cuerpo, la pose y sus cosas
  // preparados. Después se espera su compilación, antes de iniciar el barrido.
  useEffect(() => {
    if (compilado) marcarListo()
  }, [compilado, marcarListo])

  if (!datos.modelPath) return <SinModelo onListo={marcarListo} />
  if (!punto || (puesto.girarConElAncla && giroAncla === null) || (puesto.mirarA && !objetivo)) return null

  // Si el puesto dice a qué mirar, el ángulo se calcula; si no, va el directo.
  // Calcularlo es más confiable que escribir radianes a ojo.
  const giro =
    giroAncla ?? (objetivo ? Math.atan2(objetivo.x - punto.x, objetivo.z - punto.z) : (puesto.rotacionY ?? 0))

  // Con un clip propio para este puesto, va ése solo y trae sus cosas: nada en la mano.
  const propio = datos.clips?.[puesto.accion]
  // Lo que lleva se ilumina como su cuerpo: por eso sabe si es un PS1.
  const cosa = propio ? undefined : EN_LA_MANO[puesto.accion]
  const enLaMano = cosa && { mano: cosa.mano, nodo: <cosa.Cosa ps1={esCuerpoPs1(datos.texturePath)} /> }

  return (
    <ModelBoundary label={datos.name} fallback={<SinModelo onListo={marcarListo} />}>
      <group ref={setGrupo} visible={compilado} position={punto.toArray()} rotation={[0, giro, 0]}>
        <Sombra />
        <CharacterModel
          modelPath={datos.modelPath}
          clipPaths={datos.clipPaths}
          clipPropio={propio}
          esperaCafe={Boolean(propio) && puesto.accion === TAZA.pose && !cafeActivo}
          texturePath={datos.texturePath}
          normalPath={datos.normalPath}
          roughnessPath={datos.roughnessPath}
          action={puesto.accion}
          enLaMano={enLaMano}
          targetHeight={datos.altura ?? ALTURA}
          accentColor={datos.accentColor}
        />
      </group>
    </ModelBoundary>
  )
}
