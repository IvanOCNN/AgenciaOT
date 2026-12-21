import type { Dispatch } from 'react'
import { asesores, usuario, visitasDeHoy } from '../../../data/maquetas/mobot'
import { hora, numeros, type Accion, type Estado } from './estado'
import { foco, panel } from './estilos'
import { Avatar, Icono, Pildora } from './ui'

interface Props {
  estado: Estado
  despachar: Dispatch<Accion>
  irALead: (id: string) => void
}

export function Inicio({ estado, despachar, irALead }: Props) {
  const pendientes = estado.tareas.filter((t) => !t.hecha).length
  return (
    <div className="h-full overflow-y-auto overscroll-contain p-4 @2xl:p-6">
      <p className="text-[12px] text-[#9fb0c9]">Hoy · {hora(estado.reloj)}</p>
      <h3 className="mt-1 text-[24px] font-bold tracking-[-0.01em] @2xl:text-[28px]">Buen día, {usuario.nombre.split(' ')[0]}</h3>
      <p className="mt-1 text-[13px] text-[#9fb0c9]">
        {pendientes === 0 ? 'Terminaste todo lo de hoy.' : pendientes === 1 ? 'Te queda 1 tarea para hoy.' : `Te quedan ${pendientes} tareas para hoy.`}
      </p>

      <ul className="mt-5 grid list-none grid-cols-2 gap-3 p-0 @2xl:grid-cols-3 @4xl:grid-cols-6">
        {numeros(estado).map((n) => (
          <li key={n.nombre} className={`${panel} px-4 py-3`}>
            <p className="text-[12px] text-[#9fb0c9]">{n.nombre}</p>
            <p className={`mt-1 text-[26px] font-bold leading-none tabular-nums ${n.alerta && n.valor > 0 ? 'text-[#f0603a]' : ''}`}>{n.valor}</p>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-4 @3xl:grid-cols-[1.3fr_1fr]">
        <section aria-label="Mi día" className={`${panel} p-4`}>
          <h4 className="text-[15px] font-bold">Mi día</h4>
          <ul className="mt-3 list-none space-y-1 p-0">
            {estado.tareas.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={t.hecha}
                  aria-label={t.texto}
                  onClick={() => despachar({ tipo: 'tarea', tarea: t.id })}
                  className={`${foco} grid size-6 shrink-0 place-items-center rounded-md border transition-colors ${t.hecha ? 'border-[#5fd98d] bg-[#5fd98d] text-[#0c1527]' : 'border-[#3a4b6e] hover:border-[#9fb0c9]'}`}
                >
                  {t.hecha && <Icono nombre="check" className="size-4" />}
                </button>
                <span className="w-11 shrink-0 text-[12px] tabular-nums text-[#9fb0c9]">{t.hora}</span>
                <span className={`min-w-0 flex-1 text-[13px] ${t.hecha ? 'text-[#9fb0c9] line-through' : ''}`}>{t.texto}</span>
                {t.atrasada && !t.hecha && <Pildora className="bg-[#f0603a]/15 text-[#f0603a]">Atrasada</Pildora>}
                {t.lead && (
                  <button type="button" onClick={() => irALead(t.lead!)} aria-label={`Abrir el lead de: ${t.texto}`} className={`${foco} grid size-8 shrink-0 place-items-center rounded-lg text-[#9fb0c9] hover:bg-[#1b2a48] hover:text-white`}>
                    <Icono nombre="volver" className="size-4 rotate-180" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <div className="grid content-start gap-4">
          <section aria-label="Visitas de hoy" className={`${panel} p-4`}>
            <h4 className="text-[15px] font-bold">Visitas de hoy</h4>
            <ul className="mt-3 list-none space-y-2 p-0">
              {visitasDeHoy.map((v) => (
                <li key={v.id}>
                  <button type="button" onClick={() => irALead(v.id)} className={`${foco} flex w-full items-center gap-3 rounded-xl border border-[#26365a] px-3 py-2.5 text-left hover:bg-[#1b2a48]`}>
                    <span className="text-[15px] font-bold tabular-nums">{v.hora}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{v.lead}</span>
                      <span className="block text-[11.5px] text-[#9fb0c9]">Unidad {v.unidad}</span>
                    </span>
                    <Avatar nombre={asesores[v.asesor].nombre} tam="size-7 text-[10px]" asesor />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Actividad del equipo" className={`${panel} p-4`}>
            <h4 className="flex items-center gap-2 text-[15px] font-bold">
              Actividad
              <Pildora className="bg-[#14321f] text-[#5fd98d]" punto="#5fd98d">
                En vivo
              </Pildora>
            </h4>
            {estado.actividad.length === 0 ? (
              <p className="mt-3 text-[12.5px] leading-relaxed text-[#9fb0c9]">Todavía nada. Lo que hagan vos y el resto del equipo (reservas, ventas, cambios de etapa) aparece acá al instante.</p>
            ) : (
              <ul aria-live="polite" className="mt-3 list-none space-y-2 p-0">
                {estado.actividad.map((h, k) => (
                  <li key={`${h.hora}-${k}-${h.texto}`} className="flex gap-3 text-[12.5px]">
                    <span className="w-10 shrink-0 tabular-nums text-[#9fb0c9]">{h.hora}</span>
                    <span>{h.texto}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
