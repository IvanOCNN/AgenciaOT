import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BoxGeometry, Group, Mesh, PropertyBinding, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import publicado from './cuarto-publicado.json'
import { AMPLITUD, anguloPendulo, colgarPendulo, NOMBRE_PENDULO, PERIODO } from './pendulo'

let nombres: Set<string>

beforeAll(async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(`public${publicado.archivo}`)
  nombres = new Set(doc.getRoot().listNodes().map((n) => PropertyBinding.sanitizeNodeName(n.getName())))
}, 60_000)

/** Un estudio de mentira: el péndulo es una caja de 40 cm cuya punta de arriba queda en (1, 2, -3). */
function estudio() {
  const raiz = new Group()
  const cuarto = new Group()
  cuarto.position.set(0.5, 0, 0)
  raiz.add(cuarto)
  const pendulo = new Mesh(new BoxGeometry(0.02, 0.4, 0.02))
  pendulo.name = NOMBRE_PENDULO
  pendulo.position.set(0.5, 1.8, -3)
  cuarto.add(pendulo)
  return { raiz, pendulo }
}

describe('el péndulo', () => {
  it('el estudio publicado lo trae suelto', () => {
    expect(nombres.has(NOMBRE_PENDULO)).toBe(true)
  })

  it('va y viene sin pasarse de su amplitud, una vez por período', () => {
    const muestras = Array.from({ length: 200 }, (_, i) => anguloPendulo((i / 200) * PERIODO))
    expect(Math.max(...muestras.map(Math.abs))).toBeLessThanOrEqual(AMPLITUD)
    expect(anguloPendulo(PERIODO / 4)).toBeCloseTo(AMPLITUD, 6)
    expect(anguloPendulo(PERIODO)).toBeCloseTo(0, 6)
  })

  it('cuelga de la punta de arriba y, quieto, no se corre', () => {
    const { raiz, pendulo } = estudio()
    const antes = pendulo.getWorldPosition(new Vector3())
    const pivote = colgarPendulo(raiz)!
    raiz.updateMatrixWorld(true)
    expect(pivote.getWorldPosition(new Vector3()).toArray().map((v) => +v.toFixed(6))).toEqual([1, 2, -3])
    expect(pendulo.getWorldPosition(new Vector3()).distanceTo(antes)).toBeLessThan(1e-9)
  })

  it('girado, la punta queda en su lugar y la lenteja se va para el costado', () => {
    const { raiz, pendulo } = estudio()
    const pivote = colgarPendulo(raiz)!
    pivote.rotation.z = AMPLITUD
    raiz.updateMatrixWorld(true)
    const abajo = pendulo.localToWorld(new Vector3(0, -0.2, 0))
    // Girar en z positivo es contra el reloj, mirando de frente: abajo se va para +x.
    expect(abajo.x).toBeGreaterThan(1 + 0.02)
    expect(pivote.getWorldPosition(new Vector3()).toArray().map((v) => +v.toFixed(6))).toEqual([1, 2, -3])
  })

  it('colgarlo dos veces, como en StrictMode, da el mismo grupo', () => {
    const { raiz } = estudio()
    expect(colgarPendulo(raiz)).toBe(colgarPendulo(raiz))
  })

  it('sin péndulo en el modelo, no hace nada', () => {
    expect(colgarPendulo(new Group())).toBeNull()
  })
})
