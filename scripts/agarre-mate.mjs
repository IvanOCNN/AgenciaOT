/**
 * node scripts/agarre-mate.mjs <public de entrada> <carpeta de poses de salida>
 * Ajuste localizado de los dos clips viendo. Trabajar sobre los originales.
 */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { AnimationMixer, Box3, Group, LoopOnce, MathUtils, Quaternion, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { lector, propios } from './pies.ts'
import { pistaDePose } from '../src/scene/poses.ts'

const casos = {
  fabricio: { sorbos: [[7.7, 10.3]] },
  joaquin: { sorbos: [[7.7, 9.3], [13.6, 16]] },
}
const vector = () => new Vector3()
const cuaternion = () => new Quaternion()
const hueso = (escena, nombre) => {
  const h = escena.getObjectByName('mixamorig' + nombre)
  assert(h, nombre)
  return h
}
const pulso = (t, inicio, llega, sale, fin) =>
  MathUtils.smootherstep(t, inicio, llega) - MathUtils.smootherstep(t, sale, fin)

async function abrir(loader, ruta) {
  const bytes = await readFile(ruta)
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
}

function extremoBombilla(modelo) {
  modelo.updateMatrixWorld(true)
  const puntos = []
  modelo.traverse(m => {
    if (!m.isMesh) return
    for (let i = 0; i < m.geometry.attributes.position.count; i++) {
      puntos.push(m.getVertexPosition(i, vector()).applyMatrix4(m.matrixWorld))
    }
  })
  const alto = Math.max(...puntos.map(p => p.y))
  const extremos = puntos.filter(p => p.y > alto - 0.002)
  return extremos
}

// Caras de la cara alrededor de la boca, en el espacio rígido de Head.
// La altura viene del guion que hizo el clip (LABIOS = 0, 0.015, 0.143),
// independientemente de las distintas alturas de las mallas publicadas.
function carasDeBoca(escena) {
  const cabeza = hueso(escena, 'Head')
  const caras = []
  escena.traverse(m => {
    if (!m.isMesh) return
    const indices = m.geometry.index
    for (let i = 0; i < indices.count; i += 3) {
      const p = [0, 1, 2].map(j => cabeza.worldToLocal(m.getVertexPosition(indices.getX(i + j), vector()).applyMatrix4(m.matrixWorld)))
      if (p.every(v => v.z < 8) || p.every(v => v.y < -2) || p.every(v => v.y > 5) ||
          p.every(v => v.x < -4) || p.every(v => v.x > 4)) continue
      caras.push(new Triangle(...p))
    }
  })
  assert(caras.length > 0)
  return caras
}

function contacto(cabeza, mate, puntas, caras) {
  let menor = Infinity, delta, punto
  const cercano = vector()
  for (const punta of puntas) {
    const p = cabeza.worldToLocal(mate.localToWorld(punta.clone()))
    for (const cara of caras) {
      cara.closestPointToPoint(p, cercano)
      const d = p.distanceToSquared(cercano)
      if (d < menor) {
        menor = d
        punto = cercano.clone()
        delta = cabeza.localToWorld(cercano.clone()).sub(cabeza.localToWorld(p.clone()))
      }
    }
  }
  return { delta, punto }
}

export async function preparar(io, raiz, caso, rutaClip = join(raiz, caso.ruta)) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const cuerpo = await io.read(join(raiz, caso.modelPath))
  for (const ext of cuerpo.getRoot().listExtensionsUsed()) ext.dispose()
  const { scene } = await loader.parseAsync((await io.writeBinary(cuerpo)).slice().buffer, '')
  scene.updateMatrixWorld(true)
  const caras = carasDeBoca(scene)
  const caja = new Box3().setFromObject(scene)
  scene.scale.setScalar(caso.altura / caja.getSize(vector()).y)
  scene.position.y = -caja.min.y * scene.scale.y
  const prop = await io.read(join(raiz, 'models/objetos/prop-mate.glb'))
  for (const textura of prop.getRoot().listTextures()) textura.dispose()
  const { scene: modelo } = await loader.parseAsync((await io.writeBinary(prop)).slice().buffer, '')
  const punta = extremoBombilla(modelo)
  const mate = new Group()
  mate.name = 'prop_mate'
  scene.add(mate.add(modelo))
  const chorro = new Group()
  chorro.name = 'prop_chorro'
  scene.add(chorro)
  const { animations: [clip] } = await abrir(loader, rutaClip)
  clip.tracks = clip.tracks.filter(p => {
    const [nodo, atributo] = p.name.split('.')
    return scene.getObjectByName(nodo) && (nodo.startsWith('prop_') || pistaDePose(nodo, atributo))
  })
  const mixer = new AnimationMixer(scene)
  const accion = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
  accion.clampWhenFinished = true
  function posar(t) {
    accion.time = t
    mixer.update(0)
    scene.updateMatrixWorld(true)
  }
  return { scene, punta, mate, chorro, posar, caras, clip }
}

function girarEnMundo(h, giro) {
  const q = h.getWorldQuaternion(cuaternion()).premultiply(giro)
  h.quaternion.copy(h.parent.getWorldQuaternion(cuaternion()).invert().multiply(q))
  h.updateWorldMatrix(false, true)
}

