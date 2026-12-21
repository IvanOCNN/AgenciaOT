/**
 * El borde curvo de un párpado: negro en los costados y abierto en el medio,
 * con el filo verde encima. Mide medio alto de pantalla y el CSS lo aplasta
 * con el scroll (`.curva` en index.css): de las dos curvas juntas sale el ojo.
 * Con la pantalla parada se ensancha y las puntas quedan afuera: si no, el ojo
 * sale más alto que ancho. Quien lo contiene lo recorta en X.
 */
export function Curva({ lado }: { lado: 'arriba' | 'abajo' }) {
  const arriba = lado === 'arriba'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`curva pointer-events-none absolute left-0 h-[calc(var(--alto-estudio)/2)] w-full text-brand-green-soft portrait:-left-1/4 portrait:w-[150%] ${
        arriba ? 'top-full origin-top' : 'bottom-0 origin-bottom'
      }`}
    >
      <path d={arriba ? 'M0 0H100V100Q50 -100 0 100Z' : 'M0 100H100V0Q50 200 0 0Z'} fill="#000" />
      <path
        className="curva-filo"
        d={arriba ? 'M0 100Q50 -100 100 100' : 'M0 0Q50 200 100 0'}
        fill="none"
        stroke="currentColor"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
