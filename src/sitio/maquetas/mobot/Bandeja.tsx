import { useEffect, useRef, useState, type Dispatch } from 'react'
import { ETAPAS, asesores, iaGenerica, iaPorLead, type Etapa, type IdAsesor, type Lead, type Temperatura } from '../../../data/maquetas/mobot'
import { FILTROS, filtrarLeads, unidadDe, type Accion, type Estado, type Filtro } from './estado'
import { COLOR_ETAPA, TEMPERATURA, foco } from './estilos'
import { Avatar, ChipTemperatura, Icono, Pildora, Selector } from './ui'

interface Props {
  estado: Estado
  despachar: Dispatch<Accion>
  abierto: string | null
  setAbierto: (id: string | null) => void
  /** Qué lead está escribiendo. */
  escribiendo: string | null
  /** El asesor escribió: la demo hace que el lead conteste. */
  onEnviado: (lead: string) => void
  irAUnidad: (id: string) => void
  angosto: boolean
  ancho: number
}

const TEMPERATURAS: Temperatura[] = ['Frío', 'Tibio', 'Caliente']

export function Bandeja(p: Props) {
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busca, setBusca] = useState('')
  const lead = p.estado.leads.find((l) => l.id === p.abierto) ?? null
  const conPanel = p.ancho >= 920
  const visibles = filtrarLeads(p.estado.leads, filtro, busca)

  const lista = (
    <section aria-label="Leads" className="flex h-full min-h-0 flex-col border-r border-[#26365a]">
      <div className="space-y-3 border-b border-[#26365a] px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[18px] font-bold">Leads</h3>
          <span className="text-[12px] text-[#9fb0c9]">{visibles.length} de {p.estado.leads.length}</span>
        </div>
        <label className="flex min-h-9 items-center gap-2 rounded-[9px] border border-[#26365a] bg-[#111c31] px-3 focus-within:border-[#9fb0c9]">
          <Icono nombre="lupa" className="size-4 shrink-0 text-[#9fb0c9]" />
          <span className="sr-only">Buscar lead</span>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Nombre, teléfono u origen…"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#9fb0c9]"
          />
        </label>
        <div role="group" aria-label="Filtrar leads" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={`${foco} min-h-8 shrink-0 rounded-full border px-3 text-[12px] font-medium ${
                filtro === f.id ? 'border-transparent bg-[#f1ece4] text-[#0c1527]' : 'border-[#26365a] text-[#cfd8e6] hover:border-[#3a4b6e]'
              }`}
            >
              {f.nombre}
            </button>
          ))}
        </div>
      </div>
      <ul className="min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-0">
        {visibles.length === 0 && <li className="px-4 py-8 text-center text-[13px] text-[#9fb0c9]">Ningún lead con ese filtro.</li>}
        {visibles.map((l) => {
          const ultimo = l.mensajes.at(-1)
          const elegido = l.id === p.abierto
          return (
            <li key={l.id}>
              <button
                type="button"
                data-lead={l.id}
                onClick={() => p.setAbierto(l.id)}
                aria-current={elegido ? 'true' : undefined}
                aria-label={`${l.nombre}, ${l.etapa}, ${l.temperatura}${l.sinLeer ? `, ${l.sinLeer} sin leer` : ''}`}
                className={`${foco} relative flex w-full gap-3 border-b border-[#1c2a46] px-4 py-3 text-left transition-colors ${elegido ? 'bg-[#1b2a48]' : 'hover:bg-[#15223b]'}`}
              >
                {elegido && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-[#f2a33a]" />}
                <Avatar nombre={l.nombre} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className={`truncate text-[13.5px] ${l.sinLeer ? 'font-bold' : 'font-semibold'}`}>{l.nombre}</span>
                    <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[#9fb0c9]">{ultimo?.hora}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-[12.5px] ${l.sinLeer ? 'text-[#eef2f8]' : 'text-[#9fb0c9]'}`}>
                      {p.escribiendo === l.id ? <em className="not-italic text-[#5fd98d]">escribiendo…</em> : `${ultimo?.de === 'asesor' ? 'Vos: ' : ''}${ultimo?.texto ?? ''}`}
                    </span>
                    {!!l.sinLeer && (
                      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#f2a33a] px-1 text-[10.5px] font-bold text-[#0c1527]">{l.sinLeer}</span>
                    )}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <Pildora punto={COLOR_ETAPA[l.etapa]}>{l.etapa}</Pildora>
                    <ChipTemperatura t={l.temperatura} />
                    {!l.asesor && <Pildora className="bg-[#3a1d14] text-[#f7a58a]">Sin asignar</Pildora>}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )

  // La charla sigue montada aunque al ampliar haya lugar para la lista.
  const columnas = conPanel ? 'grid-cols-[280px_1fr_240px]' : 'grid-cols-[260px_1fr]'
  return (
    <div className={`grid h-full min-h-0 ${p.angosto ? 'grid-cols-1' : columnas}`}>
      {(!p.angosto || !lead) && lista}
      {lead ? (
        <Charla key={lead.id} {...p} lead={lead} conPanel={conPanel} onVolver={p.angosto ? () => p.setAbierto(null) : undefined} />
      ) : !p.angosto && (
        <div className="grid place-items-center text-[13px] text-[#9fb0c9]">Elegí un lead</div>
      )}
      {conPanel && lead && <Ficha lead={lead} {...p} />}
    </div>
  )
}

function SelectorEtapa({ lead, despachar }: { lead: Lead; despachar: Dispatch<Accion> }) {
  return (
    <label className="shrink-0">
      <span className="sr-only">Etapa del lead</span>
      <Selector value={lead.etapa} onChange={(e) => despachar({ tipo: 'mover', lead: lead.id, etapa: e.target.value as Etapa })}>
        {ETAPAS.map((e) => (
          <option key={e} value={e}>
            {e}
          </option>
        ))}
      </Selector>
    </label>
  )
}

function Resumen({ lead }: { lead: Lead }) {
  const { resumen } = iaPorLead[lead.id] ?? iaGenerica
  return (
    <div className="rounded-xl border border-[#3b3366] bg-[#1b1a3a] p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.05em] text-[#b7a8ff]">
        <Icono nombre="chispa" className="size-3.5" /> Resumen de la IA
      </p>
      <p className="mt-1 text-[12.5px] leading-snug text-[#e4defc]">{resumen}</p>
    </div>
  )
}

function Charla(p: Props & { lead: Lead; onVolver?: () => void; conPanel?: boolean }) {
  const { lead, despachar } = p
  const [texto, setTexto] = useState('')
  const entrada = useRef<HTMLInputElement>(null)
  const fondo = useRef<HTMLDivElement>(null)
  const volver = useRef<HTMLButtonElement>(null)
  const u = unidadDe(p.estado, lead.unidad)

  useEffect(() => {
    volver.current?.focus()
  }, [])

  // Lo que entra en el chat abierto ya está leído.
  useEffect(() => {
    if (lead.sinLeer) despachar({ tipo: 'abrir', lead: lead.id })
  }, [lead.id, lead.sinLeer, despachar])

  useEffect(() => {
    const f = fondo.current
    if (f) f.scrollTop = f.scrollHeight
  }, [lead.id, lead.mensajes.length, p.escribiendo])

  const enviar = () => {
    if (!texto.trim()) return
    despachar({ tipo: 'enviar', lead: lead.id, texto })
    p.onEnviado(lead.id)
    setTexto('')
  }

  return (
    <section aria-label={`Chat con ${lead.nombre}`} className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-[#26365a] px-3 py-2.5 @xl:px-4">
        {p.onVolver && (
          <button
            ref={volver}
            type="button"
            onClick={p.onVolver}
            aria-label="Volver a los leads"
            className={`${foco} -ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-[#cfd8e6] hover:bg-[#1b2a48]`}
          >
            <Icono nombre="volver" />
          </button>
        )}
        <Avatar nombre={lead.nombre} tam="size-9 text-[12px]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold">{lead.nombre}</p>
          <p className="truncate text-[11.5px] text-[#9fb0c9]">
            {p.escribiendo === lead.id ? <span className="text-[#5fd98d]">escribiendo…</span> : `${lead.origen} · ${lead.telefono}`}
          </p>
        </div>
        <SelectorEtapa lead={lead} despachar={despachar} />
      </header>

      <div ref={fondo} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-4 @xl:px-5" aria-live="polite" aria-relevant="additions">
        {!p.conPanel && (
          <>
            <Resumen lead={lead} />
            {u && (
              <button type="button" onClick={() => p.irAUnidad(u.id)} className={`${foco} flex w-full items-center justify-between gap-2 rounded-xl border border-[#26365a] px-3 py-2 text-left text-[12.5px] hover:bg-[#15223b]`}>
                <span>
                  Consultó el <strong>{u.nombre}</strong> · {u.torre} · {u.estado}
                </span>
                <span className="text-[#9fb0c9]">Ver en el inventario →</span>
              </button>
            )}
          </>
        )}
        {lead.mensajes.map((m, k) => (
          <div key={k} className={`flex ${m.de === 'asesor' ? 'justify-end' : ''}`}>
            <p
              className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-[13px] leading-snug ${
                m.de === 'asesor' ? 'rounded-br-sm bg-[#f1ece4] text-[#0c1527]' : 'rounded-bl-sm bg-[#1c2a46] text-[#eef2f8]'
              }`}
            >
              {m.texto}
              <span className={`ml-2 align-bottom text-[10.5px] tabular-nums ${m.de === 'asesor' ? 'text-[#6b7280]' : 'text-[#9fb0c9]'}`}>{m.hora}</span>
            </p>
          </div>
        ))}
        {p.escribiendo === lead.id && (
          <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-sm bg-[#1c2a46] px-3.5 py-3" aria-label={`${lead.nombre} está escribiendo`}>
            {[0, 1, 2].map((k) => (
              <span key={k} className="size-1.5 rounded-full bg-[#9fb0c9] motion-safe:animate-bounce" style={{ animationDelay: `${k * 0.15}s` }} />
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          enviar()
        }}
        className="flex items-center gap-2 border-t border-[#26365a] px-3 py-2.5 @xl:px-4"
      >
        <button
          type="button"
          onClick={() => {
            setTexto((iaPorLead[lead.id] ?? iaGenerica).sugerencia)
            entrada.current?.focus()
          }}
          className={`${foco} inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[9px] border border-[#3b3366] bg-[#1b1a3a] px-3 text-[12.5px] font-semibold text-[#b7a8ff] hover:bg-[#25234d]`}
        >
          <Icono nombre="chispa" className="size-4" />
          <span className="hidden @md:inline">Sugerir</span>
          <span className="sr-only @md:hidden">Sugerir respuesta con IA</span>
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Mensaje para {lead.nombre}</span>
          <input
            ref={entrada}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Escribí por WhatsApp…"
            className="min-h-10 w-full rounded-[9px] border border-[#26365a] bg-[#111c31] px-3 text-[13px] outline-none placeholder:text-[#9fb0c9] focus:border-[#9fb0c9]"
          />
        </label>
        <button
          type="submit"
          disabled={!texto.trim()}
          aria-label="Enviar"
          className={`${foco} grid size-10 shrink-0 place-items-center rounded-[9px] bg-[#f1ece4] text-[#0c1527] hover:bg-white disabled:opacity-40`}
        >
          <Icono nombre="enviar" className="size-[18px]" />
        </button>
      </form>
    </section>
  )
}

function Ficha({ lead, estado, despachar, irAUnidad }: Props & { lead: Lead }) {
  const u = unidadDe(estado, lead.unidad)
  return (
    <aside aria-label={`Datos de ${lead.nombre}`} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain border-l border-[#26365a] p-4">
      <Resumen lead={lead} />
      <label className="block text-[12px] font-semibold text-[#9fb0c9]">
        Asesor
        <Selector
          value={lead.asesor ?? ''}
          onChange={(e) => despachar({ tipo: 'asignar', lead: lead.id, asesor: (e.target.value || null) as IdAsesor | null })}
          className="mt-1.5 w-full"
        >
          <option value="">Sin asignar</option>
          {Object.entries(asesores).map(([id, a]) => (
            <option key={id} value={id}>
              {a.nombre}
            </option>
          ))}
        </Selector>
      </label>
      <fieldset>
        <legend className="text-[12px] font-semibold text-[#9fb0c9]">Temperatura</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-[10px] bg-[#0f1a2e] p-1">
          {TEMPERATURAS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={lead.temperatura === t}
              onClick={() => despachar({ tipo: 'temperatura', lead: lead.id, temperatura: t })}
              className={`${foco} min-h-8 rounded-[7px] text-[11.5px] font-semibold ${lead.temperatura === t ? TEMPERATURA[t].clase : 'text-[#9fb0c9] hover:text-[#eef2f8]'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <dl className="space-y-2 text-[12.5px]">
        <div>
          <dt className="text-[#9fb0c9]">Teléfono</dt>
          <dd className="tabular-nums">{lead.telefono}</dd>
        </div>
        <div>
          <dt className="text-[#9fb0c9]">Origen</dt>
          <dd>
            {lead.origen} · entró {lead.hace}
          </dd>
        </div>
        <div>
          <dt className="text-[#9fb0c9]">Unidad</dt>
          <dd>
            {u ? (
              <button type="button" onClick={() => irAUnidad(u.id)} className={`${foco} font-semibold underline underline-offset-4 hover:text-white`}>
                {u.nombre} · {u.torre} · {u.estado}
              </button>
            ) : (
              'Todavía no eligió'
            )}
          </dd>
        </div>
      </dl>
    </aside>
  )
}
