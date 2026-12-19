import { useState } from 'react'
import { presupuestos, vendedor, vendedores } from '../../../data/maquetas/requena'
import type { Chat } from './estado'
import { foco, pesos, tarjeta } from './estilos'
import { Avatar, Chip, ChipProvincia, Encabezado, Icono } from './ui'

export function Presupuestos({ chats, onIrAlChat }: { chats: Chat[]; onIrAlChat: (id: string) => void }) {
  const [quien, setQuien] = useState<string | null>(null)
  const lista = presupuestos.filter((p) => !quien || p.vendedor === quien)
  const total = lista.reduce((a, p) => a + p.total, 0)
  const conPresupuesto = vendedores
    .map((v) => ({ v, n: presupuestos.filter((p) => p.vendedor === v.id).length }))
    .filter((x) => x.n > 0)

  const chip = (activo: boolean) =>
    `${foco} inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors ${
      activo ? 'border-[#1f6feb] bg-[#eef3fd] text-[#1a5fd0]' : 'border-[#e3e8ef] bg-white text-[#0f1b2d] hover:border-[#c5d0de]'
    }`

  return (
    <div className="space-y-4">
      <Encabezado titulo="Presupuestos IA">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e8ef] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0f1b2d]">
          <Icono nombre="reloj" className="size-3.5 text-[#5b6b80]" /> Hoy
        </span>
      </Encabezado>

      <div className={`${tarjeta} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-4`}>
        <div className="flex gap-10">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">Presupuestos</p>
            <p className="mt-0.5 text-[26px] font-bold tabular-nums leading-tight text-[#0f1b2d]">{lista.length}</p>
          </div>
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">En total</p>
            <p className="mt-0.5 text-[26px] font-bold tabular-nums leading-tight text-[#0f1b2d]">{pesos(total)}</p>
          </div>
        </div>
        <div role="group" aria-label="Filtrar por vendedor" className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!quien} onClick={() => setQuien(null)} className={chip(!quien)}>
            Todos <span className="font-normal opacity-70">{presupuestos.length}</span>
          </button>
          {conPresupuesto.map(({ v, n }) => (
            <button key={v.id} type="button" aria-pressed={quien === v.id} onClick={() => setQuien(quien === v.id ? null : v.id)} className={chip(quien === v.id)}>
              {v.nombre.split(' ')[0]} <span className="font-normal opacity-70">{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={`${tarjeta} overflow-hidden`}>
        <div className="hidden grid-cols-[56px_1.1fr_1.6fr_110px_120px_96px] gap-4 border-b border-[#e3e8ef] px-5 py-2.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80] @3xl:grid">
          <span>Hora</span>
          <span>Cliente</span>
          <span>Presupuesto</span>
          <span className="text-right">Total</span>
          <span>Lo mandó</span>
          <span className="sr-only">Acción</span>
        </div>
        <ul className="list-none divide-y divide-[#eef1f5] p-0">
          {lista.map((p) => {
            const chat = chats.find((c) => c.cliente === p.cliente)
            const v = vendedor(p.vendedor)
            return (
              <li
                key={p.detalle}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 @3xl:grid-cols-[56px_1.1fr_1.6fr_110px_120px_96px] @3xl:px-5"
              >
                <span className="hidden text-[13px] font-semibold tabular-nums text-[#0f1b2d] @3xl:block">{p.hora}</span>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Avatar nombre={p.cliente} provincia={p.provincia} tam="size-8 text-[11px]" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-[#0f1b2d]">{p.cliente}</span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <ChipProvincia provincia={p.provincia} />
                      <span className="text-[11px] tabular-nums text-[#5b6b80] @3xl:hidden">{p.hora}</span>
                    </span>
                  </span>
                </span>
                <span className="col-span-2 row-start-2 min-w-0 @3xl:col-span-1 @3xl:row-start-auto">
                  <span className="block truncate text-[13px] font-semibold text-[#0f1b2d]">{p.vehiculo}</span>
                  <span className="block truncate text-[12px] text-[#5b6b80]">{p.detalle}</span>
                </span>
                <span className="col-start-2 row-start-1 text-right text-[14px] font-bold tabular-nums text-[#0f1b2d] @3xl:col-start-auto @3xl:row-start-auto">
                  {pesos(p.total)}
                </span>
                <span className="hidden @3xl:block">
                  <Chip className="bg-[#e8f0fe] text-[#1a5fd0]">{v.nombre.split(' ')[0]}</Chip>
                </span>
                <span className="col-span-2 row-start-3 @3xl:col-span-1 @3xl:row-start-auto @3xl:text-right">
                  {chat ? (
                    <button
                      type="button"
                      onClick={() => onIrAlChat(chat.id)}
                      className={`${foco} inline-flex items-center gap-1.5 rounded-lg bg-[#1f6feb] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#195fd0]`}
                    >
                      <Icono nombre="chat" className="size-3.5" /> Ir al chat
                    </button>
                  ) : (
                    <span className="text-[11.5px] text-[#8593a6]">Chat archivado</span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
