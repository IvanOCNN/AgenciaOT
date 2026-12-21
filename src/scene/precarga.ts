import { useLoader } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { FileLoader } from 'three'
import { OptionalGLTFLoader, PersonajeGLTFLoader, TexturaLoader } from './cargadores'
import { cosasDelGlb, modeloDeCosa } from './cosasDeClip'
import { COSAS_DE_MANO } from './enLaMano'
import { reparto } from './reparto'

/**
 * Empieza a descargar y parsear los modelos mientras baja el estudio.
 * Integrante necesita el ancla de su puesto para montar, así que sin la
 * precarga las dos descargas quedarían en fila.
 *
 * La precarga usa las mismas clases y rutas que el montaje para compartir la
 * caché de r3f. El aviso de que el equipo está listo sale de Equipo, cuando
 * los cuerpos, sus poses y sus materiales ya están montados y compilados.
 */
export function precargarEquipo(): void {
  const gente = reparto.map((r) => r.datos)
  const propios = reparto.flatMap((r) => r.datos.clips?.[r.puesto.accion] ?? [])
  const conCompartidas = reparto.filter((r) => !r.datos.clips?.[r.puesto.accion])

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
  for (const ruta of propios) {
    useLoader.preload(OptionalGLTFLoader, [ruta])
    void precargarCosasDelClip(ruta)
  }
  const enLaMano = COSAS_DE_MANO.filter((c) => conCompartidas.some((r) => r.puesto.accion === c.pose)).map((c) => c.modelo)
  for (const ruta of enLaMano) useLoader.preload(OptionalGLTFLoader, ruta)
}

/**
 * Descubre las cosas que lleva un clip propio tan pronto como llegan sus bytes,
 * mientras three todavía lo está parseando. FileLoader comparte la descarga
 * en vuelo con GLTFLoader si ambos leen los bytes como arraybuffer.
 */
async function precargarCosasDelClip(clip: string): Promise<void> {
  const cargador = new FileLoader()
  cargador.setResponseType('arraybuffer')
  try {
    const bytes = await cargador.loadAsync(clip)
    if (!(bytes instanceof ArrayBuffer)) return
    for (const nombre of cosasDelGlb(bytes)) useLoader.preload(OptionalGLTFLoader, modeloDeCosa(nombre))
  } catch {
    // El cargador tolerante ya se encarga de omitir un clip que falla.
  }
}
