/**
 * Las cosas de un clip propio: el mate, el termo, el chorro de agua.
 *
 * El clip (`scripts/secuencias-mpfb.py`) trae, al lado del esqueleto, un nodo
 * `prop_<nombre>` por cosa, con su lugar, su giro y su escala cuadro por
 * cuadro, en los ejes del modelo. El sitio crea un nodo con ese nombre bajo el
 * personaje y le cuelga `prop-<nombre>.glb`: el mismo clip lo mueve. Sale de
 * los nombres de las pistas, sin lista a mano. Ver specs/personajes.md.
 *
 * Sin React ni three, para que lo lean los tests y la precarga.
 */

/** Con qué empieza el nodo de una cosa, en el clip y en la escena. */
export const PREFIJO_DE_COSA = 'prop_'

/** ¿Este nodo es una cosa del clip, y no un hueso? */
export const esDeCosa = (nodo: string) => nodo.startsWith(PREFIJO_DE_COSA)

/** El `.glb` de una cosa: en su marco, con y arriba; va tal cual en su nodo. */
export const modeloDeCosa = (nombre: string) => `/models/objetos/prop-${nombre}.glb`

/** Las cosas que mueve un clip, por los nombres de sus pistas (`prop_mate.position`). */
export function cosasDeLasPistas(pistas: Iterable<string>): string[] {
  const cosas = new Set<string>()
  for (const pista of pistas) {
    const nodo = pista.split('.')[0]
    if (esDeCosa(nodo)) cosas.add(nodo.slice(PREFIJO_DE_COSA.length))
  }
  return [...cosas]
}

/**
 * Las cosas de un clip sin parsearlo: los nombres de nodo van en el JSON del
 * `.glb`, aunque lo demás viaje con meshopt. Es lo que usa la precarga para
 * pedir los modelos mientras three todavía arma el clip.
 */
export function cosasDelGlb(bytes: ArrayBuffer): string[] {
  try {
    // Dentro del try: un búfer desprendido tira al armar la vista.
    const vista = new DataView(bytes)
    // 'glTF', y el primer trozo, que es el JSON.
    if (vista.byteLength < 20 || vista.getUint32(0, true) !== 0x46546c67 || vista.getUint32(16, true) !== 0x4e4f534a) return []
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, vista.getUint32(12, true)))) as {
      nodes?: { name?: string }[]
    }
    return cosasDeLasPistas((json.nodes ?? []).map((n) => n.name ?? ''))
  } catch {
    return []
  }
}

/**
 * Lo del cuarto que cada cosa reemplaza: mientras alguien la usa, se esconde,
 * o habría dos termos. Los nombres son nodos del estudio (`estudio.test.ts`).
 */
export const REEMPLAZA: Record<string, string[]> = {
  termo: ['suelto_termo'],
  // El del grupo del medio: el clip del café lo calza y lo saca.
  portafiltro: ['suelto_portafiltro_1'],
  // La roja de la mesada: con la del clip del café quedaban dos tazas a 40 cm.
  taza: ['suelto_taza_barra'],
}

/** Cuánta gente lleva cada cosa ahora. Fuera de React: lo lee el cuarto en su cuadro. */
const enUso = new Map<string, number>()

/** Anota que alguien lleva estas cosas; devuelve cómo soltarlas. */
export function usarCosas(cosas: readonly string[]): () => void {
  for (const c of cosas) enUso.set(c, (enUso.get(c) ?? 0) + 1)
  return () => {
    for (const c of cosas) {
      const quedan = (enUso.get(c) ?? 1) - 1
      if (quedan > 0) enUso.set(c, quedan)
      else enUso.delete(c)
    }
  }
}

/** ¿Alguien lleva esta cosa? */
export const cosaEnUso = (cosa: string) => enUso.has(cosa)
