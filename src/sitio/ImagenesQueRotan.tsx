import { useEffect, useRef, useState } from 'react'
import type { Captura } from '../data/projects'

const CADA_MS = 3000
/** La primera cambia al toque: si no, no se entiende que hay más. Apenas espera, para no saltar al pasar de largo. */
const PRIMERA_MS = 150

/**
 * La imagen de un proyecto en la lista. Con `rota` pasa a la segunda al toque y
 * después sigue cada 3 s; sin él vuelve a la primera. La segunda se baja con la
 * primera, para tenerla lista; las demás, la primera vez que rota.
 */
export function ImagenesQueRotan({ imagenes, rota, className }: { imagenes: Captura[]; rota: boolean; className: string }) {
  const caja = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState({ actual: 0, anterior: 0 })
  const [pedidas, setPedidas] = useState(false)
  if (rota && !pedidas) setPedidas(true)

  useEffect(() => {
    if (!rota) return
    let actual = 0
    let reloj = 0
    const pasar = () => {
      // La que todavía no llegó se saltea: nunca se funde a un hueco.
      for (let paso = 1; paso < imagenes.length; paso++) {
        const i = (actual + paso) % imagenes.length
        const img = caja.current?.children[i] as HTMLImageElement | undefined
        if (!img?.complete || !img.naturalWidth) continue
        setVista({ actual: i, anterior: actual })
        actual = i
        reloj = window.setTimeout(pasar, CADA_MS)
        return
      }
      reloj = window.setTimeout(pasar, PRIMERA_MS)
    }
    reloj = window.setTimeout(pasar, PRIMERA_MS)
    return () => {
      clearTimeout(reloj)
      setVista((v) => (v.actual === 0 ? v : { actual: 0, anterior: v.actual }))
    }
  }, [rota, imagenes])

  return (
    <div ref={caja} className={`relative isolate ${className}`}>
      {imagenes.slice(0, pedidas ? undefined : 2).map(({ src }, i) => (
        // La anterior queda entera debajo mientras la nueva aparece: no se ve el fondo.
        <img
          key={src}
          src={src}
          alt=""
          loading={i < 2 ? 'lazy' : 'eager'}
          data-vista={i === vista.actual || undefined}
          className={`absolute inset-0 size-full object-cover object-top ${
            i === vista.actual
              ? 'z-10 transition-opacity duration-500 motion-reduce:transition-none'
              : i === vista.anterior ? '' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  )
}
