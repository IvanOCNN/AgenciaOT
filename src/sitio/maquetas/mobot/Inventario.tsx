import { useEffect, useRef, useState, type Dispatch } from 'react'
import { asesores, contarEstados, desarrollo, pisosDe, type Ambientes, type Torre, type Unidad } from '../../../data/maquetas/mobot'
import { COLOR_ESTADO, HORAS_RESERVA, unidadDe, vence, type Accion, type Estado } from './estado'
import { botonCrema, botonOscuro, foco, panel } from './estilos'
import { Icono, Pildora, Selector } from './ui'

interface Props {
  estado: Estado
  despachar: Dispatch<Accion>
  torre: Torre
  setTorre: (t: Torre) => void
  elegida: string | null
  setElegida: (id: string | null) => void
  cerrarUnidad: () => void
  /** La unidad que acaba de cambiar otro asesor: titila un momento. */
  destello: string | null
  irALead: (id: string) => void
  avisar: (texto: string) => void
}

const ESTADOS = ['disponible', 'reservada', 'vendida', 'bloqueada'] as const
const LEYENDA: Record<(typeof ESTADOS)[number], string> = {
  disponible: 'border border-[#cfd8e6]',
  reservada: 'bg-[#f2a33a]',
  vendida: 'bg-[#5d6f94]',
  bloqueada: 'bg-[#3a4b6e]',
}
const FILTROS: Array<Ambientes | 'Todas'> = ['Todas', 'Monoambiente', '2 ambientes', '3 ambientes']

const dolares = (n: number) => `USD ${n.toLocaleString('es-AR')}`
const mayuscula = (s: string) => s[0].toUpperCase() + s.slice(1)

