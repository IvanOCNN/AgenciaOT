import { describe, expect, it } from 'vitest'
import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three'
import { repetirDesdeBucle, volverAlBucle } from './bucleDeClip'

function armar(bucle?: number) {
  const clip = new AnimationClip('cafe', 10, [new NumberKeyframeTrack('.position[x]', [0, 10], [0, 10])])
  if (bucle !== undefined) clip.userData.bucle = bucle
  const cosa = new Object3D()
  const mixer = new AnimationMixer(cosa)
  const accion = mixer.clipAction(clip)
  repetirDesdeBucle(accion)
  accion.play()
  return { cosa, mixer, accion }
}

describe('el bucle de un clip propio', () => {
  it('va una vez entero y sigue desde `bucle`, sin pasar por el cuadro cero', () => {
    const { cosa, mixer, accion } = armar(7)
    let menor = Infinity
    for (let i = 0; i < 30 * 30; i++) {
      mixer.update(1 / 30)
      volverAlBucle(accion)
      if (i > 30 * 11) menor = Math.min(menor, cosa.position.x)
    }
    expect(menor).toBeGreaterThan(6.9)
    expect(accion.paused).toBe(false)
  })

  it('sin `bucle`, el clip da la vuelta entera como siempre', () => {
    const { mixer, accion } = armar()
    mixer.update(12)
    volverAlBucle(accion)
    expect(accion.time).toBeCloseTo(2)
  })
})
