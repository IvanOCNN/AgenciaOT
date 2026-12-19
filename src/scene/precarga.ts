import { useLoader } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { FileLoader } from 'three'
import { OptionalGLTFLoader, PersonajeGLTFLoader, TexturaLoader } from './cargadores'
import { cosasDelGlb, modeloDeCosa } from './cosasDeClip'
import { COSAS_DE_MANO } from './enLaMano'
import { reparto } from './reparto'

/**
 * Bajar un archivo **compartiendo la descarga con los cargadores de three**.
 *
 * Esto era un `fetch()` y salía caro: el `fetch` y el `GLTFLoader` pedían el
 * mismo archivo al mismo tiempo y el navegador bajaba las dos copias. Medido
 * con la red a 6 Mbps: cuatro archivos viajaban **dos veces cada uno**, 2,2 MB
 * de más sobre 9,8 — casi una cuarta parte de todo lo que baja la portada.
 *
 * La caché HTTP no lo arregla porque los dos pedidos salen **a la vez**: cuando
 * el segundo sale, el primero todavía no terminó, así que no hay nada guardado.
 *
 * `FileLoader` sí: es el mismo que usan por dentro `GLTFLoader` y `FBXLoader`,
 * y lleva un registro de lo que tiene en vuelo. Si el archivo ya se está
 * pidiendo, se cuelga de ese pedido en vez de abrir otro. Una descarga, y los
 * dos —el cargador y nosotros— se enteran cuando llega.
 *
 * El `responseType` tiene que coincidir con el del cargador: el que pide
 * primero fija el tipo para todos los que se cuelguen, y un GLB leído como
 * texto no se parsea.
 */
function bajar(url: string): Promise<unknown> {
  if (ES_IMAGEN.test(url)) return bajarImagen(url)
  const cargador = new FileLoader()
  cargador.setResponseType('arraybuffer')
  return cargador.loadAsync(url)
}

const ES_IMAGEN = /\.(jpe?g|png|webp|avif)$/i

/**
 * Las imágenes van por `Image`, **no por `FileLoader`**.
 *
 * Una textura no la baja `FileLoader` sino `ImageLoader`, que por dentro es una
 * etiqueta `<img>`, y esos dos no comparten nada: pedirla con `FileLoader` abría
 * una segunda descarga. Medido con la red a 6 Mbps, `ivan-textura.webp` llegaba
 * dos veces con dos milisegundos de diferencia — 328 KB por persona, 1,3 MB
 * entre los cuatro.
 *
 * El navegador sí junta dos `<img>` con la misma URL: la segunda sale de su
 * caché de imágenes. Así que pidiéndola igual que `ImageLoader`, la descarga es
 * una sola y seguimos sabiendo cuándo terminó.
 */
function bajarImagen(url: string): Promise<unknown> {
  return new Promise((listo, falla) => {
    const img = new Image()
    /*
      **Con el mismo `crossOrigin` que `ImageLoader`, que es 'anonymous'.**

      El navegador guarda una entrada de caché **por modo de CORS**: dos
      etiquetas `<img>` que piden la misma URL en modos distintos son, para él,
      dos recursos distintos, y baja los dos. Era exactamente lo que pasaba.
    */
    img.crossOrigin = 'anonymous'
    img.onload = () => listo(img)
    img.onerror = falla
    img.src = url
  })
}

/**
 * Deja la escena lista para mostrarse entera y de una vez.
 *
 * `Integrante` no dibuja nada hasta que su mueble existe, y como el modelo se
 * pide recién al dibujar, los 11 MB del equipo no empezaban a bajar hasta que
 * el espacio había terminado de llegar. Dos descargas en fila cuando podían ir
 * juntas. Esto las pone en marcha apenas abre la página.
 *
 * **Y sobre todo: avisa cuándo terminaron de verdad.** Antes esto era un
 * `fetch()` por archivo y nada más, y ahí había un error que se veía en
 * pantalla: `fetch` resuelve **cuando llegan las cabeceras**, no cuando bajó el
 * archivo. Como nadie tocaba el cuerpo de la respuesta, la promesa se cumplía
 * casi al instante con los 11 MB todavía viajando. `equipoBajado` se ponía en
 * verdadero, la escena se revelaba, y recién entonces llegaban la geometría, la
 * textura y los clips: los personajes entraban **blancos y parados** —sin
 * textura y en la pose de reposo del rig— y se acomodaban a la vista de todos.
 * Justo lo que la carga estaba para evitar.
 *
 * Ahora se esperan dos cosas distintas, y hacen falta las dos:
 *
 * 1. **Que los bytes lleguen enteros**, consumiendo el cuerpo con
 *    `arrayBuffer()`. Es lo que convierte la promesa en una promesa de verdad.
 * 2. **Que three los haya parseado**, disparando los mismos loaders que usa el
 *    montaje. Un FBX descargado todavía tiene que convertirse en geometría y
 *    esqueleto, y eso ocurre en el hilo principal: si pasa después del
 *    revelado, se ve como un tirón. Precargándolos con `useLoader.preload` y
 *    compañía, el resultado ya está en la caché de r3f y montar es instantáneo.
 *
 * Las dos van en paralelo sobre los mismos archivos y la descarga es una sola,
 * pero no por la caché del navegador —que con dos pedidos simultáneos no llega
 * a guardar nada— sino porque las dos pasan por `FileLoader`. Ver `bajar`.
 */
