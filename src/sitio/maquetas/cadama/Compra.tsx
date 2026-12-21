import { useId, useState, type ReactNode } from 'react'
import { producto } from '../../../data/maquetas/cadama'
import { SERIF, pesos } from './dibujo'
import { costoEnvio, descuento, subtotal, unidades, type Entrega, type Linea, type Pago } from './estado'
import { Foto, Icono, foco } from './ui'
import { botonBordo, titular, type Vista } from './comun'

const caja = 'bg-white p-5 @2xl:p-7'
const campo = `${foco} mt-1.5 min-h-11 w-full border border-[#8a5a62] bg-[#f3e9e8] px-3 text-[14px] text-[#3d0a17] placeholder:text-[#9c8589]`

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={caja} aria-labelledby={id}>
      <h4 id={id} className="flex items-center gap-3 text-[22px] text-[#3d0a17]" style={{ fontFamily: SERIF }}>
        <span aria-hidden className="grid size-8 shrink-0 place-items-center bg-[#730020] text-[14px] font-extrabold text-white" style={{ fontFamily: 'inherit' }}>
          {n}
        </span>
        {titulo}
      </h4>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Opcion({
  nombre,
  elegida,
  onElegir,
  titulo,
  sello,
  derecha,
  children,
}: {
  nombre: string
  elegida: boolean
  onElegir: () => void
  titulo: string
  sello?: string
  derecha?: ReactNode
  children?: ReactNode
}) {
  return (
    <label
      className={`flex cursor-pointer gap-3 border p-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#a51549] ${
        elegida ? 'border-2 border-[#730020] bg-[#f2c4cf]' : 'border-[#8a5a62] bg-white hover:bg-[#fbf5f5]'
      }`}
    >
      <input type="radio" name={nombre} checked={elegida} onChange={onElegir} className="mt-1 size-4 shrink-0 accent-[#730020]" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-[14.5px] font-extrabold text-[#3d0a17]">{titulo}</span>
          {sello && (
            <span className={`px-1.5 py-0.5 text-[11.5px] font-extrabold ${elegida ? 'bg-[#730020] text-white' : 'bg-[#f2c4cf] text-[#3d0a17]'}`}>{sello}</span>
          )}
          {derecha && <span className="ml-auto text-[14px] font-extrabold text-[#730020]">{derecha}</span>}
        </span>
        {children && <span className="mt-1 block text-[12.5px] leading-relaxed text-[#5a4045]">{children}</span>}
      </span>
    </label>
  )
}

interface Props {
  lineas: Linea[]
  ir: (v: Vista) => void
}

const PAGOS: Array<{ id: Pago; titulo: string; sello: string; bajada: string }> = [
  { id: 'transferencia', titulo: 'Transferencia o efectivo', sello: '10% off', bajada: 'Te pasamos los datos para transferir, o pagás en efectivo si retirás por el local.' },
  { id: 'debito', titulo: 'Tarjeta de débito', sello: 'Precio de lista', bajada: 'Pagás en la página de Mercado Pago.' },
  { id: 'credito', titulo: 'Tarjeta de crédito en un pago', sello: 'Precio de lista', bajada: 'Pagás en la página de Mercado Pago.' },
]

export function Compra({ lineas, ir }: Props) {
  const id = useId()
  const [entrega, setEntrega] = useState<Entrega>('retiro')
  const [cp, setCp] = useState('')
  const [pago, setPago] = useState<Pago | null>(null)
  const [intento, setIntento] = useState(false)

  const sub = subtotal(lineas)
  const envio = costoEnvio(entrega, cp, sub)
  const desc = descuento(pago, sub)
  const total = sub - desc + (envio?.costo ?? 0)
  const falta = !pago ? 'Elegí cómo querés pagar.' : !envio ? 'Poné un código postal de 4 números.' : null

  if (lineas.length === 0)
    return (
      <div className="px-4 py-16 text-center">
        <p className="text-[15px] font-bold text-[#3d0a17]">Tu carrito está vacío.</p>
        <button type="button" onClick={() => ir({ tipo: 'listado', alcance: { tipo: 'ropa' } })} className={`${botonBordo} mt-4`}>
          Ver colección
        </button>
      </div>
    )

  const confirmar = () => {
    setIntento(true)
    if (falta) return
    ir({
      tipo: 'listo',
      pedido: 1040 + unidades(lineas) + lineas.length,
      total,
      entrega: entrega === 'retiro' ? 'Retiro en el local' : `Envío a domicilio (${envio!.zona})`,
      pago: PAGOS.find((x) => x.id === pago)!.titulo,
    })
  }

  return (
    <div className="px-4 py-6 @2xl:px-8">
      <h3 className={`${titular} text-[30px] @2xl:text-[34px]`} style={{ fontFamily: SERIF }}>
        Terminar la compra
      </h3>
      <ol className="mt-4 flex list-none flex-wrap items-center gap-2 p-0 text-[13.5px] font-bold">
        {['Tu carrito', 'Datos de envío', 'Pago'].map((s, k) => {
          const actual = k === (pago ? 2 : 1)
          return (
            <li key={s} className="flex items-center gap-2">
              <span
                aria-current={actual ? 'step' : undefined}
                className={`flex min-h-10 items-center gap-2.5 border-[1.5px] px-3 ${
                  actual ? 'border-[#730020] bg-[#730020] text-white' : k === 0 ? 'border-[#730020] text-[#3d0a17]' : 'border-[#b99aa0] text-[#3d0a17]'
                }`}
              >
                <span className={`grid size-5 place-items-center text-[12px] ${actual ? 'bg-white text-[#730020]' : 'bg-[#f1dfe2] text-[#730020]'}`}>{k + 1}</span>
                {s}
              </span>
              {k < 2 && <span aria-hidden className="hidden h-px w-6 bg-[#730020] @xl:block" />}
            </li>
          )
        })}
      </ol>

      <div className="mt-5 grid gap-5 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <Paso n={1} titulo="Tus datos">
            <p className="-mt-1 mb-3 text-[12.5px] text-[#5a4045]">Es una demo: no hace falta completarlos y no se guardan.</p>
            <div className="grid gap-4 @2xl:grid-cols-2">
              <label className="block text-[13.5px] font-extrabold text-[#3d0a17]">
                Nombre y apellido
                <input className={campo} autoComplete="off" placeholder="Como figura en tu DNI" />
              </label>
              <label className="block text-[13.5px] font-extrabold text-[#3d0a17]">
                Email
                <input className={campo} type="email" autoComplete="off" placeholder="Ahí te llega la confirmación" />
              </label>
            </div>
          </Paso>

          <Paso n={2} titulo="¿Cómo querés recibirlo?">
            <div className="grid gap-3">
              <Opcion nombre={`${id}-entrega`} elegida={entrega === 'retiro'} onElegir={() => setEntrega('retiro')} titulo="Retiro en el local" derecha={<span className="text-[#2e6b3a]">Gratis</span>}>
                Retirás por el local, en Resistencia. Te avisamos por WhatsApp cuando esté listo.
              </Opcion>
              <Opcion nombre={`${id}-entrega`} elegida={entrega === 'domicilio'} onElegir={() => setEntrega('domicilio')} titulo="Envío a domicilio">
                Ponés tu código postal y te mostramos cuánto sale.
              </Opcion>
              {entrega === 'domicilio' && (
                <div className="border-l-4 border-[#1d3557] bg-[#f6f1f0] px-4 py-3">
                  <label className="block text-[13.5px] font-extrabold text-[#3d0a17]">
                    Código postal
                    <input
                      className={`${campo} max-w-40`}
                      inputMode="numeric"
                      maxLength={4}
                      value={cp}
                      onChange={(e) => setCp(e.target.value.replace(/\D/g, ''))}
                      placeholder="3500"
                      aria-describedby={`${id}-cp-ayuda`}
                    />
                  </label>
                  <p id={`${id}-cp-ayuda`} className="mt-2 text-[12.5px] text-[#5a4045]" aria-live="polite">
                    {envio
                      ? `${envio.zona}: ${envio.costo ? pesos(envio.costo) : 'gratis, por el monto de la compra'}.`
                      : 'Probá con 3500 (Gran Resistencia) o con 1414 (otra zona).'}
                  </p>
                </div>
              )}
            </div>
          </Paso>

          <Paso n={3} titulo="¿Cómo querés pagar?">
            <div className="grid gap-3">
              {PAGOS.map((x) => (
                <Opcion
                  key={x.id}
                  nombre={`${id}-pago`}
                  elegida={pago === x.id}
                  onElegir={() => setPago(x.id)}
                  titulo={x.titulo}
                  sello={x.sello}
                  derecha={pesos(sub - descuento(x.id, sub))}
                >
                  {x.bajada}
                </Opcion>
              ))}
            </div>
          </Paso>
        </div>

        <aside className={`${caja} content-start @3xl:sticky @3xl:top-4 @3xl:self-start`} aria-label="Tu compra">
          <h4 className="text-[22px] text-[#3d0a17]" style={{ fontFamily: SERIF }}>
            Tu compra
          </h4>
          <ul className="mt-4 grid list-none gap-3 p-0">
            {lineas.map((l) => {
              const p = producto(l.id)
              return (
                <li key={`${l.id}-${l.color}-${l.talle}`} className="flex gap-3">
                  <Foto silueta={p.silueta} color={p.colores.find((c) => c.nombre === l.color) ?? p.colores[0]} className="h-16 w-14 shrink-0" />
                  <div className="min-w-0 text-[12px] text-[#5a4045]">
                    <p className="text-[13.5px] font-extrabold text-[#3d0a17]">{p.nombre}</p>
                    <p>
                      {l.talle === 'Único' ? 'Talle único' : `Talle ${l.talle}`} · {l.color}
                      {l.cantidad > 1 && ` · ${l.cantidad} unidades`}
                    </p>
                    <p className="mt-0.5 text-[13.5px] font-extrabold text-[#730020]">{pesos(p.precio * l.cantidad)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
          <dl className="mt-4 grid gap-2 border-t border-[#e4d6d4] pt-4 text-[13px]">
            <div className="flex justify-between gap-3">
              <dt className="text-[#5a4045]">{unidades(lineas) === 1 ? '1 producto' : `${unidades(lineas)} productos`}</dt>
              <dd className="font-extrabold text-[#3d0a17]">{pesos(sub)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#5a4045]">{entrega === 'retiro' ? 'Retiro en el local' : envio ? `Envío a ${envio.zona === 'Gran Resistencia' ? 'Gran Resistencia' : 'domicilio'}` : 'Envío'}</dt>
              <dd className={`font-extrabold ${envio && !envio.costo ? 'text-[#2e6b3a]' : 'text-[#3d0a17]'}`}>
                {!envio ? 'Falta el CP' : envio.costo ? pesos(envio.costo) : 'Gratis'}
              </dd>
            </div>
            {desc > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-[#5a4045]">Transferencia, 10% off</dt>
                <dd className="font-extrabold text-[#2e6b3a]">−{pesos(desc)}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t border-[#e4d6d4] pt-4">
            <span className="text-[17px] font-extrabold text-[#3d0a17]">Total</span>
            <span className="text-[28px] font-extrabold text-[#730020]">{pesos(total)}</span>
          </div>
          <button type="button" onClick={confirmar} className={`${botonBordo} mt-4 min-h-12 w-full text-[16px]`}>
            Confirmar la compra
          </button>
          {intento && falta && (
            <p role="alert" className="mt-2 text-[12.5px] font-bold text-[#a51549]">
              {falta}
            </p>
          )}
          <p className="mt-4 flex gap-2.5 text-[12.5px] leading-relaxed text-[#5a4045]">
            <Icono nombre="candado" className="mt-0.5 size-4 shrink-0 text-[#730020]" />
            Compra protegida. Los datos de la tarjeta no pasan por la tienda: se cargan en Mercado Pago.
          </p>
        </aside>
      </div>
    </div>
  )
}

export function Listo({ vista, onVolver }: { vista: Extract<Vista, { tipo: 'listo' }>; onVolver: () => void }) {
  return (
    <div className="grid min-h-full place-items-center px-4 py-12">
      <div className="w-full max-w-[440px] bg-white p-7 text-center">
        <span aria-hidden className="mx-auto grid size-12 place-items-center rounded-full bg-[#e3f0e5] text-[#2e6b3a]">
          <Icono nombre="check" className="size-6" />
        </span>
        <h3 className={`${titular} mt-4 text-[28px]`} style={{ fontFamily: SERIF }}>
          ¡Gracias por tu compra!
        </h3>
        <p className="mt-2 text-[14px] text-[#5a4045]">Pedido #{vista.pedido}. En la tienda, el detalle llega por email.</p>
        <dl className="mt-5 grid gap-2 border-y border-[#e4d6d4] py-4 text-left text-[13px]">
          {(
            [
              ['Entrega', vista.entrega],
              ['Pago', vista.pago],
              ['Total', pesos(vista.total)],
            ] as const
          ).map(([a, b]) => (
            <div key={a} className="flex justify-between gap-4">
              <dt className="text-[#5a4045]">{a}</dt>
              <dd className="text-right font-extrabold text-[#3d0a17]">{b}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 bg-[#fff4d6] px-3 py-2 text-[12.5px] font-semibold text-[#8a5a00]">Es una demo: no se cobró nada ni se mandó ningún email.</p>
        <button type="button" onClick={onVolver} className={`${botonBordo} mt-5 w-full`}>
          Volver a la tienda
        </button>
      </div>
    </div>
  )
}
