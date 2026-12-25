import type { SVGProps } from 'react'
import { t } from '../idioma'
import { volverAlInicio } from './saltos'

/**
 * El logo en vector: dos triángulos trazados sobre `marca.webp` (coinciden en un 97%).
 * El `.webp` es de 313 px y ampliado se pixela; este escala sin perder filo y toma `currentColor`.
 */
export function Marca(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 313 237" fill="currentColor" {...props}>
      <path d="M206 0 313 187 159 119ZM0 235 201 5 104 157Z" />
    </svg>
  )
}

export function MarcaInicio({ cerrarMenu, pie = false }: { cerrarMenu?: () => void; pie?: boolean }) {
  return (
    <a
      href="#estudio"
      aria-label={t('OT Web · Volver al inicio del estudio', 'OT Web · Back to the studio entrance', 'OT Web · Voltar ao início do estúdio')}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
        cerrarMenu?.()
        volverAlInicio()
      }}
      className={`pointer-events-auto flex size-11 shrink-0 items-center justify-self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-soft ${
        pie ? '-m-3 justify-center' : 'text-brand-cream'
      }`}
    >
      {pie
        ? <img loading="lazy" decoding="async" src="/img/marca.webp" alt="" className="w-5 opacity-70" />
        : <Marca aria-hidden="true" className="w-7 drop-shadow-md min-[900px]:w-10" />}
    </a>
  )
}
