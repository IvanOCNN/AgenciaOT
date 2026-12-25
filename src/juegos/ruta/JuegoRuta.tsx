import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PointerEvent as PointerReact, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../idioma'
import { esperarLetra } from '../../scene/pantallas/pincel'
import { cerrarRuta } from './abierto'
import { cronometro, tiemposDeVuelta } from './carrera'
import { dibujar } from './dibujo'
import { Partida, type Mando } from './partida'
import { apagar, sonar, zumbar } from './sonido'
import { calcularVista, type Vista } from './vista'
import { devolverFoco } from '../foco'

/** La carrera sigue aunque se cierre: al volver al monitor, está en pausa donde quedó. */
let guardada: Partida | null = null
const laPartida = () => (guardada ??= new Partida())

const LETRA = { fontFamily: '"Taragui Pantallas", monospace' }
const BOTON =
  'border border-brand-hair bg-black/70 px-4 py-2.5 text-[16px] leading-none text-brand-cream transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft'
const MANDO =
  'pointer-events-auto flex h-20 w-20 items-center justify-center border border-brand-cream/30 bg-black/45 text-[28px] text-brand-cream/85 active:bg-brand-green-soft/30'

const TECLAS: Record<string, Mando> = {
  ArrowLeft: 'izq',
  a: 'izq',
  A: 'izq',
  ArrowRight: 'der',
  d: 'der',
  D: 'der',
  ArrowUp: 'acelera',
  w: 'acelera',
  W: 'acelera',
  ArrowDown: 'frena',
  s: 'frena',
  S: 'frena',
}

const vistaDeLaVentana = () => calcularVista(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1)
const conDedo = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const ordinal = (n: number) => `${n}${t('º', n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th', 'º')}`
const pausa = t('Pausa', 'Paused', 'Pausa')
const freno = t('FRENO', 'BRAKE', 'FREIO')
/** Los mandos que se dibujan detrás del menú. */
const MUESTRA = { doblar: 0, acelera: true, frena: false }

/**
 * RUTA 12, el juego de la PC gamer de Nilo, encima de todo: un lienzo apaisado
 * con la ruta y en HTML lo que se toca. Se carga perezoso, recién cuando
 * alguien toca el monitor o la señal de Gamer. Ver `specs/ruta.md`.
 */
