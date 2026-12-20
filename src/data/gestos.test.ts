import { beforeAll, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { MathUtils, PropertyBinding, Quaternion, Vector3 } from 'three'
import { equipo } from './team'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

beforeAll(async () => {
  await MeshoptDecoder.ready
  io.registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
})

// Grados por cuadro de 1/30 s y cambio de esa velocidad por cuadro.
// Máximos originales de dedos y de cuello/cabeza (giro, cambio):
// café (27,34; 18,71) y (5,13; 4,92); isla (2,56; 1,87) y (0,12; 0,02);
// gamer (3,21; 2,94) y (1,12; 0,49); ambos mates tienen dedos quietos
// y la cabeza llega a 1,22° de giro y 0,25° de cambio.
// Dejamos margen para gestos nuevos y para la cuantización de los GLB.
const normal = { dedos: [5, 4], cabeza: [3, 2] } as const
const limites = [
  { ruta: '/models/poses/fabricio/pose-cafe.glb', dedos: [30, 22], cabeza: [6, 6] },
  { ruta: '/models/poses/fabricio/pose-viendo.glb', ...normal },
  { ruta: '/models/poses/ivan/pose-trabajar.glb', ...normal },
  { ruta: '/models/poses/joaquin/pose-viendo.glb', ...normal },
  { ruta: '/models/poses/nilo/pose-jugando.glb', ...normal },
]

const dedos = ['Left', 'Right'].flatMap((lado) =>
  ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((dedo) =>
    [1, 2, 3].map((n) => `mixamorig${lado}Hand${dedo}${n}`),
  ),
)
const cabeza = ['mixamorigNeck', 'mixamorigHead']
const FPS = 30

/** Vector de velocidad angular en los ejes del padre, en grados por cuadro. */
function velocidad(a: Quaternion, b: Quaternion, segundos: number) {
  const giro = b.clone().multiply(a.clone().invert()).normalize()
  // q y -q describen el mismo giro. Tomamos siempre el arco corto.
  if (giro.w < 0) giro.set(-giro.x, -giro.y, -giro.z, -giro.w)
  const eje = new Vector3(giro.x, giro.y, giro.z)
  const grados = MathUtils.radToDeg(2 * Math.atan2(eje.length(), giro.w))
  return eje.normalize().multiplyScalar(grados / (FPS * segundos))
}

it('cubre todos los clips propios declarados', () => {
  const rutas = equipo.flatMap((m) => Object.values(m.ps1?.clips ?? {}))
  expect(limites.map((l) => l.ruta).sort()).toEqual(rutas.sort())
})

it.each(limites)('$ruta conserva la continuidad de dedos y cabeza', async (limite) => {
  const doc = await io.read(`public${limite.ruta}`)
  const animaciones = doc.getRoot().listAnimations()
  expect(animaciones).toHaveLength(1)
  const clip = animaciones[0]
  const bucle = Number(clip.getExtras().bucle ?? 0)
  const canales = clip.listChannels().filter((c) => c.getTargetPath() === 'rotation')

  for (const hueso of [...dedos, ...cabeza]) {
    const pistas = canales.filter((c) => PropertyBinding.sanitizeNodeName(c.getTargetNode()!.getName()) === hueso)
    expect(pistas, hueso).toHaveLength(1)
    const sampler = pistas[0].getSampler()!
    const entrada = sampler.getInput()!
    const salida = sampler.getOutput()!
    const tiempos = Array.from({ length: entrada.getCount() }, (_, i) => entrada.getScalar(i))
    const interpolacion = sampler.getInterpolation()
    expect(['LINEAR', 'STEP'], hueso).toContain(interpolacion)
    expect(salida.getCount(), hueso).toBe(tiempos.length)
    expect(tiempos.length, hueso).toBeGreaterThan(0)

    const [maxGiro, maxCambio] = dedos.includes(hueso) ? limite.dedos : limite.cabeza
    const claves = tiempos.map((_, i) => new Quaternion(...salida.getElement(i, [])).normalize())
    let primeraDelBucle: { giro: Vector3; dt: number } | undefined
    let anterior: Vector3 | undefined

    for (let i = 1; i < claves.length; i++) {
      const dt = tiempos[i] - tiempos[i - 1]
      expect(dt, hueso).toBeGreaterThan(0)
      const donde = `${hueso} · ${tiempos[i].toFixed(3)} s`

      // STEP se usa para pistas estáticas. Un salto no se reparte en el tiempo.
      if (interpolacion === 'STEP') {
        const salto = MathUtils.radToDeg(claves[i - 1].angleTo(claves[i]))
        expect(salto, `${donde} (STEP)`).toBeLessThanOrEqual(0.1)
        continue
      }

      const actual = velocidad(claves[i - 1], claves[i], dt)
      if (!primeraDelBucle && tiempos[i] > bucle + 1e-4) {
        primeraDelBucle = { giro: actual, dt }
      }
      expect(actual.length(), `${donde} · giro`).toBeLessThanOrEqual(maxGiro)
      if (anterior) {
        // Comparamos vectores, de modo que invertir de golpe el sentido
        // del giro también cuenta aunque su rapidez sea la misma.
        const cambio = actual.distanceTo(anterior) / (FPS * (tiempos[i] - tiempos[i - 2]) / 2)
        expect(cambio, `${donde} · cambio de velocidad`).toBeLessThanOrEqual(maxCambio)
      }
      anterior = actual
    }

    // clipsDePose.test.ts comprueba que coincidan las rotaciones al cerrar.
    // Acá comprobamos también que al volver al bucle no cambie de velocidad de golpe.
    if (anterior && primeraDelBucle) {
      const ultimoDt = tiempos[tiempos.length - 1] - tiempos[tiempos.length - 2]
      const cambio = anterior.distanceTo(primeraDelBucle.giro) / (FPS * (ultimoDt + primeraDelBucle.dt) / 2)
      expect(cambio, `${hueso} · cambio de velocidad al repetir`).toBeLessThanOrEqual(maxCambio)
    }
  }
})
