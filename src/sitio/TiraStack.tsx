import { stack } from '../data/stack'
import { t } from '../idioma'
// Con `?url` el sprite sale con hash a /assets/, con caché inmutable, y no viaja en el JS.
import sprite from '../data/stack.svg?url'

/** Una vuelta de logos. La tira lleva dos iguales: corre media tira y empalma sin salto. */
function Vuelta({ copia }: { copia?: boolean }) {
  return (
    <ul
      aria-hidden={copia || undefined}
      className={`flex shrink-0 list-none items-center gap-14 p-0 pr-14 sm:gap-20 sm:pr-20 ${copia ? 'motion-reduce:hidden' : 'motion-reduce:w-full motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-10 motion-reduce:pr-0'}`}
    >
      {stack.map((l) => (
        <li key={l.nombre} className="flex-none">
          <svg
            role="img"
            aria-label={copia ? undefined : l.nombre}
            viewBox="0 0 24 24"
            className="block size-8 fill-current text-brand-cream/50 transition-colors duration-300 hover:text-brand-cream sm:size-10"
          >
            <title>{l.nombre}</title>
            <use href={`${sprite}#${l.id}`} />
          </svg>
        </li>
      ))}
    </ul>
  )
}

/** Con qué trabajamos: los logos, en una tira que corre sola y se frena con el mouse. */
export function TiraStack() {
  return (
    <section
      aria-label={t('Con qué trabajamos', 'Our tech stack', 'Tecnologias que usamos')}
      className="-mx-[clamp(18px,4vw,48px)] mt-20 overflow-hidden border-y border-brand-hair py-10 [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)] sm:mt-32 sm:py-14 motion-reduce:[mask-image:none]"
    >
      <div
        data-deco
        className="flex w-max animate-[tira_50s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:w-full motion-reduce:justify-center motion-reduce:px-[clamp(18px,4vw,48px)]"
      >
        <Vuelta />
        <Vuelta copia />
      </div>
    </section>
  )
}
