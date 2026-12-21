import type { CSSProperties } from 'react'
import { productos, type Producto } from '../../../data/maquetas/cadama'
import { C, SERIF, pesos } from './dibujo'
import { ORDENES, SIN_FILTROS, hayStock, listar, type Alcance, type Filtros, type Orden } from './estado'
import { botonBordo, tituloDe, titular, type Vista } from './comun'
import { Foto, Icono, foco } from './ui'

export function Migas({ partes, ir }: { partes: Array<[string, Vista | null]>; ir: (v: Vista) => void }) {
  return (
    <nav aria-label="Estás en" className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-[#5a4045]">
      {partes.map(([nombre, destino], k) => (
        <span key={nombre} className="flex items-center gap-2">
          {destino ? (
            <button type="button" onClick={() => ir(destino)} className={`${foco} underline underline-offset-4 hover:text-[#730020]`}>
              {nombre}
            </button>
          ) : (
            <span aria-current="page" className="font-extrabold text-[#3d0a17]">
              {nombre}
            </span>
          )}
          {k < partes.length - 1 && <span aria-hidden>›</span>}
        </span>
      ))}
    </nav>
  )
}

const talles = (p: Producto) =>
  p.talles.length === 1 ? 'Talle único' : `Talles ${p.talles.slice(0, -1).join(', ')} y ${p.talles.at(-1)}`

export function Precio({ p, grande = false }: { p: Producto; grande?: boolean }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2.5">
      <span className={`font-extrabold text-[#730020] ${grande ? 'text-[30px]' : 'text-[19px]'}`}>{pesos(p.precio)}</span>
      {p.antes && (
        <>
          <s className="text-[13px] text-[#8c7378]">
            <span className="sr-only">Antes </span>
            {pesos(p.antes)}
          </s>
          <span className="bg-[#a51549] px-1.5 py-0.5 text-[11px] font-extrabold text-white">
            −{Math.round((1 - p.precio / p.antes) * 100)}%
          </span>
        </>
      )}
    </p>
  )
}

function Tarjeta({ p, ir }: { p: Producto; ir: (v: Vista) => void }) {
  const abrir = () => ir({ tipo: 'producto', id: p.id })
  const agotado = !hayStock(p)
  return (
    <li className="flex flex-col">
      <button type="button" onClick={abrir} className={`${foco} group relative block text-left`} tabIndex={-1} aria-hidden>
        <Foto silueta={p.silueta} color={p.colores[0]} className="aspect-[4/5] w-full transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none" />
        {p.nuevo && <span className="absolute left-2.5 top-2.5 bg-[#730020] px-2 py-0.5 text-[10.5px] font-extrabold text-white">Nuevo</span>}
        {agotado && <span className="absolute inset-x-0 bottom-0 bg-[#3d0a17]/80 py-1.5 text-center text-[12px] font-bold text-white">Sin stock</span>}
      </button>
      <h4 className="mt-3 text-[14.5px] font-extrabold leading-snug text-[#3d0a17]">{p.nombre}</h4>
      <p className="mt-0.5 text-[12.5px] text-[#5a4045]">{talles(p)}</p>
      <div className="mt-1.5 flex-1">
        <Precio p={p} />
      </div>
      <button type="button" onClick={abrir} className={`${botonBordo} mt-3 w-full`} aria-label={`Elegir talle de ${p.nombre}`}>
        {agotado ? 'Ver prenda' : 'Elegir talle'}
      </button>
    </li>
  )
}

