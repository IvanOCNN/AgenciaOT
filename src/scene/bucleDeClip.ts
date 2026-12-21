import { AnimationClip, LoopOnce, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three'
import type { AnimationAction } from 'three'

/**
 * Un clip propio con `bucle` en sus extras va una vez entero y después repite
 * desde ese segundo. En el café, la vuelta a pie termina en el primer
 * cuadro de la preparación. Ver scripts/circuito-cafe.mjs.
 */
export function bucleDe(accion: AnimationAction): number | null {
  const bucle: unknown = accion.getClip().userData.bucle
  // Fuera del clip no es un bucle: se ignora y da la vuelta entera.
  return typeof bucle === 'number' && bucle >= 0 && bucle < accion.getClip().duration ? bucle : null
}

/** Antes de `play()`: que frene en el último cuadro en vez de volver a cero. */
export function repetirDesdeBucle(accion: AnimationAction) {
  if (bucleDe(accion) === null) return
  accion.setLoop(LoopOnce, 1)
  accion.clampWhenFinished = true
}

/** En cada cuadro: si frenó al final, sigue desde `bucle`. */
export function volverAlBucle(accion: AnimationAction) {
  const bucle = bucleDe(accion)
  if (bucle === null || !accion.paused || accion.time < accion.getClip().duration - 1e-3) return
  accion.time = bucle
  accion.paused = false
}

/** Dónde empieza un clip propio: en `arranca`, si lo trae, o en cero. */
export function arrancaDe(accion: AnimationAction): number {
  const arranca: unknown = accion.getClip().userData.arranca
  return typeof arranca === 'number' && arranca >= 0 && arranca < accion.getClip().duration ? arranca : 0
}

/** Vuelve a empezar: del principio, aunque ya esté repitiendo el tramo de `bucle`. */
export function reiniciar(accion: AnimationAction) {
  accion.reset()
  accion.time = arrancaDe(accion)
}

/**
 * La espera frente a la espresso parte del primer cuadro comprobado del café.
 * La respiración se compensa entre las vértebras para no mover las manos
 * del portafiltro y el pocillo. La mirada alterna la barra y la máquina.
 */
export function esperaDelCafe(clip: AnimationClip): AnimationClip {
  const duracion = 12
  const tiempos = Array.from({ length: 121 }, (_, i) => i / 10)
  const x = new Vector3(1, 0, 0)
  const y = new Vector3(0, 1, 0)
  const pistas = clip.tracks.map((pista) => {
    const valores = pista.values.slice(0, pista.getValueSize())
    const parte = /(Head|Neck|Spine[12]?)\.quaternion$/.exec(pista.name)?.[1]
    if (parte && pista instanceof QuaternionKeyframeTrack) {
      const rotaciones = tiempos.flatMap((t) => {
        const q = new Quaternion().fromArray(valores)
        const fase = 2 * Math.PI * t / duracion
        const aire = 0.004 * Math.sin(3 * fase + 0.35 * Math.sin(fase))
        const giro = (eje: Vector3, a: number) => new Quaternion().setFromAxisAngle(eje, a)
        // Longitudes de los dos segmentos del torso en el rig de Fabricio.
        const compensa = aire * (10.10 / 13.84)
        if (parte === 'Spine') q.multiply(giro(x, aire))
        else if (parte === 'Spine1') q.premultiply(giro(x, -aire)).multiply(giro(x, -compensa))
        else if (parte === 'Spine2') q.premultiply(giro(x, compensa))
        else {
          const peso = parte === 'Head' ? 0.65 : 0.35
          const mirada = 0.083 * Math.sin(fase) + 0.026 * Math.sin(3 * fase)
          const menton = 0.026 * Math.sin(2 * fase) - 0.012 * Math.sin(5 * fase)
          q.multiply(giro(y, peso * mirada)).multiply(giro(x, peso * menton))
        }
        return q.toArray()
      })
      return new QuaternionKeyframeTrack(pista.name, tiempos, rotaciones)
    }
    const quieta = pista.clone()
    quieta.times = new Float32Array([0])
    quieta.values = valores
    return quieta
  })
  return new AnimationClip(clip.name + '_espera', duracion, pistas)
}

// El barrido de entrada sincroniza los clips que cargaron fuera de vista.
type PedidoDeReinicio = (cual: string | 'todos') => void
const escuchas = new Set<PedidoDeReinicio>()

export function pedirReinicio(cual: string | 'todos') {
  for (const f of escuchas) f(cual)
}

export function escucharReinicio(f: PedidoDeReinicio) {
  escuchas.add(f)
  return () => {
    escuchas.delete(f)
  }
}
