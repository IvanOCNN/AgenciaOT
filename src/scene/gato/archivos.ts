/**
 * Dónde están los archivos del gato y qué piden los parámetros de URL.
 * Aparte de `Gato.tsx` para que la escena lo precargue sin montarlo.
 *
 *   ?gato=no     sin gato
 *   ?gato=40     clavado en ese segundo de su vuelta, para sacar capturas
 */
import { useLoader } from '@react-three/fiber'
import { OptionalGLTFLoader, PersonajeGLTFLoader, TexturaLoader } from '../cargadores'

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const pedido = q?.get('gato') ?? null
export const GATO = pedido !== 'no'
export const clavado = pedido !== null && pedido !== '' && Number.isFinite(Number(pedido)) ? Number(pedido) : null

const CARPETA = '/models/gato-ps1/'
export const ARCHIVOS_GATO = {
  cuerpo: `${CARPETA}gato.glb`,
  clips: `${CARPETA}gato-clips.glb`,
  textura: `${CARPETA}gato-textura.ktx2`,
}

/** Para la precarga: que baje junto con la gente y no recién al montarse. */
export function precargarGato() {
  if (!GATO) return
  useLoader.preload(PersonajeGLTFLoader, ARCHIVOS_GATO.cuerpo)
  useLoader.preload(OptionalGLTFLoader, ARCHIVOS_GATO.clips)
  useLoader.preload(TexturaLoader, ARCHIVOS_GATO.textura)
}