export function precargarEquipo(): Promise<void> {
  // Lo que de verdad se va a ver: cada uno en el puesto que le tocó.
  const gente = reparto.map((r) => r.datos)
  // Quien tiene un clip propio para su puesto baja ése y nada más (`team.ts`).
  const propios = reparto.flatMap((r) => r.datos.clips?.[r.puesto.accion] ?? [])
  const conCompartidas = reparto.filter((r) => !r.datos.clips?.[r.puesto.accion])

  // Los clips son archivos compartidos entre los cuatro —las mismas poses sobre
  // el mismo esqueleto—, así que se piden una vez y no cuatro.
  const clips = [...new Set(conCompartidas.flatMap((r) => r.datos.clipPaths ?? []))]

  // 1. Que three vaya parseando mientras baja.
  //
  // **Con las mismas clases que usa el montaje.** `useLoader` cachea por la
  // dupla (clase del loader, ruta): precargar con `GLTFLoader` y después pedir
  // con `PersonajeGLTFLoader` son dos claves distintas, así que todo el trabajo
  // de la precarga se tiraba y el parseo se hacía de nuevo al montar. Ya pasó
  // una vez con los FBX y se vio en pantalla: la escena coloreada al 73% y
  // todavía sin una sola persona.
  for (const m of gente) {
    if (m.modelPath) useLoader.preload(PersonajeGLTFLoader, m.modelPath)
    // El color va en KTX2. Se puede pedir ya, sin renderer: `TexturaLoader` lo
    // baja ahora y lo transcodifica cuando el `<Canvas>` exista.
    if (m.texturePath) useLoader.preload(TexturaLoader, m.texturePath)
    if (m.normalPath) useTexture.preload(m.normalPath)
    if (m.roughnessPath) useTexture.preload(m.roughnessPath)
  }
  // Las poses, con la lista de cada uno, y lo que llevan en la mano de a uno:
  // así los pide el montaje, y la caché de `useLoader` va por la lista entera.
  for (const r of conCompartidas) if (r.datos.clipPaths?.length) useLoader.preload(OptionalGLTFLoader, r.datos.clipPaths)
  for (const ruta of propios) useLoader.preload(OptionalGLTFLoader, ruta)
  const enLaMano = COSAS_DE_MANO.filter((c) => conCompartidas.some((r) => r.puesto.accion === c.pose)).map((c) => c.modelo)
  for (const ruta of enLaMano) useLoader.preload(OptionalGLTFLoader, ruta)

  // 2. Y que los bytes estén completos antes de decir que está listo.
  const archivos = [
    ...gente.flatMap((m) =>
      [m.modelPath, m.texturePath, m.normalPath, m.roughnessPath].filter(
        (u): u is string => !!u,
      ),
    ),
    ...clips,
    ...enLaMano,
  ]

  // `allSettled` y no `all`: si a alguien le falta un archivo, la entrada tiene
  // que seguir igual. Un 404 no puede dejar la portada cargando para siempre.
  return Promise.allSettled([...archivos.map(bajar), ...propios.map(bajarConSusCosas)]).then(() => undefined)
}

/**
 * Un clip propio y, apenas llega, los modelos de las cosas que mueve: sus
 * nombres salen del clip (`cosasDeClip.ts`), no de una lista.
 */
async function bajarConSusCosas(clip: string): Promise<void> {
  const bytes = await bajar(clip)
  const cosas = bytes instanceof ArrayBuffer ? cosasDelGlb(bytes).map(modeloDeCosa) : []
  for (const ruta of cosas) useLoader.preload(OptionalGLTFLoader, ruta)
  await Promise.allSettled(cosas.map(bajar))
}
