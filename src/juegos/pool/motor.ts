import { PASO, PUNTO_PIE, PUNTO_SAQUE, RADIO, acomodar, anotar, armarMesa, enMovimiento, golpear, paso, resumenVacio } from './fisica'
import type { Bola, Evento, Resumen } from './fisica'
import { trazarGuia } from './guia'
import type { Guia } from './guia'
import { pensarTiro } from './ia'
import type { Tiro } from './ia'
import { t } from '../../idioma'
import { jugadores, nuevaPartida, objetivos, resolverTiro } from './reglas'
import type { Jugador, Partida } from './reglas'

/**
 * La partida en marcha: la mesa, el turno y en qué momento del tiro está. No
 * sabe de pantallas ni de punteros: `JuegoPool` le pasa lo que hace la gente y
 * lo dibuja `dibujo.ts`.
 */

export type Modo = 'dos' | 'compu'
/** Lo que suena: lo de la mesa, más el taco. */
export type Sonido = Evento | { tipo: 'taco'; fuerza: number }

export type Fase = 'menu' | 'colocar' | 'apuntar' | 'golpe' | 'rodando' | 'pensando' | 'fin'

/** Lo que dura el taco en ir hacia la bola. */
const GOLPE = 0.09
/** El tope de pasos de física por cuadro: si la pestaña se trabó, no se recupera todo de golpe. */
const TOPE_PASOS = Math.round(0.1 / PASO)
/** Los tiempos de la compu: mover la blanca, girar el taco, tirarlo atrás. */
const IA = { mover: 0.5, girar: 0.75, cargar: 0.45, espera: 0.35 }

const suave = (t: number) => t * t * (3 - 2 * t)

function angulosCerca(a: number, b: number) {
  let d = b - a
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d
}

