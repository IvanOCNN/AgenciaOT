import { esLisa, esRayada } from './fisica'
import type { Resumen } from './fisica'

/**
 * Las reglas de la bola ocho, simplificadas: lisas contra rayadas, la blanca
 * adentro o un toque equivocado dan bola en mano al otro, y gana quien mete la
 * ocho después de limpiar las suyas. Ver `specs/pool.md`.
 */

export type Grupo = 'lisas' | 'rayadas'
export type Jugador = 0 | 1

export interface Partida {
  turno: Jugador
  /** El grupo de cada uno; null mientras la mesa está abierta. */
  grupos: [Grupo | null, Grupo | null]
  /** Quien tira pone la blanca donde quiera. */
  bolaEnMano: boolean
  /** En el saque, la blanca va detrás de la línea de la cocina. */
  soloCocina: boolean
  /** La 8 cayó en el saque: vuelve al punto del pie. */
  reponerOcho: boolean
  ganador: Jugador | null
  /** Lo que se le cuenta a la gente después de cada tiro. */
  aviso: string
  tiros: number
}

export function nuevaPartida(empieza: Jugador = 0): Partida {
  return {
    turno: empieza,
    grupos: [null, null],
    bolaEnMano: true,
    soloCocina: true,
    reponerOcho: false,
    ganador: null,
    aviso: 'Saque: acomodá la blanca en la cocina',
    tiros: 0,
  }
}

export function delGrupo(id: number, grupo: Grupo) {
  return grupo === 'lisas' ? esLisa(id) : esRayada(id)
}

function grupoDe(id: number): Grupo | null {
  if (esLisa(id)) return 'lisas'
  if (esRayada(id)) return 'rayadas'
  return null
}

const otro = (j: Jugador): Jugador => (j === 0 ? 1 : 0)
const contrario = (g: Grupo): Grupo => (g === 'lisas' ? 'rayadas' : 'lisas')

/** A qué tiene que apuntar `jugador`: su grupo, la 8 si ya lo limpió, o cualquiera con la mesa abierta. */
export function objetivos(partida: Partida, enMesa: number[], jugador: Jugador = partida.turno): number[] {
  const g = partida.grupos[jugador]
  if (!g) return enMesa.filter((id) => id !== 0 && id !== 8)
  const propias = enMesa.filter((id) => delGrupo(id, g))
  return propias.length > 0 ? propias : enMesa.includes(8) ? [8] : []
}

/**
 * Lo que deja un tiro. `enMesa` son las bolas que quedaron sobre el paño
 * después del tiro; `nombres`, cómo se llama cada jugador en los avisos.
 */
export function resolverTiro(
  partida: Partida,
  tiro: Resumen,
  enMesa: number[],
  nombres: [string, string] = ['Jugador 1', 'Jugador 2'],
): Partida {
  const t = partida.turno
  const o = otro(t)
  const saque = partida.tiros === 0
  const grupo = partida.grupos[t]
  const metidas = tiro.metidas
  const blancaAdentro = metidas.includes(0)
  const ochoAdentro = metidas.includes(8)
  // Las propias que había antes del tiro: las que quedan más las que acaba de meter.
  const propiasAntes = grupo ? enMesa.filter((id) => delGrupo(id, grupo)).length + metidas.filter((id) => delGrupo(id, grupo)).length : 7

  let falta: string | null = null
  if (blancaAdentro) falta = 'la blanca adentro'
  else if (tiro.primerToque === null) falta = 'ninguna bola tocada'
  else if (tiro.primerToque === 8 && !(grupo && propiasAntes === 0)) falta = 'la 8 primero'
  else if (grupo && propiasAntes > 0 && !delGrupo(tiro.primerToque, grupo)) falta = 'primero una del otro grupo'
  else if (grupo && propiasAntes === 0 && tiro.primerToque !== 8) falta = 'primero otra que no es la 8'

  const siguiente: Partida = { ...partida, grupos: [...partida.grupos], tiros: partida.tiros + 1, bolaEnMano: false, soloCocina: false, reponerOcho: false }

  if (ochoAdentro) {
    // En el saque la 8 vuelve siempre; si además entró la blanca, la falta corre igual.
    if (saque) {
      siguiente.reponerOcho = true
    } else {
      const gana = grupo && propiasAntes === 0 && !falta ? t : o
      siguiente.ganador = gana
      siguiente.aviso =
        gana === t ? `La 8 adentro: gana ${nombres[t]}` : falta ? `La 8 con falta: gana ${nombres[o]}` : `La 8 antes de tiempo: gana ${nombres[o]}`
      return siguiente
    }
  }

  // La primera que cae sin falta reparte los grupos.
  let asignado = false
  if (!grupo && !falta) {
    const primera = metidas.map(grupoDe).find((g) => g !== null)
    if (primera) {
      siguiente.grupos[t] = primera
      siguiente.grupos[o] = contrario(primera)
      asignado = true
    }
  }

  const nuevo = siguiente.grupos[t]
  const metioPropia = nuevo ? metidas.some((id) => delGrupo(id, nuevo)) : metidas.some((id) => id !== 0 && id !== 8)

  if (falta) {
    siguiente.turno = o
    siguiente.bolaEnMano = true
    siguiente.aviso = `Falta de ${nombres[t]}: ${falta}. Bola en mano para ${nombres[o]}`
  } else if (metioPropia) {
    siguiente.aviso = asignado ? `${nuevo === 'lisas' ? 'Lisas' : 'Rayadas'} para ${nombres[t]}. Sigue ${nombres[t]}` : `Sigue ${nombres[t]}`
  } else {
    siguiente.turno = o
    siguiente.aviso = `Turno de ${nombres[o]}`
  }
  if (siguiente.reponerOcho) siguiente.aviso = `La 8 cayó en el saque y vuelve a su lugar. ${siguiente.aviso}`
  return siguiente
}
