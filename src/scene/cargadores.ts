import { useGLTF } from '@react-three/drei'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { DefaultLoadingManager, FileLoader, Group, Loader, TextureLoader } from 'three'
import type { Texture, WebGLRenderer } from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { progresoModelo } from './cargaColgada'

/** El decodificador de Draco, copiado de three a `public/` en la instalación. */
const DRACO = '/draco/'

// FileLoader, GLTFLoader y KTX2Loader comparten la misma URL de descarga.
declare const __VERSIONES_MODELOS__: Record<string, string>
DefaultLoadingManager.setURLModifier((ruta) => {
  const version = __VERSIONES_MODELOS__[ruta]
  return version ? ruta + '?v=' + version : ruta
})

// El `useGLTF` de drei lo busca por defecto en gstatic.com, que la CSP bloquea:
// un objeto con Draco fallaría sin avisar.
useGLTF.setDecoderPath(DRACO)

/**
 * Un solo `KTX2Loader` para toda la escena: cada uno levanta su propio pool de
 * workers. El transcoder vive en `public/basis/`, copiado de three.
 */
export const ktx2 = new KTX2Loader().setTranscoderPath('/basis/')
let ktx2Listo = false
let avisarKTX2 = () => {}
/** Se cumple cuando `prepararKTX2` ya corrió: desde ahí se puede transcodificar. */
const ktx2Preparado = new Promise<void>((listo) => {
  avisarKTX2 = listo
})

/**
 * Tiene que correr con el renderer **antes** de parsear la primera textura
 * KTX2: sin eso el loader no sabe a qué formato de la placa transcodificar y
 * tira error. Lo llama el `<Canvas>` al crearse.
 */
export function prepararKTX2(gl: WebGLRenderer) {
  if (ktx2Listo) return
  ktx2.detectSupport(gl)
  ktx2Listo = true
  avisarKTX2()
}

/**
 * Una textura suelta: la `.ktx2` por el cargador compartido y cualquier otra
 * imagen por `TextureLoader`. Clase propia por la caché de `useLoader`, como
 * las de abajo.
 *
 * La `.ktx2` se baja ya y se transcodifica recién cuando hay renderer: se puede
 * precargar antes de que exista el `<Canvas>`.
 */
export class TexturaLoader extends Loader<Texture> {
  load(
    url: string,
    onLoad: (textura: Texture) => void,
    onProgress?: (evento: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ) {
    if (!/\.ktx2$/i.test(url)) {
      new TextureLoader(this.manager).load(url, onLoad, onProgress, onError)
      return
    }
    const archivo = new FileLoader(this.manager)
    archivo.setResponseType('arraybuffer')
    archivo.load(
      url,
      (bytes) => void ktx2Preparado.then(() => ktx2.parse(bytes as ArrayBuffer, onLoad, onError)).catch(onError),
      progresoModelo(onProgress),
      onError,
    )
  }
}

/** Para el cuarto argumento de `useGLTF`: le enchufa el KTX2 al cargador de drei. */
export const conKTX2 = (cargador: unknown) =>
  (cargador as { setKTX2Loader: (l: KTX2Loader) => unknown }).setKTX2Loader(ktx2)

let draco: DRACOLoader | null = null

/**
 * Enchufarle a un cargador los dos decodificadores, **porque hacen falta los dos**.
 *
 * `useGLTF` de drei los pone solo, pero estas clases heredan de `GLTFLoader` a
 * secas, así que les toca a ellas. Sin esto el .glb abre **vacío**: no tira
 * ningún error, simplemente no hay geometría, y en pantalla queda una cabaña sin
 * nadie adentro. Pasó exactamente eso en la primera vuelta de la conversión.
 *
 * **Draco para los cuerpos y meshopt para las poses, y no es una elección de
 * gusto.** Meshopt sale gratis —su decodificador viene adentro de three— así que
 * se intentó usarlo para todo. No sirve para una malla con esqueleto: para
 * comprimir, normaliza las posiciones al rango [-1, 1] y deja la escala real en
 * la transformación del nodo, y un `SkinnedMesh` de three **ignora su propia
 * matriz** —la pose la arman los huesos y la bind matrix—, así que el personaje
 * llegaba midiendo cuatro milímetros y la escena lo agrandaba 436 veces.
 *
 * Las poses no tienen malla, sólo animación, así que ahí meshopt anda perfecto y
 * las deja en la cuarta parte. Draco queda para los cuatro cuerpos, que es donde
 * paga: 9,5 MB de FBX contra 1 MB.
 */
function conDecodificadores<T extends GLTFLoader>(cargador: T): T {
  if (!draco) draco = new DRACOLoader().setDecoderPath(DRACO)
  cargador.setDRACOLoader(draco)
  cargador.setMeshoptDecoder(MeshoptDecoder)
  return cargador
}

/**
 * El cargador de los clips de animación y de lo que se lleva en la mano
 * (`DeMano.tsx`): **tolerante y uno solo**.
 *
 * Un archivo ilegible se resuelve como un glTF vacío: se pierde el gesto o la
 * taza, y no la persona. Y es una clase propia por la caché: `useLoader` indexa por
 * (clase del loader, ruta), así
 * que la precarga y el montaje tienen que usar **esta** clase, no `GLTFLoader` a
 * secas, o el trabajo de la precarga se tira y las poses se parsean recién
 * cuando el personaje se monta.
 */
export class OptionalGLTFLoader extends GLTFLoader {
  constructor() {
    super()
    conDecodificadores(this)
  }

  load(
    url: string,
    onLoad: (result: GLTF) => void,
    onProgress?: (event: ProgressEvent) => void,
  ) {
    super.load(url, onLoad, progresoModelo(onProgress), (err) => {
      console.warn(`[OT Web] Se omite un archivo que no se pudo leer: ${url}`, err)
      onLoad({ scene: new Group(), animations: [] } as unknown as GLTF)
    })
  }
}

/** El de la malla, que sí tiene que fallar fuerte: sin malla no hay persona. */
export class PersonajeGLTFLoader extends GLTFLoader {
  constructor() {
    super()
    conDecodificadores(this)
  }

  load(
    url: string,
    onLoad: (result: GLTF) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ) {
    super.load(url, onLoad, progresoModelo(onProgress), onError)
  }
}
