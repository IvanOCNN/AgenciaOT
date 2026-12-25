import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PointerEvent as PointerReact } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../idioma'
import { cerrarPool } from './abierto'
import { apuntarDesdeArrastre } from './apuntado'
import { cargarLetra, dibujar } from './dibujo'
import { RADIO } from './fisica'
import { Motor } from './motor'
import type { Modo } from './motor'
import { sonar } from './sonido'
import { aBufer, aMesa, calcularVista } from './vista'
import type { Vista } from './vista'
import { devolverFoco } from '../foco'

/** La partida sigue aunque se cierre: al volver a la mesa, está como quedó. */
let guardado: Motor | null = null
const elMotor = () => (guardado ??= new Motor())

/** Cuánto hay que arrastrar para tirar a fondo, en píxeles CSS. */
const tironMaximo = () => Math.max(110, Math.min(220, 0.28 * Math.min(window.innerWidth, window.innerHeight)))
/** Hasta qué distancia de la blanca se la agarra, en píxeles CSS: un dedo es grueso. */
const AGARRE_CSS = 30
/** Grados por toque de flecha; con Mayúscula, el ajuste fino. */
const GIRO_TECLA = (1.5 * Math.PI) / 180
const GIRO_FINO = (0.2 * Math.PI) / 180

const LETRA_DOM = { fontFamily: '"Taragui Pool", monospace' }
const BOTON =
  'border border-brand-hair bg-black/70 px-4 py-2.5 text-[16px] leading-none text-brand-cream transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft'

const vistaDeLaVentana = () => calcularVista(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1)

/**
 * El pool, encima de todo: un lienzo del tamaño de la ventana con la mesa
 * vista desde arriba, y en HTML lo que se toca (salir, el menú, "listo").
 * Se carga perezoso, recién cuando alguien toca la mesa. Ver `specs/pool.md`.
 */
