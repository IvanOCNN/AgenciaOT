import { contact } from '../data/services'

/** El cierre. El mail a la vista en vez de un "Escribinos" que lo esconde. */
export function Contacto() {
  return (
    <section
      id="contacto"
      className="relative overflow-hidden border-t-4 border-double border-consola-borde px-4 pb-10 pt-[72px] sm:px-7"
    >
      {/* Todo en un mismo envoltorio: la sección entera sube y se dibuja de una
          sola vez. Quien la levanta es `clavarPie`, que frena el panel de
          arriba; acá sólo se acompaña con el barrido. */}
      <div data-revela className="revela">
        <div className="ventana">
          <p className="ventana-barra" aria-hidden="true">
            <span className="text-brand-green-soft">▶</span>
            Contacto
            <span className="trama" />
          </p>
          <div className="p-5 sm:p-7">
            <h2 className="tipo-titulo">Hablemos</h2>
            <p className="mt-3.5 max-w-[34rem] tipo-texto text-brand-cream/60">
              Contanos qué necesitás y te decimos si podemos ayudarte. Si no es lo nuestro, también
              te lo decimos.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={`mailto:${contact.email}`}
                className="con-sel bisel bisel-verde inline-flex max-w-full items-center gap-2 break-all px-4 py-3 tipo-cta normal-case tracking-normal sm:px-6"
              >
                <span aria-hidden="true" className="sel text-brand-ink max-sm:hidden">
                  ▶
                </span>
                {contact.email}
              </a>
            </div>
          </div>
        </div>

        {/* La firma, del ancho de la pantalla: lo último que queda en la retina. */}
        <p className="tipo-pixel tam-pixel mt-7 overflow-hidden whitespace-nowrap border-4 border-double border-consola-borde px-3 py-4 text-center leading-none [--tam:6.8vw] sm:px-5 2xl:[--tam:120px]">
          OT&nbsp;Development
        </p>
      </div>
    </section>
  )
}
