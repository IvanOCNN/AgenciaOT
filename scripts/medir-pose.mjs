/**
 * Dónde queda cada parte del cuerpo mientras corre una animación.
 *
 * Una animación de Mixamo asume un mundo: "Typing" está hecha para un
 * escritorio a cierta altura y a cierta distancia del cuerpo. Nuestro
 * escritorio no es ese, así que las manos atraviesan la mesa. Para acomodarlo
 * hay que saber, en metros y ya escalado, a qué altura y a qué distancia del
 * personaje caen las manos.
 *
 * Reproduce el mismo cálculo que hace la escena: escala a `targetHeight` sobre
 * la caja de la pose de bind, y apoya al personaje en el piso con el mismo
 * offset. Los números que imprime se pueden restar directamente de la posición
 * del mueble.
 *
 *   node scripts/medir-pose.mjs <base.fbx> <animacion.fbx> [altura] [segundo]
 */
import { readFileSync } from 'node:fs'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { AnimationMixer, Box3, Vector3 } from 'three'

const [, , baseArg, clipArg, alturaArg = '1.75', tArg = '2.0'] = process.argv
if (!baseArg || !clipArg) {
  console.error('uso: node scripts/medir-pose.mjs <base.fbx> <animacion.fbx> [altura] [segundo]')
  process.exit(1)
}

const ALTURA = Number(alturaArg)
const MOMENTO = Number(tArg)

globalThis.document ??= { createElement: () => ({ getContext: () => null }) }
const loader = new FBXLoader()

const abrir = (ruta) => {
  const b = readFileSync(ruta)
  return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}

const base = abrir(baseArg)
const clip = abrir(clipArg).animations[0]

// Igual que la escena: la escala sale de la caja de la pose de bind, y el
// personaje se apoya en el piso subiéndolo por el mínimo de esa misma caja.
const bind = new Box3().setFromObject(base)
const escala = ALTURA / bind.getSize(new Vector3()).y
const apoyo = -bind.min.y * escala

// Igual que `stripRootMotion`: la cadera no se desplaza en horizontal.
for (const track of clip.tracks) {
  if (!/hips\.position$/i.test(track.name)) continue
  const v = track.values
  const [x0, , z0] = v
  for (let i = 0; i < v.length; i += 3) {
    v[i] = x0
    v[i + 2] = z0
  }
}

const mixer = new AnimationMixer(base)
mixer.clipAction(clip).play()
mixer.update(MOMENTO)
base.updateMatrixWorld(true)

/** De unidades del FBX a metros de la escena, relativo al punto del ancla. */
const enEscena = (hueso) => {
  const p = hueso.getWorldPosition(new Vector3())
  return new Vector3(p.x * escala, p.y * escala + apoyo, p.z * escala)
}

const huesos = new Map()
base.traverse((o) => {
  if (o.isBone) huesos.set(o.name.replace(/^mixamorig:?/i, ''), o)
})

const n = (v) => (v >= 0 ? ' ' : '') + v.toFixed(3)
const linea = (etiqueta, hueso) => {
  const h = huesos.get(hueso)
  if (!h) return console.log(`  ${etiqueta.padEnd(16)} (no está)`)
  const p = enEscena(h)
  console.log(`  ${etiqueta.padEnd(16)} x ${n(p.x)}   y ${n(p.y)}   z ${n(p.z)}`)
}

console.log(`\n${baseArg}`)
console.log(`  + ${clipArg}  en el segundo ${MOMENTO} de ${clip.duration.toFixed(2)}`)
console.log(`\nescalado a ${ALTURA} m (factor ${escala.toFixed(5)}), apoyado en y 0`)

/*
 * **La caja del cuerpo ya deformado**, que es lo único que sirve en una pose
 * acostada.
 *
 * Los huesos de abajo alcanzan mientras la pose sea de pie o sentada: ahí el
 * punto que importa es la cadera o la mano. Acostado no: lo que hay que apoyar
 * en el sillón es el **costado del cuerpo**, y ningún hueso está ahí. Peor, los
 * números engañan — en `pose-durmiendo` la cadera da y 1,044 y parece que el
 * cuerpo flotara un metro, cuando lo que pasa es que el apoyo se calcula sobre
 * la pose de bind, que está de pie.
 *
 * Esto mide la malla como se va a dibujar. Sale de acá el número que hay que
 * restarle al ancla para que el cuerpo toque el mueble.
 */
/*
 * **Hay que deformar a mano.** `Box3.setFromObject` sobre un `SkinnedMesh`
 * devuelve la caja de la geometría **en reposo**: three no recalcula los
 * límites cuando el esqueleto se mueve, porque la deformación vive en el
 * shader. Para una pose de pie da casi lo mismo; para una acostada da una caja
 * vertical de metro setenta que no tiene nada que ver con lo que se dibuja.
 *
 * `applyBoneTransform` es el mismo cálculo que hace el vértice en la GPU.
 */
const min = new Vector3(Infinity, Infinity, Infinity)
const max = new Vector3(-Infinity, -Infinity, -Infinity)
const v = new Vector3()
base.traverse((o) => {
  if (!o.isSkinnedMesh) return
  const pos = o.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    o.applyBoneTransform(i, v)
    o.localToWorld(v)
    min.min(v)
    max.max(v)
  }
})
min.multiplyScalar(escala)
max.multiplyScalar(escala)
min.y += apoyo
max.y += apoyo
console.log('\ncaja del cuerpo ya deformado, en metros:')
console.log(`  x ${n(min.x)} .. ${n(max.x)}   (${(max.x - min.x).toFixed(3)} de ancho)`)
console.log(`  y ${n(min.y)} .. ${n(max.y)}   (${(max.y - min.y).toFixed(3)} de alto)`)
console.log(`  z ${n(min.z)} .. ${n(max.z)}   (${(max.z - min.z).toFixed(3)} de largo)`)
console.log(
  `\n  para apoyar el cuerpo sobre una superficie a Y, el ancla va en Y ${n(-min.y)} + Y_superficie`,
)
console.log('\nposición respecto del punto del ancla, en metros:')
linea('cadera', 'Hips')
linea('cabeza', 'Head')
linea('mano izquierda', 'LeftHand')
linea('mano derecha', 'RightHand')
linea('índice izq.', 'LeftHandIndex3')
linea('índice der.', 'RightHandIndex3')
linea('pie izquierdo', 'LeftFoot')
linea('pie derecho', 'RightFoot')

const mi = huesos.get('LeftHand')
const md = huesos.get('RightHand')
if (mi && md) {
  const a = enEscena(mi)
  const b = enEscena(md)
  const medio = a.clone().add(b).multiplyScalar(0.5)
  console.log('\n  punto medio de las manos:')
  console.log(`    x ${n(medio.x)}   y ${n(medio.y)}   z ${n(medio.z)}`)
  console.log('\n  para que las manos caigan sobre un objeto en (X, Y, Z),')
  console.log('  el ancla del puesto tiene que ir en:')
  console.log(`    X ${n(-medio.x)} + X_objeto`)
  console.log(`    Y ${n(-medio.y)} + Y_objeto`)
  console.log(`    Z ${n(-medio.z)} + Z_objeto`)
}
