/**
 * node scripts/ajuste-contacto-mate.mjs <public original> <salida de poses> [fabricio|joaquin]
 * Aplicar una vez, después de agarre-mate.mjs, con los cuerpos y geometrías
 * de contacto del 71f8449. Copiar sólo el pose-viendo.glb de cada caso elegido.
 * Verificar: node scripts/auditar-contactos.mjs public fabricio/viendo --regresion --intermedios=3
 *            node scripts/auditar-contactos.mjs public joaquin/viendo --regresion --intermedios=3
 */
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { AnimationMixer, Box3, Euler, Group, LoopOnce, MathUtils, Quaternion, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { lector, propios } from './pies.ts'
import { pistaDePose } from '../src/scene/poses.ts'

const v = () => new Vector3()
const q = () => new Quaternion()
const hueso = (scene, nombre) => {
  const nodo = scene.getObjectByName('mixamorig' + nombre)
  assert(nodo, nombre)
  return nodo
}
async function abrir(loader, archivo) {
  const b = await readFile(archivo)
  return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset+b.byteLength), '')
}
async function preparar(io, raiz, caso) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const cuerpo = await io.read(join(raiz, caso.modelPath))
  for (const e of cuerpo.getRoot().listExtensionsUsed()) e.dispose()
  const { scene } = await loader.parseAsync((await io.writeBinary(cuerpo)).slice().buffer, '')
  const caja = new Box3().setFromObject(scene)
  scene.scale.setScalar(caso.altura / caja.getSize(v()).y)
  scene.position.y = -caja.min.y * scene.scale.y
  for (const nombre of ['mate','termo','chorro']) {
    const nodo = new Group()
    nodo.name = 'prop_' + nombre
    nodo.add((await abrir(loader, join(raiz, 'models/objetos/prop-'+nombre+'.glb'))).scene)
    scene.add(nodo)
  }
  const { animations: [clip] } = await abrir(loader, join(raiz, caso.ruta))
  clip.tracks = clip.tracks.filter(p => {
    const [nodo, atributo] = p.name.split('.')
    return scene.getObjectByName(nodo) && (nodo.startsWith('prop_') || pistaDePose(nodo, atributo))
  })
  const inicio = Math.min(...clip.tracks.map(p => p.times[0]))
  if (inicio) for (const p of clip.tracks) p.shift(-inicio)
  const mixer = new AnimationMixer(scene)
  const accion = mixer.clipAction(clip.resetDuration()).setLoop(LoopOnce, 1).play()
  accion.clampWhenFinished = true
  function posar(t) {
    accion.time = t
    mixer.update(0)
    scene.updateMatrixWorld(true)
  }
  return { scene, posar }
}

function triangulo(scene, nombre, i) {
  const malla = scene.getObjectByName(nombre)
  assert(malla?.isMesh, nombre)
  const indices = malla.geometry.index
  return new Triangle(...[0, 1, 2].map(j =>
    malla.getVertexPosition(indices.getX(i*3+j), v()).applyMatrix4(malla.matrixWorld)))
}

function separacion(scene, a) {
  const prop = triangulo(scene, a.prop, a.caraProp)
  const mano = triangulo(scene, a.mano, a.caraMano)
  const normal = prop.getNormal(v())
  return 1000 * Math.min(...[mano.a, mano.b, mano.c].map(p => p.clone().sub(prop.a).dot(normal)))
}

// Tres datos del auditor en la geometría final: el cuadro de máximo cruce,
// la cara de la mano y la del objeto. El eje se obtiene de la normal real.
const ajustes = {
  fabricio: [
    { t: 11.1, hueso: 'RightHandRing1', mano: 'fabricio_ps1', caraMano: 10706, prop: 'mate', caraProp: 60, margen: .30 },
  ],
  joaquin: [
    { t: 1.9166666, hueso: 'LeftHandThumb1', mano: 'joaquin_ps1', caraMano: 8232, prop: 'termo_1', caraProp: 416, grados: .75 },
    { t: 2.05, hueso: 'LeftHand', mano: 'joaquin_ps1', caraMano: 8862, prop: 'termo', caraProp: 85, margen: .17 },
  ],
}

function pistas(doc) {
  const [clip] = doc.getRoot().listAnimations()
  return new Map(clip.listChannels().map(c => [
    c.getTargetNode().getName() + '.' + c.getTargetPath(), c.getSampler(),
  ]))
}

function aplicarGiro(h, original, eje, grados) {
  h.quaternion.copy(original).multiply(q().setFromAxisAngle(eje, MathUtils.degToRad(grados))).normalize()
  h.updateWorldMatrix(false, true)
}

