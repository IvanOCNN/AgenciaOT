import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { asesores, leads, miDia, movimientosDeOtros, respuestasDelLead, unidades, usuario, type Torre } from '../../../data/maquetas/mobot'
import { Bandeja } from './Bandeja'
import { estadoInicial, reducir } from './estado'
import { foco } from './estilos'
import { Inicio } from './Inicio'
import { Inventario } from './Inventario'
import { Pipeline } from './Pipeline'
import { Avatar, Icono, type NombreIcono } from './ui'

type Vista = 'inicio' | 'leads' | 'pipeline' | 'inventario'

const VISTAS: Array<{ id: Vista; nombre: string; icono: NombreIcono }> = [
  { id: 'inicio', nombre: 'Inicio', icono: 'inicio' },
  { id: 'leads', nombre: 'Leads', icono: 'leads' },
  { id: 'pipeline', nombre: 'Pipeline', icono: 'pipeline' },
  { id: 'inventario', nombre: 'Inventario', icono: 'inventario' },
]

/** Cada cuánto otro asesor reserva o vende algo en la grilla. */
const CADA = 18_000
/** Lo que tarda un lead en ponerse a escribir y en mandar. */
const PIENSA = 1_200
const ESCRIBE = 2_600

const ANGOSTO = 640

/**
 * Una versión chica y manejable de mobot, el CRM inmobiliario, con datos
 * inventados. Todo vive en memoria: nada sale a la red.
 */
