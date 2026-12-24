import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { lector, medirClip, propios } from '../../scripts/pies.ts'
import publicado from './cuarto-publicado.json'

it('el pecho y la espalda de la camisa de Nilo acompañan el torso al jugar', async () => {
  const io = await lector()
  const caso = propios.find(p => p.id === 'nilo' && p.accion === 'jugando')!
  const cuarto = await io.read('public' + publicado.archivo)
  const clip = await medirClip(io, cuarto, caso, await io.read('public' + caso.ruta))
  const { malla } = clip
  const torso = malla.skeleton.getBoneByName('mixamorigSpine2')!
  const pos = malla.geometry.attributes.position
  // Dos franjas bajo el cuello, en metros del GLB en reposo. Dejar fuera
  // el escote, las mangas y los pliegues de la cintura.
  const pecho: number[] = [], espalda: number[] = []
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i)) > .075 || pos.getY(i) < 1.33 || pos.getY(i) > 1.36) continue
    if (pos.getZ(i) > .09) pecho.push(i)
    if (pos.getZ(i) < -.06) espalda.push(i)
  }
  expect(pecho.length).toBeGreaterThan(0)
  expect(espalda.length).toBeGreaterThan(0)

  // Medir en el marco móvil del pecho. El giro del torso no debería
  // estirar la camisa hacia la cintura al inclinarse ni al volver.
  const puntos = [...pecho, ...espalda]
  const locales = () => puntos.map(i => torso.worldToLocal(
    malla.getVertexPosition(i, new Vector3()).applyMatrix4(malla.matrixWorld),
  ))
  clip.en(0)
  const inicio = locales()
  const escala = torso.getWorldScale(new Vector3()).x
  const origen = torso.getWorldPosition(new Vector3())
  const actual = new Vector3()
  let recorrido = 0
  let deriva = 0
  for (let f = 1; f <= Math.round(clip.duracion * 60); f++) {
    clip.en(f / 60)
    recorrido = Math.max(recorrido, torso.getWorldPosition(actual).distanceTo(origen))
    locales().forEach((v, i) => { deriva = Math.max(deriva, v.distanceTo(inicio[i]) * escala) })
  }
  expect(recorrido, 'avance del torso en metros').toBeGreaterThan(.01)
  expect(deriva, 'deslizamiento sobre el torso en metros').toBeLessThan(.005)
}, 30_000)
