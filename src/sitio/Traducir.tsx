import { useRef, useState } from 'react'
import idiomas from '../data/idiomas.json'
import { automatico, cambiarIdioma, esNativo, nativos, preferencia, t } from '../idioma'
import { urlTraducida } from './traduccion'

export function Traducir() {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [destino, elegir] = useState<string>(preferencia)
  const titulo = t('Traducir página', 'Change language', 'Alterar idioma')
  const [abierto, mostrar] = useState(false)

  return (
    <div translate="no" className="pointer-events-auto">
      <button
        type="button"
        aria-label={titulo}
        title={titulo}
        aria-haspopup="dialog"
        onClick={() => {
          elegir(preferencia)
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
            <label id="titulo-idioma" htmlFor="idioma" className="tipo-cta">{t('Idioma', 'Language', 'Idioma')}</label>
            <button type="button" aria-label={t('Cerrar', 'Close', 'Fechar')} onClick={() => dialogo.current?.close()} className="-mr-2 grid size-11 place-items-center text-2xl hover:text-brand-green-soft">×</button>
          </div>
          <select id="idioma" value={destino} onChange={e => elegir(e.target.value)} className="w-full border border-brand-cream/40 bg-black p-3 text-base focus-visible:outline-brand-green-soft">
            <option value="auto">{t('Automático', 'Automatic', 'Automático')} · {nativos[automatico]}</option>
            {Object.entries(nativos).map(([codigo, nombre]) =>
              <option key={codigo} value={codigo} lang={codigo}>{nombre}</option>
            )}
            {abierto && <optgroup label="Google Translate ↗">
              {Object.entries(idiomas).filter(([codigo]) => !esNativo(codigo)).map(([codigo, nombre]) =>
                <option key={codigo} value={codigo} lang={codigo} dir="auto">{nombre}</option>
              )}
            </optgroup>}
          </select>
          {destino === 'auto' || esNativo(destino) ? (
            <button type="button" className="mt-4 block w-full bg-brand-green-soft p-3 tipo-cta text-black hover:bg-brand-cream"
              onClick={() => {
                dialogo.current?.close()
                if (destino !== preferencia) cambiarIdioma(destino)
              }}>
              {t('Aplicar', 'Apply', 'Aplicar')}
            </button>
          ) : <a
            href={urlTraducida(destino)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => dialogo.current?.close()}
            className="mt-4 block bg-brand-green-soft p-3 text-center tipo-cta text-black hover:bg-brand-cream"
          >
            Google Translate ↗
          </a>}
        </div>
      </dialog>
    </div>
  )
}
