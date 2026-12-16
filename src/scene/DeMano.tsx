/**
 * Lo que la gente tiene agarrado.
 *
 * Las animaciones de Mixamo mueven las manos como si sostuvieran algo, pero no
 * traen nada: el de la baranda "mira el celular" con la mano vacía y el del
 * café toma de un vaso que no existe. La pose sola no alcanza — sin el objeto
 * se lee como alguien mirándose los dedos.
 *
 * **Van colgados del hueso de la mano, no apoyados en un mueble.** Es la
 * diferencia con `Detalles` y con el mouse: eso son cosas que están en un
 * lugar, esto son cosas que se mueven con la persona. El mecanismo está en
 * `CharacterModel`, en la prop `enLaMano`.
 *
 * Con primitivas, como el resto: a la distancia a la que se ven, un celular es
 * un rectángulo oscuro con una cara que brilla y una taza es un cilindro con
 * un asa. Un `.glb` sería una descarga para no verse mejor.
 */
import type { Group } from 'three'
import { TABLETA } from './enLaMano'
import { useRevelar } from './revelado'

/**
 * La tableta.
 *
 * **Era un celular y no se veía, que es todo el problema.** La baranda se mira
 * desde siete metros en la vista de inicio y desde cinco en la de Equipo; un
 * teléfono de 7 x 15 cm mide ahí tres píxeles. En pantalla no había un teléfono:
 * había alguien con las manos juntas haciendo nada, que es exactamente lo que
 * Fabricio marcó dos veces —"el de arriba con el teléfono tampoco", "está
 * haciendo algo sin nada"—.
 *
 * La respuesta correcta sería una pose que no pida objeto, y para eso hace falta
 * bajar un clip nuevo de Mixamo. Mientras tanto, la segunda mejor es darle un
 * objeto **que sí se vea**: una tableta de 17 x 24 cm con la pantalla encendida
 * ocupa diez píxeles y tiene brillo propio, así que la pose vuelve a leerse como
 * alguien mirando algo. La mano de `pose-telefono` la sostiene igual — un
 * teléfono y una tableta se agarran del mismo canto.
 *
 * **La orientación sale de los ejes del hueso, medidos.** Con la pose
 * `pose-telefono` en el segundo 2, el `mixamorigLeftHand` tiene su +Y local
 * apuntando a (-0,67 · -0,23 · 0,71) —hacia adelante y hacia adentro, que es
 * la dirección de los dedos— y su +Z local a (-0,66 · -0,25 · -0,70), o sea
 * hacia la cara. Por eso el largo del teléfono va en Y y su espesor en Z: así
 * la pantalla mira a quien lo sostiene y no al techo.
 *
 * Las medidas están en `enLaMano.ts`: también las usa el chequeo de traspasos.
 */
export function Telefono() {
  // Con el barrido, como todo lo demás. Sin esto la pantalla del celular se
  // encendía a color en el aire, durante el blanco y negro de la carga, antes
  // de que existiera la mano que lo sostiene.
  const grupo = useRevelar<Group>(true)
  return (
    <group ref={grupo} position={TABLETA.centro}>
      {/* El cuerpo */}
      <mesh>
        <boxGeometry args={TABLETA.medidas} />
        <meshStandardMaterial color="#15181c" roughness={0.35} metalness={0.5} />
      </mesh>
      {/*
        La pantalla, apenas emisiva.

        De noche es lo único que la hace leer como un teléfono encendido: sin
        esto, en una escena que vive de la penumbra, el objeto es un rectángulo
        negro contra una mano oscura y no se distingue. La emisión es baja a
        propósito — no tiene que competir con la estufa ni con la luna.
      */}
      <mesh position={[0, 0, 0.0042]}>
        <planeGeometry args={[0.163, 0.229]} />
        <meshStandardMaterial
          color="#0d1a24"
          emissive="#7fb9dd"
          emissiveIntensity={3.2}
          roughness={1}
          metalness={0}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

/**
 * La taza del café.
 *
 * Va en la **mano izquierda**, que es la que la pose levanta: medida sobre
 * `pose-cafe` en el segundo 2, la izquierda queda en y 1,071 y la derecha en
 * 0,799, o sea una a la altura de la boca y la otra colgando al costado.
 *
 * El asa mira hacia -X local, que con esta pose cae del lado de afuera de la
 * mano; girarla para adentro la metería dentro de los dedos.
 */
export function Taza() {
  const grupo = useRevelar<Group>(true)
  return (
    <group ref={grupo} position={[0, 0.035, 0.01]}>
      <mesh>
        <cylinderGeometry args={[0.041, 0.036, 0.095, 16]} />
        <meshStandardMaterial color="#d9d4c8" roughness={0.75} metalness={0} />
      </mesh>
      {/* El café. Un disco apenas por debajo del borde: si va al ras se ve el
          borde de la taza atravesándolo. */}
      <mesh position={[0, 0.038, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.036, 16]} />
        <meshStandardMaterial color="#2a1a10" roughness={0.4} metalness={0} />
      </mesh>
      {/* El asa */}
      <mesh position={[-0.045, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.024, 0.005, 6, 14, Math.PI * 1.2]} />
        <meshStandardMaterial color="#d9d4c8" roughness={0.75} metalness={0} />
      </mesh>
    </group>
  )
}
