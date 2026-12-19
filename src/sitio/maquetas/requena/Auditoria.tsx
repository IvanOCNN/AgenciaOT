import { useState, type Dispatch } from 'react'
import { auditoria, vendedor } from '../../../data/maquetas/requena'
import { BotonesMarca } from './Conversaciones'
import type { Accion, Chat } from './estado'
import { foco, tarjeta } from './estilos'
import { Avatar, Chip, Encabezado, Icono } from './ui'

const nivel = (n: number) =>
  n >= 90
    ? { chip: 'bg-[#e1f6ea] text-[#16794a]', barra: 'bg-[#1e9e5e]', texto: 'bien' }
    : n >= 70
      ? { chip: 'bg-[#fdf3dc] text-[#a15c07]', barra: 'bg-[#d98b0b]', texto: 'atención' }
      : { chip: 'bg-[#fde8e8] text-[#b42323]', barra: 'bg-[#d33c3c]', texto: 'falla' }

export function Auditoria({ chats, despachar, onIrAlChat }: { chats: Chat[]; despachar: Dispatch<Accion>; onIrAlChat: (id: string) => void }) {
  const [quien, setQuien] = useState<string | null>(null)
  const ranking = [...auditoria].sort((a, b) => b.cumplimiento - a.cumplimiento)
  const auditados = chats.flatMap((c) => c.mensajes.filter((m) => m.auditoria).map((m) => ({ c, m })))
  const visibles = auditados.filter(({ c }) => !quien || c.vendedor === quien)
  const total = auditoria.reduce((a, x) => a + x.auditorias, 0)
  const promedio = Math.round(auditoria.reduce((a, x) => a + x.cumplimiento * x.auditorias, 0) / total)
  const respuesta = Math.round(auditoria.reduce((a, x) => a + x.respuestaMin * x.auditorias, 0) / total)
  const revisados = auditados.filter(({ m }) => m.marca).length
  const mejor = ranking[0]
  const peor = ranking.at(-1)!

  const cifras = [
    { t: 'Cumplimiento promedio', n: `${promedio}%`, d: `${total} auditadas`, c: nivel(promedio).chip.split(' ')[1] },
    { t: 'Respuesta promedio', n: `${respuesta} min`, d: 'conversaciones auditadas' },
    { t: 'Revisados por vos', n: `${revisados} / ${auditados.length}`, d: 'mensajes de la demo' },
  ]

  return (
    <div className="space-y-4">
      <Encabezado titulo="Auditoría">
        <label className="flex items-center gap-2 rounded-lg border border-[#e3e8ef] bg-white py-1 pl-3 pr-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">
          Vendedor
          <select
            value={quien ?? ''}
            onChange={(e) => setQuien(e.target.value || null)}
            className={`${foco} rounded-md bg-white py-0.5 pr-1 text-[12.5px] font-semibold normal-case tracking-normal text-[#0f1b2d]`}
          >
            <option value="">Todos</option>
            {ranking.map((a) => (
              <option key={a.vendedor} value={a.vendedor}>
                {vendedor(a.vendedor).nombre}
              </option>
            ))}
          </select>
        </label>
      </Encabezado>

      <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-3">
        {cifras.map((x) => (
          <div key={x.t} className={`${tarjeta} px-4 py-3`}>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]">{x.t}</p>
            <p className={`mt-1 text-[24px] font-bold tabular-nums leading-tight ${x.c ?? 'text-[#0f1b2d]'}`}>{x.n}</p>
            <p className="mt-0.5 text-[12px] text-[#475569]">{x.d}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[1fr_1fr]">
        <section aria-labelledby="ranking-titulo" className={`${tarjeta} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-[#e3e8ef] px-4 py-3">
            <h4 id="ranking-titulo" className="text-[14px] font-bold text-[#0f1b2d]">Ranking por vendedor</h4>
            <span className="text-[12px] text-[#5b6b80]">{ranking.length} vendedores</span>
          </div>
          <ul className="list-none divide-y divide-[#eef1f5] p-0">
            {ranking.map((a) => {
              const v = vendedor(a.vendedor)
              const n = nivel(a.cumplimiento)
              const on = quien === a.vendedor
              return (
                <li key={a.vendedor}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setQuien(on ? null : a.vendedor)}
                    className={`${foco} flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${on ? 'bg-[#eef3fd]' : 'hover:bg-[#f8fafc]'}`}
                  >
                    <Avatar nombre={v.nombre} tam="size-9 text-[12px]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-[#0f1b2d]">{v.nombre}</span>
                        <Chip className={n.chip}>
                          {a.cumplimiento}% · {n.texto}
                        </Chip>
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-[#5b6b80]">
                        respuesta prom. {a.respuestaMin} min · {a.auditorias} auditorías
                      </span>
                      <span aria-hidden className="mt-1.5 block h-1 rounded-full bg-[#eef1f5]">
                        <span className={`block h-full rounded-full ${n.barra}`} style={{ width: `${a.cumplimiento}%` }} />
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="space-y-4">
          <section aria-label="Reporte diario" className="overflow-hidden rounded-xl border border-[#13284a] bg-white">
            <div className="flex items-center gap-2 bg-[#13284a] px-4 py-3 text-white">
              <Icono nombre="chispa" className="size-4" />
              <div>
                <p className="text-[13.5px] font-bold">Reporte diario</p>
                <p className="text-[11.5px] opacity-75">lo escribe la IA al cerrar el día</p>
              </div>
            </div>
            <ul className="list-disc space-y-1.5 py-3 pl-8 pr-4 text-[12.5px] text-[#0f1b2d] marker:text-[#1f6feb]">
              <li>Cumplimiento promedio del equipo: {promedio}%.</li>
              <li>
                {vendedor(mejor.vendedor).nombre} lideró con {mejor.cumplimiento}%.
              </li>
              <li>
                {vendedor(peor.vendedor).nombre} necesita atención: {peor.cumplimiento}% y {peor.respuestaMin} min de respuesta.
              </li>
            </ul>
          </section>

          <section aria-labelledby="revisar-titulo" className={`${tarjeta} overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-[#e3e8ef] px-4 py-3">
              <h4 id="revisar-titulo" className="text-[14px] font-bold text-[#0f1b2d]">Mensajes auditados</h4>
              <span className="text-[12px] text-[#5b6b80]">{visibles.length}</span>
            </div>
            <ul className="list-none divide-y divide-[#eef1f5] p-0">
              {visibles.length === 0 && <li className="px-4 py-6 text-center text-[12.5px] text-[#5b6b80]">Sin mensajes auditados de este vendedor.</li>}
              {visibles.map(({ c, m }) => (
                <li key={m.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#5b6b80]">
                    <span className="truncate">
                      <span className="font-semibold text-[#0f1b2d]">{m.de === 'ia' ? 'IA' : vendedor(c.vendedor).nombre}</span> a {c.cliente} · {m.hora}
                    </span>
                    <Chip className={m.auditoria === 'bien' ? 'bg-[#e1f6ea] text-[#16794a]' : 'bg-[#fde8e8] text-[#b42323]'}>
                      {m.auditoria === 'bien' ? (
                        'IA: bien'
                      ) : (
                        <>
                          <Icono nombre="alerta" className="size-3" /> IA: para corregir
                        </>
                      )}
                    </Chip>
                  </div>
                  <p className="mt-1 text-[13px] text-[#0f1b2d]">“{m.texto}”</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <BotonesMarca marca={m.marca} onMarcar={(marca) => despachar({ tipo: 'marcar', chat: c.id, mensaje: m.id, marca: m.marca === marca ? undefined : marca })} />
                    <button type="button" onClick={() => onIrAlChat(c.id)} className={`${foco} rounded text-[12px] font-semibold text-[#1f6feb] hover:underline`}>
                      Ver chat
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
