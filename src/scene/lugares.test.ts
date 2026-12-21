import { describe, expect, it } from 'vitest'
import { lugares, lugarInicial } from './lugares'
import { puestosCuarto as puestos } from './estudio'
import { LUGARES_ANTES, MOVIMIENTO, movimiento } from './encuadres'
import { reparto } from './reparto'
import { team } from '../data/team'
import { CLIP_ALIASES, clipNameFromPath } from './clips'

/**
 * Invariantes de los datos de la escena.
 *
 * Nada de esto se rompe con un error: se rompe con una vista repetida en el
 * menú, alguien parado encima de otro, o una sección que no abre. Todos son
 * síntomas que hay que ver para descubrir, y que un `id` duplicado explica.
 */

describe('lugares', () => {
  it('ofrece el estante en el menú y vuelve a Inicio sin entrar a Pool', () => {
    expect(lugares.find(l => l.id === 'estante')?.volverA).toBe('inicio')
  })
  it('tiene al menos una vista', () => {
    expect(lugares.length).toBeGreaterThan(0)
  })

  it('los ids no se repiten: son la clave del menú', () => {
    const ids = lugares.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('cada vista se puede mostrar en el menú', () => {
    for (const l of lugares) {
      expect(l.nombre, `${l.id} sin nombre`).toBeTruthy()
      expect(l.detalle, `${l.id} sin detalle`).toBeTruthy()
    }
  })

  it('la cámara se para lejos del mueble, nunca encima', () => {
    // Distancia 0 deja la cámara dentro de la geometría: se ve el interior de
    // las caras y la vista queda inservible.
    for (const l of lugares) {
      expect(l.distancia, `${l.id}`).toBeGreaterThan(0)
      expect(Number.isFinite(l.giro), `${l.id} giro`).toBe(true)
      expect(Number.isFinite(l.altura), `${l.id} altura`).toBe(true)
    }
  })

  it('cada sección tiene una sola vista propia, y los rincones abren una que existe', () => {
    // Dos vistas propias de la misma sección y la barra del sitio no sabe a cuál
    // volver. Un rincón abre una sección ajena (la de Inicio) y no compite.
    const propias = lugares.filter((l) => (l.seccion ?? l.id) === l.id).map((l) => l.id)
    expect(new Set(propias).size).toBe(propias.length)
    for (const l of lugares) expect(propias, l.id).toContain(l.seccion ?? l.id)
  })

  it('sin `?camaras=antes` se mueve como los encuadres cercanos: 7 cm de paralaje, sólo de costado', () => {
    expect(movimiento).toEqual(MOVIMIENTO)
    expect(MOVIMIENTO.paralajeVertical).toBe(0)
  })

  it('un FOV escrito a mano es un ángulo que se puede mirar', () => {
    // Menos de 20 es un teleobjetivo que tiembla con el paralaje; más de 100 deforma los bordes.
    for (const l of [...lugares, ...LUGARES_ANTES]) {
      for (const fov of [l.fov, l.parado?.fov]) {
        if (fov === undefined) continue
        expect(fov, `${l.id}`).toBeGreaterThanOrEqual(20)
        expect(fov, `${l.id}`).toBeLessThanOrEqual(100)
      }
    }
  })

  it('la vista de inicio es la primera y trae su punto horneado', () => {
    expect(lugarInicial).toBe(lugares[0])
    // Sin `miraHorneada` la escena abre con la cámara de fábrica hasta que
    // `cuarto.glb` termina de llegar.
    expect(lugarInicial.miraHorneada).toHaveLength(3)
    for (const n of lugarInicial.miraHorneada!) expect(Number.isFinite(n)).toBe(true)
  })
})

describe('puestos', () => {
  it('los ids no se repiten', () => {
    const ids = puestos.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('cada puesto sabe dónde pararse y qué hacer', () => {
    for (const p of puestos) {
      expect(p.ancla.objeto, `${p.id} sin ancla`).toBeTruthy()
      expect(p.accion, `${p.id} sin acción`).toBeTruthy()
      expect(p.haciendo, `${p.id} sin descripción`).toBeTruthy()
    }
  })

  it('cada puesto se orienta de alguna manera', () => {
    // O mira a un mueble, o trae el ángulo escrito. Sin ninguno de los dos, el
    // integrante queda mirando al eje Z por defecto, casi siempre a una pared.
    for (const p of puestos) {
      const orientado = Boolean(p.mirarA) || typeof p.rotacionY === 'number' || Boolean(p.girarConElAncla)
      expect(orientado, `${p.id} no define orientación`).toBe(true)
    }
  })

  it('cada acción de un puesto tiene su pose en todos los que pueden ocuparlo', () => {
    // Sin la pose, el integrante queda en la pose de reposo del rig: parado en
    // T sobre la silla. Y no avisa: el clip simplemente no se encuentra.
    for (const m of team.filter((m) => m.modelPath && !m.modelPending)) {
      for (const p of puestos) {
        // Con un clip propio para ese puesto va ése solo (`Integrante.tsx`).
        const propio = m.clips?.[p.accion]
        const clips = (propio ? [propio] : (m.clipPaths ?? [])).map(clipNameFromPath)
        const hay = clips.some((c) => c && CLIP_ALIASES[p.accion].some((a) => c.includes(a)))
        expect(hay, `${m.id} no tiene pose para "${p.accion}" (${p.id})`).toBe(true)
      }
    }
  })
})

describe('reparto', () => {
  it('no pone a la misma persona en dos lugares', () => {
    const ids = reparto.map((r) => r.datos.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('no usa dos veces el mismo puesto', () => {
    const ids = reparto.map((r) => r.puesto.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('nunca planta a alguien sin modelo', () => {
    // Es la regla que explica el `.filter` de reparto.ts: el estudio con un
    // rincón vacío se lee bien; alguien parado sin modelo, no.
    for (const r of reparto) {
      expect(r.datos.modelPath, `${r.datos.id} sin modelo`).toBeTruthy()
      expect(r.datos.modelPending, `${r.datos.id} todavía en producción`).toBeFalsy()
    }
  })

  it('ocupa tantos puestos como gente disponible haya', () => {
    const disponibles = team.filter((m) => m.modelPath && !m.modelPending).length
    expect(reparto.length).toBe(Math.min(disponibles, puestos.length))
  })
})