export default function MaquetaMobot({ visible, onVista }: { visible: boolean; onVista: (vista: string) => void }) {
  const [estado, despachar] = useReducer(reducir, undefined, () => estadoInicial(leads, unidades, miDia))
  const [vista, setVista] = useState<Vista>('inventario')
  useEffect(() => onVista(vista), [onVista, vista])
  const [abierto, setAbierto] = useState<string | null>(null)
  const [torre, setTorre] = useState<Torre>('Torre A')
  const [elegida, setElegida] = useState<string | null>(null)
  const [destello, setDestello] = useState<string | null>(null)
  const [escribiendo, setEscribiendo] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ancho, setAncho] = useState(0)
  const caja = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  const contestados = useRef(new Set<string>())
  const vivas = useRef(estado.unidades)
  useEffect(() => {
    vivas.current = estado.unidades
  }, [estado.unidades])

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
  // En escritorio la bandeja arranca con un chat abierto; en el celular, con la lista.
  const [inicioListo, setInicioListo] = useState(false)
  if (!inicioListo && ancho > 0) {
    setInicioListo(true)
    if (!angosto) setAbierto('l1')
  }

  const avisar = useCallback((texto: string) => {
    setAviso(texto)
    timers.current.push(window.setTimeout(() => setAviso((a) => (a === texto ? null : a)), 3_500))
  }, [])

  // Una vez por lead, contesta lo que le escribieron.
  const onEnviado = useCallback(
    (lead: string) => {
      const r = respuestasDelLead[lead]
      if (!r || contestados.current.has(lead)) return
      contestados.current.add(lead)
      const nombre = leads.find((l) => l.id === lead)?.nombre
      timers.current.push(
        window.setTimeout(() => setEscribiendo(lead), PIENSA),
        window.setTimeout(() => {
          setEscribiendo((e) => (e === lead ? null : e))
          despachar({ tipo: 'enviar', lead, texto: r, de: 'lead' })
          avisar(`Nuevo mensaje de ${nombre}`)
        }, PIENSA + ESCRIBE),
      )
    },
    [avisar],
  )

  // Cada tanto otro asesor reserva o vende: la grilla es la misma para todos.
  // Al volver a la ficha se retoma la secuencia donde quedó.
  const siguiente = useRef(0)
  useEffect(() => {
    if (!visible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      let i = siguiente.current
      // Si la unidad ya la tocó el visitante, se salta a la siguiente.
      while (i < movimientosDeOtros.length && vivas.current.find((u) => u.id === movimientosDeOtros[i].unidad)?.estado !== 'disponible') i++
      const m = movimientosDeOtros[i]
      siguiente.current = i + 1
      if (!m) return window.clearInterval(id)
      const u = vivas.current.find((x) => x.id === m.unidad)!
      despachar({ tipo: 'reservar', unidad: m.unidad, lead: null, por: m.asesor })
      if (m.estado === 'vendida') despachar({ tipo: 'vender', unidad: m.unidad })
      setDestello(m.unidad)
      timers.current.push(window.setTimeout(() => setDestello((d) => (d === m.unidad ? null : d)), 2_000))
      avisar(`${asesores[m.asesor].nombre.split(' ')[0]} ${m.estado === 'vendida' ? 'vendió' : 'reservó'} el ${u.nombre} · ${u.torre}`)
    }, CADA)
    return () => window.clearInterval(id)
  }, [avisar, visible])

  useEffect(() => {
    const t = timers.current
    return () => t.forEach((id) => window.clearTimeout(id))
  }, [])

  const irALead = (id: string) => {
    setAbierto(id)
    setVista('leads')
  }
  const irAUnidad = (id: string) => {
    const u = estado.unidades.find((x) => x.id === id)
    if (u) setTorre(u.torre)
    setElegida(id)
    setVista('inventario')
  }
  // Al cerrar la ficha, el foco vuelve a la celda de la unidad.
  const cerrarUnidad = () => {
    const id = elegida
    setElegida(null)
    requestAnimationFrame(() => caja.current?.querySelector<HTMLElement>(`[data-unidad="${id}"]`)?.focus())
  }

  const sinLeer = estado.leads.reduce((a, l) => a + (l.sinLeer ?? 0), 0)

  return (
    <div
      className="overflow-hidden rounded-xl border border-white/15 bg-[#0c1527] text-[#eef2f8] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] antialiased [color-scheme:dark]"
      style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}
      onKeyDown={(e) => {
        // Escape cierra la ficha de la unidad o el chat del celular, no la ventana del proyecto.
        if (e.key !== 'Escape') return
        if (vista === 'inventario' && elegida) cerrarUnidad()
        else if (vista === 'leads' && angosto && abierto) setAbierto(null)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <style>{'@keyframes destello{50%{box-shadow:0 0 0 3px #f2a33a}}'}</style>
      {/* La barra de la ventana: dice qué es y que es de mentira. */}
      <div className="flex items-center gap-3 border-b border-[#26365a] bg-[#0a1222] px-3 py-2">
        <span aria-hidden className="hidden gap-1.5 sm:flex">
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
            <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#9fb0c9] sm:text-center">mobot · CRM inmobiliario</span>
        <span className="shrink-0 rounded-full bg-[#fff4d6] px-2.5 py-0.5 text-[11px] font-bold text-[#8a5a00]">Demo · datos ficticios</span>
      </div>

      <div ref={caja} className={`@container relative flex h-[min(640px,80dvh)] ${angosto ? 'flex-col' : ''}`}>
        <nav
          aria-label="Secciones del CRM"
          className={
            angosto
              ? 'order-last flex shrink-0 border-t border-[#26365a] bg-[#0a1222]'
              : 'flex w-[64px] shrink-0 flex-col items-center gap-1 border-r border-[#26365a] bg-[#0a1222] py-3'
          }
        >
          {!angosto && (
            <span aria-hidden className="mb-3 grid size-9 place-items-center rounded-xl bg-[#f1ece4] text-[15px] font-black text-[#0c1527]">
              m
            </span>
          )}
          {VISTAS.map((v) => {
            const activa = vista === v.id
            const badge = v.id === 'leads' && sinLeer > 0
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
                    ? `min-h-14 flex-1 gap-0.5 py-1.5 text-[10.5px] font-semibold ${activa ? 'text-[#f2a33a]' : 'text-[#9fb0c9]'}`
                    : `size-10 rounded-xl ${activa ? 'bg-[#1b2a48] text-[#f1ece4]' : 'text-[#9fb0c9] hover:bg-[#15223b] hover:text-[#eef2f8]'}`
                }`}
              >
                {activa && !angosto && <span aria-hidden className="absolute -left-[12px] top-2 h-6 w-[3px] rounded-r bg-[#f2a33a]" />}
                <Icono nombre={v.icono} />
                {angosto && <span>{v.nombre}</span>}
                {badge && (
                  <span
                    aria-hidden={!angosto}
                    className={`absolute grid h-4 min-w-4 place-items-center rounded-full bg-[#f2a33a] px-1 text-[9.5px] font-bold text-[#0c1527] ${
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
          {!angosto && (
            <span className="mt-auto" title={usuario.nombre}>
              <Avatar nombre={usuario.nombre} tam="size-9 text-[12px]" asesor />
            </span>
          )}
        </nav>

        <div className="relative min-h-0 min-w-0 flex-1">
          {vista === 'inicio' && <Inicio estado={estado} despachar={despachar} irALead={irALead} />}
          {vista === 'leads' && ancho > 0 && (
            <Bandeja
              estado={estado}
              despachar={despachar}
              abierto={abierto}
              setAbierto={setAbierto}
              escribiendo={escribiendo}
              onEnviado={onEnviado}
              irAUnidad={irAUnidad}
              angosto={angosto}
              ancho={ancho}
            />
          )}
          {vista === 'pipeline' && <Pipeline estado={estado} despachar={despachar} irALead={irALead} />}
          {vista === 'inventario' && (
            <Inventario
              estado={estado}
              despachar={despachar}
              torre={torre}
              setTorre={setTorre}
              elegida={elegida}
              setElegida={setElegida}
              cerrarUnidad={cerrarUnidad}
              destello={destello}
              irALead={irALead}
              avisar={avisar}
            />
          )}
        </div>

        <p
          role="status"
          className={`pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#f1ece4] px-3.5 py-1.5 text-[12px] font-semibold text-[#0c1527] shadow-lg transition-opacity motion-reduce:transition-none ${
            aviso ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {aviso && <Icono nombre="campana" className="size-3.5" />}
          {aviso}
        </p>
      </div>
    </div>
  )
}