// La boca llega a la bombilla con dos articulaciones, manteniendo la mano,
// el mate y el codo como venían. Se conserva el plano original cuello-cabeza.
function acercarBoca(scene, punto, delta) {
  const cuello = hueso(scene, 'Neck')
  const cabeza = hueso(scene, 'Head')
  const s = cuello.getWorldPosition(vector())
  const e = cabeza.getWorldPosition(vector())
  const w = cabeza.localToWorld(punto.clone())
  const objetivo = w.clone().sub(delta)
  const a = s.distanceTo(e), b = e.distanceTo(w)
  const eje = objetivo.clone().sub(s).normalize()
  const d = MathUtils.clamp(s.distanceTo(objetivo), Math.abs(a-b) + 1e-5, a+b-1e-5)
  const polo = e.clone().sub(s)
  polo.addScaledVector(eje, -polo.dot(eje)).normalize()
  const x = (a*a - b*b + d*d) / (2*d)
  const nuevo = s.clone().addScaledVector(eje, x).addScaledVector(polo, Math.sqrt(a*a - x*x))
  girarEnMundo(cuello, cuaternion().setFromUnitVectors(e.clone().sub(s).normalize(), nuevo.clone().sub(s).normalize()))
  const actual = cabeza.localToWorld(punto.clone()).sub(cabeza.getWorldPosition(vector())).normalize()
  girarEnMundo(cabeza, cuaternion().setFromUnitVectors(actual, objetivo.clone().sub(nuevo).normalize()))
}

function accessor(clip, nodo, path) {
  const canal = clip.listChannels().find(c => c.getTargetNode().getName() === nodo && c.getTargetPath() === path)
  assert(canal, nodo + '/' + path)
  return canal.getSampler()
}

function escribirGiro(pista, i, giro) {
  // El archivo usa cuaterniones cuantizados normalizados. Conservar hemisferio.
  const anterior = cuaternion().fromArray(pista.getElement(i, []))
  if (anterior.dot(giro) < 0) giro.set(-giro.x, -giro.y, -giro.z, -giro.w)
  pista.setElement(i, giro.toArray())
}

function ajustar(doc, preparado, caso) {
  const { scene, punta, mate, posar, caras } = preparado
  const clip = doc.getRoot().listAnimations()[0]
  const pistaMate = accessor(clip, 'prop_mate', 'translation')
  const tiempos = pistaMate.getInput().getArray()
  const nombres = ['Neck', 'Head']
  const giros = nombres.map(nombre => {
    const pista = accessor(clip, 'mixamorig:' + nombre, 'rotation')
    assert.deepEqual(pista.getInput().getArray(), tiempos)
    return pista.getOutput()
  })
  const cuadros = Array.from(tiempos, t => {
    const peso = casos[caso.id].sorbos.reduce((s, [to, ba]) => s + pulso(t, to - .27, to, ba, ba + .27), 0)
    if (!peso) return { delta: vector(), punto: null }
    posar(t)
    const { delta, punto } = contacto(hueso(scene, 'Head'), mate, punta, caras)
    // Dejar un milímetro de margen para el borde de la bombilla y la
    // cuantización; durante la aproximación no adelantar de golpe el mate.
    return { delta: delta.setLength(Math.max(0, Math.min(delta.length() - .001, .012)) * peso), punto }
  })

  let maxDelta = 0, maxGiro = 0
  for (const [i, t] of tiempos.entries()) {
    // Suavizar la selección de triángulo y el redondeo de la posición del GLB.
    const delta = vector()
    const punto = vector()
    let pesos = 0
    for (let j = -2; j <= 2; j++) {
      const cuadro = cuadros[MathUtils.clamp(i+j, 0, cuadros.length-1)]
      const peso = (3-Math.abs(j))/9
      delta.addScaledVector(cuadro.delta, peso)
      if (cuadro.punto) {
        punto.addScaledVector(cuadro.punto, peso)
        pesos += peso
      }
    }
    if (pesos) punto.multiplyScalar(1/pesos)
    const separar = caso.id === 'fabricio' ? pulso(t, 2.2, 2.52, 3.1, 3.45) : 0
    if (!delta.lengthSq() && !separar) continue
    posar(t)
    const huesos = nombres.map(n => hueso(scene, n))
    const originales = huesos.map(h => h.quaternion.clone())
    if (separar) {
      girarEnMundo(huesos[1], cuaternion().setFromAxisAngle(new Vector3(0, 1, 0), MathUtils.degToRad(-12 * separar)))
      escribirGiro(giros[1], i, huesos[1].quaternion)
    }
    if (delta.lengthSq()) {
      acercarBoca(scene, punto, delta)
      for (let j = 0; j < huesos.length; j++) {
        escribirGiro(giros[j], i, huesos[j].quaternion)
        maxGiro = Math.max(maxGiro, originales[j].angleTo(huesos[j].quaternion))
      }
      maxDelta = Math.max(maxDelta, delta.length())
    }
    // El mixer guarda el valor anterior para evitar escrituras repetidas.
    // Restaurar lo modificado antes de leer el siguiente cuadro original.
    huesos.forEach((h, j) => h.quaternion.copy(originales[j]))
    scene.updateMatrixWorld(true)
  }
  console.log(caso.id, 'desplazamiento máximo', (maxDelta*1000).toFixed(2), 'mm; giro máximo del cuello y cabeza', MathUtils.radToDeg(maxGiro).toFixed(2), '°')
}

