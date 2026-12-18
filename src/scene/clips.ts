import type { CharacterAction } from './CharacterModel'

/**
 * Nombres que puede tener cada clip. Se busca por coincidencia parcial sobre
 * el sufijo del archivo, así que sirve tanto `fabricio-walk.fbx` como los
 * nombres en español que usamos para las animaciones propias.
 *
 * Vive fuera de `CharacterModel` para que los tests lo puedan leer.
 */
export const CLIP_ALIASES: Record<CharacterAction, string[]> = {
  idle: ['idle', 'breath', 'espera'],
  walk: ['walk', 'caminar'],
  run: ['run', 'correr', 'sprint'],
  jump: ['jump', 'salto', 'saltar'],
  celebrate: ['seleccionado', 'celebrat', 'victory', 'wave', 'salut'],
  switch: ['cambio', 'cambiar', 'switch', 'change', 'death', 'muerte'],
  trabajar: ['tipeando', 'typing', 'trabajar', 'work'],
  cafe: ['cafe', 'drinking', 'drink', 'tomando'],
  telefono: ['telefono', 'texting', 'phone', 'celular'],
  sentado: ['sentado', 'sitting', 'sit'],
  // Va antes que `sentado` en la búsqueda por su nombre propio: si se llamara
  // `pose-sentado-tv`, el alias 'sentado' se la llevaría puesta.
  viendo: ['viendo', 'watching'],
  jugando: ['jugando', 'gaming'],
  // Las dos del living y el altillo nuevos. Van **antes** que `sentado` en
  // intención pero no en la lista: cada acción busca por su propio alias y el
  // nombre del clip que deja `pasar-personajes.py` es exacto.
  durmiendo: ['durmiendo', 'laying sleeping', 'sleeping', 'laying'],
  recostado: ['recostado', 'reclined', 'sitting idle'],
}

/** Deriva el nombre del clip del sufijo del archivo: `ivan-walk.glb` → `walk`. */
export function clipNameFromPath(path: string): string | null {
  const match = /-([a-z]+)\.(?:glb|gltf|fbx)$/i.exec(path)
  return match ? match[1].toLowerCase() : null
}