export function Inventario({ estado, despachar, torre, setTorre, elegida, setElegida, cerrarUnidad, destello, irALead, avisar }: Props) {
  const [filtro, setFiltro] = useState<Ambientes | 'Todas'>('Todas')
  const [busca, setBusca] = useState('')
  const cuentas = contarEstados(estado.unidades, torre)
  const total = Object.values(cuentas).reduce((a, b) => a + b, 0)
  const q = busca.trim().toUpperCase()
  const u = unidadDe(estado, elegida ?? undefined)

  return (
    <div className="relative h-full">
      <div className="h-full overflow-y-auto overscroll-contain p-4 @2xl:p-6">
        <p className="text-[12px] text-[#9fb0c9]">Inventario / Desarrollos</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="flex flex-wrap items-center gap-3 text-[24px] font-bold tracking-[-0.01em] @2xl:text-[28px]">
              {desarrollo.nombre}
              <Pildora className="bg-[#14321f] text-[#5fd98d]" punto="#5fd98d">
                En vivo
              </Pildora>
            </h3>
            <p className="mt-1 text-[13px] text-[#9fb0c9]">
              {desarrollo.direccion} · Entrega {desarrollo.entrega} · {desarrollo.unidades} unidades en {desarrollo.torres.length} torres
            </p>
          </div>
          <label className="flex min-h-10 w-full items-center gap-2 rounded-[9px] border border-[#26365a] bg-[#111c31] px-3 focus-within:border-[#9fb0c9] @xl:w-52">
            <Icono nombre="lupa" className="size-4 text-[#9fb0c9]" />
            <span className="sr-only">Buscar unidad</span>
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar unidad: 10E"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#9fb0c9]"
            />
          </label>
        </div>

        <ul className="mt-5 grid list-none grid-cols-2 gap-3 p-0 @3xl:grid-cols-4">
          {ESTADOS.map((e) => (
            <li key={e} className={`${panel} px-4 py-3`}>
              <p className="flex items-center gap-2 text-[13px] text-[#cfd8e6]">
                <span aria-hidden className={`size-3 rounded-[3px] ${LEYENDA[e]}`} />
                {mayuscula(e)}
              </p>
              <p className="mt-1 text-[26px] font-bold leading-none tabular-nums">{cuentas[e]}</p>
              <p className="mt-1 text-[11.5px] text-[#9fb0c9]">
                {Math.round((cuentas[e] / total) * 100)}% de {torre}
              </p>
            </li>
          ))}
        </ul>

        <div className={`${panel} mt-4 p-3 @2xl:p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Torre" className="flex rounded-xl bg-[#0f1a2e] p-1">
              {desarrollo.torres.map((t) => (
                <button
                  key={t}
                  role="tab"
                  type="button"
                  aria-selected={t === torre}
                  onClick={() => {
                    setTorre(t)
                    setElegida(null)
                  }}
                  className={`${foco} min-h-9 rounded-[9px] px-4 text-[13.5px] font-semibold ${t === torre ? 'bg-[#1f2c47] text-[#eef2f8]' : 'text-[#9fb0c9] hover:text-[#eef2f8]'}`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTROS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filtro === f}
                  onClick={() => setFiltro(f)}
                  className={`${foco} min-h-9 rounded-full border px-3.5 text-[12.5px] font-medium ${
                    filtro === f ? 'border-transparent bg-[#f1ece4] text-[#0c1527]' : 'border-[#26365a] text-[#cfd8e6] hover:border-[#3a4b6e]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] border-separate border-spacing-[6px]">
              <caption className="sr-only">Unidades de {torre}, por piso</caption>
              <tbody>
                {pisosDe(estado.unidades, torre).map((piso) => (
                  <tr key={piso.numero}>
                    <th scope="row" className="w-16 whitespace-nowrap text-left text-[12.5px] font-normal text-[#cfd8e6]">
                      Piso {piso.numero}
                    </th>
                    {piso.unidades.map((x) => (
                      <td key={x.id} className="p-0">
                        <Celda
                          u={x}
                          apagada={filtro !== 'Todas' && x.ambientes !== filtro}
                          buscada={q.length > 0 && x.nombre.startsWith(q)}
                          elegida={x.id === elegida}
                          destello={x.id === destello}
                          onElegir={() => setElegida(x.id)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {u && (
        <Ficha
          key={u.id}
          u={u}
          estado={estado}
          despachar={despachar}
          onCerrar={cerrarUnidad}
          irALead={irALead}
          avisar={avisar}
        />
      )}
    </div>
  )
}

function Celda({ u, apagada, buscada, elegida, destello, onElegir }: { u: Unidad; apagada: boolean; buscada: boolean; elegida: boolean; destello: boolean; onElegir: () => void }) {
  return (
    <button
      type="button"
      onClick={onElegir}
      data-unidad={u.id}
      aria-pressed={elegida}
      aria-label={`${u.nombre}, ${u.tipo}, ${u.estado}${u.consultas ? `, ${u.consultas} consultas` : ''}`}
      className={`${foco} relative block min-h-12 w-full rounded-lg border px-2.5 py-1.5 text-left transition-[background-color,border-color,opacity] ${COLOR_ESTADO[u.estado]} ${
        apagada ? 'opacity-25' : ''
      } ${elegida || buscada ? 'outline-2 outline-offset-1 outline-[#f1ece4]' : ''} ${destello ? 'motion-safe:animate-[destello_0.6s_ease-in-out_3]' : ''}`}
    >
      <span className="block text-[13.5px] font-bold leading-tight">{u.nombre}</span>
      <span className="block text-[10.5px] text-[#cfd8e6]">{u.tipo}</span>
      {u.consultas > 0 && u.estado === 'disponible' && (
        <span aria-hidden className="absolute right-1.5 top-1.5 grid size-[18px] place-items-center rounded-full border border-[#eef2f8] text-[9.5px] font-bold">
          {u.consultas}
        </span>
      )}
    </button>
  )
}

function Ficha({
  u,
  estado,
  despachar,
  onCerrar,
  irALead,
  avisar,
}: {
  u: Unidad
  estado: Estado
  despachar: Dispatch<Accion>
  onCerrar: () => void
  irALead: (id: string) => void
  avisar: (texto: string) => void
}) {
  // Primero quien consultó esta unidad, después los más calientes.
  const candidatos = estado.leads
    .filter((l) => l.etapa !== 'Reserva')
    .sort((a, b) => Number(b.unidad === u.id) - Number(a.unidad === u.id) || Number(b.temperatura === 'Caliente') - Number(a.temperatura === 'Caliente'))
  const [para, setPara] = useState(candidatos[0]?.id ?? '')
  const interesados = estado.leads.filter((l) => l.unidad === u.id)
  const titular = u.reserva?.lead ? estado.leads.find((l) => l.id === u.reserva!.lead) : undefined
  // Reservar o vender saca el botón que tenía el foco: lo toma la ficha, para que Escape siga adentro.
  const raiz = useRef<HTMLElement>(null)
  const estadoAntes = useRef(u.estado)
  useEffect(() => {
    if (estadoAntes.current !== u.estado) raiz.current?.focus()
    estadoAntes.current = u.estado
  }, [u.estado])

  return (
    <aside
      ref={raiz}
      tabIndex={-1}
      aria-label={`Unidad ${u.nombre}`}
      className="outline-none absolute inset-x-0 bottom-0 z-10 max-h-[85%] overflow-y-auto rounded-t-2xl border border-[#26365a] bg-[#101b30] p-5 shadow-[0_-16px_40px_-12px_rgba(0,0,0,0.6)] @2xl:inset-y-0 @2xl:left-auto @2xl:max-h-none @2xl:w-[330px] @2xl:rounded-none @2xl:border-y-0 @2xl:border-r-0"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] text-[#9fb0c9]">
            {u.torre} · Piso {u.piso} · {u.lado}
          </p>
          <h4 className="mt-0.5 text-[26px] font-bold leading-tight">{u.nombre}</h4>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar la unidad" autoFocus className={`${foco} grid size-10 place-items-center rounded-lg border border-[#26365a] text-[#cfd8e6] hover:bg-[#1b2a48]`}>
          <Icono nombre="cerrar" className="size-4" />
        </button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
        <div>
          <dt className="text-[#9fb0c9]">Tipo</dt>
          <dd className="font-semibold">{u.tipo}</dd>
        </div>
        <div>
          <dt className="text-[#9fb0c9]">Precio de lista</dt>
          <dd className="font-semibold tabular-nums">{dolares(u.precio)}</dd>
        </div>
        <div>
          <dt className="text-[#9fb0c9]">Estado</dt>
          <dd className="font-semibold">{mayuscula(u.estado)}</dd>
        </div>
        <div>
          <dt className="text-[#9fb0c9]">Consultas</dt>
          <dd className="font-semibold">{u.consultas}</dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-[#26365a] pt-4">
        {u.estado === 'disponible' && (
          <>
            <label className="block text-[12.5px] font-semibold text-[#cfd8e6]">
              Reservar para
              <Selector value={para} onChange={(e) => setPara(e.target.value)} className="mt-1.5 w-full">
                {candidatos.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                    {l.unidad === u.id ? ' · la consultó' : ''}
                  </option>
                ))}
              </Selector>
            </label>
            <button
              type="button"
              disabled={!para}
              onClick={() => {
                despachar({ tipo: 'reservar', unidad: u.id, lead: para })
                avisar(`Reservaste el ${u.nombre} por ${HORAS_RESERVA} h`)
              }}
              className={`${botonCrema} mt-3 w-full`}
            >
              <Icono nombre="etiqueta" className="size-4" />
              Reservar por {HORAS_RESERVA} h
            </button>
            <p className="mt-2 text-[12px] leading-relaxed text-[#9fb0c9]">Si nadie la confirma, se libera sola al vencer. Todo el equipo la ve reservada al instante.</p>
          </>
        )}
        {u.estado === 'reservada' && (
          <>
            <p className="rounded-xl border border-[#f2a33a]/50 bg-[#f2a33a]/10 px-3.5 py-3 text-[13px] leading-relaxed">
              <strong className="block text-[#f2a33a]">Reservada · {vence(u.reserva?.horas ?? HORAS_RESERVA)}</strong>
              {titular ? `Para ${titular.nombre}.` : 'La reservó otro asesor.'} Nadie más puede reservarla mientras tanto.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  despachar({ tipo: 'vender', unidad: u.id })
                  avisar(`¡Vendiste el ${u.nombre}!`)
                }}
                className={botonCrema}
              >
                Marcar vendida
              </button>
              <button type="button" onClick={() => despachar({ tipo: 'liberar', unidad: u.id })} className={botonOscuro}>
                Liberar
              </button>
            </div>
            {titular && (
              <button type="button" onClick={() => irALead(titular.id)} className={`${foco} mt-3 text-[12.5px] font-semibold text-[#cfd8e6] underline underline-offset-4 hover:text-white`}>
                Ver la conversación con {titular.nombre}
              </button>
            )}
          </>
        )}
        {u.estado === 'vendida' && <p className="text-[13px] text-[#cfd8e6]">Vendida. Sale de la lista de precios y de lo que se ofrece.</p>}
        {u.estado === 'bloqueada' && <p className="text-[13px] text-[#cfd8e6]">Bloqueada por la desarrolladora: no se ofrece ni se puede reservar.</p>}
      </div>

      {interesados.length > 0 && (
        <div className="mt-5 border-t border-[#26365a] pt-4">
          <p className="text-[12.5px] font-semibold text-[#cfd8e6]">Leads que la miran</p>
          <ul className="mt-2 grid list-none gap-1.5 p-0">
            {interesados.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => irALead(l.id)} className={`${foco} flex min-h-10 w-full items-center justify-between rounded-lg px-2 text-left text-[13px] hover:bg-[#1b2a48]`}>
                  <span>{l.nombre}</span>
                  <span className="text-[11.5px] text-[#9fb0c9]">{l.asesor ? asesores[l.asesor].nombre.split(' ')[0] : 'Sin asignar'} →</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  )
}
