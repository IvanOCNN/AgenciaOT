import { contact } from '../data/services'

/** El cierre. El mail a la vista en vez de un "Escribinos" que lo esconde. */
export function Contacto() {
  return (
    <section
      id="contacto"
      className="relative overflow-hidden border-t border-brand-hair px-7 pb-10 pt-[72px]"
    >
      {/* Todo en un mismo envoltorio: la sección entera sube y se funde de una
          sola vez. Quien la levanta es `clavarPie`, que frena el panel de
          arriba; acá sólo se acompaña con el fundido. */}
      <div data-revela className="revela">
        <div className="border border-brand-hair p-7">
          <h2 className="tipo-titulo">Hablemos</h2>
          <p className="mt-3.5 max-w-[34rem] tipo-texto text-brand-cream/60">
            Contanos qué necesitás y te decimos si podemos ayudarte. Si no es lo nuestro, también
            te lo decimos.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={`mailto:${contact.email}`}
              className="border border-brand-green-soft px-[30px] py-4 tipo-cta text-brand-green-soft transition-colors hover:bg-brand-green-soft hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft"
            >
              {contact.email}
            </a>
          </div>
        </div>

        {/* La firma, del ancho de la pantalla: lo último que queda en la retina. */}
        <p className="mt-7 border border-brand-hair whitespace-nowrap px-3 py-4 text-center font-display text-[7.9vw] font-black uppercase sm:px-5 sm:text-[9.2vw] 2xl:text-[8.8rem] italic leading-[0.9] tracking-[0.03em]">
          OT&nbsp;Development
        </p>
      </div>
    </section>
  )
}
