/**
 * Cuántos téxeles por metro de luz horneada tiene lo que se ve desde cada vista
 * de `estudio.ts`, sin abrir el navegador.
 *
 *   node scripts/medir-texeles.mjs [ruta.glb]     (por omisión, el publicado)
 *
 * Tira una grilla de rayos desde la cámara de cada vista contra el `.glb` y,
 * en cada impacto, toma la densidad del atlas en ese triángulo: el área que
 * ocupa en el UV por los píxeles de su atlas, sobre su área en metros. Lee el
 * estudio de antes (un atlas, en la oclusión) y el de ahora (un atlas por zona,
 * con su manifiesto). La gente no está en el `.glb`: un rayo que daría en
 * alguien sigue hasta el mueble de atrás.
 *
 * Da la mediana de cada vista, la de lo que está a menos de 5 m —lo que ocupa
 * el plano cercano— y, al lado, cuántos píxeles de pantalla cubre un téxel ahí.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { readFileSync } from 'node:fs'
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3 } from 'three'
import { posicionDe } from '../src/scene/encuadres.ts'
import { lugaresCuarto } from '../src/scene/estudio.ts'

const RUTA = process.argv[2] ?? `public${JSON.parse(readFileSync('src/scene/cuarto-publicado.json', 'utf8')).archivo}`
const [ANCHO, ALTO, COLUMNAS, FILAS] = [1600, 900, 64, 36]

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(RUTA)
await doc.transform(dequantize())
const raiz = doc.getRoot()
const manifiesto = raiz.getDefaultScene()?.getExtras().ot_luz

/** El lado del atlas y el canal de UV de cada material; antes, uno solo de 2048 en la oclusión. */
function atlasDe(mat) {
  const nombre = mat?.getName()
  if (manifiesto) return nombre in manifiesto.mallas ? { canal: manifiesto.mallas[nombre] } : null
  const info = mat?.getOcclusionTextureInfo()
  return mat?.getOcclusionTexture() ? { canal: info.getTexCoord(), lado: 2048 } : null
}

const escena = new Scene()
const puntos = {}
for (const nodo of raiz.listNodes()) {
  const W = new Matrix4().fromArray(nodo.getWorldMatrix())
  if (/^(puesto|vista)_/.test(nodo.getName())) puntos[nodo.getName()] = new Vector3().setFromMatrixPosition(W)
  for (const prim of nodo.getMesh()?.listPrimitives() ?? []) {
    const atlas = atlasDe(prim.getMaterial())
    const pos = prim.getAttribute('POSITION').getArray()
    const indices = prim.getIndices()?.getArray() ?? [...Array(pos.length / 3).keys()]
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geo.setIndex([...indices])
    geo.applyMatrix4(W)
    // Téxeles por metro de cada triángulo; sin atlas (vidrio, lo que brilla), NaN.
    const densidad = new Float32Array(indices.length / 3).fill(NaN)
    if (atlas) {
      const uv = prim.getAttribute(`TEXCOORD_${atlas.canal}`).getArray()
      const zona = prim.getAttribute('_ZONA_LUZ')?.getArray()
      const p = geo.getAttribute('position')
      const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
      for (let t = 0; t < densidad.length; t++) {
        const [i, j, k] = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]
        a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, j), c.fromBufferAttribute(p, k)
        const mundo = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
        const areaUv = Math.abs((uv[j * 2] - uv[i * 2]) * (uv[k * 2 + 1] - uv[i * 2 + 1]) - (uv[k * 2] - uv[i * 2]) * (uv[j * 2 + 1] - uv[i * 2 + 1])) / 2
        const lado = atlas.lado ?? manifiesto.zonas[zona[i]].lado
        if (mundo > 1e-8) densidad[t] = Math.sqrt((areaUv * lado * lado) / mundo)
      }
    }
    const malla = new Mesh(geo, new MeshBasicMaterial({ side: DoubleSide }))
    malla.userData = { densidad, material: prim.getMaterial()?.getName() }
    escena.add(malla)
  }
}
escena.updateMatrixWorld(true)

const mediana = (xs) => {
  const s = xs.filter(Number.isFinite).sort((x, y) => x - y)
  return s.length ? s[Math.floor(s.length / 2)] : NaN
}

const rayo = new Raycaster()
for (const lugar of lugaresCuarto) {
  const centro = puntos[lugar.ancla.objeto]
  const mira = centro.clone().add(new Vector3(...(lugar.ancla.offset ?? [0, 0, 0])))
  const camara = new PerspectiveCamera((lugar.fov ?? 75), ANCHO / ALTO, 0.05, 100)
  camara.position.set(...posicionDe(lugar, mira.toArray()))
  camara.lookAt(mira)
  camara.updateMatrixWorld(true)
  const pxPorMetro = (d) => ALTO / (2 * d * Math.tan((((lugar.fov ?? 75) / 2) * Math.PI) / 180))
  const todo = [], cerca = [], pxTexel = []
  const porMaterial = {}
  for (let f = 0; f < FILAS; f++)
    for (let c = 0; c < COLUMNAS; c++) {
      rayo.setFromCamera(new Vector2(((c + 0.5) / COLUMNAS) * 2 - 1, 1 - ((f + 0.5) / FILAS) * 2), camara)
      const golpe = rayo.intersectObjects(escena.children, false).find((g) => Number.isFinite(g.object.userData.densidad[g.faceIndex]) || g.object.userData.material === 'vidrio')
      if (!golpe || golpe.object.userData.material === 'vidrio') continue
      const d = golpe.object.userData.densidad[golpe.faceIndex]
      todo.push(d)
      if (golpe.distance < 5) {
        cerca.push(d)
        pxTexel.push(pxPorMetro(golpe.distance) / d)
        ;(porMaterial[golpe.object.userData.material] ??= []).push(d)
      }
    }
  const detalle = Object.entries(porMaterial)
    .filter(([, xs]) => xs.length >= 20)
    .sort((x, y) => y[1].length - x[1].length)
    .map(([m, xs]) => `${m} ${mediana(xs).toFixed(0)}`)
    .join(' · ')
  console.log(
    `${lugar.id.padEnd(10)} todo ${mediana(todo).toFixed(0)} t/m · a menos de 5 m ${mediana(cerca).toFixed(0)} t/m, ` +
      `${mediana(pxTexel).toFixed(1)} px por téxel (${cerca.length} rayos)\n           ${detalle}`,
  )
}
