import { useEffect, useMemo, useState } from 'react'
import { t } from '../idioma'
import type { TeamMember } from '../data/team'

/** Milisegundos por tick; al borrar se van varios caracteres por tick. */
const TECLEO = 14
const BORRADO = 4

/**
 * Terminal CRT que escribe la ficha del integrante elegido (estilos en `index.css`, bajo `.crt`).
 * Al cambiar de persona no remonta: borra hasta `system32\user` y escribe lo nuevo desde ahí.
 */

interface Props {
  persona?: TeamMember
  /** Todas las fichas posibles, para reservar el alto de la más larga. */
  todos?: TeamMember[]
}

const NINGUNO: TeamMember[] = []

/**
 * El `cd` a la carpeta de alguien. La barra se arma con `String.fromCharCode`
 * y no se escribe en la cadena: una barra seguida de `u` en un literal de JS
 * es el comienzo de un escape Unicode, y la ruta rompía la compilación.
 */
const BARRA = String.fromCharCode(92)
/** La carpeta sale del nombre visible, en minúsculas y sin tildes: el id es interno y puede ser un apodo. */
const carpeta = (nombre: string) => nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const ruta = (dir?: string) =>
  `C:${BARRA}> cd ` + ['system32', 'user', dir].filter(Boolean).join(BARRA)

/** Los logos de los enlaces. Van con `currentColor`: toman el verde del botón y se invierten con él. */
const ICONOS = {
  github:
    'M12 .5C5.7.5.6 5.6.6 12c0 5 3.3 9.3 7.8 10.8.6.1.8-.2.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 1.8 2.7 1.3 3.4 1 .1-.7.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.2-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0C17.1 4.6 18 4.9 18 4.9c.7 1.6.3 2.8.1 3.1.8.9 1.2 1.9 1.2 3.2 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .4.2.7.8.6 4.6-1.5 7.8-5.8 7.8-10.8C23.4 5.6 18.3.5 12 .5z',
  linkedin:
    'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM10 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.4c0-1.3-.02-2.96-1.8-2.96-1.8 0-2.08 1.4-2.08 2.86V21h-4z',
  correo: 'M2 5h20v14H2zm2 2v.4l8 5 8-5V7zm16 10v-7.2l-8 5-8-5V17z',
}

/** Un renglón de la pantalla: su texto y cómo se pinta. */
type Renglon = { texto: string; clase?: string }

/**
 * Lo que la terminal escribe, renglón por renglón.
 *
 * **Arranca por el `cd`**: cada persona es una carpeta, y entrar a ella es lo
 * primero que se ve al cambiar de ficha. La ruta sale del `id` —minúsculas y
 * sin tildes—, que es justo como se ve un nombre de carpeta de verdad.
 */
function renglones(persona?: TeamMember): Renglon[] {
  if (!persona) {
    return [
      { texto: ruta(), clase: 'crt-comando' },
      { texto: '' },
      { texto: t('EN ESPERA', 'STANDBY', 'EM ESPERA'), clase: 'crt-fuerte' },
      { texto: t('Tocá una foto para abrir la carpeta de quien la ocupa.', 'Tap a photo to open that person’s folder.', 'Toque em uma foto para abrir a pasta dessa pessoa.') },
    ]
  }
  return [
    { texto: ruta(carpeta(persona.name)), clase: 'crt-comando' },
    { texto: '' },
    { texto: persona.name.toUpperCase(), clase: 'crt-nombre' },
    { texto: persona.role, clase: 'crt-fuerte' },
    { texto: '' },
    { texto: persona.bio },
    { texto: '' },
    { texto: `${t('ESPECIALIDADES', 'SPECIALTIES', 'ESPECIALIDADES')} · ${persona.specialties.join(' · ')}` },
    { texto: '' },
    ...(persona.skills?.length
      ? [{ texto: `STACK · ${persona.skills.join(' · ')}`, clase: 'crt-tenue' }]
      : []),
  ]
}

const unir = (lineas: Renglon[]) => lineas.map((l) => l.texto).join('\n')

