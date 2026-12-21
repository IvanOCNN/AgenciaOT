import { useId, useState } from 'react'
import { producto, type Talle } from '../../../data/maquetas/cadama'
import { SERIF } from './dibujo'
import { MAXIMO, enStock, hayStock } from './estado'
import { Foto, foco } from './ui'
import { botonBordo, titular, type Vista } from './comun'
import { Migas, Precio } from './Vitrina'

interface Props {
  id: string
  ir: (v: Vista) => void
  onAgregar: (color: string, talle: Talle, cantidad: number) => void
}

const cuadro = `${foco} grid min-h-11 place-items-center border-[1.5px] text-[14px] font-extrabold transition-colors`

export function Ficha({ id, ir, onAgregar }: Props) {
  const p = producto(id)
  const idCantidad = useId()
  const [color, setColor] = useState(0)
  // Con un solo talle en stock no hay nada que elegir.
  const [talle, setTalle] = useState<Talle | null>(p.talles.length === 1 && enStock(p, p.talles[0]) ? p.talles[0] : null)
  const [cantidad, setCantidad] = useState(1)
  const [falta, setFalta] = useState(false)
  const c = p.colores[color]
  const conStock = hayStock(p)
  const medidas = p.medidas?.[talle ?? p.talles.find((t) => enStock(p, t)) ?? p.talles[0]]

  const agregar = () => {
    if (!talle) return setFalta(true)
    onAgregar(c.nombre, talle, cantidad)
    setCantidad(1)
  }

  return (
    <div className="px-4 py-6 @2xl:px-8">
      <Migas
        partes={[
          ['Inicio', { tipo: 'inicio' }],
          [p.categoria, { tipo: 'listado', alcance: { tipo: 'categoria', categoria: p.categoria } }],
          [p.nombre, null],
        ]}
        ir={ir}
      />
      <div className="mt-4 grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] @3xl:gap-8">
        <Foto silueta={p.silueta} color={c} className="aspect-[4/5] w-full border border-[#e7d3d3] @3xl:sticky @3xl:top-4 @3xl:self-start" />

        <div className="bg-white p-5 @2xl:p-8">
          <h3 className={`${titular} text-[28px] @2xl:text-[32px]`} style={{ fontFamily: SERIF }}>
            {p.nombre}
          </h3>
          <p className="mt-1.5 text-[13px] text-[#5a4045]">Color: {c.nombre}</p>
          <div className="mt-3">
            <Precio p={p} grande />
          </div>

          {p.colores.length > 1 && (
            <fieldset className="mt-5">
              <legend className="text-[13px] font-extrabold text-[#3d0a17]">La misma prenda en otros colores</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {p.colores.map((x, k) => (
                  <button
                    key={x.nombre}
                    type="button"
                    aria-pressed={k === color}
                    onClick={() => setColor(k)}
                    className={`${foco} flex min-h-11 items-center gap-2.5 border px-3.5 text-[13px] font-semibold text-[#3d0a17] transition-colors ${
                      k === color ? 'border-[#730020] bg-[#f2c4cf]' : 'border-[#b99aa0] bg-white hover:border-[#730020]'
                    }`}
                  >
                    <span aria-hidden className="size-4 border border-black/10" style={{ background: x.hex }} />
                    {x.nombre}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="mt-5">
            <legend className="text-[13px] font-extrabold text-[#3d0a17]">{p.talles.length === 1 ? 'Talle' : 'Elegí el talle'}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {p.talles.map((t) => {
                const hay = enStock(p, t)
                const elegido = t === talle
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={!hay}
                    aria-pressed={elegido}
                    aria-label={hay ? `Talle ${t}` : `Talle ${t}, sin stock`}
                    onClick={() => {
                      setTalle(t)
                      setFalta(false)
                    }}
                    className={`${cuadro} ${t === 'Único' ? 'px-4' : 'w-12'} ${
                      !hay
                        ? 'cursor-not-allowed border-[#d9c6c8] text-[#b9a5a8] line-through'
                        : elegido
                          ? 'border-[#730020] bg-[#730020] text-white'
                          : 'border-[#730020] bg-white text-[#730020] hover:bg-[#f9eef0]'
                    }`}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
            {falta && (
              <p role="alert" className="mt-2 text-[12.5px] font-bold text-[#a51549]">
                Elegí un talle para agregarla.
              </p>
            )}
          </fieldset>

          {conStock ? (
            <>
              <p className="mt-5 text-[13px] font-extrabold text-[#3d0a17]" id={idCantidad}>
                Cantidad
              </p>
              <div role="group" aria-labelledby={idCantidad} className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCantidad((n) => Math.max(1, n - 1))}
                  disabled={cantidad <= 1}
                  aria-label="Una menos"
                  className={`${cuadro} w-11 border-[#b99aa0] bg-[#efe1df] text-[#3d0a17] disabled:opacity-50`}
                >
                  −
                </button>
                <span className="w-6 text-center text-[15px] font-extrabold text-[#3d0a17]" aria-live="polite">
                  {cantidad}
                </span>
                <button
                  type="button"
                  onClick={() => setCantidad((n) => Math.min(MAXIMO, n + 1))}
                  disabled={cantidad >= MAXIMO}
                  aria-label="Una más"
                  className={`${cuadro} w-11 border-[#b99aa0] bg-[#efe1df] text-[#3d0a17] disabled:opacity-50`}
                >
                  +
                </button>
              </div>
              <button type="button" onClick={agregar} className={`${botonBordo} mt-5 min-h-12 w-full text-[16px]`}>
                Agregar al carrito
              </button>
            </>
          ) : (
            <p className="mt-5 border-l-4 border-[#3d0a17] bg-[#f2e8e6] px-4 py-3 text-[13.5px] text-[#3d0a17]">
              <strong className="block">Sin stock por ahora</strong>
              Escribinos y te avisamos cuando vuelva.
            </p>
          )}

          {medidas && (
            <section className="mt-7">
              <h4 className="text-[19px] text-[#3d0a17]" style={{ fontFamily: SERIF }}>
                Medidas de la prenda{talle ? ` · talle ${talle}` : ''}
              </h4>
              <table className="mt-3 w-full border border-[#e4d6d4] text-[13.5px]">
                <tbody>
                  {(
                    [
                      ['Ancho de busto', medidas.busto],
                      ['Cintura', medidas.cintura],
                      ['Largo total', medidas.largo],
                    ] as const
                  )
                    .filter(([, v]) => v !== undefined)
                    .map(([nombre, v]) => (
                      <tr key={nombre} className="border-b border-[#e4d6d4] last:border-0">
                        <th scope="row" className="px-4 py-2.5 text-left font-normal text-[#5a4045]">
                          {nombre}
                        </th>
                        <td className="px-4 py-2.5 text-right font-extrabold text-[#3d0a17]">{v} cm</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <p className="mt-2 text-[12px] leading-relaxed text-[#5a4045]">
                Son las medidas de la prenda, no las del cuerpo. Compará con una que ya tengas y te quede bien.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
