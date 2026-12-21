/**
 * node scripts/sorbo-mate.mjs <public con poses de db6895d> <salida de poses>
 * Ajuste de las dos poses del sillón para los agarres del mate y el termo.
 * Usar el cuerpo y los objetos publicados y las dos poses de entrada sin ajustar.
 */
import {join} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {AnimationMixer,Box3,Euler,Group,LoopOnce,MathUtils,Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer'
import {lector,propios} from './pies.ts'
import {pistaDePose} from '../src/scene/poses.ts'
import perfil from './propios/cafe/bombilla.json' with { type: 'json' }

const io = await lector()
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const v = (...a) => new Vector3(...a)
const q = () => new Quaternion()
const [, , raiz, salida] = process.argv
assert(raiz && salida, 'Se requieren poses de entrada y carpeta de salida')
const intervalos = {fabricio:[[7.7,10.3]],joaquin:[[7.7,9.3],[13.6,16]]}

function girar(h, rotacion) {
  h.quaternion.copy(h.parent.getWorldQuaternion(q()).invert().multiply(rotacion))
  h.updateWorldMatrix(false,true)
}

// Resolver hombro y codo en el plano más próximo a la postura original.
// La mano conserva la orientación del recipiente también entre sorbos.
function llevar(arm, fore, hand, punto, giro, peso) {
  const a = arm.getWorldPosition(v()), b = fore.getWorldPosition(v()), c = hand.getWorldPosition(v())
  const largo = a.distanceTo(b), corto = b.distanceTo(c)
  const d = a.distanceTo(punto)
  assert(d < largo+corto && d > Math.abs(largo-corto),'Fuera de alcance')
  const eje = punto.clone().sub(a).normalize()
  // Al beber, acercar el codo al costado y dejarlo por debajo del hombro.
  // El plano original acompañaba la inclinación de la copa y lo levantaba.
  const polo = b.clone().sub(a).normalize().lerp(v(-.80,-.52,.35),peso)
  polo.addScaledVector(eje,-polo.dot(eje)).normalize()
  const x = (largo*largo-corto*corto+d*d)/(2*d)
  const codo = eje.clone().multiplyScalar(x).addScaledVector(polo,Math.sqrt(largo*largo-x*x)).add(a)
  const apuntar = (h,desde,hasta) => girar(h,q().setFromUnitVectors(desde.normalize(),hasta.normalize()).multiply(h.getWorldQuaternion(q())))
  apuntar(arm,b.sub(a),codo.clone().sub(a))
  apuntar(fore,hand.getWorldPosition(v()).sub(codo),punto.sub(codo))
  girar(hand,giro)
}

function guardar(pista,i,giro) {
  if(q().fromArray(pista.getElement(i,[])).dot(giro)<0) giro.set(-giro.x,-giro.y,-giro.z,-giro.w)
  pista.setElement(i,giro.toArray())
}

function girarPista(pista, grados) {
  const giro = q().setFromEuler(new Euler(...grados.map(MathUtils.degToRad)))
  for (let i=0; i<pista.getCount(); i++) {
    guardar(pista,i,q().fromArray(pista.getElement(i,[])).normalize().multiply(giro))
  }
}

// El asa fija la posición y la orientación de la mano de Fabricio. El codo
// puede describir un arco alrededor de la recta hombro-muñeca sin soltarlas.
function descargarMuneca(scene, pistas, posar) {
  const brazo = scene.getObjectByName('mixamorigLeftArm')
  const mano = scene.getObjectByName('mixamorigLeftHand')
  const pistaBrazo = pistas.get('mixamorig:LeftArm.rotation')
  const pistaMano = pistas.get('mixamorig:LeftHand.rotation')
  const tiempos = pistaBrazo.getInput().getArray()
  assert.deepEqual(pistaMano.getInput().getArray(), tiempos)
  for (const [i,t] of tiempos.entries()) {
    const peso = MathUtils.smootherstep(t,2.24,2.75) - MathUtils.smootherstep(t,5.30,5.71)
    if (peso === 0) continue
    posar(t)
    const localBrazo = brazo.quaternion.clone(), localMano = mano.quaternion.clone()
    const orientacion = mano.getWorldQuaternion(q())
    const eje = mano.getWorldPosition(v()).sub(brazo.getWorldPosition(v())).normalize()
    const giro = q().setFromAxisAngle(eje,MathUtils.degToRad(12*peso))
    girar(brazo,giro.multiply(brazo.getWorldQuaternion(q())))
    girar(mano,orientacion)
    guardar(pistaBrazo.getOutput(),i,brazo.quaternion)
    guardar(pistaMano.getOutput(),i,mano.quaternion)
    // El mixer puede omitir huesos que no cambiaron entre dos claves.
    brazo.quaternion.copy(localBrazo)
    mano.quaternion.copy(localMano)
  }
}

for(const caso of propios.filter(p=>p.accion==='viendo')){
  const doc = await io.read(join(raiz,caso.ruta))
  const cuerpo = await io.read(join('public',caso.modelPath))
  for(const ext of cuerpo.getRoot().listExtensionsUsed()) ext.dispose()
  const {scene} = await loader.parseAsync((await io.writeBinary(cuerpo)).slice().buffer,'')
  const caja = new Box3().setFromObject(scene)
  scene.scale.setScalar(caso.altura/caja.getSize(v()).y)
  scene.position.y=-caja.min.y*scene.scale.y
  const {animations:[clip]}=await loader.parseAsync((await io.writeBinary(doc)).slice().buffer,'')
  const mate = new Group()
  mate.name = 'prop_mate'
  scene.add(mate)
  clip.tracks=clip.tracks.filter(p=>{
    const [n,k]=p.name.split('.')
    return scene.getObjectByName(n)&&(n.startsWith('prop_')||pistaDePose(n,k))
  })
  const mixer=new AnimationMixer(scene)
  const action=mixer.clipAction(clip).setLoop(LoopOnce,1).play()
  action.clampWhenFinished=true
  const posar = t => {
    action.time=t
    mixer.update(0)
    scene.updateMatrixWorld(true)
  }
  const partes = ['RightArm','RightForeArm','RightHand']
  const huesos = partes.map(n=>scene.getObjectByName('mixamorig'+n))
  const pistas = new Map(doc.getRoot().listAnimations()[0].listChannels().map(c=>[c.getTargetNode().getName()+'.'+c.getTargetPath(),c.getSampler()]))
  const dedos = {
    Thumb1:[caso.id==='joaquin'?-1.4:15.9,0,0],
    Index1:[0,0,-3.6],
    Middle1:[0,0,11.2], Middle2:[0,0,5],
    Ring1:[0,0,8.3], Ring2:[0,0,5],
  }
  // El perfil más ancho arriba necesita el índice abierto y los dos
  // dedos siguientes cerrados. El meñique sirve de apoyo bajo el pie.
  for(const [nombre,grados] of Object.entries(dedos)){
    girarPista(pistas.get('mixamorig:RightHand'+nombre+'.rotation').getOutput(), grados)
  }
  const posicion=pistas.get('prop_mate.translation')
  const tiempos=posicion.getInput().getArray()
  const rotaciones=[...partes.map(n=>'mixamorig:'+n),'prop_mate'].map(n=>{
    const pista=pistas.get(n+'.rotation')
    assert.deepEqual(pista.getInput().getArray(),tiempos)
    return pista.getOutput()
  })
  const centro = v(-.0061,-.005,-.002)
  const [radio,alto] = perfil.at(-1)
  const punta = v(radio*.83,alto*.83+.006,0)
  const cabeza = scene.getObjectByName('mixamorigHead')
  // Coordenadas locales de la boca de cada personaje. Un pequeño margen
  // frontal mantiene el extremo achatado delante de la piel.
  const labio = caso.id==='joaquin' ? v(0,3.3,14.48) : v(0,2.25,14.72)
  const vertical = q().setFromAxisAngle(v(0,1,0),MathUtils.degToRad(caso.id==='joaquin'?52:54))
  for(const [i,t] of tiempos.entries()){
    posar(t)
    const peso=intervalos[caso.id].reduce((w,[a,b])=>w+MathUtils.smootherstep(t,a-.95,a)-MathUtils.smootherstep(t,b,b+.95),0)
    // La orientación queda fija. Al subir el brazo, la punta recorre el
    // último tramo hasta el labio, sin pivotar la copa como un vaso.
    const giro = mate.quaternion.clone().invert().multiply(vertical).normalize()
    const destino = mate.worldToLocal(cabeza.localToWorld(labio.clone())).sub(punta.clone().applyQuaternion(giro))
    const origen = centro.clone().lerp(destino,peso)
    // La montañita de yerba ahora presenta otro lado al chorro. Subir
    // el agarre entero durante la cebada, sin mover el mate en la palma.
    const cebada = MathUtils.smootherstep(t,2,3.1)-MathUtils.smootherstep(t,5.2,6.3)
    origen.y += .0015*cebada
    posicion.getOutput().setElement(i,origen.clone().applyQuaternion(mate.quaternion).add(mate.position).toArray())
    const originales=huesos.map(b=>b.quaternion.clone())
    const muneca=huesos[2]
    const punto=mate.worldToLocal(muneca.getWorldPosition(v())).sub(centro).applyQuaternion(giro).add(origen)
    const ref=mate.getWorldQuaternion(q())
    const rot=ref.clone().multiply(giro).multiply(ref.invert()).multiply(muneca.getWorldQuaternion(q()))
    llevar(...huesos,mate.localToWorld(punto),rot,peso)
    huesos.forEach((h,j)=>guardar(rotaciones[j],i,h.quaternion))
    guardar(rotaciones[3],i,vertical.clone())
    huesos.forEach((h,j)=>h.quaternion.copy(originales[j]))
  }
  if (caso.id === 'joaquin') {
    // Joaquín rodea el cilindro. Separar apenas la base de la palma del
    // esmalte y repartir el cierre de cada dedo entre sus dos falanges.
    const cierres = { LeftHand: .2, LeftHandMiddle1: -.5, LeftHandMiddle2: -.55,
      LeftHandPinky1: -.8, LeftHandPinky2: -.65 }
    for (const [hueso, grados] of Object.entries(cierres)) {
      girarPista(pistas.get('mixamorig:'+hueso+'.rotation').getOutput(), [0,0,grados])
    }
  } else if (caso.id === 'fabricio') {
    descargarMuneca(scene, pistas, posar)
  }
  await mkdir(join(salida,caso.id),{recursive:true})
  await writeFile(join(salida,caso.id,'pose-viendo.glb'),await io.writeBinary(doc),{flag:'wx'})
}
