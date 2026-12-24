/** Suelas de los clips propios, con el cuerpo vestido, la escala y el puesto del sitio. */
import { NodeIO } from '@gltf-transform/core'
import type { Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
// @ts-expect-error draco3d no trae tipos
import draco3d from 'draco3d'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { AnimationMixer, Box3, Matrix4, Quaternion, Ray, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { team } from '../src/data/team.ts'
import { puestosCuarto } from '../src/scene/estudio.ts'
import { copiarPosePropia } from '../src/scene/poseParaBlender.ts'

export const propios = team.flatMap(({ id, modelPath, altura, clips }) =>
  Object.entries(clips ?? {}).map(([accion, ruta]) => ({
    id, modelPath, altura: altura!, accion, ruta, puesto: puestosCuarto.find(p => p.accion === accion)!.id,
  })),
)

export async function lector() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
    'draco3d.decoder': await draco3d.createDecoderModule(),
  })
}

// El aro está unido al resto del metal. Tomamos su borde superior del cuarto
// publicado, alrededor del eje de banqueta_1 en cocina.py.
function bordeDelAro(cuarto: Document) {
  const metal = cuarto.getRoot().listNodes().find(n => n.getName() === 'cuarto_sup_metal')!
  const mundo = new Matrix4().fromArray(metal.getWorldMatrix())
  const puntos = new Map<number, Vector3[]>()
  for (const p of metal.getMesh()!.listPrimitives()) {
    const pos = p.getAttribute('POSITION')!
    const borde = new Map<number, Vector3>()
    const v = new Vector3()
    for (let i = 0; i < pos.getCount(); i++) {
      v.fromArray(pos.getElement(i, [])).applyMatrix4(mundo)
      if (Math.abs(v.y - 0.246) < 0.001 && Math.abs(Math.hypot(v.x + 5.45, v.z + 1.58) - 0.165) < 0.012) {
        borde.set(i, v.clone())
      }
    }
    // Los vértices del aro distan unos 4 cm entre sí. Sobre el tramo
    // que pisa cada suela muestreamos también el interior de cada arista.
    const indices = p.getIndices()!
    for (let i = 0; i < indices.getCount(); i += 3) {
      const cara = [0, 1, 2].map(j => borde.get(indices.getScalar(i + j)))
      if (!cara.every(v => v !== undefined)) continue
      for (let j = 0; j < 3; j++) {
        const a = cara[j], b = cara[(j + 1) % 3]
        if (Math.max(a.z, b.z) < -1.55) continue
        const n = Math.ceil(a.distanceTo(b) / 0.002)
        for (let k = 0; k < n; k++) {
          const punto = a.clone().lerp(b, k / n)
          const cm = Math.floor(punto.x * 100)
          if (!puntos.has(cm)) puntos.set(cm, [])
          puntos.get(cm)!.push(punto)
        }
      }
    }
  }
  if (!puntos.size) throw new Error('No se encontró el aro de banqueta_1')
  return puntos
}

// En reposo, el frente del puesto de café mira a -Z. Elegimos una vez
// los mismos puntos físicos del calzado, sin depender del orden de índices
// ni contar dos veces las costuras de UV.
function marcas(malla: SkinnedMesh, vertices: Map<number, Vector3>, tobillo: Vector3) {
  const unicos = new Map<string, Vector3>()
  for (const [i, v] of vertices) {
    malla.getVertexPosition(i, v).applyMatrix4(malla.matrixWorld)
    if (v.y < 0.018) unicos.set(v.toArray().map(x => Math.round(x * 1000)).join(), v)
  }
  const base = [...unicos.values()]
  function centro(puntos: Vector3[]) {
    if (!puntos.length) throw new Error('Falta una marca en la zapatilla de Fabricio')
    return () => puntos.reduce((s, v) => s.add(v), new Vector3()).divideScalar(puntos.length)
  }
  const talon = centro(base.filter(v => v.z > tobillo.z + 0.025))
  const planta = centro(base.filter(v => v.y < 0.005))
  const punta = centro(base.filter(v => v.z < tobillo.z - 0.180))
  return () => ({ talon: talon(), planta: planta(), punta: punta() })
}