export default function JuegoPool() {
  const motor = elMotor()
  // El HTML sigue al motor: la fase y el aviso.
  useSyncExternalStore(motor.suscribir, motor.leerVersion)
  const [vista, setVista] = useState<Vista>(vistaDeLaVentana)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const raiz = useRef<HTMLDivElement>(null)
  const vistaActual = useRef(vista)
  const arrastre = useRef<{ tipo: 'blanca' | 'taco'; id: number; x0: number; y0: number } | null>(null)


  useEffect(() => {
    vistaActual.current = vista
    // Para `scripts/ver-pool.mjs`: el motor, y dónde cae un punto de la mesa en pantalla.
    const ventana = window as unknown as Record<string, unknown>
    ventana.__juegoPool = {
      motor,
      enPantalla: (x: number, y: number) => {
        const r = lienzo.current!.getBoundingClientRect()
        const [bx, by] = aBufer(vista, x, y)
        return { x: r.left + (bx / vista.ancho) * r.width, y: r.top + (by / vista.alto) * r.height }
      },
    }
    return () => void delete ventana.__juegoPool
  }, [vista, motor])

  useEffect(() => {
    const medir = () => setVista(vistaDeLaVentana())
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])

  // El bucle: el motor avanza con el reloj de la pantalla y se dibuja.
  useEffect(() => {
    const g = lienzo.current?.getContext('2d')
    if (!g) return
    void cargarLetra()
    let antes = performance.now()
    let cuadro = 0
    const vuelta = (ahora: number) => {
      motor.avanzar((ahora - antes) / 1000)
      antes = ahora
      if (motor.eventos.length) sonar(motor.eventos.splice(0))
      dibujar(g, vistaActual.current, motor)
      cuadro = requestAnimationFrame(vuelta)
    }
    cuadro = requestAnimationFrame(vuelta)
    return () => cancelAnimationFrame(cuadro)
  }, [motor])

  // Abierto: la página no se mueve debajo, el foco entra y Esc sale.
  useEffect(() => {
    const html = document.documentElement
    const antes = html.style.overflow
    html.style.overflow = 'hidden'
    // Lo de abajo no se lee ni se enfoca: el juego va por un portal, fuera de #root.
    const sitio = document.getElementById('root')
    if (sitio) sitio.inert = true
    raiz.current?.querySelector<HTMLButtonElement>('[data-primero]')?.focus({ preventScroll: true })
    return () => {
      html.style.overflow = antes
      if (sitio) sitio.inert = false
      // El motor se guarda entre aperturas: un arrastre a medias no queda cargado.
      guardado?.soltar()
      devolverFoco('pool-oferta')
    }
  }, [])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Sólo el juego: la inspección y la oferta también escuchan Esc.
        e.preventDefault()
        e.stopImmediatePropagation()
        cerrarPool()
        return
      }
      if (e.key === 'Tab') {
        // El foco no se va al estudio, que está debajo y quieto.
        const botones = [...(raiz.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
        if (botones.length === 0) return
        const i = botones.indexOf(document.activeElement as HTMLButtonElement)
        e.preventDefault()
        if (i < 0) botones[e.shiftKey ? botones.length - 1 : 0].focus()
        else botones[(i + (e.shiftKey ? -1 : 1) + botones.length) % botones.length].focus()
        return
      }
      // Enter y espacio sobre un botón son del botón; y uno que quedó apretado no tira.
      if ((e.key === 'Enter' || e.key === ' ') && (e.repeat || document.activeElement instanceof HTMLButtonElement)) return
      if (!motor.humano) return
      if (motor.fase === 'colocar') {
        const mover = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]
        if (mover) {
          e.preventDefault()
          motor.colocarBlanca(motor.blanca.x + mover[0], motor.blanca.y + mover[1])
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          motor.confirmarBlanca()
        }
      } else if (motor.fase === 'apuntar') {
        const giro = e.shiftKey ? GIRO_FINO : GIRO_TECLA
        const cambios: Record<string, [number, number]> = {
          ArrowLeft: [-giro, 0],
          ArrowRight: [giro, 0],
          ArrowUp: [0, 0.05],
          ArrowDown: [0, -0.05],
        }
        const c = cambios[e.key]
        if (c) {
          e.preventDefault()
          motor.apuntar(motor.angulo + c[0], Math.max(0.05, (motor.fuerza || 0.5) + c[1]))
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (motor.fuerza <= 0.02) motor.apuntar(motor.angulo, 0.5)
          motor.tirar()
        }
      }
    }
    // En captura: antes que los demás Esc de la página.
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [motor])

  /** Del puntero a la mesa. */
  const enLaMesa = (e: PointerReact<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return aMesa(vista, ((e.clientX - r.left) / r.width) * vista.ancho, ((e.clientY - r.top) / r.height) * vista.alto)
  }
  /** Unidades de mesa por píxel CSS. */
  const porCss = () => (window.devicePixelRatio || 1) / vista.escala / vista.s

  const apuntar = (x: number, y: number, a: { x0: number; y0: number }) => {
    const tiro = apuntarDesdeArrastre(x - a.x0, y - a.y0, tironMaximo() * porCss(), motor.angulo)
    motor.apuntar(tiro.angulo, tiro.fuerza)
  }

  const abajo = (e: PointerReact<HTMLCanvasElement>) => {
    // Un dedo por vez: el segundo no pisa el arrastre del primero.
    if (!motor.humano || e.button > 0 || arrastre.current) return
    const [x, y] = enLaMesa(e)
    if (motor.fase === 'colocar') {
      arrastre.current = { tipo: 'blanca', id: e.pointerId, x0: x, y0: y }
      motor.colocarBlanca(x, y)
    } else if (motor.fase === 'apuntar') {
      const agarre = Math.max(RADIO * 2.5, AGARRE_CSS * porCss())
      if (Math.hypot(x - motor.blanca.x, y - motor.blanca.y) > agarre) return
      arrastre.current = { tipo: 'taco', id: e.pointerId, x0: x, y0: y }
      motor.apuntar(motor.angulo, 0)
    } else return
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const mueve = (e: PointerReact<HTMLCanvasElement>) => {
    const [x, y] = enLaMesa(e)
    const a = arrastre.current
    if (a && a.id !== e.pointerId) return
    if (!a) {
      const cerca = motor.humano && motor.fase === 'apuntar' && Math.hypot(x - motor.blanca.x, y - motor.blanca.y) < Math.max(RADIO * 2.5, AGARRE_CSS * porCss())
      e.currentTarget.style.cursor = motor.fase === 'colocar' && motor.humano ? 'move' : cerca ? 'grab' : ''
      return
    }
    if (a.tipo === 'blanca') {
      motor.colocarBlanca(x, y)
      return
    }
    apuntar(x, y, a)
    e.currentTarget.style.cursor = 'grabbing'
  }

  /** Soltar tira; si el navegador se quedó con el gesto (`pointercancel`), no. */
  const terminar = (e: PointerReact<HTMLCanvasElement>, tira: boolean) => {
    const a = arrastre.current
    if (!a || a.id !== e.pointerId) return
    arrastre.current = null
    const sigueApuntando = a.tipo === 'taco' && motor.fase === 'apuntar'
    if (tira && sigueApuntando) {
      const [x, y] = enLaMesa(e)
      apuntar(x, y, a)
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    e.currentTarget.style.cursor = ''
    if (!sigueApuntando) return
    if (tira && motor.fuerza > 0.03) motor.tirar()
    else motor.soltar()
  }

  // El botón que se tocó desaparece: el foco vuelve al diálogo y no se cae a <body>.
  const empezar = (modo: Modo) => {
    motor.empezar(modo)
    raiz.current?.focus({ preventScroll: true })
  }
  const revancha = () => {
    motor.revancha()
    raiz.current?.focus({ preventScroll: true })
  }

  const { fase, partida, nombres } = motor
  const ganador = partida.ganador !== null ? nombres[partida.ganador] : null

  return createPortal(
    <div
      ref={raiz}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t('Pool: bola ocho', 'Pool: eight-ball', 'Sinuca: bola oito')}
      className="fixed inset-0 z-[60] flex touch-none select-none items-center justify-center bg-black/75 outline-none"
    >
      <canvas
        ref={lienzo}
        width={vista.ancho}
        height={vista.alto}
        style={{ width: vista.anchoCss, height: vista.altoCss, imageRendering: 'pixelated' }}
        aria-hidden="true"
        onPointerDown={abajo}
        onPointerMove={mueve}
        onPointerUp={(e) => terminar(e, true)}
        onPointerCancel={(e) => terminar(e, false)}
        onLostPointerCapture={(e) => terminar(e, false)}
      />

      <button
        type="button"
        data-primero={fase !== 'menu' && fase !== 'fin' ? '' : undefined}
        onClick={cerrarPool}
        className="absolute left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)] hover:text-brand-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
        // En el medio de la franja de arriba, entre los dos nombres.
        style={{ top: (vista.hudArriba / 2) * (vista.escala / (window.devicePixelRatio || 1)) }}
      >
        {t('Salir', 'Exit', 'Sair')} <span aria-hidden="true">[Esc]</span>
      </button>

      {(fase === 'menu' || fase === 'fin') && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/55 px-6 text-center" style={LETRA_DOM}>
          {fase === 'menu' ? (
            <>
              <h2 className="text-[32px] leading-none text-brand-cream">{t('POOL', 'POOL', 'SINUCA')}</h2>
              <p className="text-[16px] leading-tight text-brand-cream/75">
                {t('Bola ocho: lisas contra rayadas', 'Eight-ball: solids vs. stripes', 'Bola oito: lisas contra listradas')}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" data-primero="" className={BOTON} style={LETRA_DOM} onClick={() => empezar('dos')}>
                  {t('2 jugadores', '2 players', '2 jogadores')}
                </button>
                <button type="button" className={BOTON} style={LETRA_DOM} onClick={() => empezar('compu')}>
                  {t('Contra la compu', 'Play the computer', 'Contra o computador')}
                </button>
              </div>
              <p className="max-w-[34rem] text-[16px] leading-snug text-brand-cream/60">
                {t(
                  'Arrastrá desde la blanca para apuntar: cuanto más lejos, más fuerte. Soltá para tirar.',
                  'Drag back from the cue ball to aim. The farther you drag, the harder you hit. Release to shoot.',
                  'Arraste a partir da bola branca para mirar. Quanto mais longe, mais forte a tacada. Solte para jogar.',
                )}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-[32px] leading-none text-brand-green-soft">
                {motor.modo === 'compu' && partida.ganador === 0
                  ? t('¡Ganaste!', 'You won!', 'Você ganhou!')
                  : t(`Ganó ${ganador}`, `${ganador} won`, `${ganador} ganhou`)}
              </h2>
              <p className="text-[16px] leading-tight text-brand-cream/75">{partida.aviso}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" data-primero="" className={BOTON} style={LETRA_DOM} onClick={revancha}>
                  {t('Revancha', 'Rematch', 'Revanche')}
                </button>
                <button
                  type="button"
                  className={BOTON}
                  style={LETRA_DOM}
                  onClick={() => motor.volverAlMenu()}
                >
                  {t('Cambiar de modo', 'Change mode', 'Mudar de modo')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {fase === 'colocar' && motor.humano && (
        <button
          type="button"
          className={`${BOTON} absolute left-1/2 -translate-x-1/2`}
          style={{ ...LETRA_DOM, bottom: vista.hudAbajo * (vista.escala / (window.devicePixelRatio || 1)) + 16 }}
          onClick={() => motor.confirmarBlanca()}
        >
          {t('Listo', 'Ready', 'Pronto')} <span aria-hidden="true">[Enter]</span>
        </button>
      )}

      <p className="sr-only" aria-live="polite">
        {fase === 'menu' ? '' : motor.aviso}
      </p>
    </div>,
    document.body,
  )
}