// Giros locales XYZ en grados, medidos sobre la mano cerrada de Fabricio.
// Separar el nudillo del asa sólo con la primera falange empujaba la punta
// del índice dentro de la palma. La muñeca da espacio para abrir los dedos
// manteniendo el índice y el medio a menos de 2 mm del asa durante el vertido.
const termoFabricio = {
  LeftHand: [2, 0, 4.5],
  // Al subir el termo, despejar el borde de la cabeza a los 5,34 s.
  LeftHandThumb1: [-3, 0, 2],
  LeftHandIndex1: [3, 0, 7],
  LeftHandIndex2: [0, 0, 14],
  LeftHandMiddle1: [0, 0, -1.3],
  LeftHandMiddle2: [0, 0, 2],
  LeftHandMiddle3: [0, 0, 8],
  LeftHandRing1: [0, 0, 4],
  LeftHandRing2: [0, 0, 2],
  LeftHandPinky1: [0, 0, 5],
  LeftHandPinky2: [0, 0, 9],
}

// En Joaquín la punta del pulgar se clavaba en el antebrazo al inclinar
// la muñeca (6,4 s). Llevarla hacia el mate y abrir apenas el anular para
// que la cuantización del cuerpo vestido deje margen al beber (9,267 s).
const mateJoaquin = {
  RightHandThumb1: [18, 0, 0],
  RightHandRing1: [0, 0, -.3],
}

// Un giro constante en el espacio de cada hueso conserva la curva de la
// muñeca y las dos claves STEP de cada falange. No agrega tiempos al clip.
function girarPista(pista, correccion) {
  const salida = pista.getOutput()
  for (let i = 0; i < salida.getCount(); i++) {
    const original = q().fromArray(salida.getElement(i, [])).normalize()
    salida.setElement(i, original.multiply(correccion).toArray())
  }
}

function ajustar(doc, preparado, caso) {
  const canales = pistas(doc)
  const { scene, posar } = preparado
  const modificadas = new Set()
  const claves = [...new Set([...canales.values()].flatMap(c => [...c.getInput().getArray()]))].sort((a,b) => a-b)
  const tiempos = Float32Array.from(claves.flatMap((t,i) => i ? [(claves[i-1]+t)/2,t] : [t]))
  const correcciones = ajustes[caso.id].map(a => {
    posar(a.t)
    const h = hueso(scene, a.hueso)
    const normal = triangulo(scene, a.prop, a.caraProp).getNormal(v())
    const brazo = triangulo(scene, a.mano, a.caraMano).getMidpoint(v()).sub(h.getWorldPosition(v()))
    const eje = brazo.cross(normal).normalize().applyQuaternion(h.getWorldQuaternion(q()).invert())
    const clave = 'mixamorig:' + a.hueso + '.rotation'
    modificadas.add(clave)
    return { ...a, h, eje, clave, canal: canales.get(clave), valores: [], angulos: [] }
  })
  for (const t of tiempos) {
    posar(t)
    const originales = correcciones.map(a => a.h.quaternion.clone())
    for (const [i, a] of correcciones.entries()) {
      const base = originales[i]
      let grados = a.grados
      if (a.margen !== undefined) {
        const inicial = separacion(scene, a)
        aplicarGiro(a.h, base, a.eje, .1)
        const pendiente = (separacion(scene, a) - inicial) / .1
        assert(pendiente > .5, a.clave + ': dirección del ajuste')
        grados = MathUtils.clamp((a.margen-inicial)/pendiente, -.75, 1.0)
      }
      aplicarGiro(a.h, base, a.eje, grados)
      a.valores.push(a.h.quaternion.clone())
      a.angulos.push(grados)
    }
    // El mixer sólo escribe los valores que han cambiado desde el cuadro anterior.
    correcciones.forEach((a,i) => a.h.quaternion.copy(originales[i]))
  }
  for (const a of correcciones) {
    const anterior = a.canal.getOutput()
    if (a.margen === undefined) {
      girarPista(a.canal, q().setFromAxisAngle(a.eje, MathUtils.degToRad(a.grados)))
    } else {
      const buffer = anterior.getBuffer()
      const reloj = doc.createAccessor().setType('SCALAR').setArray(tiempos).setBuffer(buffer)
      const pista = doc.createAccessor().setType('VEC4').setArray(new Int16Array(4*tiempos.length)).setNormalized(true).setBuffer(buffer)
      let previo = a.valores[0]
      for (const [i, giro] of a.valores.entries()) {
        if (previo.dot(giro) < 0) giro.set(-giro.x,-giro.y,-giro.z,-giro.w)
        pista.setElement(i, giro.toArray())
        previo = giro
      }
      // Una articulación antes inmóvil (STEP) ahora tiene movimiento.
      a.canal.setInput(reloj).setOutput(pista).setInterpolation('LINEAR')
    }
    console.log(caso.id, a.clave, Math.min(...a.angulos).toFixed(3), 'a', Math.max(...a.angulos).toFixed(3), '°')
  }
  const giros = caso.id === 'fabricio' ? termoFabricio : mateJoaquin
  for (const [nombre, grados] of Object.entries(giros)) {
    const clave = 'mixamorig:' + nombre + '.rotation'
    const pista = canales.get(clave)
    assert.equal(pista.getInterpolation(), nombre === 'LeftHand' ? 'LINEAR' : 'STEP', clave)
    girarPista(pista, q().setFromEuler(new Euler(...grados.map(MathUtils.degToRad))))
    modificadas.add(clave)
  }
  return modificadas
}