export class Motor {
  bolas: Bola[]
  private azar: () => number
  partida: Partida = nuevaPartida(0)
  modo: Modo | null = null
  fase: Fase = 'menu'
  /** Hacia dónde apunta el taco y con cuánta fuerza, de 0 a 1. */
  angulo = 0
  fuerza = 0
  /** Se está apuntando: se ve la guía. */
  apuntando = false
  /** Quién sacó la última: en la revancha saca el otro. */
  private saco: Jugador = 0
  private reloj = 0
  private acumulado = 0
  private resumen: Resumen = resumenVacio()
  private tiroIA: Tiro | null = null
  private desdeIA = { angulo: 0, x: 0, y: 0 }
  /** Lo que pasó en la mesa desde la última vez que se preguntó: para los sonidos. */
  eventos: Sonido[] = []
  /** Para `useSyncExternalStore`: cambia con la fase y el aviso, que es lo que muestra el HTML. */
  private version = 0
  private oyentes = new Set<() => void>()
  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente)
    return () => void this.oyentes.delete(oyente)
  }
  leerVersion = () => this.version

  private alCambiar() {
    this.version++
    for (const o of this.oyentes) o()
  }

  constructor(azar: () => number = Math.random) {
    this.azar = azar
    this.bolas = armarMesa(azar)
  }

  get nombres(): [string, string] {
    return this.modo === 'compu' ? [t('Vos', 'You', 'Você'), t('Compu', 'CPU', 'CPU')] : jugadores
  }

  get aviso() {
    return this.fase === 'pensando' ? t('La compu piensa...', 'CPU is thinking...', 'CPU pensando...') : this.partida.aviso
  }

  /** Le toca a una persona, en este dispositivo. */
  get humano() {
    return this.modo === 'dos' || this.partida.turno === 0
  }

  get blanca() {
    return this.bolas[0]
  }

  empezar(modo: Modo, empieza: Jugador = 0) {
    this.modo = modo
    this.saco = empieza
    this.bolas = armarMesa(this.azar)
    this.partida = nuevaPartida(empieza)
    const nombre = this.nombres[empieza]
    this.partida.aviso = t(
      `Saca ${nombre}: acomodá la blanca en la cocina`,
      `Break (${nombre}): place the cue ball behind the line`,
      `Saída (${nombre}): ponha a branca atrás da linha`,
    )
    this.fuerza = 0
    this.apuntando = false
    this.angulo = 0
    this.siguienteTurno()
  }

  volverAlMenu() {
    this.fase = 'menu'
    this.alCambiar()
  }

  revancha() {
    if (this.modo) this.empezar(this.modo, this.saco === 0 ? 1 : 0)
  }

  /** Con bola en mano: lleva la blanca a (x, y), o al lugar libre más cercano. */
  colocarBlanca(x: number, y: number) {
    if (this.fase !== 'colocar') return
    const p = acomodar(this.bolas, x, y, this.partida.soloCocina)
    Object.assign(this.blanca, { x: p.x, y: p.y, vx: 0, vy: 0, enMesa: true })
  }

  confirmarBlanca() {
    if (this.fase !== 'colocar') return
    this.fase = 'apuntar'
    this.angulo = this.anguloSugerido()
    if (this.partida.tiros === 0) {
      const nombre = this.nombres[this.partida.turno]
      this.partida.aviso = t(
        `Saca ${nombre}: arrastrá desde la blanca y soltá`,
        `Break (${nombre}): drag from the cue ball and release`,
        `Saída (${nombre}): arraste a partir da branca e solte`,
      )
    }
    this.alCambiar()
  }

  /** Mientras se arrastra: dónde apunta y cuánta fuerza lleva. */
  apuntar(angulo: number, fuerza: number) {
    if (this.fase !== 'apuntar') return
    this.angulo = angulo
    this.fuerza = Math.max(0, Math.min(1, fuerza))
    this.apuntando = true
  }

  soltar() {
    this.apuntando = false
    this.fuerza = 0
  }

  tirar() {
    if (this.fase !== 'apuntar' || this.fuerza <= 0.02) return
    this.fase = 'golpe'
    this.reloj = 0
    this.alCambiar()
  }

  guia(): Guia | null {
    return trazarGuia(this.bolas, this.angulo)
  }

  /** Si la guía muestra un toque que sería falta: lo pinta de otro color. */
  tocaMal(guia: Guia | null) {
    if (!guia || guia.bola === null) return false
    const validas = objetivos(
      this.partida,
      this.bolas.filter((b) => b.enMesa).map((b) => b.id),
    )
    return !validas.includes(guia.bola)
  }

  /** Corre el reloj `dt` segundos. */
  avanzar(dt: number) {
    dt = Math.max(0, Math.min(dt, 0.1))
    this.reloj += dt
    if (this.fase === 'golpe' && this.reloj >= GOLPE) {
      golpear(this.bolas, this.angulo, this.fuerza)
      this.eventos.push({ tipo: 'taco', fuerza: this.fuerza })
      this.resumen = resumenVacio()
      this.apuntando = false
      this.fase = 'rodando'
      this.acumulado = 0
    }
    if (this.fase === 'rodando') this.rodar(dt)
    if (this.fase === 'pensando') this.pensar()
  }

  /** Cuánto se fue el taco hacia atrás: tirado atrás con la fuerza, y a la bola en el golpe. */
  get retroceso() {
    if (this.fase === 'golpe') return this.fuerza * (1 - Math.min(1, this.reloj / GOLPE))
    return this.fuerza
  }

  /** El taco se ve: hay quien apunte. */
  get tacoVisible() {
    return this.blanca.enMesa && (this.fase === 'apuntar' || this.fase === 'golpe' || (this.fase === 'pensando' && this.tiroIA !== null))
  }

  private rodar(dt: number) {
    this.acumulado += dt
    let pasos = Math.min(TOPE_PASOS, Math.floor(this.acumulado / PASO))
    this.acumulado -= pasos * PASO
    const eventos: Evento[] = []
    while (pasos-- > 0 && enMovimiento(this.bolas)) {
      eventos.length = 0
      paso(this.bolas, PASO, eventos)
      anotar(this.resumen, eventos)
      this.eventos.push(...eventos)
    }
    if (!enMovimiento(this.bolas)) this.resolver()
  }

  private resolver() {
    const enMesa = this.bolas.filter((b) => b.enMesa).map((b) => b.id)
    this.partida = resolverTiro(this.partida, this.resumen, enMesa, this.nombres)
    if (this.partida.reponerOcho) {
      const p = acomodar(this.bolas, PUNTO_PIE.x, PUNTO_PIE.y)
      Object.assign(this.bolas[8], { x: p.x, y: p.y, vx: 0, vy: 0, enMesa: true })
    }
    if (this.partida.ganador !== null) {
      this.fase = 'fin'
      this.alCambiar()
      return
    }
    this.siguienteTurno()
  }

  private siguienteTurno() {
    this.fuerza = 0
    this.tiroIA = null
    this.reloj = 0
    if (this.partida.bolaEnMano) {
      const desde = this.blanca.enMesa ? this.blanca : PUNTO_SAQUE
      const p = acomodar(this.bolas, desde.x, desde.y, this.partida.soloCocina)
      Object.assign(this.blanca, { x: p.x, y: p.y, vx: 0, vy: 0, enMesa: true })
    }
    if (!this.humano) this.fase = 'pensando'
    else if (this.partida.bolaEnMano) this.fase = 'colocar'
    else {
      this.fase = 'apuntar'
      this.angulo = this.anguloSugerido()
    }
    this.alCambiar()
  }

  /** Para no arrancar mirando a la pared: hacia la bola propia más cercana. */
  private anguloSugerido() {
    const b = this.blanca
    const validas = objetivos(
      this.partida,
      this.bolas.filter((x) => x.enMesa).map((x) => x.id),
    )
    let mejor = Infinity
    let angulo = this.angulo
    for (const id of validas) {
      const o = this.bolas[id]
      const d = Math.hypot(o.x - b.x, o.y - b.y)
      if (d < mejor && d > RADIO) [mejor, angulo] = [d, Math.atan2(o.y - b.y, o.x - b.x)]
    }
    return angulo
  }

  /** La compu: piensa al principio y después mueve la blanca, gira el taco, lo carga y tira. */
  private pensar() {
    if (!this.tiroIA) {
      this.tiroIA = pensarTiro(this.bolas, this.partida, this.azar)
      this.desdeIA = { angulo: this.angulo, x: this.blanca.x, y: this.blanca.y }
      this.reloj = 0
      this.fuerza = 0
    }
    const tiro = this.tiroIA
    let t = this.reloj - IA.espera
    if (tiro.blanca) {
      const k = suave(Math.max(0, Math.min(1, t / IA.mover)))
      this.blanca.x = this.desdeIA.x + (tiro.blanca.x - this.desdeIA.x) * k
      this.blanca.y = this.desdeIA.y + (tiro.blanca.y - this.desdeIA.y) * k
      t -= IA.mover
    }
    const giro = suave(Math.max(0, Math.min(1, t / IA.girar)))
    this.angulo = this.desdeIA.angulo + angulosCerca(this.desdeIA.angulo, tiro.angulo) * giro
    this.apuntando = giro > 0
    t -= IA.girar
    this.fuerza = tiro.fuerza * suave(Math.max(0, Math.min(1, t / IA.cargar)))
    if (t >= IA.cargar) {
      this.angulo = tiro.angulo
      this.fuerza = tiro.fuerza
      if (tiro.blanca) Object.assign(this.blanca, tiro.blanca)
      this.fase = 'golpe'
      this.reloj = 0
      this.alCambiar()
    }
  }
}
