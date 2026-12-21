import { avanzar, nuevaCarrera, piloto, type Carrera, type Evento, type Mandos } from './carrera'

/**
 * Lo que rodea a una carrera: el menú con una carrera de muestra detrás, la
 * pausa, el final y el mejor tiempo. El HTML se suscribe; el lienzo lee.
 */

export type Fase = 'menu' | 'carrera' | 'pausa' | 'fin'
export type Mando = 'izq' | 'der' | 'acelera' | 'frena'

/** Lo que se ve la llegada antes de los resultados. */
const FESTEJO = 2.5
/** Cuánto tarda el volante en ir de lado a lado con teclas: si no, el auto salta. */
const VOLANTE = 6
const CLAVE_MEJOR = 'ruta12-mejor'

function leerMejor(): number | null {
  try {
    const v = Number(localStorage.getItem(CLAVE_MEJOR))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

export class Partida {
  fase: Fase = 'menu'
  carrera: Carrera = nuevaCarrera()
  /** La de muestra, detrás del menú: la maneja el piloto. */
  muestra: Carrera = nuevaCarrera()
  /** Lo que piden las teclas o los botones; el volante va de a poco hacia ahí. */
  pedido: Mandos = { doblar: 0, acelera: false, frena: false }
  /** Con el dedo se acelera solo. */
  aceleraSolo = false
  mandos: Mandos = { doblar: 0, acelera: false, frena: false }
  mejor: number | null = leerMejor()
  /** Si la última carrera bajó el mejor tiempo. */
  record = false
  private apretados = new Map<string, Mando>()
  private festejo = 0
  private version = 0
  private oyentes = new Set<() => void>()

  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente)
    return () => void this.oyentes.delete(oyente)
  }
  leerVersion = () => this.version

  private avisar() {
    this.version++
    for (const o of this.oyentes) o()
  }

  /** La carrera que se ve: la de verdad o, en el menú, la de muestra. */
  get enPantalla() {
    return this.fase === 'menu' ? this.muestra : this.carrera
  }

  correr() {
    // Un dedo que quedó sobre un botón que se fue no arranca la carrera nueva doblando.
    this.soltarTodo()
    this.carrera = nuevaCarrera()
    this.festejo = 0
    this.record = false
    this.fase = 'carrera'
    this.avisar()
  }

  pausar() {
    if (this.fase !== 'carrera') return
    this.fase = 'pausa'
    this.avisar()
  }

  seguir() {
    if (this.fase !== 'pausa') return
    this.fase = 'carrera'
    this.avisar()
  }

  aMenu() {
    this.fase = 'menu'
    this.avisar()
  }

  /** Con el dedo se acelera solo. */
  usarDedo(si: boolean) {
    this.aceleraSolo = si
  }

  /** Una tecla o un dedo (`fuente`) aprieta un mando; sigue hasta que se suelta lo último. */
  apretar(fuente: string, mando: Mando) {
    this.apretados.set(fuente, mando)
    this.pedir()
  }

  soltar(fuente: string) {
    if (this.apretados.delete(fuente)) this.pedir()
  }

  /** Suelta todo: al cerrar o al perder el foco no queda nada apretado. */
  soltarTodo() {
    this.apretados.clear()
    this.pedir()
    this.mandos = { ...this.pedido }
  }

  private pedir() {
    const hay = (m: Mando) => [...this.apretados.values()].includes(m)
    this.pedido = { doblar: (hay('der') ? 1 : 0) - (hay('izq') ? 1 : 0), acelera: hay('acelera'), frena: hay('frena') }
  }

  avanzar(dt: number): Evento[] {
    const h = Math.min(0.1, Math.max(0, dt))
    if (this.fase === 'menu') {
      avanzar(this.muestra, () => piloto(this.muestra, 0.25), h)
      if (this.muestra.fase === 'llegada') this.muestra = nuevaCarrera()
      return []
    }
    if (this.fase !== 'carrera') return []

    const objetivo = Math.max(-1, Math.min(1, this.pedido.doblar))
    this.mandos.acelera = this.pedido.acelera || (this.aceleraSolo && !this.pedido.frena)
    this.mandos.frena = this.pedido.frena

    const eventos = avanzar(this.carrera, (paso) => {
      const d = objetivo - this.mandos.doblar
      this.mandos.doblar += Math.sign(d) * Math.min(Math.abs(d), VOLANTE * paso)
      return this.mandos
    }, h)
    if (this.carrera.fase === 'llegada') {
      this.festejo += h
      if (this.festejo >= FESTEJO) this.terminar()
    }
    return eventos
  }

  private terminar() {
    const total = this.carrera.vueltas.at(-1) ?? 0
    if (total > 0 && (this.mejor === null || total < this.mejor)) {
      this.mejor = total
      this.record = true
      try {
        localStorage.setItem(CLAVE_MEJOR, String(total))
      } catch {
        // Sin almacenamiento, el récord dura lo que la pestaña.
      }
    }
    this.soltarTodo()
    this.fase = 'fin'
    this.avisar()
  }
}
