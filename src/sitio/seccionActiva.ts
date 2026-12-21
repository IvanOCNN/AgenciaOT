/**
 * Qué sección de la escena está elegida. La escena la publica, el sitio la lee.
 *
 * Son strings sueltos y nada de three: si importara `lugares.ts` —que arrastra
 * `anclas.ts`— three viajaría en el bundle principal y se perdería el corte de
 * `lazy()`.
 */

type Escucha = (seccion: string) => void

let actual = 'inicio'
const escuchas = new Set<Escucha>()

export function publicarSeccion(seccion: string) {
  if (seccion === actual) return
  actual = seccion
  escuchas.forEach((f) => f(seccion))
}

export function seccionActual() {
  return actual
}

export function escucharSeccion(f: Escucha) {
  escuchas.add(f)
  return () => {
    escuchas.delete(f)
  }
}

/* ── Si el acto sigue en pantalla ────────────────────────────────────────── */

/** La escena es `sticky` y nunca sale de vista, así que su observador no la
 *  apaga nunca. El sitio avisa cuándo ya no se ve: los cuadraditos se la comen
 *  antes de que el hero la tape, ver `disolucion.ts`. */
type Aviso = (vivo: boolean) => void

let vivo = true
const delActo = new Set<Aviso>()

export function publicarActo(sigue: boolean) {
  if (sigue === vivo) return
  vivo = sigue
  delActo.forEach((f) => f(sigue))
}

export function actoVivo() {
  return vivo
}

export function escucharActo(f: Aviso) {
  delActo.add(f)
  return () => {
    delActo.delete(f)
  }
}
