import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type ReactNode } from 'react'
import {
  embudo,
  respuestasRapidas,
  sugerenciasIA,
  vendedor,
  type Etapa,
  type RespuestaRapida,
} from '../../../data/maquetas/requena'
import { ETAPAS, embudoVivo, filtrarRapidas, type Accion, type Chat, type Marca, type MensajeVivo } from './estado'
import { COLOR_ETAPA, foco } from './estilos'
import { Avatar, Chip, ChipProvincia, Icono } from './ui'

interface Props {
  chats: Chat[]
  despachar: Dispatch<Accion>
  /** El vendedor escribió: la demo hace que el cliente conteste. */
  onEnviado: (chat: string) => void
  abierto: string | null
  setAbierto: (id: string | null) => void
  soloSinLeer: boolean
  setSoloSinLeer: (v: boolean) => void
  /** Qué chat tiene al cliente escribiendo. */
  escribiendo: string | null
  angosto: boolean
  ancho: number
}

/** Lo que entra en la columna angosta del embudo. */
const CORTO: Record<Etapa, string> = { Nuevo: 'Nuevo', Cotizando: 'Cotiza', Presupuestado: 'Presup.', Ganado: 'Ganado', Perdido: 'Perdido' }

const nombreCorto = (n: string) => {
  const [a, b] = n.split(' ')
  return b ? `${a} ${b[0]}.` : a
}

export function Conversaciones(p: Props) {
  const [etapa, setEtapa] = useState<Etapa | null>(null)
  const [busca, setBusca] = useState('')
  const chat = p.chats.find((c) => c.id === p.abierto) ?? null
  const conPanel = p.ancho >= 900
  // En angosto la lista y el chat se turnan: al volver, el foco va al chat de donde se vino.
  const volverARef = useRef<string | null>(null)

  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return [...p.chats]
      .sort((a, b) => b.orden - a.orden)
      .filter((c) => !etapa || c.etapa === etapa)
      .filter((c) => !p.soloSinLeer || c.sinLeer > 0)
      .filter((c) => !q || `${c.cliente} ${c.vehiculo} ${c.telefono}`.toLowerCase().includes(q))
  }, [p.chats, etapa, busca, p.soloSinLeer])

  const lista = (
    <Lista
      {...p}
      visibles={visibles}
      etapa={etapa}
      setEtapa={setEtapa}
      busca={busca}
      setBusca={setBusca}
      enfocarRef={p.angosto ? volverARef : undefined}
    />
  )

  const volver = () => {
    volverARef.current = p.abierto
    p.setAbierto(null)
  }

  // Al ampliar se puede cruzar el límite de 640 px. La charla mantiene el
  // mismo padre y la misma clave para conservar el mensaje sin enviar.
  const columnas = conPanel ? 'grid-cols-[276px_1fr_212px]' : 'grid-cols-[264px_1fr]'
  return (
    <div className={`grid h-full min-h-0 ${p.angosto ? 'grid-cols-1' : columnas}`}>
      {(!p.angosto || !chat) && lista}
      {chat ? (
        <Charla key={chat.id} {...p} chat={chat} onVolver={p.angosto ? volver : undefined} />
      ) : !p.angosto && (
        <div className="grid place-items-center text-[13px] text-[#5b6b80]">Elegí una conversación</div>
      )}
      {conPanel && chat && <Contacto chat={chat} despachar={p.despachar} />}
    </div>
  )
}

