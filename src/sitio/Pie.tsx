import { contact } from '../data/services'
import { t } from '../idioma'
import { MarcaInicio } from './Marca'

/** El pie: el logo y el enlace al repositorio. `Sitio` lo monta dos veces, una como copia invisible. */
export function Pie() {
  return (
    <div className="flex items-center justify-between gap-8 text-brand-cream/65">
      <MarcaInicio pie />
      <a
        href={contact.repositorio}
        target="_blank"
        rel="noopener noreferrer"
        className="-my-3 inline-flex min-h-11 items-center gap-2 tipo-rotulo transition-colors hover:text-brand-green-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green-soft"
      >
        {t('Repositorio', 'Repository', 'Repositório')} <span aria-hidden="true">↗</span>
      </a>
    </div>
  )
}
