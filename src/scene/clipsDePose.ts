/**
 * Cómo arma el sitio el clip de una pose compartida para un cuerpo. Sin React,
 * para poder probarlo contra lo que recibe Blender (`poseParaBlender.ts`).
 */
import { AnimationClip } from 'three'
import {
  RECORTES,
  claveAntesDelRecorte,
  clavesDelRecorte,
  ejeVertical,
  empalmar,
  girar,
  huesoDeMixamo,
  correrCadera,
  pistaDePose,
  tramoDelClip,
} from './poses'
import type { AjusteDePose, Recorte, Recortes } from './poses'

/**
 * Una pose compartida lista para este cuerpo: sus pistas, su ajuste, el recorte
 * y la cadera quieta. `recortes` es para los tests: el sitio usa `RECORTES`.
 */
export function clipDePose(clip: AnimationClip, ajuste?: AjusteDePose, recortes: Recortes = RECORTES): AnimationClip {
  const corte: Recorte | undefined = recortes[clip.name]
  // Entre todas las pistas de la pose, también las que este cuerpo no usa: así
  // da lo mismo para todos, y lo mismo que en `copiarPose`.
  const tramo = tramoDelClip(
    clip.tracks.map((pista) => pista.times),
    corte,
  )
  const listo = stripRootMotion(recortar(paraEsteCuerpo(clip, ajuste?.giros), tramo, corte))
  if (ajuste?.cadera) {
    for (const pista of listo.tracks) if (/hips\.position$/i.test(pista.name)) correrCadera(pista.values, ajuste.cadera)
  }
  return listo
}

/** Deja de la pose lo que le sirve a cualquier cuerpo y le suma el ajuste de éste (`poses.ts`). */
function paraEsteCuerpo(clip: AnimationClip, giros?: Record<string, number[]>): AnimationClip {
  clip.tracks = clip.tracks.filter((pista) => {
    const [hueso, propiedad] = pista.name.split('.')
    return pistaDePose(hueso, propiedad)
  })
  if (!giros) return clip
  for (const pista of clip.tracks) {
    const [hueso, propiedad] = pista.name.split('.')
    const giro = propiedad === 'quaternion' ? giros[huesoDeMixamo(hueso)] : undefined
    if (giro) girar(pista.values, giro)
  }
  return clip
}

/**
 * Congela el desplazamiento horizontal de la cadera: acá al personaje lo mueve
 * la escena, y con el de Mixamo se va caminando. La altura queda, por el rebote.
 */
export function stripRootMotion(clip: AnimationClip): AnimationClip {
  for (const track of clip.tracks) {
    if (!/hips\.position$/i.test(track.name)) continue
    const v = track.values
    if (v.length < 3) continue

    const alto = ejeVertical(v)
    const llanos = [0, 1, 2].filter((eje) => eje !== alto)
    const quietos = llanos.map((eje) => v[eje])
    for (let i = 0; i < v.length; i += 3) {
      for (let k = 0; k < llanos.length; k++) v[i + llanos[k]] = quietos[k]
    }
  }
  return clip
}

/**
 * Deja de un clip los cuadros de su recorte, si tiene. Como
 * `AnimationUtils.subclip`, salvo que la pista sin claves adentro no se tira:
 * se queda con la de antes (`claveAntesDelRecorte`).
 */
function recortar(clip: AnimationClip, [inicio, fin]: [number, number], corte?: Recorte): AnimationClip {
  if (!corte) {
    // Entero también arranca en su primera clave: las de Mixamo empiezan en 1/60 s.
    for (const pista of clip.tracks) pista.shift(-inicio)
    return clip.resetDuration()
  }

  const tramos = clip.tracks.map((pista) => clavesDelRecorte(pista.times, corte))

  const pistas = clip.tracks.map((pista, i) => {
    const n = pista.getValueSize()
    const [de, a] = tramos[i]
    const nueva = pista.clone()
    if (a > de) {
      empalmar(pista.times, nueva.values, n, corte, [inicio, fin], pista.ValueTypeName === 'quaternion')
      nueva.times = pista.times.slice(de, a)
      nueva.values = nueva.values.slice(de * n, a * n)
      nueva.shift(-inicio)
    } else {
      const k = claveAntesDelRecorte(pista.times, corte)
      nueva.times = pista.times.slice(0, 1).fill(0)
      nueva.values = pista.values.slice(k * n, (k + 1) * n)
    }
    return nueva
  })
  const recortado = new AnimationClip(clip.name, -1, pistas, clip.blendMode)

  // La cadera vuelve a donde arranca el clip entero, no a donde arranca el
  // recorte: el café de Mixamo caminaba antes de sentarse y quedaba a 2,41 m.
  const original = clip.tracks.find((t) => /hips.position$/i.test(t.name))
  const cortada = recortado.tracks.find((t) => /hips.position$/i.test(t.name))
  if (original && cortada && original.values.length >= 3) {
    const alto = ejeVertical(original.values)
    for (const eje of [0, 1, 2]) {
      if (eje !== alto) cortada.values[eje] = original.values[eje]
    }
  }
  return recortado
}