function suela(malla: SkinnedMesh, lado: string, tobillo?: Vector3) {
  const { skinIndex, skinWeight } = malla.geometry.attributes
  const indices = malla.geometry.index!
  const vertices = new Map<number, Vector3>()
  const caras: Vector3[][] = []
  for (let i = 0; i < skinIndex.count; i++) {
    let mayor = 0
    for (let j = 1; j < 4; j++) {
      if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, mayor)) mayor = j
    }
    const nombre = malla.skeleton.bones[skinIndex.getComponent(i, mayor)].name
    // En otros cuerpos, parte del calzado tiene más peso de pantorrilla que de pie.
    if (nombre === lado + 'Leg' || nombre === lado + 'Foot' || nombre === lado + 'ToeBase') vertices.set(i, new Vector3())
  }
  for (let i = 0; i < indices.count; i += 3) {
    const cara = [0, 1, 2].map(j => vertices.get(indices.getX(i + j)))
    if (cara.every(v => v !== undefined)) caras.push(cara)
  }
  if (!caras.length) throw new Error('Sin suela para ' + lado)
  const huella = tobillo && marcas(malla, vertices, tobillo)

  // Al sentarse la punta cuelga por delante del caño. Medimos la cara
  // inferior del calzado justo sobre el metal en vez de usar esa punta.
  const rayo = new Ray(new Vector3(), new Vector3(0, 1, 0))
  const hit = new Vector3()
  return (aro?: Map<number, Vector3[]>) => {
    let y = Infinity
    for (const [i, v] of vertices) {
      malla.getVertexPosition(i, v).applyMatrix4(malla.matrixWorld)
      y = Math.min(y, v.y)
    }
    let sobreAro = Infinity
    if (!aro) return { y, sobreAro, huella: huella?.() }
    const caja = new Box3()
    for (const cara of caras) {
      caja.setFromPoints(cara)
      if (caja.min.y > 0.31 || caja.min.z > -1.40) continue
      const [a, b, c] = cara
      for (let cm = Math.floor(caja.min.x * 100); cm <= Math.floor(caja.max.x * 100); cm++) {
        for (const p of aro.get(cm) ?? []) {
          if (p.x < caja.min.x || p.x > caja.max.x || p.z < caja.min.z || p.z > caja.max.z) continue
          rayo.origin.set(p.x, 0, p.z)
          if (rayo.intersectTriangle(a, b, c, false, hit)) sobreAro = Math.min(sobreAro, hit.y - p.y)
        }
      }
    }
    return { y, sobreAro, huella: huella?.() }
  }
}

export async function medirClip(io: NodeIO, cuarto: Document, caso: typeof propios[number], pose: Document) {
  const puesto = cuarto.getRoot().listNodes().find(n => n.getName() === caso.puesto)!
  const aro = caso.accion === 'cafe' ? bordeDelAro(cuarto) : undefined
  const cuerpo = await io.read('public' + caso.modelPath)
  copiarPosePropia(pose, cuerpo, caso.accion)
  for (const ext of cuerpo.getRoot().listExtensionsUsed()) ext.dispose()
  const bytes = await io.writeBinary(cuerpo)
  const { scene, animations } = await new GLTFLoader().parseAsync(bytes.slice().buffer, '')
  const caja = new Box3().setFromObject(scene)
  const escala = caso.altura / caja.getSize(new Vector3()).y
  scene.scale.setScalar(escala)
  scene.position.y = -caja.min.y * escala
  scene.applyMatrix4(new Matrix4().fromArray(puesto.getWorldMatrix()))
  scene.updateMatrixWorld(true)
  const accion = new AnimationMixer(scene).clipAction(animations[0]).play()
  const malla = scene.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
  const pies = ['mixamorigLeft', 'mixamorigRight'].map(lado => {
    const huesos = ['UpLeg', 'Leg', 'Foot'].map(h => scene.getObjectByName(lado + h)!)
    const medir = suela(malla, lado, aro && huesos[2].getWorldPosition(new Vector3()))
    return (t: number) => {
      const metal = t >= 24.6 && t <= 37.8 ? aro : undefined
      return {
        ...medir(metal),
        puntos: huesos.map(h => h.getWorldPosition(new Vector3()).toArray()),
        giros: [huesos[0].parent!, ...huesos].map(h => h.getWorldQuaternion(new Quaternion()).toArray()),
        // Probar una solución sobre el cuadro actual sin alterar la pose que
        // recuerda AnimationMixer (no reescribe las pistas que siguen iguales).
        probar(giros: Quaternion[]) {
          const originales = huesos.map(h => h.quaternion.clone())
          function poner(q: Quaternion[]) {
            huesos.forEach((h, i) => h.quaternion.copy(q[i]))
            huesos[0].updateMatrixWorld(true)
          }
          try {
            poner(giros)
            return medir(metal)
          } finally {
            poner(originales)
          }
        },
      }
    }
  })
  return {
    malla,
    duracion: animations[0].duration,
    en(t: number) {
      accion.time = t
      accion.getMixer().update(0)
      scene.updateMatrixWorld(true)
      return pies.map(p => p(t))
    },
  }
}
