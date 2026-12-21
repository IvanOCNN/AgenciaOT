import { beforeAll, describe, expect, it } from 'vitest'
import type { Vector3 } from 'three'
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
    const cafe = caso.accion === 'cafe'
    const pose = await io.read('public' + caso.ruta)
    const clip = await medirClip(io, cuarto, caso, pose)
    const altura = cafe ? 0 : caso.accion === 'jugando' ? 0.096 : 0.012
    let minimo = Infinity, separacion = 0, caminando = 0
    const vuelos = [0, 0]
    const regreso = [0, 0]
    const apoyo: (Vector3 | undefined)[] = []
    const pasos = [[0, 0], [0, 0]]
    let anterior: ReturnType<typeof clip.en> | undefined
    const medidas: number[][] = []
    let deriva = 0, puntaArriba = 0, deformacion = 0, caidaAro = Infinity, giro = 0
    // El clip tiene 30 claves por segundo. También medimos entre claves.
    for (let f = 0; f <= Math.round(clip.duracion * 60); f++) {
      const t = f / 60
      const pies = clip.en(t)
      for (const [lado, pie] of pies.entries()) {
        minimo = Math.min(minimo, pie.y - altura, pie.sobreAro)
        if (cafe) {
          const { planta, punta, talon } = pie.huella!
          const sentado = t >= 25.16 && t <= 37.24
          const eje = punta.clone().sub(talon)
          puntaArriba = Math.max(puntaArriba, eje.y / eje.length())
          // El calzado sigue sólo a Foot. Aun con la rodilla adelantada
          // deben conservarse los tres lados del triángulo de la suela.
          const distancias = [eje.length(), talon.distanceTo(planta), planta.distanceTo(punta)]
          const inicial = medidas[lado] ??= distancias
          distancias.forEach((d, j) => { deformacion = Math.max(deformacion, Math.abs(d - inicial[j])) })
          if (sentado) caidaAro = Math.min(caidaAro, talon.y - punta.y)
          // Medir contra el inicio del apoyo. Comparar sólo cuadros vecinos
          // deja pasar un deslizamiento lento de varios centímetros.
          if (pie.y < .0025 || sentado) {
            const fijo = apoyo[lado] ??= planta
            deriva = Math.max(deriva, Math.hypot(planta.x - fijo.x, planta.z - fijo.z))
          } else {
            apoyo[lado] = undefined
          }
          if (anterior) {
            const previo = anterior[lado]
            const h = previo.huella!
            giro = Math.max(giro, eje.setY(0).angleTo(h.punta.clone().sub(h.talon).setY(0)))
            if (previo.y <= .015 && pie.y > .015) {
              if (t > 14.7 && t < 23.4) pasos[0][lado]++
              if (t > 38.8 && t < 47.6) pasos[1][lado]++
            }
          }
        }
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
      anterior = pies
      if (cafe && (t <= 24.6 || t >= 37.8)) caminando = Math.max(caminando, Math.min(pies[0].y, pies[1].y))
    }
    expect(minimo, 'penetración').toBeGreaterThanOrEqual(0)
    expect(separacion, 'apoyo en reposo').toBeLessThan(0.001)
    if (cafe) {
      expect(pasos, 'ocho pasos por pie en cada sentido').toEqual([[8, 8], [8, 8]])
      expect(deriva, 'patinaje de la planta').toBeLessThan(.002)
      expect(puntaArriba, 'inclinación de talón a punta').toBeLessThan(Math.sin(6 * Math.PI / 180))
      expect(deformacion, 'rigidez de la suela').toBeLessThan(.0002)
      expect(caidaAro, 'la punta cae por delante del aro').toBeGreaterThan(.025)
      expect(giro, 'giro entre muestras a 60 Hz').toBeLessThan(6 * Math.PI / 180)
      expect(caminando, 'al menos un pie en el piso').toBeLessThan(0.0025)
      expect(Math.min(...vuelos, ...regreso), 'los dos pies se levantan al caminar').toBeGreaterThan(0.05)
    }
  }, 30_000)
})
