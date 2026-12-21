import { useState, type Dispatch } from 'react'
import { ETAPAS, asesores, type Etapa, type IdAsesor, type Temperatura } from '../../../data/maquetas/mobot'
import { unidadDe, type Accion, type Estado } from './estado'
import { COLOR_ETAPA, foco } from './estilos'
import { Avatar, ChipTemperatura, Icono, Pildora, Selector } from './ui'

interface Props {
  estado: Estado
  despachar: Dispatch<Accion>
  irALead: (id: string) => void
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Pipeline({ estado, despachar, irALead }: Props) {
  const [busca, setBusca] = useState('')
  const [asesor, setAsesor] = useState<IdAsesor | 'todos' | 'nadie'>('todos')
  const [temp, setTemp] = useState<Temperatura | 'todas'>('todas')
  const [arrastrado, setArrastrado] = useState<string | null>(null)
  const [encima, setEncima] = useState<Etapa | null>(null)

  const q = sinTildes(busca.trim())
  const visibles = estado.leads.filter(
    (l) =>
      (asesor === 'todos' || (asesor === 'nadie' ? l.asesor === null : l.asesor === asesor)) &&
      (temp === 'todas' || l.temperatura === temp) &&
      (!q || sinTildes(l.nombre).includes(q)),
  )

  const soltar = (etapa: Etapa) => {
    if (arrastrado) despachar({ tipo: 'mover', lead: arrastrado, etapa })
    setArrastrado(null)
    setEncima(null)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-4 @2xl:px-6 @2xl:pt-6">
        <div>
          <p className="text-[12px] text-[#9fb0c9]">Leads / Pipeline</p>
          <h3 className="text-[24px] font-bold tracking-[-0.01em]">Pipeline</h3>
        </div>
        <div className="flex w-full flex-wrap gap-2 @3xl:w-auto">
          <label className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[9px] border border-[#26365a] bg-[#111c31] px-3 focus-within:border-[#9fb0c9] @3xl:w-48 @3xl:flex-none">
            <Icono nombre="lupa" className="size-4 shrink-0 text-[#9fb0c9]" />
            <span className="sr-only">Buscar en el pipeline</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar lead…" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#9fb0c9]" />
          </label>
          <label>
            <span className="sr-only">Asesor</span>
            <Selector value={asesor} onChange={(e) => setAsesor(e.target.value as typeof asesor)}>
              <option value="todos">Todos los asesores</option>
              {Object.entries(asesores).map(([id, a]) => (
                <option key={id} value={id}>
                  {a.nombre}
                </option>
              ))}
              <option value="nadie">Sin asignar</option>
            </Selector>
          </label>
          <label>
            <span className="sr-only">Temperatura</span>
            <Selector value={temp} onChange={(e) => setTemp(e.target.value as typeof temp)}>
              <option value="todas">Toda temperatura</option>
              <option value="Caliente">Calientes</option>
              <option value="Tibio">Tibios</option>
              <option value="Frío">Fríos</option>
            </Selector>
          </label>
        </div>
      </div>

      <p className="px-4 pt-2 text-[12px] text-[#9fb0c9] @2xl:px-6">Arrastrá una tarjeta a otra columna, o usá «Mover a».</p>

      <div className="min-h-0 flex-1 overflow-x-auto overscroll-contain px-4 pb-4 pt-3 @2xl:px-6">
        <div className="grid h-full min-w-[820px] grid-cols-5 gap-2">
          {ETAPAS.map((etapa) => {
            const deEsta = visibles.filter((l) => l.etapa === etapa)
            return (
              <section
                key={etapa}
                aria-label={`${etapa}: ${deEsta.length}`}
                onDragOver={(e) => {
                  if (!arrastrado) return
                  e.preventDefault()
                  setEncima(etapa)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEncima((x) => (x === etapa ? null : x))
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  soltar(etapa)
                }}
                className={`flex min-h-0 flex-col rounded-2xl border bg-[#101b30] transition-colors ${encima === etapa ? 'border-[#f2a33a] bg-[#1a2235]' : 'border-[#26365a]'}`}
              >
                <h4 className="flex items-center gap-2 px-3 pb-2 pt-3 text-[13px] font-semibold">
                  <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: COLOR_ETAPA[etapa] }} />
                  <span className="truncate">{etapa}</span>
                  <span className="ml-auto shrink-0 rounded-full bg-[#1e2c48] px-2 text-[11.5px] tabular-nums text-[#cfd8e6]">{deEsta.length}</span>
                </h4>
                <ul className="min-h-0 flex-1 list-none space-y-2 overflow-y-auto overscroll-contain px-1.5 pb-1.5">
                  {deEsta.length === 0 && <li className="rounded-xl border border-dashed border-[#26365a] px-3 py-6 text-center text-[12px] text-[#9fb0c9]">Sin leads</li>}
                  {deEsta.map((l) => {
                    const u = unidadDe(estado, l.unidad)
                    return (
                      <li
                        key={l.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', l.id)
                          e.dataTransfer.effectAllowed = 'move'
                          setArrastrado(l.id)
                        }}
                        onDragEnd={() => {
                          setArrastrado(null)
                          setEncima(null)
                        }}
                        className={`cursor-grab rounded-xl border border-[#26365a] bg-[#16233d] p-2 active:cursor-grabbing ${arrastrado === l.id ? 'opacity-40' : ''}`}
                      >
                        <button type="button" onClick={() => irALead(l.id)} className={`${foco} block w-full rounded-md text-left`} aria-label={`Abrir la conversación con ${l.nombre}`}>
                          <span className="flex items-center gap-2">
                            <Icono nombre="agarre" className="size-3.5 shrink-0 text-[#5d6f94]" />
                            <span className="truncate text-[13px] font-semibold">{l.nombre}</span>
                            {!!l.sinLeer && <span aria-hidden className="ml-auto size-2 shrink-0 rounded-full bg-[#f2a33a]" />}
                          </span>
                          <span className="mt-1 block truncate text-[11.5px] text-[#9fb0c9]">
                            {l.origen} · {l.hace}
                            {u ? ` · ${u.nombre}` : ''}
                          </span>
                          <span className="mt-2 flex items-center gap-1.5">
                            <ChipTemperatura t={l.temperatura} />
                            <span className="ml-auto">
                              {l.asesor ? <Avatar nombre={asesores[l.asesor].nombre} tam="size-6 text-[9.5px]" asesor /> : <Pildora className="bg-[#3a1d14] text-[#f7a58a]">Sin asignar</Pildora>}
                            </span>
                          </span>
                        </button>
                        <label className="mt-2 block">
                          <span className="sr-only">Mover a {l.nombre} a otra etapa</span>
                          <Selector value={l.etapa} onChange={(e) => despachar({ tipo: 'mover', lead: l.id, etapa: e.target.value as Etapa })} className="w-full">
                            {ETAPAS.map((x) => (
                              <option key={x} value={x}>
                                {x === l.etapa ? 'Mover a…' : x}
                              </option>
                            ))}
                          </Selector>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
