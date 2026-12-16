import { puestosCuarto as puestos } from './estudio'
import { team } from '../data/team'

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
 * `data/team.ts`.
 *
 * Mientras falten modelos hay más lugares que gente, así que se ocupan los que
 * alcancen y los demás quedan vacíos. Un estudio con dos personas y dos
 * rincones libres se lee bien; lo que no se leería es alguien plantado sin modelo.
 */
export const reparto = (() => {
  const gente = mezclar(team.filter((m) => m.modelPath && !m.modelPending))
  return mezclar(puestos)
    .slice(0, gente.length)
    .map((puesto, i) => ({ puesto, datos: gente[i] }))
})()