function prefijoComun(a: string, b: string) {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/**
 * Lo que muestra la pantalla: los renglones en curso y cuántos caracteres van escritos.
 * Si el destino cambia, borra hasta la parte en común (como mucho `system32\user`) y sigue tecleando.
 */
function usePantalla(destino: Renglon[], quieto: boolean) {
  const [pantalla, setPantalla] = useState({ lineas: destino, largo: 0 })

  useEffect(() => {
    const texto = unir(destino)
    const p = pantalla
    if (quieto || (p.lineas === destino && p.largo >= texto.length)) return
    const paso = setTimeout(() => {
      if (p.lineas === destino) return setPantalla({ ...p, largo: p.largo + 1 })
      const hasta = Math.min(prefijoComun(unir(p.lineas), texto), ruta().length)
      setPantalla(
        p.largo > hasta ? { ...p, largo: Math.max(hasta, p.largo - BORRADO) } : { lineas: destino, largo: p.largo },
      )
    }, TECLEO)
    return () => clearTimeout(paso)
  }, [pantalla, destino, quieto])

  // Con movimiento reducido se muestra entero: lo que anima es información.
  return quieto ? { lineas: destino, largo: unir(destino).length } : pantalla
}

export function Terminal({ persona, todos = NINGUNO }: Props) {
  const quieto =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const destino = useMemo(() => renglones(persona), [persona])
  const moldes = useMemo(() => [renglones(), ...todos.map((t) => renglones(t))], [todos])
  const { lineas, largo } = usePantalla(destino, quieto)
  const terminado = lineas === destino && largo >= unir(destino).length

  const partes = unir(lineas).slice(0, largo).split('\n')
  const visibles = lineas.map((l, i) => ({
    ...l,
    parcial: partes[i] ?? '',
    escribiendo: !terminado && i === partes.length - 1,
  }))

  const redes = persona
    ? [
        persona.socials.github && { rotulo: 'GitHub', url: persona.socials.github, icono: ICONOS.github },
        persona.socials.linkedin && { rotulo: 'LinkedIn', url: persona.socials.linkedin, icono: ICONOS.linkedin },
        persona.socials.email && { rotulo: t('Correo', 'Email', 'E-mail'), url: `mailto:${persona.socials.email}`, icono: ICONOS.correo },
      ].filter((r): r is { rotulo: string; url: string; icono: string } => Boolean(r))
    : []

  return (
    <div className="crt">
      <div className="crt-chasis">
        <span className="crt-tornillo crt-tl" />
        <span className="crt-tornillo crt-tr" />
        <span className="crt-tornillo crt-bl" />
        <span className="crt-tornillo crt-br" />

        <div className="crt-pantalla">
          <span className="crt-vidrio" aria-hidden="true" />
          <span className="crt-rayas" aria-hidden="true" />

          <div className="crt-cuerpo">
            <header className="crt-barra">
              <span>SYS_STATUS</span>
              <span className="crt-linea" />
              <span className="crt-fuerte">{persona ? persona.name : '—'}</span>
            </header>

            {/* Lo tecleado va oculto para lectores de pantalla y el texto entero
                al lado: nadie tiene por qué esperar a que termine de tipear. */}
            {/* Todas las fichas completas van invisibles en la misma celda: la pantalla toma el alto de la más larga y no se mueve. */}
            <div className="crt-texto" aria-hidden="true">
              <div>
                {visibles.map((l, i) => (
                  <p key={i} className={l.clase}>
                    {l.parcial || ' '}
                    {l.escribiendo && <span className="crt-cursor" />}
                  </p>
                ))}
              </div>
              {moldes.map((m, j) => (
                <div key={j} className="crt-molde">
                  {m.map((l, i) => (
                    <p key={i} className={l.clase}>{l.texto || ' '}</p>
                  ))}
                </div>
              ))}
            </div>
            <div className="sr-only">
              {lineas.map((l, i) => (
                <p key={i}>{l.texto}</p>
              ))}
            </div>

            {/* Los enlaces entran al terminar de escribir; la barra está siempre, aunque vacía, para no cambiar el alto. */}
            <nav className={`crt-enlaces ${terminado ? 'crt-listo' : ''}`} aria-label={t('Contacto', 'Contact', 'Contato')}>
              {redes.map((r) => (
                <a
                  key={r.rotulo}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  tabIndex={terminado ? 0 : -1}
                  aria-label={t(`${r.rotulo} de ${persona?.name}`, `${persona?.name} · ${r.rotulo}`, `${r.rotulo} de ${persona?.name}`)}
                  title={r.rotulo}
                  className="crt-boton"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="crt-icono">
                    <path d={r.icono} />
                  </svg>
                </a>
              ))}
            </nav>

            <footer className="crt-barra crt-pie">
              <span>{persona ? t('FICHA', 'PROFILE', 'PERFIL') : t('ESPERANDO', 'WAITING', 'AGUARDANDO')}</span>
              <span className="crt-linea" />
              <span className="crt-ecualizador" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </footer>
          </div>
        </div>
      </div>
    </div>
  )
}
