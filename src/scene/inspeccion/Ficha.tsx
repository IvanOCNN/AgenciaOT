import { t } from '../../idioma'
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { disponible, enCelular, objetoPorId, objetos } from '../../data/objetos'
import type { ObjetoInspeccionable } from '../../data/objetos'
import type { Lugar } from '../lugares'
import { ANCHO_FICHA, CONSULTA_ESCRITORIO, CONSULTA_PARADO, CONSULTA_QUIETO } from './activa'
import { abrir, cerrar, girar, inspeccion, leerAbierto, leerSenalado, pedir, senalar, suscribir } from './estado'
import { filasDeFicha } from './filas'
import { enfocarCuandoSePueda } from './foco'
import { useMedia } from './useMedia'

/** Radianes por toque de flecha. */
const GIRO_TECLA = 0.3
/** Lo más que crece la hoja para tapar el texto de atrás, con la página ya corrida. */
const TOPE_HOJA = 0.7

const GIROS: Record<string, [number, number]> = {
  ArrowLeft: [-GIRO_TECLA, 0],
  ArrowRight: [GIRO_TECLA, 0],
  ArrowUp: [0, -GIRO_TECLA],
  ArrowDown: [0, GIRO_TECLA],
}

/**
 * Lo de HTML de la inspección: la etiqueta que sigue al cursor, los botones
 * para llegar por teclado y la ficha. Va fuera del canvas, encima.
 */
