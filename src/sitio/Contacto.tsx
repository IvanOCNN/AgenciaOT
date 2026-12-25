import { contact } from '../data/services'
import { t } from '../idioma'

const boton =
  'flex min-h-14 items-center justify-between gap-6 border px-5 py-3 tipo-texto transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft sm:gap-10'

/** Gmail abre un borrador en la cuenta del visitante. El correo queda a la vista. */
export function Contacto() {
  return (
    <section
      id="contacto"
      className="relative overflow-hidden border-t border-brand-hair px-4 pb-10 pt-[72px] sm:px-7"
    >
      <div data-revela className="revela">
        <div className="border border-brand-hair p-4 sm:p-7">
          <h2 className="tipo-titulo">{t('Hablemos', 'Let’s talk', 'Vamos conversar')}</h2>
          <p className="mt-3.5 max-w-[34rem] tipo-texto text-brand-cream/60">
            {t(
              'Contanos cómo trabajás y qué querés resolver. Te ayudamos a definir por dónde empezar.',
              'Tell us how you work and what you’d like to solve. We’ll help you decide where to start.',
              'Conte como você trabalha e o que quer resolver. Vamos ajudar você a decidir por onde começar.',
            )}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={contact.whatsapp} target="_blank" rel="noopener noreferrer"
              className={`${boton} border-brand-green-soft bg-brand-green-soft font-bold text-brand-ink hover:bg-transparent hover:text-brand-green-soft`}
            >
              WhatsApp <span aria-hidden="true">↗</span>
            </a>
            <a
              href={contact.gmail} target="_blank" rel="noopener noreferrer"
              title={t('Abrir Gmail', 'Open Gmail', 'Abrir o Gmail')}
              aria-label={t(`Escribir a ${contact.email} en Gmail`, `Email ${contact.email} using Gmail`, `Escrever para ${contact.email} no Gmail`)}
              className={`${boton} border-brand-cream/30 hover:border-brand-green-soft hover:text-brand-green-soft`}
            >
              <span className="break-all">{contact.email}</span> <span aria-hidden="true">↗</span>
            </a>
          </div>
          <a href={`mailto:${contact.email}`} className="mt-2 inline-flex min-h-11 items-center tipo-texto text-brand-cream/65 underline underline-offset-4 hover:text-brand-cream">
            {t('Usar otra aplicación de correo', 'Use another email app', 'Usar outro aplicativo de e-mail')}
          </a>
        </div>

        {/* La firma, del ancho de la pantalla: lo último que queda en la retina. */}
        <p className="mt-7 border border-brand-hair whitespace-nowrap px-3 py-4 text-center font-display text-[7.9vw] font-black uppercase sm:px-5 sm:text-[9.2vw] 2xl:text-[8.8rem] italic leading-[0.9] tracking-[0.03em]">
          OT&nbsp;Development
        </p>
      </div>
    </section>
  )
}
