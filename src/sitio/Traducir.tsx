import { useRef, useState } from 'react'
import idiomas from '../data/idiomas.json'
import { idiomaSugerido, urlTraducida } from './traduccion'

export function Traducir() {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [idioma, elegir] = useState(() => idiomaSugerido(navigator.languages))
  const [abierto, mostrar] = useState(false)

  return (
    <div translate="no" className="pointer-events-auto">
      <button
        type="button"
        aria-label="Traducir página · Translate page"
        title="Traducir página · Translate page"
        aria-haspopup="dialog"
        onClick={() => {
          mostrar(true)
          dialogo.current?.showModal()
        }}
        className="grid size-11 place-items-center text-brand-cream hover:text-brand-green-soft focus-visible:outline-brand-green-soft"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-6 drop-shadow-md">
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4.5" ry="9.5" />
          <path d="M2.5 12h19" />
        </svg>
      </button>
      <dialog
        ref={dialogo}
        aria-labelledby="titulo-idioma"
        onClose={() => mostrar(false)}
        onClick={e => { if (e.target === e.currentTarget) dialogo.current?.close() }}
        className="m-auto w-[min(22rem,90vw)] border border-brand-hair bg-black p-0 text-brand-cream backdrop:bg-black/70"
      >
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <label id="titulo-idioma" htmlFor="idioma" className="tipo-cta">Idioma / Language</label>
            <button type="button" aria-label="Cerrar · Close" onClick={() => dialogo.current?.close()} className="-mr-2 grid size-11 place-items-center text-2xl hover:text-brand-green-soft">×</button>
          </div>
          <select id="idioma" value={idioma} onChange={e => elegir(e.target.value)} className="w-full border border-brand-cream/40 bg-black p-3 text-base focus-visible:outline-brand-green-soft">
            {abierto && Object.entries(idiomas).map(([codigo, nombre]) =>
              <option key={codigo} value={codigo} lang={codigo} dir="auto">{nombre}</option>
            )}
          </select>
          <a
            href={urlTraducida(idioma)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => dialogo.current?.close()}
            className="mt-4 block bg-brand-green-soft p-3 text-center tipo-cta text-black hover:bg-brand-cream"
          >
            Google Translate ↗
          </a>
        </div>
      </dialog>
    </div>
  )
}
