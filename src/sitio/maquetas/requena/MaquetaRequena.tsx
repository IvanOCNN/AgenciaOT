import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import {
  conversaciones,
  conversacionesExtra,
  mensajesEntrantes,
  respuestasDelCliente,
} from '../../../data/maquetas/requena'
import { Auditoria } from './Auditoria'
import { Conversaciones } from './Conversaciones'
import { estadoInicial, reducir } from './estado'
import { foco } from './estilos'
import { Panel } from './Panel'
import { Presupuestos } from './Presupuestos'
import { Icono, type NombreIcono } from './ui'

type Vista = 'conversaciones' | 'presupuestos' | 'panel' | 'auditoria'

const VISTAS: Array<{ id: Vista; nombre: string; icono: NombreIcono }> = [
  { id: 'conversaciones', nombre: 'Conversaciones', icono: 'chat' },
  { id: 'presupuestos', nombre: 'Presupuestos IA', icono: 'doc' },
  { id: 'panel', nombre: 'Panel del día', icono: 'reloj' },
  { id: 'auditoria', nombre: 'Auditoría', icono: 'barras' },
]

/** Cada cuánto entra solo un mensaje de un cliente. */
const CADA = 16_000
/** Lo que tarda un cliente en ponerse a escribir y en mandar. */
const PIENSA = 1_200
const ESCRIBE = 2_600

const ANGOSTO = 640

/**
 * Una versión chica y manejable del CRM de Repuestos Requena, con datos
 * inventados. Todo vive en memoria: nada sale a la red.
 */