export default function JuegoRuta() {
  const partida = laPartida()
  useSyncExternalStore(partida.suscribir, partida.leerVersion)
  const [vista, setVista] = useState<Vista>(vistaDeLaVentana)
  const [dedo, setDedo] = useState(conDedo)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const raiz = useRef<HTMLDivElement>(null)
  const vistaActual = useRef(vista)
  const dedoActual = useRef(dedo)

  useEffect(() => {
    vistaActual.current = vista
  }, [vista])

  useEffect(() => {
    partida.usarDedo(dedo)
    dedoActual.current = dedo
  }, [dedo, partida])

  useEffect(() => {
    const ventana = window as unknown as Record<string, unknown>
    ventana.__juegoRuta = { partida }
    return () => void delete ventana.__juegoRuta
  }, [partida])

  useEffect(() => {
    const medir = () => setVista(vistaDeLaVentana())
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])

  // El bucle: la carrera avanza con el reloj de la pantalla y se dibuja.
  useEffect(() => {
    const g = lienzo.current?.getContext('2d')
    if (!g) return
    esperarLetra(() => {})
    let antes = performance.now()
    let cuadro = 0
    const vuelta = (ahora: number) => {
      const dt = Math.min(0.1, (ahora - antes) / 1000)
      antes = ahora
      const eventos = partida.avanzar(dt)
      if (eventos.length) sonar(eventos)
      zumbar(partida.fase === 'carrera' ? partida.carrera.yo.v : null)
      const v = vistaActual.current
      dibujar(g, v, partida.enPantalla, partida.fase === 'menu' ? MUESTRA : partida.mandos, partida.fase !== 'menu', partida.aceleraSolo)
      cuadro = requestAnimationFrame(vuelta)
    }
    cuadro = requestAnimationFrame(vuelta)
    return () => {
      cancelAnimationFrame(cuadro)
      apagar()
    }
  }, [partida])

  // Abierto: la página no se mueve debajo, el foco entra y al cerrar se pausa.
  useEffect(() => {
    const html = document.documentElement
    const antes = html.style.overflow
    html.style.overflow = 'hidden'
    const sitio = document.getElementById('root')
    if (sitio) sitio.inert = true
    ;(raiz.current?.querySelector<HTMLButtonElement>('[data-primero]') ?? raiz.current)?.focus({ preventScroll: true })
    return () => {
      html.style.overflow = antes
      if (sitio) sitio.inert = false
      guardada?.pausar()
      guardada?.soltarTodo()
      devolverFoco('ruta-oferta')
    }
  }, [])

  // Al cambiar de pantalla, el foco va al primer botón: si no, se cae a <body>.
  useEffect(() => {
    ;(raiz.current?.querySelector<HTMLButtonElement>('[data-primero]') ?? raiz.current)?.focus({ preventScroll: true })
  }, [partida.fase])

  useEffect(() => {
    const abajo = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        cerrarRuta()
        return
      }
      if (e.key === 'Tab') {
        const botones = [...(raiz.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
        if (botones.length === 0) return
        const i = botones.indexOf(document.activeElement as HTMLButtonElement)
        e.preventDefault()
        if (i < 0) botones[e.shiftKey ? botones.length - 1 : 0].focus()
        else botones[(i + (e.shiftKey ? -1 : 1) + botones.length) % botones.length].focus()
        return
      }
      const mando = TECLAS[e.key]
      if (mando && partida.fase === 'carrera') {
        e.preventDefault()
        if (dedoActual.current) setDedo(false)
        partida.apretar(`tecla:${e.key.toLowerCase()}`, mando)
        return
      }
      // Enter sobre un botón es del botón; si no, hace lo de la pantalla.
      if (e.key === 'Enter' && !e.repeat && !(document.activeElement instanceof HTMLButtonElement)) {
        if (partida.fase === 'pausa') partida.seguir()
        else if (partida.fase === 'menu' || partida.fase === 'fin') partida.correr()
        return
      }
      if ((e.key === 'p' || e.key === 'P') && !e.repeat) {
        if (partida.fase === 'carrera') partida.pausar()
        else partida.seguir()
      }
    }
    const arriba = (e: KeyboardEvent) => {
      const mando = TECLAS[e.key]
      if (!mando) return
      partida.soltar(`tecla:${e.key.toLowerCase()}`)
    }
    // Si la ventana pierde el foco, una tecla apretada no queda pegada.
    // Y la carrera se pausa: sin mandos, el auto se iría al pasto.
    const suelta = () => {
      partida.soltarTodo()
      partida.pausar()
    }
    window.addEventListener('keydown', abajo, true)
    window.addEventListener('keyup', arriba, true)
    window.addEventListener('blur', suelta)
    return () => {
      window.removeEventListener('keydown', abajo, true)
      window.removeEventListener('keyup', arriba, true)
      window.removeEventListener('blur', suelta)
    }
  }, [partida])

  const tocar = (mando: Mando) => ({
    onPointerDown: (e: PointerReact<HTMLButtonElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      partida.apretar(`dedo:${e.pointerId}`, mando)
      if (e.pointerType === 'touch' && !dedo) setDedo(true)
    },
    onPointerUp: (e: PointerReact<HTMLButtonElement>) => partida.soltar(`dedo:${e.pointerId}`),
    onPointerCancel: (e: PointerReact<HTMLButtonElement>) => partida.soltar(`dedo:${e.pointerId}`),
    onLostPointerCapture: (e: PointerReact<HTMLButtonElement>) => partida.soltar(`dedo:${e.pointerId}`),
  })

  const { fase, carrera } = partida
  const total = carrera.vueltas.at(-1) ?? 0
  const mejorVuelta = Math.min(...tiemposDeVuelta(carrera))
  const puesto = ordinal(carrera.final ?? 8)
  const llegada = t(`Llegaste ${puesto}`, `You finished ${puesto}`, `Você ficou em ${puesto}`)
  const escalaCss = vista.escala / (window.devicePixelRatio || 1)

  let tapa: ReactNode = null
  if (fase === 'menu')
    tapa = (
      <>
        <h2 className="text-[40px] leading-none text-[#ffd23f]">RUTA 12</h2>
        <p className="max-w-[30rem] text-[16px] leading-tight text-brand-cream/80">
          {t(
            'Carrera de noche y con lluvia por la ruta que une Corrientes y Misiones. Tres vueltas, ocho autos.',
            'Race through the rain at night on the highway between Corrientes and Misiones. Three laps, eight cars.',
            'Corra à noite, na chuva, pela rodovia que liga Corrientes a Misiones. Três voltas, oito carros.',
          )}
        </p>
        <button type="button" data-primero="" className={BOTON} style={LETRA} onClick={() => partida.correr()}>
          {t('Correr', 'Race', 'Correr')} <span aria-hidden="true">[Enter]</span>
        </button>
        {partida.mejor !== null && <p className="text-[16px] text-brand-cream/70">{t('Mejor tiempo', 'Best time', 'Melhor tempo')}: {cronometro(partida.mejor)}</p>}
        <p className="max-w-[30rem] text-[16px] leading-snug text-brand-cream/60">
          {dedo
            ? t(
                `Acelera solo. Tocá ◀ ▶ para doblar y ${freno} para frenar.`,
                `Auto-accelerate is on. Tap ◀ ▶ to steer and ${freno} to slow down.`,
                `Aceleração automática. Toque em ◀ ▶ para virar e em ${freno} para frear.`,
              )
            : t(
                '← → doblar · ↑ acelerar · ↓ frenar · P pausa',
                '← → steer · ↑ accelerate · ↓ brake · P pause',
                '← → virar · ↑ acelerar · ↓ frear · P pausar',
              )}
        </p>
      </>
    )
  else if (fase === 'pausa')
    tapa = (
      <>
        <h2 className="text-[32px] leading-none text-brand-cream">{pausa}</h2>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" data-primero="" className={BOTON} style={LETRA} onClick={() => partida.seguir()}>
            {t('Seguir', 'Resume', 'Continuar')} <span aria-hidden="true">[Enter]</span>
          </button>
          <button type="button" className={BOTON} style={LETRA} onClick={() => partida.correr()}>
            {t('Largar de nuevo', 'Restart race', 'Recomeçar')}
          </button>
        </div>
      </>
    )
  else if (fase === 'fin')
    tapa = (
      <>
        <h2 className="text-[40px] leading-none text-brand-green-soft">{carrera.final === 1 ? t('¡Ganaste!', 'You won!', 'Você venceu!') : llegada}</h2>
        <p className="text-[16px] leading-tight text-brand-cream/80">
          {t('Tiempo', 'Time', 'Tempo')} {cronometro(total)} · {t('mejor vuelta', 'best lap', 'melhor volta')} {cronometro(mejorVuelta)}
        </p>
        {partida.record && <p className="text-[16px] text-[#ffd23f]">{t('¡Nuevo mejor tiempo!', 'New best time!', 'Novo recorde pessoal!')}</p>}
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" data-primero="" className={BOTON} style={LETRA} onClick={() => partida.correr()}>
            {t('Otra carrera', 'Race again', 'Correr de novo')} <span aria-hidden="true">[Enter]</span>
          </button>
          <button type="button" className={BOTON} style={LETRA} onClick={() => partida.aMenu()}>
            {t('Menú', 'Menu', 'Menu')}
          </button>
        </div>
      </>
    )

  return createPortal(
    <div
      ref={raiz}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('RUTA 12: carreras', 'RUTA 12: racing', 'RUTA 12: corrida')}
      className="fixed inset-0 z-[60] flex touch-none select-none items-center justify-center bg-[#07041a] outline-none"
    >
      <canvas ref={lienzo} width={vista.ancho} height={vista.alto} style={{ width: vista.anchoCss, height: vista.altoCss, imageRendering: 'pixelated' }} aria-hidden="true" />

      <button
        type="button"
        onClick={cerrarRuta}
        className="absolute left-1/2 top-3 z-10 -translate-x-1/2 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)] hover:text-brand-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
        // El tablero está centrado en vertical, pero los menús ocupan toda la pantalla.
        style={{ top: tapa ? 12 : Math.max(8, (window.innerHeight - vista.altoCss) / 2) + 15 * escalaCss }}
      >
        {t('Salir', 'Exit', 'Sair')} <span aria-hidden="true">[Esc]</span>
      </button>

      {tapa && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center-safe gap-5 overflow-y-auto bg-black/70 px-6 pt-10 pb-4 text-center"
          style={LETRA}
        >
          {tapa}
        </div>
      )}

      {fase === 'carrera' && dedo && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4" style={LETRA}>
          <div className="flex gap-3">
            <button type="button" aria-label={t('Doblar a la izquierda', 'Steer left', 'Virar à esquerda')} className={MANDO} {...tocar('izq')}>
              ◀
            </button>
            <button type="button" aria-label={t('Doblar a la derecha', 'Steer right', 'Virar à direita')} className={MANDO} {...tocar('der')}>
              ▶
            </button>
          </div>
          <button type="button" className={`${MANDO} w-28 text-[16px]`} {...tocar('frena')}>
            {freno}
          </button>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {fase === 'fin' ? `${llegada} ${t('de', 'out of', 'de')} 8` : fase === 'pausa' ? pausa : ''}
      </p>
    </div>,
    document.body,
  )
}
