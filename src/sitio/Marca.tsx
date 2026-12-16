import type { SVGProps } from 'react'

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