// Comprobar el archivo reexportado, no sólo los datos anteriores a meshopt.
// Todas las pistas de objetos y el resto del cuerpo deben quedar idénticas.
async function verificarContinuidad(io, entrada, salida) {
  const [antes] = (await io.read(entrada)).getRoot().listAnimations()
  const [despues] = (await io.read(salida)).getRoot().listAnimations()
  assert.deepEqual(despues.getExtras(), antes.getExtras())
  assert.equal(despues.listChannels().length, antes.listChannels().length)
  let maxSalto = 0
  for (const canal of antes.listChannels()) {
    const nodo = canal.getTargetNode().getName()
    const path = canal.getTargetPath()
    const a = canal.getSampler(), b = accessor(despues, nodo, path)
    assert.deepEqual(b.getInput().getArray(), a.getInput().getArray(), nodo + ': reloj')
    assert.equal(b.getInterpolation(), a.getInterpolation())
    const original = a.getOutput(), nuevo = b.getOutput()
    if (path !== 'rotation' || !['mixamorig:Neck', 'mixamorig:Head'].includes(nodo)) {
      assert.deepEqual(nuevo.getArray(), original.getArray(), nodo + '/' + path)
      continue
    }
    for (const i of [0, original.getCount()-1]) {
      assert.deepEqual(nuevo.getElement(i, []), original.getElement(i, []), nodo + ': extremo')
    }
    // Cambio de la corrección de un cuadro al siguiente: medimos sobre la
    // diferencia respecto del movimiento, que ya venía animado.
    let previo = cuaternion()
    for (let i = 0; i < original.getCount(); i++) {
      const q = cuaternion().fromArray(original.getElement(i, [])).normalize()
      const r = cuaternion().fromArray(nuevo.getElement(i, [])).normalize()
      const diferencia = q.invert().multiply(r).normalize()
      maxSalto = Math.max(maxSalto, MathUtils.radToDeg(previo.angleTo(diferencia)))
      previo = diferencia
    }
  }
  assert(maxSalto < 3, 'Salto de la corrección: ' + maxSalto)
  console.log('  continuidad: pistas ajenas y extremos idénticos; variación máxima de la corrección', maxSalto.toFixed(3), '°/cuadro')
}

// El auditor comprueba los cruces en cada clave. Medir también entre claves
// de la animación publicada, cuando el mixer interpola las dos rotaciones.
export function verificarSorbo({ scene, punta, mate, posar, caras }, caso, medir) {
  const fallos = []
  const cabeza = hueso(scene, 'Head')
  const distancia = medir ?? (() => contacto(cabeza, mate, punta, caras).delta.length())
  for (const [inicio, fin] of casos[caso.id].sorbos) {
    let minimo = Infinity, maximo = -Infinity, tMin, tMax
    const cuadros = Math.round((fin-inicio)*60)
    for (let i = 0; i <= cuadros; i++) {
      posar(inicio + i/60)
      const mm = distancia(cabeza, mate)*1000
      assert(Number.isFinite(mm), 'Distancia al labio no finita')
      if (mm < minimo) { minimo = mm; tMin = inicio + i/60 }
      if (mm > maximo) { maximo = mm; tMax = inicio + i/60 }
    }
    const informe = `${caso.id} ${inicio}–${fin} s: ${minimo.toFixed(3)} mm a ${tMin.toFixed(3)} s, ${maximo.toFixed(3)} mm a ${tMax.toFixed(3)} s`
    console.log(informe)
    if (minimo < .2 || maximo > 2) fallos.push(informe)
  }
  assert(!fallos.length, 'Fuera de 0,2–2 mm: ' + fallos.join(' / '))
}

async function main() {
  const [, , raiz, salida] = process.argv
  assert(raiz && salida, 'Uso: node scripts/agarre-mate.mjs <public> <salida>')
  assert(!(resolve(salida) + sep).toLowerCase().startsWith((resolve('public') + sep).toLowerCase()),
    'La salida debe estar fuera de public')
  const io = await lector()
  for (const caso of propios.filter(c => c.accion === 'viendo')) {
    const doc = await io.read(join(raiz, caso.ruta))
    ajustar(doc, await preparar(io, raiz, caso), caso)
    const bytes = await io.writeBinary(doc)
    await mkdir(join(salida, caso.id), { recursive: true })
    const archivo = join(salida, caso.id, 'pose-viendo.glb')
    await writeFile(archivo, bytes, { flag: 'wx' })
    await verificarContinuidad(io, join(raiz, caso.ruta), archivo)
    verificarSorbo(await preparar(io, raiz, caso, archivo), caso)
  }
}

if (import.meta.main) await main()
