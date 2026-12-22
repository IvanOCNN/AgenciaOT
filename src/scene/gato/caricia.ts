import { DURACION, estadoDelGato, FUNDIDO } from './recorrido'
import type { Capa, Horario } from './recorrido'

// La vuelta conserva el tiempo de la pisada. La caricia tiene su propio
// reloj y se puede deshacer a mitad del gesto, incluso al despertarlo.
const suave = (x: number) => x * x * (3 - 2 * x)
const capa = (clip: Capa['clip'], tiempo: number, peso = 1): Capa => ({ clip, tiempo, peso })

function haciaSentado(inicial: Capa) {
  switch (inicial.clip) {
    case 'sentado':
    case 'lamerse':
      return { clip: 'sentado', desde: 0, hasta: 0 } as const
    case 'durmiendo':
    case 'acostarse':
      return { clip: 'acostarse', desde: inicial.clip === 'acostarse' ? inicial.tiempo : DURACION.acostarse, hasta: 0 } as const
    default:
      return { clip: 'sentarse', desde: inicial.clip === 'sentarse' ? inicial.tiempo : 0, hasta: DURACION.sentarse } as const
  }
}

export function paseo(horario: Horario, inicio: number, fijo: number | null = null) {
  let tiempo = fijo ?? inicio
  let activo = false
  let progreso = 0
  let aseo = 0
  return {
    get activo() { return activo },
    tocar() {
      activo = !activo
      // Al retomar un lamido que todavía se está fundiendo, conservar
      // su fase. Sólo empezar de cero si ya llegó al último cuadro.
      if (activo && aseo === DURACION.lamerse) aseo = 0
    },
    avanzar(dt: number) {
      if (!activo && progreso === 0) {
        if (fijo === null) tiempo += dt
        return estadoDelGato(horario, tiempo)
      }
      const e = estadoDelGato(horario, tiempo)
      const principal = e.capas.reduce((a, b) => a.peso > b.peso ? a : b)
      const { clip, desde, hasta } = haciaSentado(principal)
      const duracion = Math.abs(hasta - desde)
      const entrada = FUNDIDO + duracion
      const faltaParaSentarse = Math.max(0, entrada - progreso)
      progreso = Math.min(entrada + FUNDIDO, Math.max(0, progreso + (activo ? dt : -dt)))
      if (progreso < entrada) aseo = 0
      if (!progreso) return e
      const u = Math.max(0, progreso - FUNDIDO)
      const t = desde + Math.sign(hasta - desde) * Math.min(u, duracion)
      const quieto = { ...e, velocidad: 0 }
      if (progreso < FUNDIDO) {
        const peso = suave(progreso / FUNDIDO)
        // Un AnimationAction sólo tiene un tiempo. Al pausar en medio de
        // sentarse conservar la fase, sin superponer otra copia del clip.
        const capas = e.capas.map(c => ({ ...c, peso: c.peso * (1 - peso) }))
        const misma = capas.find(c => c.clip === clip)
        if (misma) misma.peso += peso
        else capas.push(capa(clip, desde, peso))
        return { ...quieto, capas }
      }
      if (progreso < entrada) return { ...quieto, capas: [capa(clip, t)] }
      const peso = suave((progreso - entrada) / FUNDIDO)
      // Una sola pasada. El reloj del gesto sigue aunque el maullido se
      // corte, esté silenciado o el gato quede fuera de la cámara.
      aseo = Math.min(aseo + Math.max(0, dt - faltaParaSentarse), DURACION.lamerse)
      if (activo && aseo === DURACION.lamerse) {
        activo = false
        if (fijo === null && e.parada !== null) {
          // Si lo despertamos, se levanta en vez de volver a dormirse.
          // El final de la parada tiene la misma posición y el mismo rumbo.
          tiempo = horario.salidas[e.parada] - FUNDIDO
          progreso = FUNDIDO + DURACION.sentarse + FUNDIDO
        }
      }
      return { ...quieto, capas: [capa('lamerse', aseo, peso), capa(clip, hasta, 1 - peso)] }
    },
  }
}
