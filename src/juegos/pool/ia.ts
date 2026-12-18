import { ALTO, LINEA_COCINA, PUNTO_PIE, PUNTO_SAQUE, RADIO, TRONERAS, copiar, golpear, lugarLibre, simular } from './fisica'
import type { Bola } from './fisica'
import { objetivos, resolverTiro } from './reglas'
import type { Partida } from './reglas'

/**
 * La compu: busca, para cada bola suya y cada tronera, el tiro de "bola
 * fantasma" que la mete; descarta los tapados y los cortes muy finos, prueba
 * los mejores en la física de verdad y se queda con el que más le conviene.
 * Después le suma un error, para que se pueda perder contra ella.
 */

export interface Tiro {
  angulo: number
  fuerza: number
  /** Con bola en mano: dónde pone la blanca antes de tirar. */
  blanca?: { x: number; y: number }
}

export interface OpcionesIA {
  /** El desvío del ángulo, en radianes (una desviación típica). */
  errorAngulo?: number
  /** El desvío de la fuerza, en proporción. */
  errorFuerza?: number
  /** Cuántos candidatos se prueban en la física. */
  pruebas?: number
}

interface Candidato {
  blanca: { x: number; y: number }
  angulo: number
  fuerza: number
  puntaje: number
}

/** Una normal con media 0 y desviación 1, con el `azar` que nos den. */
function normal(azar: () => number) {
  const u = Math.max(1e-9, azar())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * azar())
}

/** Si alguna bola, salvo las de `ignorar`, se cruza en el camino de (ax, ay) a (bx, by). */
function tapado(bolas: Bola[], ax: number, ay: number, bx: number, by: number, ignorar: number[]) {
  const dx = bx - ax
  const dy = by - ay
  const largo2 = dx * dx + dy * dy || 1
  for (const b of bolas) {
    if (!b.enMesa || ignorar.includes(b.id)) continue
    const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / largo2))
    const px = ax + t * dx - b.x
    const py = ay + t * dy - b.y
    if (px * px + py * py < (2 * RADIO - 1) ** 2) return true
  }
  return false
}

/** Los tiros directos a tronera desde `blanca`, con su puntaje geométrico. */
function directos(bolas: Bola[], blanca: { x: number; y: number }, blancos: number[]): Candidato[] {
  const salida: Candidato[] = []
  for (const id of blancos) {
    const b = bolas.find((x) => x.id === id)
    if (!b || !b.enMesa) continue
    TRONERAS.forEach((t, i) => {
      const ux0 = t.x - b.x
      const uy0 = t.y - b.y
      const hasta = Math.hypot(ux0, uy0)
      const ux = ux0 / hasta
      const uy = uy0 / hasta
      // A las del medio se entra de frente o casi: de costado pega en la punta de la banda.
      if ((i === 1 || i === 4) && Math.abs(uy) < 0.55) return
      const gx = b.x - ux * 2 * RADIO
      const gy = b.y - uy * 2 * RADIO
      const ax = gx - blanca.x
      const ay = gy - blanca.y
      const distancia = Math.hypot(ax, ay)
      if (distancia < 1) return
      const corte = (ax * ux + ay * uy) / distancia
      if (corte < 0.3) return
      if (tapado(bolas, blanca.x, blanca.y, gx, gy, [0, id])) return
      if (tapado(bolas, b.x, b.y, t.x, t.y, [0, id])) return
      const recorrido = distancia + hasta / corte
      salida.push({
        blanca,
        angulo: Math.atan2(ay, ax),
        fuerza: Math.max(0.28, Math.min(0.92, 0.18 + recorrido / 1500)),
        puntaje: (corte * corte) / (1 + recorrido / 700),
      })
    })
  }
  return salida
}