export function Inicio({ ir }: { ir: (v: Vista) => void }) {
  const masVendidos = listar(productos, { tipo: 'ropa' }, SIN_FILTROS, 'vendido').slice(0, 4)
  const tejas: Array<{ nombre: string; bajada: string; estilo: CSSProperties; texto: string; alcance: Alcance }> = [
    { nombre: 'Ropa', bajada: 'Remeras, Pantalones, Vestidos, Abrigos', estilo: { background: C.rosa }, texto: 'text-[#3d0a17]', alcance: { tipo: 'ropa' } },
    {
      nombre: 'Bijouterie',
      bajada: 'Aros, Collares, Pulseras, Anillos',
      estilo: { background: 'linear-gradient(100deg,#dcb262,#f3d9a0 40%,#f8ecd0 58%,#d9ac58)' },
      texto: 'text-[#3d0a17]',
      alcance: { tipo: 'categoria', categoria: 'Bijouterie' },
    },
    { nombre: 'Ofertas', bajada: 'Prendas con el precio rebajado', estilo: { background: C.magenta }, texto: 'text-white', alcance: { tipo: 'ofertas' } },
  ]
  return (
    <>
      <section className="relative min-h-[300px] overflow-hidden bg-[#f3e9e8] @2xl:flex @2xl:min-h-[340px] @2xl:items-center @2xl:p-7">
        <div className="relative h-36 @2xl:absolute @2xl:inset-0 @2xl:h-auto">
          <img src="/img/proyectos/cadama/portada-flores.webp" alt="" decoding="async" className="absolute inset-0 size-full object-cover object-[78%_center] @2xl:object-center" />
        </div>
        <div className="relative bg-[#f3e9e8] p-5 @2xl:max-w-[390px] @2xl:p-8 @2xl:shadow-[0_12px_30px_rgba(64,1,13,0.18)]">
          <p className="hidden text-[11px] font-extrabold tracking-[0.25em] text-[#a51549] @2xl:block">ROPA Y BIJOUTERIE</p>
          <h3 className={`${titular} text-[27px] @2xl:mt-3 @2xl:text-[33px]`} style={{ fontFamily: SERIF }}>
            Te ayudamos a sentirte única con nuestras prendas.
          </h3>
          <p className="mt-3 hidden text-[13.5px] leading-relaxed text-[#5a4045] @2xl:block">
            Ropa pensada para todos los cuerpos, con las medidas de cada prenda para que sepas cómo te va a quedar.
          </p>
          <button type="button" onClick={() => ir({ tipo: 'listado', alcance: { tipo: 'ropa' } })} className={`${botonBordo} mt-5 w-full @2xl:w-auto`}>
            Ver colección
          </button>
        </div>
      </section>

      <section className="px-4 py-9 @2xl:px-8">
        <h3 className={`${titular} text-center text-[26px]`} style={{ fontFamily: SERIF }}>
          ¿Qué estás buscando?
        </h3>
        <p className="mt-1.5 text-center text-[13.5px] text-[#5a4045]">Elegí una categoría y entrá directo.</p>
        <ul className="mt-6 grid list-none gap-4 p-0 @2xl:grid-cols-3">
          {tejas.map((t) => (
            <li key={t.nombre} className="flex flex-col bg-white">
              <div className="grid h-28 place-items-center @2xl:h-36" style={t.estilo}>
                <span className={`text-[30px] ${t.texto}`} style={{ fontFamily: SERIF }}>
                  {t.nombre}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-[13px] text-[#5a4045]">{t.bajada}</p>
                <button
                  type="button"
                  onClick={() => ir({ tipo: 'listado', alcance: t.alcance })}
                  className={`${foco} mt-3 min-h-11 bg-[#f2c4cf] text-[14px] font-extrabold text-[#3d0a17] transition-colors hover:bg-[#ecb2c0]`}
                >
                  Ver {t.nombre.toLowerCase()}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="px-4 pb-10 @2xl:px-8">
        <h3 className={`${titular} text-[24px]`} style={{ fontFamily: SERIF }}>
          Lo más vendido
        </h3>
        <ul className="mt-5 grid list-none grid-cols-2 gap-x-4 gap-y-7 p-0 @3xl:grid-cols-4">
          {masVendidos.map((p) => (
            <Tarjeta key={p.id} p={p} ir={ir} />
          ))}
        </ul>
      </section>
    </>
  )
}

interface PropsListado {
  alcance: Alcance
  filtros: Filtros
  setFiltros: (f: Filtros) => void
  orden: Orden
  setOrden: (o: Orden) => void
  onFiltrar: () => void
  ir: (v: Vista) => void
}

export function Listado({ alcance, filtros, setFiltros, orden, setOrden, onFiltrar, ir }: PropsListado) {
  const lista = listar(productos, alcance, filtros, orden)
  const puestos: Array<[string, Filtros]> = [
    ...(filtros.soloStock ? [['Sólo con stock', { ...filtros, soloStock: false }] as [string, Filtros]] : []),
    ...filtros.talles.map((t): [string, Filtros] => [`Talle ${t}`, { ...filtros, talles: filtros.talles.filter((x) => x !== t) }]),
    ...filtros.colores.map((c): [string, Filtros] => [c, { ...filtros, colores: filtros.colores.filter((x) => x !== c) }]),
    ...(filtros.desde !== null ? [[`Desde ${pesos(filtros.desde)}`, { ...filtros, desde: null }] as [string, Filtros]] : []),
    ...(filtros.hasta !== null ? [[`Hasta ${pesos(filtros.hasta)}`, { ...filtros, hasta: null }] as [string, Filtros]] : []),
  ]
  const nombreOrden = ORDENES.find((o) => o.id === orden)!.nombre

  return (
    <div className="px-4 py-6 @2xl:px-8">
      <Migas partes={[['Inicio', { tipo: 'inicio' }], [tituloDe(alcance), null]]} ir={ir} />
      <h3 className={`${titular} mt-3 text-[30px] @2xl:text-[34px]`} style={{ fontFamily: SERIF }}>
        {tituloDe(alcance)}
      </h3>

      <div className="mt-4 flex border border-[#b99aa0] bg-white text-[13px]">
        <p className="hidden flex-1 items-center px-4 text-[#5a4045] @xl:flex" role="status">
          {lista.length === 1 ? '1 producto' : `${lista.length} productos`}
        </p>
        <label className="relative flex min-h-12 flex-1 items-center gap-2 border-[#b99aa0] px-4 focus-within:outline-2 focus-within:outline-[#a51549] @xl:flex-none @xl:border-l">
          <Icono nombre="ordenar" className="size-4 shrink-0 text-[#730020]" />
          <span className="font-extrabold text-[#3d0a17]">Ordenar</span>
          <span className="hidden truncate text-[#5a4045] @2xl:inline">{nombreOrden}</span>
          {/* El select nativo, transparente encima: en el teléfono abre la ruleta del sistema. */}
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as Orden)}
            aria-label="Ordenar"
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {ORDENES.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={onFiltrar}
          className={`${foco} flex min-h-12 flex-1 items-center justify-center gap-2 border-l border-[#b99aa0] px-4 font-extrabold text-[#3d0a17] @xl:flex-none`}
        >
          <Icono nombre="filtrar" className="size-4 text-[#730020]" />
          Filtrar{puestos.length > 0 && ` (${puestos.length})`}
        </button>
      </div>

      {puestos.length > 0 && (
        <ul className="mt-3 flex list-none flex-wrap gap-2 p-0">
          {puestos.map(([nombre, sin]) => (
            <li key={nombre}>
              <button
                type="button"
                onClick={() => setFiltros(sin)}
                aria-label={`Quitar ${nombre}`}
                className={`${foco} flex min-h-8 items-center gap-1.5 bg-[#f2c4cf] px-3 text-[12px] font-bold text-[#3d0a17] hover:bg-[#ecb2c0]`}
              >
                {nombre}
                <Icono nombre="cerrar" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {lista.length === 0 ? (
        <div className="mt-10 text-center">
          <p className="text-[15px] font-bold text-[#3d0a17]">No encontramos prendas con eso.</p>
          <p className="mt-1 text-[13px] text-[#5a4045]">
            {alcance.tipo === 'busqueda' ? 'Probá con "vestido", "remera" o "aros".' : 'Sacá algún filtro y probá de nuevo.'}
          </p>
          {puestos.length > 0 && (
            <button type="button" onClick={() => setFiltros(SIN_FILTROS)} className={`${botonBordo} mt-4`}>
              Borrar filtros
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-5 grid list-none grid-cols-2 gap-x-4 gap-y-7 p-0 @3xl:grid-cols-3 @4xl:grid-cols-4">
          {lista.map((p) => (
            <Tarjeta key={p.id} p={p} ir={ir} />
          ))}
        </ul>
      )}
    </div>
  )
}
