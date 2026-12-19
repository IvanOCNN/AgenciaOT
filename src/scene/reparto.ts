import { puestosCuarto as puestos } from './estudio'
import type { Puesto } from './puestos'
import { team } from '../data/team'
import type { TeamMember } from '../data/team'

/**
 * Reparte al azar, sin repetir. Fisher-Yates de toda la vida.
 *
 * Sobre una copia: `puestos` y `team` son datos del módulo y los lee medio
 * proyecto, incluido el diagnóstico. Barajar el original los dejaría en un
 * orden distinto en cada carga y cualquier medida que se apoye en ese orden
 * pasaría a mentir.
 */
function mezclar<T>(lista: readonly T[]): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

/**
 * Quién va en cada lugar. `pedido` fija los que nombra y el resto se sortea:
 * `sillon:fabricio,gamer:nilo`, con el puesto con o sin `puesto_`. Un par que
 * no existe o que repite a alguien se saltea.
 */
export function repartir(gente: readonly TeamMember[], lugares: readonly Puesto[], pedido?: string | null) {
  const fijos: { puesto: Puesto; datos: TeamMember }[] = []
  for (const par of (pedido ?? '').split(',')) {
    const [lugar, quien] = par.split(':').map((s) => s.trim())
    const puesto = lugares.find((p) => p.id === lugar || p.id === `puesto_${lugar}`)
    const datos = gente.find((m) => m.id === quien)
    if (!puesto || !datos || fijos.some((f) => f.puesto === puesto || f.datos === datos)) continue
    fijos.push({ puesto, datos })
  }
  const libres = mezclar(gente.filter((m) => !fijos.some((f) => f.datos === m)))
  const resto = mezclar(lugares.filter((p) => !fijos.some((f) => f.puesto === p)))
    .slice(0, libres.length)
    .map((puesto, i) => ({ puesto, datos: libres[i] }))
  return [...fijos, ...resto]
}

/**
 * Quién está en cada lugar, sorteado.
 *
 * **Se sortea una sola vez por carga de página, y vive afuera de React a
 * propósito.** En desarrollo StrictMode monta, desmonta y vuelve a montar el
 * árbol; con el sorteo adentro del componente, la gente se cambiaba de puesto
 * en el remonte y parecía un error de posicionamiento. Es el mismo motivo por
 * el que `entrada.terminado` vive fuera de React.
 *
 * Que cualquiera pueda estar en cualquier puesto es posible porque las cuatro
 * poses son archivos compartidos sobre el mismo esqueleto: ver `POSES` en
 * `data/team.ts`. Quien tiene un clip propio para su puesto usa ése.
 *
 * Mientras falten modelos hay más lugares que gente, así que se ocupan los que
 * alcancen y los demás quedan vacíos. Un estudio con dos personas y dos
 * rincones libres se lee bien; lo que no se leería es alguien plantado sin modelo.
 *
 * `?reparto=sillon:fabricio` fija a alguien en un puesto, para las capturas.
 */
export const reparto = repartir(
  team.filter((m) => m.modelPath && !m.modelPending),
  puestos,
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('reparto'),
)
