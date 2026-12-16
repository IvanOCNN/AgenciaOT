import {
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import type { Material, Object3D, Texture } from 'three'

/**
 * Le pega a la cabaña su luz ya calculada y le saca el cálculo en vivo.
 *
 * **Es el cambio de arquitectura que copia a la referencia.** Listando los 63
 * assets 3D que carga basement.studio, **29 son `bake-NN-lightmap.ktx2` y
 * `bake-NN-ao.jpg`**: casi la mitad. Su escena no calcula prácticamente nada de
 * luz por fragmento, la tiene pintada. Nosotros teníamos cuatro luces
 * resolviéndose en cada píxel de un interior con mucha superficie tapada por
 * otra, que es el peor caso posible.
 *
 * Cómo funciona: `hornear-luz.py` calcula la luz una vez en Blender y la guarda
 * en una imagen; acá cada material de la cabaña deja de ser
 * `MeshStandardMaterial` —que resuelve PBR completo por fragmento— y pasa a
 * `MeshBasicMaterial`, que sólo multiplica la textura de color por esa imagen.
 * El resultado se ve casi igual y cuesta una fracción.
 *
 * **Las luces no se borran, y eso es a propósito.** La gente, los objetos que
 * agregamos y la nieve no están horneados: si se apagaran las luces quedarían
 * siluetas negras. Lo que cambia es a quién le cuestan. Con la cabaña en
 * `MeshBasicMaterial` las luces dejan de evaluarse en la enorme mayoría de los
 * píxeles —paredes, piso, techo, muebles— y sólo se pagan en las cuatro
 * personas y el puñado de props, que ocupan una porción chica de la pantalla.
 */

/**
 * El atlas vive en el **segundo** canal de UV, no en el primero.
 *
 * El primero tiene la madera repetida y superpuesta: dos tablas que comparten
 * el mismo pedazo de textura tendrían que compartir también la sombra, y no la
 * comparten. `texture.channel = 1` es lo que le dice a three que use el
 * atributo `uv1`, que es donde el GLTFLoader deja el `TEXCOORD_1` del archivo.
 */
const CANAL_ATLAS = 1

/**
 * Materiales que **no** llevan mapa de luz.
 *
 * El fuego de la estufa es una fuente, no una superficie iluminada: si se lo
 * multiplica por el atlas se apaga, porque en el horneado su propio píxel casi
 * no recibe luz de nadie. Va a brillo pleno, que es lo que hace
 * `MeshBasicMaterial` cuando no tiene mapa de luz.
 */
const SIN_ATLAS = (nombre: string) => nombre.startsWith('sm_fire')

/**
 * Pasa un material iluminado a uno que sólo multiplica textura por luz.
 *
 * Se copian sólo las propiedades que `MeshBasicMaterial` entiende. Las que se
 * pierden —normal map, rugosidad, metalness— son justamente las que costaban
 * caro, y su efecto ya quedó cocinado en el horneado: el relieve de los
 * tablones se ve porque la luz lo dibujó, no porque se calcule en cada cuadro.
 */
/**
 * Opacidad del vidrio una vez que deja de ser transmisivo.
 *
 * Un ventanal de noche casi no se ve: lo que se ve es lo que hay del otro lado
 * y un reflejo tenue. Con esto queda como un velo, que es como se lee un vidrio
 * limpio a oscuras.
 */
const OPACIDAD_VIDRIO = 0.12

/**
 * Pasa un material iluminado a uno que sólo multiplica textura por luz.
 *
 * **El vidrio se trata aparte, y es lo más importante de esta función.** El
 * modelo trae un material con `KHR_materials_transmission`, que el cargador de
 * three convierte en `MeshPhysicalMaterial` con transmisión. Eso no es un
 * material caro: es un **segundo render de la escena entera, cada cuadro**, que
 * three necesita para saber qué se ve a través del vidrio. En una cabaña
 * A-frame, donde los ventanales son media pared, se paga siempre.
 *
 * `MeshPhysicalMaterial` hereda de `MeshStandardMaterial`, así que sin este
 * caso especial el vidrio caía en la conversión general y salía **opaco**: los
 * ventanales tapiados, sin luna y sin bosque. Se convierte a un básico
 * translúcido, que cuesta lo que cuesta un plano y se lee igual de noche.
 */
function esVidrio(material: Material) {
  return material instanceof MeshPhysicalMaterial && material.transmission > 0
}

function aBasico(material: Material, luz: Texture, intensidad: number, conAtlas: boolean) {
  if (!(material instanceof MeshStandardMaterial)) return material

  if (esVidrio(material)) {
    const vidrio = new MeshBasicMaterial({
      color: material.color,
      transparent: true,
      opacity: OPACIDAD_VIDRIO,
      side: material.side,
      // Sin escribir profundidad: si lo hiciera, taparía lo que está detrás
      // para todo lo que se dibuje después, que es justo lo que un vidrio no
      // tiene que hacer.
      depthWrite: false,
      toneMapped: material.toneMapped,
    })
    vidrio.name = material.name
    return vidrio
  }

  const basico = new MeshBasicMaterial({
    map: material.map,
    color: material.color,
    transparent: material.transparent,
    opacity: material.opacity,
    alphaTest: material.alphaTest,
    alphaMap: material.alphaMap,
    side: material.side,
    depthWrite: material.depthWrite,
    toneMapped: material.toneMapped,
  })
  basico.name = material.name

  if (conAtlas) {
    basico.lightMap = luz
    basico.lightMapIntensity = intensidad
    return basico
  }

  /**
   * Lo que va sin atlas es el fuego, y con quedarse en su textura no alcanza:
   * **se veía gris.**
   *
   * `MeshStandardMaterial` lo dibujaba con `emissive` y `emissiveIntensity` a
   * 2,4 —lo pone `Cabin.tsx`— y eso es lo que le daba el naranja encendido. Un
   * `MeshBasicMaterial` no tiene canal emisivo: sólo muestra el mapa de color,
   * y el mapa de la estufa a solas es ceniza apagada. Se pierde justo la fuente
   * de luz cálida de la que depende toda la escena.
   *
   * Se recupera pasando el color emisivo al `color` del básico, que es lo que
   * multiplica al mapa, y sacándolo del mapeo de tonos para que pueda pasarse
   * de 1 como lo hacía antes.
   */
  if (material.emissive && material.emissiveIntensity > 0) {
    basico.color.copy(material.emissive).multiplyScalar(material.emissiveIntensity)
    basico.map = material.emissiveMap ?? material.map
    basico.toneMapped = false
  }

  return basico
}

/**
 * El atlas, configurado **antes** de subirse: va como `onLoad` de `useTexture`,
 * que lo sube apenas carga. Configurado después viajaba dos veces a la placa.
 */
export function prepararLuz(t: Texture | Texture[]) {
  for (const luz of [t].flat()) {
    luz.channel = CANAL_ATLAS
    // Como cualquier textura que viene de un glTF: el origen está arriba. Blender
    // exporta el UV ya dado vuelta, así que con esto el téxel que la luz escribió
    // cae en el mismo lugar del que salió.
    luz.flipY = false
    // El atlas se guarda codificado en sRGB —ver `scripts/preparar-luz.mjs`, es lo
    // que salva la penumbra al pasar a 8 bits— así que hay que decirlo o three lo
    // toma por lineal y la cabaña sale al doble de brillo.
    luz.colorSpace = SRGBColorSpace
  }
}

export function aplicarHorneado(raiz: Object3D, luz: Texture, intensidad = 1) {

  // **Dos cachés y no uno.** Un mismo material se comparte entre muchas mallas
  // —las 99 de la cabaña usan quince— así que conviene convertirlo una vez. Pero
  // el fuego y la pared no pueden compartir el resultado aunque compartan el
  // material de origen: uno lleva atlas y el otro no. Con un solo caché, el
  // primero en pasar decidía por todos.
  const conAtlas = new Map<Material, Material>()
  const sinAtlas = new Map<Material, Material>()
  let mallas = 0

  raiz.traverse((o: Object3D) => {
    if (!(o instanceof Mesh)) return
    mallas++

    const lleva = !SIN_ATLAS(o.name)
    const cache = lleva ? conAtlas : sinAtlas
    const convertir = (m: Material) => {
      const previo = cache.get(m)
      if (previo) return previo
      const nuevo = aBasico(m, luz, intensidad, lleva)
      cache.set(m, nuevo)
      return nuevo
    }

    o.material = Array.isArray(o.material) ? o.material.map(convertir) : convertir(o.material)
  })

  return { mallas, materiales: conAtlas.size + sinAtlas.size }
}
