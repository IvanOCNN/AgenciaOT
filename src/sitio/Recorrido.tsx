import { useRef, useState } from 'react'
import { caseStudies } from '../data/caseStudies'
import type { ProjectId } from '../data/projects'

interface Props {
  proyecto: ProjectId
  vista: string
  cambiar: (vista: string) => void
}

export function Recorrido({ proyecto, vista, cambiar }: Props) {
  const opciones = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(false)
  const { screens } = caseStudies[proyecto]
  const [titulo, , zonas] = screens[vista]
  const ruta = '/img/recorrido/' + proyecto + '/' + vista + '.webp'
  return (
    <div className="border border-brand-hair">
      <div className="flex items-center justify-between gap-2 px-3 tipo-rotulo">
        <span>Capturas interactivas · Datos de prueba</span>
        <button type="button" className="min-h-11 shrink-0 text-brand-green-soft underline" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? 'Ajustar' : 'Zoom +'}
        </button>
      </div>
      <div key={vista} className="overflow-auto" style={{ maxHeight: zoom ? '65dvh' : undefined }}>
        <div className="relative" style={{ minWidth: zoom ? 'max(1200px, 140%)' : undefined }}>
          <img width={proyecto === 'mobot' ? 1280 : 1440} height={proyecto === 'mobot' ? 820 : proyecto === 'cadama' ? 1000 : 900} src={ruta} alt={titulo} className="block w-full" />
          {Object.entries(zonas).filter(([id]) => id !== vista).map(([destino, [x,y,w,h]]) => (
            <button key={destino} type="button" aria-label={'Abrir ' + screens[destino][0]}
              onClick={() => {
                opciones.current?.querySelector<HTMLButtonElement>('[data-vista="' + destino + '"]')?.focus({ preventScroll: true })
                cambiar(destino)
              }}
              className="absolute min-h-5 min-w-5 -translate-x-1/2 -translate-y-1/2 rounded-sm outline-2 outline-brand-green-soft shadow-[0_0_0_3px_#0009] hover:bg-emerald-400/20 focus-visible:outline-white"
              style={{ left: x+'%', top: y+'%', width: w+'%', height: h+'%' }} />
          ))}
        </div>
      </div>
      <div ref={opciones} className="flex flex-wrap gap-1 p-2" role="group" aria-label="Pantallas">
        {Object.entries(screens).map(([id, [nombre]]) => (
          <button key={id} data-vista={id} type="button" aria-pressed={id === vista} onClick={() => cambiar(id)}
            className="min-h-11 px-3 tipo-texto hover:underline aria-pressed:bg-brand-green-soft aria-pressed:text-brand-ink">
            {nombre}
          </button>
        ))}
      </div>
    </div>
  )
}