function Lista(
  p: Props & {
    visibles: Chat[]
    etapa: Etapa | null
    setEtapa: (e: Etapa | null) => void
    busca: string
    setBusca: (s: string) => void
    enfocarRef?: { current: string | null }
  },
) {
  const { enfocarRef } = p
  useEffect(() => {
    const id = enfocarRef?.current
    if (!enfocarRef || !id) return
    document.querySelector<HTMLButtonElement>(`[data-chat="${id}"]`)?.focus()
    enfocarRef.current = null
  }, [enfocarRef])

  const cuentas = embudoVivo(embudo, p.chats)
  const total = Object.values(cuentas).reduce((a, b) => a + b, 0)
  const sinLeer = p.chats.reduce((a, c) => a + c.sinLeer, 0)

  return (
    <section aria-label="Bandeja" className="flex h-full min-h-0 flex-col border-r border-[#e3e8ef] bg-white">
      <div className="space-y-3 border-b border-[#e3e8ef] px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[17px] font-bold leading-tight text-[#0f1b2d]">Conversaciones</h3>
            <p className="mt-0.5 text-[12px] text-[#5b6b80]">{total.toLocaleString('es-AR')} conversaciones</p>
          </div>
          <Chip className="bg-[#efe9fd] text-[#6a3fd1]">
            <Icono nombre="chispa" className="size-3" /> IA encendida
          </Chip>
        </div>
        <label className="flex items-center gap-2 rounded-lg bg-[#f1f4f9] px-3 text-[#5b6b80] focus-within:ring-2 focus-within:ring-[#1f6feb]">
          <Icono nombre="lupa" className="size-4 shrink-0" />
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            value={p.busca}
            onChange={(e) => p.setBusca(e.target.value)}
            placeholder="Buscar cliente o vehículo…"
            className="h-9 min-w-0 flex-1 bg-transparent text-[13px] text-[#0f1b2d] outline-none placeholder:text-[#8593a6]"
          />
        </label>

        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">Embudo</p>
          <div role="group" aria-label="Filtrar por etapa" className="mt-1.5 grid grid-cols-5 gap-0.5">
            {ETAPAS.map((e) => {
              const activa = p.etapa === e
              return (
                <button
                  key={e}
                  type="button"
                  aria-pressed={activa}
                  aria-label={`${e}: ${cuentas[e]}`}
                  onClick={() => p.setEtapa(activa ? null : e)}
                  className={`${foco} min-w-0 rounded-md px-0.5 py-1 text-left transition-colors ${activa ? 'bg-[#eef3fd]' : 'hover:bg-[#f4f6fa]'}`}
                >
                  <span className="block truncate text-[10px] font-semibold text-[#334155]">{CORTO[e]}</span>
                  <span className={`block text-[16px] font-bold tabular-nums ${COLOR_ETAPA[e].texto}`}>{cuentas[e]}</span>
                  <span aria-hidden className={`mt-0.5 block h-[3px] rounded-full ${activa ? COLOR_ETAPA[e].barra : 'bg-[#e3e8ef]'}`} />
                </button>
              )
            })}
          </div>
        </div>

        <div role="group" aria-label="Mostrar" className="flex w-fit rounded-lg bg-[#f1f4f9] p-0.5 text-[12px] font-semibold">
          {[
            ['Todas', false],
            [`No leídas${sinLeer ? ` · ${sinLeer}` : ''}`, true],
          ].map(([t, v]) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={p.soloSinLeer === v}
              onClick={() => p.setSoloSinLeer(v as boolean)}
              className={`${foco} rounded-md px-2.5 py-1 ${p.soloSinLeer === v ? 'bg-white text-[#0f1b2d] shadow-sm' : 'text-[#5b6b80]'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <ul className="min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-0">
        {p.visibles.length === 0 && (
          <li className="px-4 py-8 text-center text-[13px] text-[#5b6b80]">
            No hay conversaciones con ese filtro.
            {p.etapa && (
              <button type="button" onClick={() => p.setEtapa(null)} className={`${foco} mt-2 block w-full font-semibold text-[#1f6feb]`}>
                Ver todas
              </button>
            )}
          </li>
        )}
        {p.visibles.map((c) => {
          const ultimo = c.mensajes.at(-1)!
          const quien = ultimo.de === 'cliente' ? '' : ultimo.de === 'ia' ? 'IA: ' : `${nombreCorto(vendedor(c.vendedor).nombre)}: `
          const elegido = c.id === p.abierto
          return (
            <li key={c.id}>
              <button
                type="button"
                data-chat={c.id}
                onClick={() => p.setAbierto(c.id)}
                aria-current={elegido ? 'true' : undefined}
                aria-label={`${c.cliente}, ${c.etapa}${c.sinLeer ? `, ${c.sinLeer} sin leer` : ''}`}
                className={`${foco} relative flex w-full gap-3 border-b border-[#eef1f5] px-4 py-3 text-left transition-colors ${
                  elegido ? 'bg-[#eef3fd]' : 'hover:bg-[#f8fafc]'
                }`}
              >
                {elegido && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-[#1f6feb]" />}
                <Avatar nombre={c.cliente} provincia={c.provincia} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className={`truncate text-[13.5px] text-[#0f1b2d] ${c.sinLeer ? 'font-bold' : 'font-semibold'}`}>{c.cliente}</span>
                    {c.ads && <Chip className="bg-[#eef1f5] text-[#475569]">Ads</Chip>}
                    <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[#5b6b80]">{ultimo.hora}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-[12.5px] ${c.sinLeer ? 'text-[#0f1b2d]' : 'text-[#5b6b80]'}`}>
                      {p.escribiendo === c.id ? <em className="not-italic text-[#16794a]">escribiendo…</em> : quien + ultimo.texto}
                    </span>
                    {c.sinLeer > 0 && (
                      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#1f6feb] px-1 text-[10.5px] font-bold text-white">
                        {c.sinLeer}
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 flex gap-1.5">
                    <Chip className={COLOR_ETAPA[c.etapa].chip}>{c.etapa}</Chip>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function SelectorEtapa({ chat, despachar, compacto }: { chat: Chat; despachar: Dispatch<Accion>; compacto?: boolean }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Etapa del chat</span>
      <select
        value={chat.etapa}
        onChange={(e) => despachar({ tipo: 'etapa', chat: chat.id, etapa: e.target.value as Etapa })}
        className={`${foco} cursor-pointer appearance-none rounded-full py-1 pl-2.5 pr-6 text-[12px] font-semibold ${COLOR_ETAPA[chat.etapa].chip} ${compacto ? '' : 'min-h-7'}`}
      >
        {ETAPAS.map((e) => (
          <option key={e} value={e}>
            {e}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-2 size-3 text-current" fill="none" stroke="currentColor" strokeWidth={2.4}>
        <path d="M6 9l6 6 6-6" />
      </svg>
    </label>
  )
}

function Charla(p: Props & { chat: Chat; onVolver?: () => void }) {
  const { chat, despachar } = p
  const [texto, setTexto] = useState('')
  const [menuForzado, setMenuForzado] = useState(false)
  const [activa, setActiva] = useState(0)
  const entrada = useRef<HTMLInputElement>(null)
  const fondo = useRef<HTMLDivElement>(null)
  const idMenu = useId()
  const atendido = vendedor(chat.vendedor)
  const volver = useRef<HTMLButtonElement>(null)

  // En angosto la lista se desmonta al abrir el chat: el foco no puede quedar en el aire.
  useEffect(() => {
    volver.current?.focus()
  }, [])

  // Lo que entra en el chat abierto ya está leído.
  useEffect(() => {
    if (chat.sinLeer) despachar({ tipo: 'abrir', chat: chat.id })
  }, [chat.id, chat.sinLeer, despachar])

  // Siempre se ve el último mensaje.
  useEffect(() => {
    const f = fondo.current
    if (f) f.scrollTop = f.scrollHeight
  }, [chat.id, chat.mensajes.length, p.escribiendo])

  const conBarra = /^\/\S*$/.test(texto)
  const opciones: RespuestaRapida[] = conBarra ? filtrarRapidas(respuestasRapidas, texto) : menuForzado ? respuestasRapidas : []
  const menuAbierto = opciones.length > 0
  const i = Math.min(activa, Math.max(0, opciones.length - 1))

  const usar = (r: RespuestaRapida) => {
    setTexto(r.texto)
    setMenuForzado(false)
    entrada.current?.focus()
  }

  const enviar = () => {
    if (!texto.trim()) return
    despachar({ tipo: 'enviar', chat: chat.id, texto })
    p.onEnviado(chat.id)
    setTexto('')
    setMenuForzado(false)
  }

  const ultimo = chat.mensajes.at(-1)!
  const sugerencia = !chat.sugerenciaVista && ultimo.de === 'cliente' ? sugerenciasIA[chat.id] : undefined

  return (
    <section aria-label={`Chat con ${chat.cliente}`} className="flex h-full min-h-0 min-w-0 flex-col bg-[#f4f6fa]">
      <header className="flex items-center gap-3 border-b border-[#e3e8ef] bg-white px-3 py-2.5 sm:px-4">
        {p.onVolver && (
          <button
            ref={volver}
            type="button"
            onClick={p.onVolver}
            aria-label="Volver a la bandeja"
            className={`${foco} -ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-[#334155] hover:bg-[#f1f4f9]`}
          >
            <Icono nombre="volver" />
          </button>
        )}
        <Avatar nombre={chat.cliente} provincia={chat.provincia} tam="size-9 text-[12px]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold text-[#0f1b2d]">{chat.cliente}</p>
          <p className="flex items-center gap-1.5 text-[11.5px] text-[#5b6b80]">
            {p.escribiendo === chat.id ? (
              <span className="text-[#16794a]">escribiendo…</span>
            ) : (
              <>
                <span className="truncate tabular-nums">{chat.telefono}</span>
                <span className="hidden sm:inline-flex">
                  <ChipProvincia provincia={chat.provincia} />
                </span>
              </>
            )}
          </p>
        </div>
        <SelectorEtapa chat={chat} despachar={despachar} />
      </header>

      <div ref={fondo} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" aria-live="polite" aria-relevant="additions">
        <p className="mx-auto w-fit rounded-full bg-white px-3 py-1 text-[11px] text-[#5b6b80] shadow-[0_0_0_1px_#e3e8ef]">
          {chat.vehiculo} · atiende {atendido.nombre}
        </p>
        {chat.mensajes.map((m) => (
          <Burbuja key={m.id} m={m} chat={chat} despachar={despachar} />
        ))}
        {p.escribiendo === chat.id && (
          <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-sm bg-white px-3.5 py-3 shadow-[0_0_0_1px_#e3e8ef]" aria-label="El cliente está escribiendo">
            {[0, 1, 2].map((k) => (
              <span key={k} className="size-1.5 rounded-full bg-[#94a3b8] motion-safe:animate-bounce" style={{ animationDelay: `${k * 0.15}s` }} />
            ))}
          </div>
        )}
      </div>

      {sugerencia && (
        <div className="mx-3 mb-2 rounded-xl border border-[#d9cdfb] bg-[#f7f4ff] p-3 sm:mx-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.05em] text-[#6a3fd1]">
            <Icono nombre="chispa" className="size-3.5" /> Sugerencia de la IA
          </p>
          <p className="mt-1 text-[13px] leading-snug text-[#24133f]">{sugerencia}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setTexto(sugerencia)
                despachar({ tipo: 'sugerencia', chat: chat.id })
                entrada.current?.focus()
              }}
              className={`${foco} rounded-lg bg-[#6a3fd1] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#5b32bd]`}
            >
              Usar respuesta
            </button>
            <button
              type="button"
              onClick={() => despachar({ tipo: 'sugerencia', chat: chat.id })}
              className={`${foco} rounded-lg px-3 py-1.5 text-[12px] font-semibold text-[#6a3fd1] hover:bg-[#ece5fd]`}
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (menuAbierto) usar(opciones[i])
          else enviar()
        }}
        className="relative flex items-center gap-2 border-t border-[#e3e8ef] bg-white px-3 py-2.5 sm:px-4"
      >
        {menuAbierto && (
          <ul
            id={idMenu}
            role="listbox"
            aria-label="Respuestas rápidas"
            className="absolute inset-x-3 bottom-full mb-2 max-h-56 list-none overflow-y-auto rounded-xl border border-[#e3e8ef] bg-white p-1 shadow-[0_12px_32px_-8px_rgba(15,27,45,0.25)] sm:inset-x-4"
          >
            <li role="presentation" className="px-2.5 pb-1 pt-1.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">
              Respuestas rápidas
            </li>
            {opciones.map((r, k) => (
              <li
                key={r.atajo}
                id={`${idMenu}-${k}`}
                role="option"
                aria-selected={k === i}
                onMouseDown={(e) => {
                  e.preventDefault()
                  usar(r)
                }}
                onMouseEnter={() => setActiva(k)}
                className={`cursor-pointer rounded-lg px-2.5 py-2 ${k === i ? 'bg-[#eef3fd]' : ''}`}
              >
                <span className="flex items-baseline gap-2 text-[12.5px]">
                  <span className="font-mono font-semibold text-[#1f6feb]">/{r.atajo}</span>
                  <span className="font-semibold text-[#0f1b2d]">{r.titulo}</span>
                </span>
                <span className="mt-0.5 block truncate text-[12px] text-[#5b6b80]">{r.texto}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setMenuForzado((v) => !v)
            setActiva(0)
            entrada.current?.focus()
          }}
          aria-label="Respuestas rápidas"
          aria-expanded={menuAbierto}
          aria-controls={menuAbierto ? idMenu : undefined}
          className={`${foco} grid size-9 shrink-0 place-items-center rounded-lg text-[#5b6b80] hover:bg-[#f1f4f9] hover:text-[#1f6feb] ${menuForzado ? 'bg-[#eef3fd] text-[#1f6feb]' : ''}`}
        >
          <Icono nombre="rayo" />
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Mensaje para {chat.cliente}</span>
          <input
            ref={entrada}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value)
              setActiva(0)
            }}
            onKeyDown={(e) => {
              if (!menuAbierto) return
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const n = opciones.length
                setActiva((i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
              } else if (e.key === 'Escape') {
                // Cierra el menú y no la ventana.
                e.preventDefault()
                e.stopPropagation()
                setMenuForzado(false)
                if (conBarra) setTexto('')
              }
            }}
            role="combobox"
            aria-expanded={menuAbierto}
            aria-controls={menuAbierto ? idMenu : undefined}
            aria-activedescendant={menuAbierto ? `${idMenu}-${i}` : undefined}
            aria-autocomplete="list"
            placeholder="Escribí un mensaje · / atajos"
            className="h-10 w-full rounded-full bg-[#f1f4f9] px-4 text-[13px] text-[#0f1b2d] outline-none placeholder:text-[#8593a6] focus-visible:ring-2 focus-visible:ring-[#1f6feb]"
          />
        </label>
        <button
          type="submit"
          aria-label="Enviar"
          disabled={!texto.trim()}
          className={`${foco} grid size-10 shrink-0 place-items-center rounded-full bg-[#1f6feb] text-white transition-colors hover:bg-[#195fd0] disabled:bg-[#b9cdf5]`}
        >
          <Icono nombre="enviar" className="size-[18px]" />
        </button>
      </form>
    </section>
  )
}

function Burbuja({ m, chat, despachar }: { m: MensajeVivo; chat: Chat; despachar: Dispatch<Accion> }) {
  const propio = m.de !== 'cliente'
  const autor = m.de === 'ia' ? 'IA de Requena' : m.de === 'vendedor' ? nombreCorto(vendedor(chat.vendedor).nombre) : null
  const marcar = (marca: Marca) =>
    despachar({ tipo: 'marcar', chat: chat.id, mensaje: m.id, marca: m.marca === marca ? undefined : marca })

  return (
    <div className={`flex flex-col ${propio ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-snug ${
          m.de === 'cliente'
            ? 'rounded-bl-sm bg-white text-[#0f1b2d] shadow-[0_0_0_1px_#e3e8ef]'
            : m.de === 'ia'
              ? 'rounded-br-sm bg-[#6a3fd1] text-white'
              : 'rounded-br-sm bg-[#1f6feb] text-white'
        }`}
      >
        {autor && (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-bold opacity-90">
            {m.de === 'ia' && <Icono nombre="chispa" className="size-3" />}
            {autor}
          </p>
        )}
        {m.texto}
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] text-[#5b6b80]">
        <span className="tabular-nums">{m.hora}</span>
        {m.auditoria && (
          <>
            <span aria-hidden>·</span>
            <span className={m.auditoria === 'bien' ? 'text-[#16794a]' : 'text-[#b42323]'}>
              IA: {m.auditoria === 'bien' ? 'bien' : 'para corregir'}
            </span>
            <span aria-hidden>·</span>
            <span className="sr-only">Tu revisión:</span>
            <BotonesMarca marca={m.marca} onMarcar={marcar} />
          </>
        )}
      </p>
    </div>
  )
}

/** Bien / Para corregir sobre un mensaje auditado; se comparte con la auditoría. */
export function BotonesMarca({ marca, onMarcar }: { marca?: Marca; onMarcar: (m: Marca) => void }) {
  return (
    <span className="inline-flex gap-1">
      {(['bien', 'para corregir'] as const).map((v) => {
        const on = marca === v
        const color = v === 'bien' ? 'text-[#16794a] bg-[#e1f6ea]' : 'text-[#b42323] bg-[#fde8e8]'
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onMarcar(v)}
            className={`${foco} inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
              on ? color : 'text-[#475569] hover:bg-[#e8edf4]'
            }`}
          >
            {on && <Icono nombre="check" className="size-3" />}
            {v === 'bien' ? 'Bien' : 'Para corregir'}
          </button>
        )
      })}
    </span>
  )
}

function Contacto({ chat, despachar }: { chat: Chat; despachar: Dispatch<Accion> }) {
  const v = vendedor(chat.vendedor)
  const filas: Array<[string, ReactNode]> = [
    ['Etapa', <SelectorEtapa key="e" chat={chat} despachar={despachar} compacto />],
    ['Asignado a', <Chip key="a" className="bg-[#e8f0fe] text-[#1a5fd0]">{v.nombre}</Chip>],
    ['Origen', <span key="o" className="text-[12px] font-semibold text-[#0f1b2d]">{chat.ads ? 'Meta Ads' : 'WhatsApp'}</span>],
  ]
  return (
    <aside aria-label="Datos del contacto" className="min-h-0 space-y-3 overflow-y-auto overscroll-contain border-l border-[#e3e8ef] bg-[#f4f6fa] p-3">
      <p className="px-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">Datos del contacto</p>
      <div className="rounded-xl border border-[#e3e8ef] bg-white p-4 text-center">
        <div className="flex justify-center">
          <Avatar nombre={chat.cliente} tam="size-14 text-[17px] bg-[#0f1b2d]!" />
        </div>
        <p className="mt-2.5 text-[14px] font-bold text-[#0f1b2d]">{chat.cliente}</p>
        <p className="mt-0.5 text-[12px] tabular-nums text-[#5b6b80]">{chat.telefono}</p>
        <div className="mt-2 flex justify-center">
          <ChipProvincia provincia={chat.provincia} />
        </div>
      </div>
      <div className="rounded-xl border border-[#e3e8ef] bg-white p-3">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">Vehículo</p>
        <p className="mt-1 text-[13px] font-semibold text-[#0f1b2d]">{chat.vehiculo}</p>
      </div>
      <dl className="divide-y divide-[#eef1f5] rounded-xl border border-[#e3e8ef] bg-white px-3">
        {filas.map(([t, d]) => (
          <div key={t} className="flex items-center justify-between gap-2 py-2.5">
            <dt className="whitespace-nowrap text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">{t}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}