export default function MaquetaRequena({ visible, onVista }: { visible: boolean; onVista: (vista: string) => void }) {
  const [estado, despachar] = useReducer(reducir, [...conversaciones, ...conversacionesExtra], estadoInicial)
  const [vista, setVista] = useState<Vista>('conversaciones')
  useEffect(() => onVista(vista), [onVista, vista])
  const [abierto, setAbierto] = useState<string | null>(null)
  const [soloSinLeer, setSoloSinLeer] = useState(false)
  const [escribiendo, setEscribiendo] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ancho, setAncho] = useState(0)
  const caja = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  const contestados = useRef(new Set<string>())
  const chats = useRef(estado.chats)
  useEffect(() => {
    chats.current = estado.chats
  }, [estado.chats])

  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setAncho(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const angosto = ancho > 0 && ancho < ANGOSTO
  // En escritorio siempre hay un chat abierto; en el celular arranca la bandeja.
  const [inicioListo, setInicioListo] = useState(false)
  if (!inicioListo && ancho > 0) {
    setInicioListo(true)
    if (!angosto) setAbierto('c1')
  }

  const avisar = useCallback((texto: string) => {
    setAviso(texto)
    timers.current.push(window.setTimeout(() => setAviso((a) => (a === texto ? null : a)), 3_500))
  }, [])

  const entra = useCallback(
    (chat: string, texto: string) => {
      despachar({ tipo: 'enviar', chat, texto, de: 'cliente' })
      const c = chats.current.find((x) => x.id === chat)
      if (c) avisar(`Nuevo mensaje de ${c.cliente}`)
    },
    [avisar],
  )

  // Una vez por chat, el cliente contesta lo que le escribieron.
  const onEnviado = useCallback(
    (chat: string) => {
      const r = respuestasDelCliente[chat]
      if (!r || contestados.current.has(chat)) return
      contestados.current.add(chat)
      timers.current.push(
        window.setTimeout(() => setEscribiendo(chat), PIENSA),
        window.setTimeout(() => {
          setEscribiendo((e) => (e === chat ? null : e))
          entra(chat, r)
        }, PIENSA + ESCRIBE),
      )
    },
    [entra],
  )

  // Conservamos la secuencia al salir de la ficha y al volver a ella.
  const siguiente = useRef(0)
  useEffect(() => {
    if (!visible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      const m = mensajesEntrantes[siguiente.current++]
      if (!m) return window.clearInterval(id)
      entra(m.chat, m.texto)
    }, CADA)
    return () => window.clearInterval(id)
  }, [entra, visible])

  useEffect(() => {
    const t = timers.current
    return () => t.forEach((id) => window.clearTimeout(id))
  }, [])

  const irAlChat = (id: string) => {
    setSoloSinLeer(false)
    setAbierto(id)
    setVista('conversaciones')
  }

  const sinLeer = estado.chats.reduce((a, c) => a + c.sinLeer, 0)

  return (
    <div
      className="overflow-hidden rounded-xl border border-white/15 bg-[#f4f6fa] text-[#0f1b2d] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] antialiased"
      style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}
    >
      {/* La barra de la ventana: dice qué es y que es de mentira. */}
      <div className="flex items-center gap-3 border-b border-[#e3e8ef] bg-white px-3 py-2">
        <span aria-hidden className="hidden gap-1.5 sm:flex">
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
            <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#475569] sm:text-center">Repuestos Requena · CRM</span>
        <span className="shrink-0 rounded-full bg-[#fff4d6] px-2.5 py-0.5 text-[11px] font-bold text-[#8a5a00]">Demo · datos ficticios</span>
      </div>

      <div ref={caja} className={`@container relative flex h-[min(620px,80dvh)] ${angosto ? 'flex-col' : ''}`}>
        <nav
          aria-label="Secciones del CRM"
          className={
            angosto
              ? 'order-last flex shrink-0 border-t border-[#e3e8ef] bg-white'
              : 'flex w-[60px] shrink-0 flex-col items-center gap-1 border-r border-[#e3e8ef] bg-white py-3'
          }
        >
          {!angosto && (
            <span aria-hidden className="mb-3 grid size-9 place-items-center rounded-xl bg-[#1f6feb] text-[15px] font-black text-white shadow-[0_4px_10px_-3px_rgba(31,111,235,0.6)]">
              R
            </span>
          )}
          {VISTAS.map((v) => {
            const activa = vista === v.id
            const badge = v.id === 'conversaciones' && sinLeer > 0
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setVista(v.id)}
                aria-current={activa ? 'page' : undefined}
                aria-label={angosto ? undefined : `${v.nombre}${badge ? `, ${sinLeer} sin leer` : ''}`}
                title={v.nombre}
                className={`${foco} relative grid place-items-center transition-colors ${
                  angosto
                    ? `min-h-14 flex-1 gap-0.5 py-1.5 text-[10.5px] font-semibold ${activa ? 'text-[#1f6feb]' : 'text-[#5b6b80]'}`
                    : `size-10 rounded-xl ${activa ? 'bg-[#eef3fd] text-[#1f6feb]' : 'text-[#5b6b80] hover:bg-[#f4f6fa] hover:text-[#0f1b2d]'}`
                }`}
              >
                {activa && !angosto && <span aria-hidden className="absolute -left-[10px] top-2 h-6 w-[3px] rounded-r bg-[#1f6feb]" />}
                <Icono nombre={v.icono} />
                {angosto && <span>{v.nombre.replace(' IA', '').replace(' del día', '')}</span>}
                {badge && (
                  <span
                    aria-hidden={!angosto}
                    className={`absolute grid h-4 min-w-4 place-items-center rounded-full bg-[#d33c3c] px-1 text-[9.5px] font-bold text-white ${
                      angosto ? 'left-[calc(50%+4px)] top-1' : '-right-1 -top-1'
                    }`}
                  >
                    {sinLeer}
                    {angosto && <span className="sr-only"> sin leer</span>}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="relative min-h-0 min-w-0 flex-1">
          {vista === 'conversaciones' ? (
            ancho > 0 && (
              <Conversaciones
                chats={estado.chats}
                despachar={despachar}
                onEnviado={onEnviado}
                abierto={abierto}
                setAbierto={setAbierto}
                soloSinLeer={soloSinLeer}
                setSoloSinLeer={setSoloSinLeer}
                escribiendo={escribiendo}
                angosto={angosto}
                ancho={ancho}
              />
            )
          ) : (
            <div className="h-full overflow-y-auto overscroll-contain p-4 @2xl:p-6">
              {vista === 'presupuestos' && <Presupuestos chats={estado.chats} onIrAlChat={irAlChat} />}
              {vista === 'panel' && (
                <Panel
                  chats={estado.chats}
                  onVerSinLeer={() => {
                    setSoloSinLeer(true)
                    if (angosto) setAbierto(null)
                    setVista('conversaciones')
                  }}
                />
              )}
              {vista === 'auditoria' && <Auditoria chats={estado.chats} despachar={despachar} onIrAlChat={irAlChat} />}
            </div>
          )}
        </div>

        <p
          role="status"
          className={`pointer-events-none absolute bottom-[76px] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#0f1b2d] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-lg transition-opacity motion-reduce:transition-none ${
            aviso ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {aviso}
        </p>
      </div>
    </div>
  )
}
