import { beforeAll, describe, expect, it } from 'vitest'
import type { Document, NodeIO } from '@gltf-transform/core'
import { lector, medirClip, propios } from '../../scripts/pies.ts'
import publicado from './cuarto-publicado.json'

let io: NodeIO
let cuarto: Document
beforeAll(async () => {
  io = await lector()
  cuarto = await io.read('public' + publicado.archivo)
}, 30_000)

describe('apoyo de las suelas vestidas en el cuarto publicado', () => {
  it.each(propios)('$id, $accion', async caso => {
    const pose = await io.read('public' + caso.ruta)
    const clip = await medirClip(io, cuarto, caso, pose)
    const cafe = caso.accion === 'cafe'
    const altura = cafe ? 0 : caso.accion === 'jugando' ? 0.096 : 0.012
    let minimo = Infinity, separacion = 0, caminando = 0
    const vuelos = [0, 0]
    const regreso = [0, 0]
    // El clip tiene 30 claves por segundo. También medimos entre claves.
    for (let f = 0; f <= Math.round(clip.duracion * 60); f++) {
      const t = f / 60
      const pies = clip.en(t)
      for (const [lado, pie] of pies.entries()) {
        minimo = Math.min(minimo, pie.y - altura, pie.sobreAro)
        if (!cafe || t < 14.7 || (t >= 23.4 && t < 23.65) || t >= 47.6) {
          separacion = Math.max(separacion, pie.y - altura)
        } else if (t >= 25.16 && t <= 37.24) {
          separacion = Math.max(separacion, pie.sobreAro)
        } else if (t < 23.4) {
          vuelos[lado] = Math.max(vuelos[lado], pie.y)
        } else if (t > 38.8 && t < 47.6) {
          regreso[lado] = Math.max(regreso[lado], pie.y)
        }
      }
      if (cafe && (t <= 24.6 || t >= 37.8)) caminando = Math.max(caminando, Math.min(pies[0].y, pies[1].y))
    }
    expect(minimo, 'penetración').toBeGreaterThanOrEqual(0)
    expect(separacion, 'apoyo en reposo').toBeLessThan(0.001)
    if (cafe) {
      expect(caminando, 'al menos un pie en el piso').toBeLessThan(0.0025)
      expect(Math.min(...vuelos, ...regreso), 'los dos pies se levantan al caminar').toBeGreaterThan(0.05)
    }
  }, 30_000)
})