/** Dónde poner la blanca con bola en mano: detrás de cada bola, mirando a cada tronera. */
function lugaresParaLaBlanca(bolas: Bola[], partida: Partida, blancos: number[]) {
  const lugares: { x: number; y: number }[] = []
  for (const id of blancos) {
    const b = bolas.find((x) => x.id === id)
    if (!b || !b.enMesa) continue
    for (const t of TRONERAS) {
      const ux0 = b.x - t.x
      const uy0 = b.y - t.y
      const l = Math.hypot(ux0, uy0)
      for (const atras of [110, 200]) {
        const x = b.x + (ux0 / l) * atras
        const y = b.y + (uy0 / l) * atras
        if (lugarLibre(bolas, x, y, partida.soloCocina)) lugares.push({ x, y })
      }
    }
  }
  return lugares
}

/** Cuánto le conviene a quien tira lo que dejó el tiro, mirado en la física. */
function valorar(bolas: Bola[], partida: Partida, c: Candidato) {
  const prueba = copiar(bolas)
  const blanca = prueba.find((b) => b.id === 0)!
  blanca.x = c.blanca.x
  blanca.y = c.blanca.y
  blanca.enMesa = true
  golpear(prueba, c.angulo, c.fuerza)
  const resumen = simular(prueba, 480 * 15)
  const enMesa = prueba.filter((b) => b.enMesa).map((b) => b.id)
  const despues = resolverTiro(partida, resumen, enMesa)
  const yo = partida.turno
  if (despues.ganador !== null) return despues.ganador === yo ? 1000 : -1000
  if (despues.bolaEnMano) return -50
  const sigo = despues.turno === yo
  return (sigo ? 100 : 0) + resumen.metidas.length * 5 + c.puntaje * 10
}

export function pensarTiro(bolas: Bola[], partida: Partida, azar: () => number = Math.random, opciones: OpcionesIA = {}): Tiro {
  const { errorAngulo = 0.012, errorFuerza = 0.06, pruebas = 10 } = opciones
  const blanca = bolas.find((b) => b.id === 0)!
  const enMesa = bolas.filter((b) => b.enMesa).map((b) => b.id)

  // El saque: desde la cocina, a la punta del triángulo y a fondo.
  if (partida.tiros === 0) {
    const desde = { x: Math.min(PUNTO_SAQUE.x, LINEA_COCINA - RADIO), y: ALTO / 2 + (azar() - 0.5) * 60 }
    const angulo = Math.atan2(PUNTO_PIE.y - desde.y, PUNTO_PIE.x - desde.x) + normal(azar) * errorAngulo * 0.5
    return { angulo, fuerza: 1, blanca: desde }
  }

  const blancos = objetivos(partida, enMesa)
  const desde = partida.bolaEnMano ? [{ x: blanca.x, y: blanca.y }, ...lugaresParaLaBlanca(bolas, partida, blancos)] : [{ x: blanca.x, y: blanca.y }]
  // Si la blanca no está en la mesa (cayó), se prueba desde donde se la va a poner.
  const candidatos = desde
    .filter((p) => !partida.bolaEnMano || lugarLibre(bolas, p.x, p.y, partida.soloCocina))
    .flatMap((p) => directos(bolas, p, blancos))
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, pruebas)

  // Sin tiro limpio: a la bola propia más cercana, con varias fuerzas, y que no sea falta.
  if (candidatos.length === 0) {
    const origen = desde[0]
    for (const id of blancos) {
      const b = bolas.find((x) => x.id === id)!
      const base = Math.atan2(b.y - origen.y, b.x - origen.x)
      for (const desvio of [0, -0.05, 0.05]) {
        for (const fuerza of [0.4, 0.65]) candidatos.push({ blanca: origen, angulo: base + desvio, fuerza, puntaje: 0 })
      }
    }
  }

  let mejor = candidatos[0] ?? { blanca: desde[0], angulo: azar() * Math.PI * 2, fuerza: 0.5, puntaje: 0 }
  let mejorValor = -Infinity
  for (const c of candidatos.slice(0, Math.max(pruebas, 12))) {
    const v = valorar(bolas, partida, c)
    if (v > mejorValor) [mejor, mejorValor] = [c, v]
  }

  return {
    angulo: mejor.angulo + normal(azar) * errorAngulo,
    fuerza: Math.max(0.15, Math.min(1, mejor.fuerza * (1 + normal(azar) * errorFuerza))),
    blanca: partida.bolaEnMano ? mejor.blanca : undefined,
  }
}