async function verificar(io, entrada, bytes, modificadas) {
  const original = await io.read(entrada)
  const nuevo = await io.readBinary(bytes)
  assert.deepEqual(original.getRoot().listAnimations()[0].getExtras(), nuevo.getRoot().listAnimations()[0].getExtras())
  const antes = pistas(original), despues = pistas(nuevo)
  assert.equal(antes.size, despues.size)
  for (const [nombre, pista] of antes) {
    const otra = despues.get(nombre)
    if (!modificadas.has(nombre)) {
      assert.equal(pista.getInterpolation(), otra.getInterpolation())
      assert.deepEqual(pista.getInput().getArray(), otra.getInput().getArray(), nombre)
      assert.deepEqual(pista.getOutput().getArray(), otra.getOutput().getArray(), nombre)
    } else {
      const t = otra.getInput().getArray()
      assert(t[0] === pista.getInput().getScalar(0))
      assert.equal(t.at(-1), pista.getInput().getScalar(pista.getInput().getCount()-1))
      assert(t.every((v,i) => i === 0 || v > t[i-1]), nombre + ': reloj creciente')
      // Sobre el archivo reexportado: cuánto cambia sólo la corrección
      // entre muestras, y si cierra con la del principio al repetir.
      const claves = pista.getInput().getArray()
      const giros = pista.getOutput(), corregidos = otra.getOutput()
      let j = 0, previo, primero, mayor = 0
      for (const [i, tiempo] of t.entries()) {
        while (j+1 < claves.length && claves[j+1] < tiempo) j++
        const k = Math.min(j+1, claves.length-1)
        const base = q().fromArray(giros.getElement(j, [])).normalize()
        if (k !== j) {
          const u = (tiempo-claves[j]) / (claves[k]-claves[j])
          base.slerp(q().fromArray(giros.getElement(k, [])).normalize(), u)
        }
        const diferencia = base.invert().multiply(q().fromArray(corregidos.getElement(i, [])).normalize())
        diferencia.normalize()
        if (previo) mayor = Math.max(mayor, MathUtils.radToDeg(previo.angleTo(diferencia)))
        else primero = diferencia.clone()
        previo = diferencia
      }
      assert(mayor < .6, nombre + ': salto de la corrección')
      assert(MathUtils.radToDeg(primero.angleTo(previo)) < .02, nombre + ': cierre de bucle')
      console.log('  continuidad', nombre, mayor.toFixed(3), '°/muestra')
    }
  }
}

const [, , raiz, salida, persona] = process.argv
assert(raiz && salida, 'Uso: node scripts/ajuste-contacto-mate.mjs <public original> <salida de poses> [fabricio|joaquin]')
assert(!(resolve(salida) + sep).toLowerCase().startsWith((resolve('public') + sep).toLowerCase()))
const casos = propios.filter(c => c.accion === 'viendo' && (!persona || c.id === persona))
assert(casos.length, 'Sin clip viendo para ' + persona)
const io = await lector()
for (const caso of casos) {
  const entrada = join(raiz, caso.ruta)
  const doc = await io.read(entrada)
  const modificadas = ajustar(doc, await preparar(io, raiz, caso), caso)
  const bytes = await io.writeBinary(doc)
  await verificar(io, entrada, bytes, modificadas)
  await mkdir(join(salida, caso.id), { recursive: true })
  await writeFile(join(salida, caso.id, 'pose-viendo.glb'), bytes, { flag: 'wx' })
}