export function FichaInspeccion({ lugar }: { lugar: Lugar }) {
  const abierto = useSyncExternalStore(suscribir, leerAbierto)
  const objeto = objetoPorId(abierto)
  const cerrarBoton = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // A dónde vuelve el foco al cerrar: el botón que la abrió, si fue por teclado.
  const volverA = useRef<HTMLElement | null>(null)
  // Parado, la ficha es una hoja desde abajo; si no, el panel de la derecha.
  const hoja = useMedia(CONSULTA_PARADO)
  const escritorio = useMedia(CONSULTA_ESCRITORIO)
  const deTeclado = objetos.filter((o) => (escritorio ? disponible : enCelular)(o, lugar) && !o.donde)

  // Cuánto del lienzo queda tapado: el objeto se centra en lo que sobra.
  useLayoutEffect(() => {
    const nodo = panel.current
    const lienzo = inspeccion.lienzo
    if (!nodo || !lienzo) return
    const medir = () => {
      // La hoja llega al menos hasta donde empieza el texto del sitio, o asomaría detrás.
      const texto = document.getElementById('contenido')?.getBoundingClientRect().top
      nodo.style.minHeight = hoja && texto !== undefined
        ? `${Math.min(window.innerHeight * TOPE_HOJA, Math.ceil(window.innerHeight - texto) + 1)}px`
        : ''
      const f = nodo.getBoundingClientRect()
      const l = lienzo.getBoundingClientRect()
      inspeccion.tapado = hoja
        ? { ancho: 0, alto: Math.max(0, l.bottom - (window.innerHeight - f.height)) }
        : { ancho: f.width, alto: 0 }
    }
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(nodo)
    obs.observe(lienzo)
    window.addEventListener('resize', medir)
    return () => {
      obs.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [objeto, hoja])

  useEffect(() => {
    if (!objeto) return
    volverA.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cerrarBoton.current?.focus({ preventScroll: true })
    // Entra cuando el objeto ya va llegando; sin movimiento, de una.
    if (!window.matchMedia(CONSULTA_QUIETO).matches)
      panel.current?.animate([{ opacity: 0, transform: window.matchMedia(CONSULTA_PARADO).matches ? 'translateY(24px)' : 'translateX(16px)' }, { opacity: 1, transform: 'none' }], {
        duration: 380,
        delay: 160,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
      })
    // La marca del estante sigue `inert` mientras el objeto vuelve: se espera a que se pueda.
    return () => enfocarCuandoSePueda(volverA.current)
  }, [objeto])

  // En la ventana y no en el panel: arrastrar en el canvas le saca el foco a la ficha.
  useEffect(() => {
    if (!objeto) return
    const teclas = (e: KeyboardEvent) => {
      const g = GIROS[e.key]
      if (g) {
        e.preventDefault()
        girar(...g)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        cerrar()
      } else if (e.key === 'Tab') {
        // Un solo control adentro: el foco no se va al estudio, que está a oscuras.
        e.preventDefault()
        cerrarBoton.current?.focus()
      }
    }
    window.addEventListener('keydown', teclas)
    return () => window.removeEventListener('keydown', teclas)
  }, [objeto])

  const ficha = (o: ObjetoInspeccionable) => (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ficha-nombre"
      aria-describedby="ficha-que ficha-nota"
      style={hoja ? undefined : { width: ANCHO_FICHA }}
      className={`z-30 flex flex-col overflow-y-auto border-brand-hair bg-black text-brand-cream ${
        hoja
          ? 'fixed inset-x-0 bottom-0 max-h-[52svh] gap-4 overscroll-contain border-t px-[18px] pb-[max(20px,env(safe-area-inset-bottom))]'
          : 'absolute inset-y-0 right-0 max-w-[50%] gap-6 border-l px-8 pb-10 pt-[11vh]'
      }`}
    >
      {/* En la hoja, el nombre y la salida quedan a la vista aunque el texto se corra. */}
      <div className={hoja ? 'sticky top-0 -mb-1 flex flex-row-reverse items-start justify-between gap-4 bg-black pb-1 pt-3' : 'contents'}>
        <button
          ref={cerrarBoton}
          type="button"
          onClick={cerrar}
          className={`font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream/70 hover:text-brand-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft pointer-coarse:min-h-11 ${
            hoja ? 'shrink-0' : 'self-start'
          }`}
        >
          {t('Cerrar', 'Close', 'Fechar')} <span aria-hidden="true" className="pointer-coarse:hidden">[Esc]</span>
        </button>

        <div className={hoja ? 'min-w-0 pt-2' : 'mt-[8vh]'}>
          <h2 id="ficha-nombre" className={`font-display font-bold leading-[1.05] ${hoja ? 'text-[1.6rem]' : 'text-[2.1rem]'}`}>
            {o.nombre}
          </h2>
          <p id="ficha-que" className="mt-2 font-mono text-[12px] text-brand-cream/70">
            {o.que}
          </p>
        </div>
      </div>

      <dl className="font-mono text-[12px]">
        {filasDeFicha(o).map(({ etiqueta, valor }) => (
          <div key={etiqueta} className="grid grid-cols-[9rem_1fr] border-t border-brand-hair py-1.5 last:border-b">
            <dt className="text-brand-cream/60">{etiqueta}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>

      <p id="ficha-nota" className="font-mono text-[12px] leading-relaxed text-brand-cream/85">
        {conNegritas(o.nota)}
      </p>

      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brand-cream/60">
        <span className="pointer-coarse:hidden">{t('Arrastrá o usá las flechas para girar', 'Drag or use the arrow keys to rotate', 'Arraste ou use as setas para girar')}</span>
        <span className="hidden pointer-coarse:inline">{t('Arrastrá el objeto para girarlo', 'Drag the object to rotate it', 'Arraste o objeto para girá-lo')}</span>
      </p>
    </div>
  )

  return (
    <>
      <EtiquetaCursor />

      {/* Para el teclado: invisibles hasta que tienen el foco. En el estante, las marcas ya son botones. */}
      {deTeclado.length > 0 && (
        <ul className="absolute bottom-6 left-6 z-30" aria-label={t('Objetos del estudio', 'Studio objects', 'Objetos do estúdio')}>
          {deTeclado.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="sr-only font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream focus-visible:not-sr-only focus-visible:block focus-visible:border focus-visible:border-brand-hair focus-visible:bg-black/80 focus-visible:px-3 focus-visible:py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
                onFocus={() => pedir(o.id)}
                onClick={() => abrir(o.id)}
              >
                {t('Mirar de cerca:', 'Inspect:', 'Ver de perto:')} {o.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* La hoja va en el `body`: el hero, que sube sobre el estudio, la taparía. */}
      {objeto && (hoja ? createPortal(ficha(objeto), document.body) : ficha(objeto))}
    </>
  )
}

/** La nota con `**así**` en negrita: lo único que se marca. */
function conNegritas(texto: string) {
  return texto.split('**').map((parte, i) =>
    i % 2 ? (
      <strong key={i} className="font-bold text-brand-cream">
        {parte}
      </strong>
    ) : (
      parte
    ),
  )
}

/** Dónde estuvo el puntero por última vez: la etiqueta nace ahí, no en la esquina. */
const ultimo = { x: -9999, y: -9999 }
const ubicar = (caja: HTMLDivElement | null) => {
  if (caja) caja.style.transform = `translate(${ultimo.x + 16}px, ${ultimo.y + 18}px)`
}

/** El nombre del objeto bajo el cursor, pegado a la flecha. */
function EtiquetaCursor() {
  const senalado = useSyncExternalStore(suscribir, leerSenalado)
  const objeto = objetoPorId(senalado)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const seguir = (e: PointerEvent) => {
      ultimo.x = e.clientX
      ultimo.y = e.clientY
      ubicar(caja.current)
    }
    window.addEventListener('pointermove', seguir)
    return () => window.removeEventListener('pointermove', seguir)
  }, [])

  useEffect(() => {
    if (!objeto) return
    ubicar(caja.current)
    // Si el cursor se va del canvas sin pasar por la zona, que no quede colgada.
    const fuera = () => senalar(null)
    document.documentElement.addEventListener('pointerleave', fuera)
    return () => document.documentElement.removeEventListener('pointerleave', fuera)
  }, [objeto])

  if (!objeto) return null
  return (
    <div
      ref={caja}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-40 border border-brand-hair bg-black/75 px-2.5 py-1.5 font-mono text-[11px] text-brand-cream"
      style={{ transform: 'translate(-9999px, -9999px)' }}
    >
      <span className="uppercase tracking-[0.18em]">{objeto.nombre}</span>
      <span className="ml-2 text-brand-cream/60">{t('[clic]', '[click]', '[clique]')}</span>
    </div>
  )
}
