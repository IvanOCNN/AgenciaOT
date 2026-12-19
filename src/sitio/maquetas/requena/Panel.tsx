import { auditoria, panelDelDia, presupuestos, vendedores } from '../../../data/maquetas/requena'
import type { Chat } from './estado'
import { foco, tarjeta } from './estilos'
import { Avatar, Encabezado, Icono } from './ui'

interface Tarjeta {
  n: string
  texto: string
  alerta?: boolean
  onClick?: () => void
}

function Cifra({ n, texto, alerta, onClick }: Tarjeta) {
  const cuerpo = (
    <>
      <span className={`block text-[24px] font-bold tabular-nums leading-tight ${alerta ? 'text-[#b42323]' : 'text-[#0f1b2d]'}`}>{n}</span>
      <span className="mt-0.5 block text-[12px] text-[#475569]">{texto}</span>
      {onClick && <Icono nombre="flecha" className="absolute right-3 top-3 size-3.5 text-[#94a3b8]" />}
    </>
  )
  const clase = `${tarjeta} relative block w-full px-4 py-3 text-left ${alerta ? 'border-l-[3px] border-l-[#d33c3c]' : ''}`
  return onClick ? (
    <button type="button" onClick={onClick} className={`${clase} ${foco} transition-shadow hover:shadow-[0_4px_14px_-6px_rgba(15,27,45,0.2)]`}>
      {cuerpo}
    </button>
  ) : (
    <div className={clase}>{cuerpo}</div>
  )
}

export function Panel({ chats, onVerSinLeer }: { chats: Chat[]; onVerSinLeer: () => void }) {
  const sinLeer = chats.reduce((a, c) => a + c.sinLeer, 0)
  const atender: Tarjeta[] = [
    { n: String(panelDelDia.calientesEsperando), texto: 'clientes calientes esperando', alerta: true },
    { n: String(panelDelDia.chatsDemorados), texto: 'chats demorados', alerta: true },
    { n: String(sinLeer), texto: 'sin leer', alerta: sinLeer > 0, onClick: onVerSinLeer },
  ]
  const ritmo: Tarjeta[] = [
    { n: `${panelDelDia.respuestaPromedioMin}m`, texto: 'respuesta promedio del equipo' },
    { n: String(panelDelDia.presupuestosHoy), texto: 'presupuestos hoy' },
    { n: String(panelDelDia.sinSeguimiento), texto: 'presupuestos sin seguimiento' },
  ]

  const filas = vendedores.map((v) => {
    const suyos = chats.filter((c) => c.vendedor === v.id)
    const a = auditoria.find((x) => x.vendedor === v.id)
    return {
      v,
      sinLeer: suyos.reduce((s, c) => s + c.sinLeer, 0),
      activos: suyos.filter((c) => c.etapa !== 'Ganado' && c.etapa !== 'Perdido').length,
      respuesta: a?.respuestaMin ?? 0,
      presupuestos: presupuestos.filter((p) => p.vendedor === v.id).length,
    }
  })

  const titulo = 'text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#5b6b80]'

  return (
    <div className="space-y-4">
      <Encabezado titulo="Panel del día">
        <span className="text-[12px] text-[#5b6b80]">En vivo · se actualiza con la bandeja</span>
      </Encabezado>
      <section aria-label="Para atender ya">
        <p className={titulo}>Para atender ya</p>
        <div className="mt-2 grid grid-cols-1 gap-2.5 @xl:grid-cols-3">
          {atender.map((t) => (
            <Cifra key={t.texto} {...t} />
          ))}
        </div>
      </section>
      <section aria-label="Ritmo y movimiento">
        <p className={titulo}>Ritmo y movimiento</p>
        <div className="mt-2 grid grid-cols-1 gap-2.5 @xl:grid-cols-3">
          {ritmo.map((t) => (
            <Cifra key={t.texto} {...t} />
          ))}
        </div>
      </section>

      <div className={`${tarjeta} overflow-x-auto`}>
        <table className="w-full min-w-[520px] border-collapse text-left">
          <caption className="sr-only">Movimiento por vendedor</caption>
          <thead>
            <tr className="border-b border-[#e3e8ef]">
              {['Vendedor', 'Sin leer', 'Chats activos', 'Respuesta hoy', 'Presupuestos'].map((h, i) => (
                <th key={h} scope="col" className={`${titulo} px-4 py-2.5 ${i ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.v.id} className="border-b border-[#eef1f5] last:border-0">
                <th scope="row" className="px-4 py-2.5">
                  <span className="flex items-center gap-2.5">
                    <Avatar nombre={f.v.nombre} tam="size-7 text-[10.5px]" />
                    <span className="text-[13px] font-semibold text-[#0f1b2d]">{f.v.nombre}</span>
                  </span>
                </th>
                <td className={`px-4 py-2.5 text-right text-[13px] font-semibold tabular-nums ${f.sinLeer ? 'text-[#b42323]' : 'text-[#94a3b8]'}`}>{f.sinLeer}</td>
                <td className="px-4 py-2.5 text-right text-[13px] tabular-nums text-[#0f1b2d]">{f.activos}</td>
                <td className={`px-4 py-2.5 text-right text-[13px] font-semibold tabular-nums ${f.respuesta > 30 ? 'text-[#b42323]' : f.respuesta > 20 ? 'text-[#a15c07]' : 'text-[#16794a]'}`}>
                  {f.respuesta}m
                </td>
                <td className="px-4 py-2.5 text-right text-[13px] tabular-nums text-[#0f1b2d]">{f.presupuestos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
