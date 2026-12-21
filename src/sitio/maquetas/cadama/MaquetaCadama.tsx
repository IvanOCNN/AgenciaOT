import { useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { categorias, envioGratis, producto, productos } from '../../../data/maquetas/cadama'
import { Compra, Listo } from './Compra'
import { C, SANS, pesos } from './dibujo'
import {
  MAXIMO,
  SIN_FILTROS,
  carrito,
  faltaParaGratis,
  listar,
  opciones,
  subtotal,
  unidades,
  type Accion,
  type Alcance,
  type Filtros,
  type Linea,
  type Orden,
} from './estado'
import { Ficha } from './Ficha'
import { Foto, Icono, Logo, foco } from './ui'
import { botonBordo, type Vista } from './comun'
import { Inicio, Listado } from './Vitrina'

type Cajon = 'carrito' | 'filtros' | null

/**
 * Una versión chica y manejable de la tienda de CADAMA, con prendas
 * inventadas: recorrer, filtrar, elegir talle, llenar el carrito y terminar la
 * compra. Todo vive en memoria: nada sale a la red.
 */
export default function MaquetaCadama({ onVista }: { onVista: (vista: string) => void }) {
  const [vista, setVista] = useState<Vista>({ tipo: 'inicio' })
  const [lineas, despachar] = useReducer(carrito, [])
  const [cajon, setCajon] = useState<Cajon>(null)
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS)
  const [orden, setOrden] = useState<Orden>('nuevo')
  const [buscado, setBuscado] = useState('')
  const desliza = useRef<HTMLDivElement>(null)
  const contenido = useRef<HTMLDivElement>(null)
  const antes = useRef<HTMLElement | null>(null)

  const ir = (v: Vista) => {
    // Otro listado arranca sin los filtros del anterior.
    if (v.tipo === 'listado' && (vista.tipo !== 'listado' || JSON.stringify(v.alcance) !== JSON.stringify(vista.alcance))) setFiltros(SIN_FILTROS)
    if (cajon) antes.current = contenido.current
    setVista(v)
    setCajon(null)
  }

  // Cada vista arranca leída desde arriba.
  useEffect(() => {
    desliza.current?.scrollTo(0, 0)
  }, [vista])

  useEffect(() => {
    onVista(cajon ?? vista.tipo)
  }, [cajon, vista.tipo, onVista])

  // Se devuelve después del render, cuando el contenido ya no tiene inert.
  useLayoutEffect(() => {
    if (cajon || !antes.current) return
    const destino = antes.current
    antes.current = null
    if (destino.isConnected) destino.focus({ preventScroll: true })
    else contenido.current?.focus({ preventScroll: true })
  }, [cajon])

  const abrir = (c: Cajon) => {
    const activo = document.activeElement
    antes.current = activo instanceof HTMLElement && desliza.current?.contains(activo) ? activo : contenido.current
    setCajon(c)
  }
  const cerrar = () => {
    setCajon(null)
  }


  const enLista = vista.tipo === 'listado' ? vista.alcance : null
  const activa = (a: Alcance) => enLista !== null && JSON.stringify(enLista) === JSON.stringify(a)
  const n = unidades(lineas)

  return (
    <div
      className="overflow-hidden rounded-xl border border-white/15 bg-[#f2e8e6] text-[#3d0a17] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] antialiased"
      style={{ fontFamily: SANS }}
      onKeyDown={(e) => {
        // Escape cierra el cajón abierto y no la ventana del proyecto.
        if (e.key === 'Escape' && cajon) {
          e.preventDefault()
          e.stopPropagation()
          cerrar()
        }
      }}
    >
      {/* La barra de la ventana: dice qué es y que es de mentira. */}
      <div className="flex items-center gap-3 border-b border-[#e4d6d4] bg-white px-3 py-2">
        <span aria-hidden className="hidden gap-1.5 sm:flex">
          {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
            <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[#5a4045] sm:text-center">CADAMA · Tienda online</span>
        <span className="shrink-0 rounded-full bg-[#fff4d6] px-2.5 py-0.5 text-[11px] font-bold text-[#8a5a00]">Demo · datos ficticios</span>
      </div>

      <div className="@container relative h-[min(640px,80dvh)]">
        <div ref={desliza} className="h-full overflow-y-auto overscroll-contain" inert={cajon !== null}>
          <p className="truncate bg-[#4a0012] px-3 py-1.5 text-center text-[11.5px] font-bold text-[#f6e9ea]">
            Envío gratis desde {pesos(envioGratis.general)}
            <span className="hidden @xl:inline">
              {' '}
              <span aria-hidden>·</span> En Gran Resistencia, desde {pesos(envioGratis.granResistencia)}
            </span>
          </p>

          <header className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-white px-4 py-3 @2xl:flex-nowrap @2xl:px-8">
            <button type="button" onClick={() => ir({ tipo: 'inicio' })} className={foco} aria-label="CADAMA, ir al inicio">
              <Logo />
            </button>
            <form
              role="search"
              className="order-last flex w-full @2xl:order-none @2xl:flex-1"
              onSubmit={(e) => {
                e.preventDefault()
                if (buscado.trim()) ir({ tipo: 'listado', alcance: { tipo: 'busqueda', texto: buscado } })
              }}
            >
              <label className="flex min-h-11 flex-1 items-center gap-2 border border-[#8a5a62] bg-[#f3e9e8] px-3 focus-within:outline-2 focus-within:outline-[#a51549]">
                <Icono nombre="lupa" className="size-4 shrink-0 text-[#730020]" />
                <span className="sr-only">Buscar</span>
                <input
                  type="search"
                  value={buscado}
                  onChange={(e) => setBuscado(e.target.value)}
                  placeholder="Buscar: vestidos, remeras, aros…"
                  className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[#7b6267]"
                />
              </label>
              <button type="submit" className={`${botonBordo} px-4 text-[13px]`}>
                Buscar
              </button>
            </form>
            <button
              type="button"
              onClick={() => abrir('carrito')}
              className={`${botonBordo} ml-auto gap-2 px-4 text-[13.5px] @2xl:ml-0`}
              aria-label={`Carrito, ${n === 1 ? '1 prenda' : `${n} prendas`}`}
            >
              <Icono nombre="bolsa" className="size-4" />
              Carrito ({n})
            </button>
          </header>

          <nav aria-label="Categorías" className="bg-[#730020]">
            <ul className="flex list-none justify-start gap-0 overflow-x-auto p-0 px-2 [scrollbar-width:none] @3xl:justify-center">
              {[...categorias.map((c): [string, Alcance] => [c, { tipo: 'categoria', categoria: c }]), ['Ofertas', { tipo: 'ofertas' }] as [string, Alcance]].map(
                ([nombre, alcance]) => {
                  const on = activa(alcance)
                  return (
                    <li key={nombre} className="shrink-0 py-1">
                      <button
                        type="button"
                        onClick={() => ir({ tipo: 'listado', alcance })}
                        aria-current={on ? 'page' : undefined}
                        className={`${foco} min-h-10 px-4 text-[13.5px] font-extrabold transition-colors ${
                          on
                            ? 'bg-[#f2c4cf] text-[#730020]'
                            : nombre === 'Ofertas'
                              ? 'bg-[#a51549] text-white hover:bg-[#8f1240]'
                              : nombre === 'Bijouterie'
                                ? 'text-[#efc76f] hover:bg-white/10'
                                : 'text-white hover:bg-white/10'
                        }`}
                      >
                        {nombre}
                      </button>
                    </li>
                  )
                },
              )}
            </ul>
          </nav>

          <div ref={contenido} tabIndex={-1} className="outline-none">
            {vista.tipo === 'inicio' && <Inicio ir={ir} />}
            {vista.tipo === 'listado' && (
              <Listado
                alcance={vista.alcance}
                filtros={filtros}
                setFiltros={setFiltros}
                orden={orden}
                setOrden={setOrden}
                onFiltrar={() => abrir('filtros')}
                ir={ir}
              />
            )}
            {vista.tipo === 'producto' && <Ficha key={vista.id} id={vista.id} ir={ir} onAgregar={(color, talle, cantidad) => {
                  despachar({ tipo: 'agregar', id: vista.id, color, talle, cantidad })
                  abrir('carrito')
                }} />}
            {vista.tipo === 'compra' && <Compra lineas={lineas} ir={ir} />}
            {vista.tipo === 'listo' && (
              <Listo
                vista={vista}
                onVolver={() => {
                  despachar({ tipo: 'vaciar' })
                  ir({ tipo: 'inicio' })
                }}
              />
            )}
          </div>
        </div>

        {cajon === 'carrito' && (
          <Lateral titulo={`Tu carrito (${n})`} onCerrar={cerrar}>
            <Carrito
              lineas={lineas}
              despachar={despachar}
              onFinalizar={() => ir({ tipo: 'compra' })}
              onSeguir={cerrar}
            />
          </Lateral>
        )}
        {cajon === 'filtros' && enLista && (
          <Lateral titulo="Filtrar" onCerrar={cerrar}>
            <PanelFiltros alcance={enLista} filtros={filtros} setFiltros={setFiltros} orden={orden} onVer={cerrar} />
          </Lateral>
        )}
      </div>
    </div>
  )
}

/** El cajón que entra por la derecha, con el fondo oscurecido. */
function Lateral({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-10" role="dialog" aria-label={titulo}>
      <button type="button" tabIndex={-1} aria-hidden onClick={onCerrar} className="absolute inset-0 size-full cursor-default bg-[#4a0012]/55" />
      <div className="absolute inset-y-0 right-0 flex w-[min(400px,100%)] flex-col bg-white shadow-[-12px_0_40px_-12px_rgba(0,0,0,0.4)] motion-safe:animate-[entra_0.25s_ease-out]">
        <div className="flex items-center justify-between bg-[#4a0012] py-2 pl-5 pr-2">
          <p className="text-[15px] font-extrabold text-white">{titulo}</p>
          <button
            type="button"
            onClick={onCerrar}
            autoFocus
            aria-label="Cerrar"
            className={`${foco} grid size-11 place-items-center border border-[#e3b866] text-white hover:bg-white/10`}
          >
            <Icono nombre="cerrar" className="size-5" />
          </button>
        </div>
        {children}
      </div>
      <style>{'@keyframes entra{from{translate:100% 0}}'}</style>
    </div>
  )
}

function Carrito({
  lineas,
  despachar,
  onFinalizar,
  onSeguir,
}: {
  lineas: Linea[]
  despachar: (a: Accion) => void
  onFinalizar: () => void
  onSeguir: () => void
}) {
  const sub = subtotal(lineas)
  const falta = faltaParaGratis(sub)
  const boton = `${foco} grid size-10 place-items-center border text-[15px] font-extrabold text-[#3d0a17] disabled:opacity-40`

  if (lineas.length === 0)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-[15px] font-bold text-[#3d0a17]">Tu carrito está vacío.</p>
        <button type="button" onClick={onSeguir} className={botonBordo}>
          Seguir comprando
        </button>
      </div>
    )

  return (
    <>
      <div className="bg-[#f2e8e6] px-5 py-4 text-[13.5px] text-[#3d0a17]" aria-live="polite">
        {falta.general > 0 ? (
          <p>
            Te faltan <strong>{pesos(falta.general)}</strong> para el envío gratis.
          </p>
        ) : (
          <p className="font-bold text-[#2e6b3a]">¡Tenés envío gratis!</p>
        )}
        <div className="mt-2 h-2 bg-[#f1c9d2]">
          <div className="h-full bg-[#a51549] transition-[width] motion-reduce:transition-none" style={{ width: `${Math.min(100, (sub / envioGratis.general) * 100)}%` }} />
        </div>
        {falta.general > 0 && (
          <p className="mt-2 text-[12.5px]">
            {falta.granResistencia > 0 ? (
              <>
                Si sos de Gran Resistencia, te faltan <strong>{pesos(falta.granResistencia)}</strong>.
              </>
            ) : (
              <span className="font-bold text-[#2e6b3a]">En Gran Resistencia ya tenés envío gratis.</span>
            )}
          </p>
        )}
      </div>

      <ul className="min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-0 px-5">
        {lineas.map((l, k) => {
          const p = producto(l.id)
          return (
            <li key={`${l.id}-${l.color}-${l.talle}`} className="flex gap-3 border-b border-[#eedcdd] py-4 last:border-0">
              <Foto silueta={p.silueta} color={p.colores.find((c) => c.nombre === l.color) ?? p.colores[0]} className="h-24 w-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[14px] font-extrabold leading-snug text-[#3d0a17]">{p.nombre}</p>
                  <button
                    type="button"
                    onClick={() => despachar({ tipo: 'quitar', indice: k })}
                    aria-label={`Sacar ${p.nombre} del carrito`}
                    className={`${foco} -mr-2 -mt-2 grid size-10 shrink-0 place-items-center text-[#a51549] hover:bg-[#f9eef0]`}
                  >
                    <Icono nombre="basura" className="size-[18px]" />
                  </button>
                </div>
                <p className="text-[12px] text-[#5a4045]">
                  {l.talle === 'Único' ? 'Talle único' : `Talle ${l.talle}`} · {l.color}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5" role="group" aria-label={`Cantidad de ${p.nombre}`}>
                    <button type="button" className={`${boton} border-[#b99aa0] bg-[#efe1df]`} aria-label="Una menos" onClick={() => despachar({ tipo: 'cantidad', indice: k, cantidad: l.cantidad - 1 })}>
                      −
                    </button>
                    <span className="w-4 text-center text-[14px] font-extrabold">{l.cantidad}</span>
                    <button
                      type="button"
                      className={`${boton} border-[#3d0a17] bg-white`}
                      aria-label="Una más"
                      disabled={l.cantidad >= MAXIMO}
                      onClick={() => despachar({ tipo: 'cantidad', indice: k, cantidad: l.cantidad + 1 })}
                    >
                      +
                    </button>
                  </div>
                  <span className="text-[14px] font-bold text-[#730020]">{pesos(p.precio * l.cantidad)}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="border-t border-[#e4d6d4] px-5 py-4">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-[18px] font-extrabold text-[#3d0a17]">Total</p>
            <p className="text-[12px] text-[#5a4045]">Sin envío</p>
          </div>
          <p className="text-[28px] font-extrabold text-[#730020]">{pesos(sub)}</p>
        </div>
        <button type="button" onClick={onFinalizar} className={`${foco} mt-3 flex min-h-14 w-full flex-col items-center justify-center bg-[#730020] text-white hover:bg-[#5c0019]`}>
          <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-[0.15em] text-[#f2d6dc]">
            <Icono nombre="candado" className="size-3" />
            PAGO SEGURO
          </span>
          <span className="text-[15px] font-extrabold tracking-[0.06em]">FINALIZAR COMPRA</span>
        </button>
        <button type="button" onClick={onSeguir} className={`${foco} mt-2 min-h-11 w-full text-[13.5px] font-extrabold text-[#3d0a17] underline underline-offset-4`}>
          Seguir comprando
        </button>
      </div>
    </>
  )
}

function PanelFiltros({
  alcance,
  filtros,
  setFiltros,
  orden,
  onVer,
}: {
  alcance: Alcance
  filtros: Filtros
  setFiltros: (f: Filtros) => void
  orden: Orden
  onVer: () => void
}) {
  const o = opciones(productos, alcance)
  const cuantos = listar(productos, alcance, filtros, orden).length
  const alternar = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])
  const monto = (s: string) => (s.trim() === '' ? null : Math.max(0, Number(s.replace(/\D/g, ''))))
  const pastilla = (on: boolean) =>
    `${foco} flex min-h-11 items-center gap-2 border-[1.5px] px-3 text-[13.5px] font-bold transition-colors ${
      on ? 'border-[#730020] bg-[#730020] text-white' : 'border-[#730020] bg-white text-[#3d0a17] hover:bg-[#f9eef0]'
    }`

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 border border-[#8a5a62] px-4 text-[14px] font-semibold text-[#3d0a17]">
          <input
            type="checkbox"
            checked={filtros.soloStock}
            onChange={(e) => setFiltros({ ...filtros, soloStock: e.target.checked })}
            className="size-5 accent-[#730020]"
          />
          Mostrar sólo lo que hay en stock
        </label>

        <fieldset className="mt-6">
          <legend className="text-[14px] font-extrabold text-[#3d0a17]">Talle</legend>
          <p className="text-[12.5px] text-[#5a4045]">Podés elegir más de uno.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {o.talles.map((t) => (
              <button key={t} type="button" aria-pressed={filtros.talles.includes(t)} onClick={() => setFiltros({ ...filtros, talles: alternar(filtros.talles, t) })} className={pastilla(filtros.talles.includes(t))}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-[14px] font-extrabold text-[#3d0a17]">Precio</legend>
          <p className="text-[12.5px] text-[#5a4045]">
            Acá todo está entre {pesos(o.minimo)} y {pesos(o.maximo)}.
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-3">
            {(['desde', 'hasta'] as const).map((k) => (
              <label key={k} className="block text-[13.5px] font-extrabold capitalize text-[#3d0a17]">
                {k}
                <input
                  inputMode="numeric"
                  value={filtros[k] ?? ''}
                  onChange={(e) => setFiltros({ ...filtros, [k]: monto(e.target.value) })}
                  placeholder={k === 'desde' ? String(o.minimo) : String(o.maximo)}
                  className={`${foco} mt-1.5 min-h-11 w-full border border-[#8a5a62] bg-[#f3e9e8] px-3 text-[14px] font-normal`}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-[14px] font-extrabold text-[#3d0a17]">Color</legend>
          <p className="text-[12.5px] text-[#5a4045]">Podés elegir más de uno.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {o.colores.map((c) => {
              const on = filtros.colores.includes(c.nombre)
              return (
                <button key={c.nombre} type="button" aria-pressed={on} onClick={() => setFiltros({ ...filtros, colores: alternar(filtros.colores, c.nombre) })} className={pastilla(on)}>
                  <span aria-hidden className="size-4 border border-black/15" style={{ background: c.hex }} />
                  {c.nombre}
                </button>
              )
            })}
          </div>
        </fieldset>
      </div>

      <div className="flex gap-3 border-t border-[#e4d6d4] px-5 py-4">
        <button
          type="button"
          onClick={() => setFiltros(SIN_FILTROS)}
          className={`${foco} min-h-12 border border-[#3d0a17] px-4 text-[14px] font-extrabold text-[#3d0a17] hover:bg-[#f9eef0]`}
        >
          Borrar todo
        </button>
        <button type="button" onClick={onVer} className={`${botonBordo} min-h-12 flex-1`} style={{ background: cuantos ? undefined : C.borde }}>
          {cuantos === 0 ? 'No hay prendas así' : `Ver ${cuantos === 1 ? '1 prenda' : `${cuantos} prendas`}`}
        </button>
      </div>
    </>
  )
}
