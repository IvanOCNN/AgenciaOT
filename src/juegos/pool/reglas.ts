import { t } from '../../idioma'
import { esLisa, esRayada } from './fisica'
import type { Resumen } from './fisica'

/**
 * Las reglas de la bola ocho, simplificadas: lisas contra rayadas, la blanca
 * adentro o un toque equivocado dan bola en mano al otro, y gana quien mete la
 * ocho después de limpiar las suyas. Ver `specs/pool.md`.
 */

export type Grupo = 'lisas' | 'rayadas'
export type Jugador = 0 | 1

export const jugadores: [string, string] = [t('Jugador 1', 'Player 1', 'Jogador 1'), t('Jugador 2', 'Player 2', 'Jogador 2')]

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
    aviso: t('Saque: acomodá la blanca en la cocina', 'Break: place the cue ball behind the line', 'Saída: ponha a branca atrás da linha'),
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
  nombres: [string, string] = jugadores,
): Partida {
  const turno = partida.turno
  const o = otro(turno)
  const actual = nombres[turno]
  const rival = nombres[o]
  const saque = partida.tiros === 0
  const grupo = partida.grupos[turno]
  const metidas = tiro.metidas
  const blancaAdentro = metidas.includes(0)
  const ochoAdentro = metidas.includes(8)
  // Las propias que había antes del tiro: las que quedan más las que acaba de meter.
  const propiasAntes = grupo ? enMesa.filter((id) => delGrupo(id, grupo)).length + metidas.filter((id) => delGrupo(id, grupo)).length : 7

  let falta: string | null = null
  if (blancaAdentro) falta = t('la blanca adentro', 'cue ball pocketed', 'a branca caiu')
  else if (tiro.primerToque === null) falta = t('ninguna bola tocada', 'no ball hit', 'nenhuma bola atingida')
  else if (tiro.primerToque === 8 && !(grupo && propiasAntes === 0)) falta = t('la 8 primero', '8-ball hit first', 'a 8 foi atingida primeiro')
  else if (grupo && propiasAntes > 0 && !delGrupo(tiro.primerToque, grupo)) falta = t('primero una del otro grupo', 'wrong group hit first', 'primeiro uma bola do outro grupo')
  else if (grupo && propiasAntes === 0 && tiro.primerToque !== 8) falta = t('primero otra que no es la 8', '8-ball not hit first', 'a 8 deveria ser a primeira')

  const siguiente: Partida = { ...partida, grupos: [...partida.grupos], tiros: partida.tiros + 1, bolaEnMano: false, soloCocina: false, reponerOcho: false }

  if (ochoAdentro) {
    // En el saque la 8 vuelve siempre; si además entró la blanca, la falta corre igual.
    if (saque) {
      siguiente.reponerOcho = true
    } else {
      const gana = grupo && propiasAntes === 0 && !falta ? turno : o
      siguiente.ganador = gana
      if (gana === turno) {
        siguiente.aviso = t(`La 8 adentro: gana ${actual}`, `8-ball pocketed! Winner: ${actual}`, `A 8 caiu! Vitória de ${actual}`)
      } else if (falta) {
        siguiente.aviso = t(`La 8 con falta: gana ${rival}`, `Foul on the 8-ball. Winner: ${rival}`, `A 8 caiu com falta. Vitória de ${rival}`)
      } else {
        siguiente.aviso = t(`La 8 antes de tiempo: gana ${rival}`, `8-ball pocketed early. Winner: ${rival}`, `A 8 caiu cedo demais. Vitória de ${rival}`)
      }
      return siguiente
    }
  }

  // La primera que cae sin falta reparte los grupos.
  let asignado = false
  if (!grupo && !falta) {
    const primera = metidas.map(grupoDe).find((g) => g !== null)
    if (primera) {
      siguiente.grupos[turno] = primera
      siguiente.grupos[o] = contrario(primera)
      asignado = true
    }
  }

  const nuevo = siguiente.grupos[turno]
  const metioPropia = nuevo ? metidas.some((id) => delGrupo(id, nuevo)) : metidas.some((id) => id !== 0 && id !== 8)

  if (falta) {
    siguiente.turno = o
    siguiente.bolaEnMano = true
    siguiente.aviso = t(
      `Falta de ${actual}: ${falta}. Bola en mano para ${rival}`,
      `Foul by ${actual}: ${falta}. Ball in hand for ${rival}`,
      `Falta de ${actual}: ${falta}. Bola na mão para ${rival}`,
    )
  } else if (metioPropia) {
    const sigue = t(`Sigue ${actual}`, `Shoot again: ${actual}`, `${actual} joga de novo`)
    siguiente.aviso = sigue
    if (asignado) {
      const bolas = nuevo === 'lisas' ? t('Lisas', 'Solids', 'Lisas') : t('Rayadas', 'Stripes', 'Listradas')
      siguiente.aviso = t(`${bolas} para ${actual}. ${sigue}`, `${bolas} for ${actual}. ${sigue}`, `${bolas} para ${actual}. ${sigue}`)
    }
  } else {
    siguiente.turno = o
    siguiente.aviso = t(`Turno de ${rival}`, `Next up: ${rival}`, `Vez de ${rival}`)
  }
  if (siguiente.reponerOcho) {
    const aviso = t('La 8 cayó en el saque y vuelve a su lugar.', '8-ball pocketed on the break and respotted.', 'A 8 caiu na saída e voltou ao lugar.')
    siguiente.aviso = `${aviso} ${siguiente.aviso}`
  }
  return siguiente
}
