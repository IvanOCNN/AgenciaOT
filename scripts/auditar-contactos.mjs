// node scripts/auditar-contactos.mjs [public [fabricio/cafe]] [--json] [--intermedios[=N]] [--regresion]
// Sin carpeta usa public. --json incluye todas las medidas por cuadro, en mm.
// Cruces de superficies y agarres en el espacio del puesto, sin muebles.
// Los tiempos son los de las pistas (el mate cambia de ritmo), incluido el final.
// --intermedios agrega el punto medio de cada intervalo. Con =3 agrega
// también los dos cuartos. En JSON las muestras extra llevan intermedio:true.
// --regresion revisa los pares con una mano, los sorbos de mate y la postura
// del brazo en la pausa de la extracción.
// Falla ante cruces de palma o dedo con objetos, cabeza o prendas,
// o si la bombilla no llega a la cara durante alguno de los sorbos.
// En ambos clips del sillón comprueba la muñeca izquierda, el antebrazo
// contra el termo y los apoyos a ≤2 mm en cada clave y al menos tres
// muestras entre ellas.
// Los cruces entre dedos se informan aparte y no cambian el código de salida.
//
// Informe de referencia de prod3 (20/12/2026, 2567 cuadros). Para comparar
// una corrección, cambiar el primer argumento por la carpeta public corregida.
// - Fabricio, café (1063). Revisar la derecha al subir la rodilla. A 24,833 s
//   el índice entra 37,25 mm en el short, el pulgar 22,01 y el medio 22,00.
//   El medio y el pulgar se cruzan a 5,567–5,800 s (5,96 mm a 5,7 s).
//   En la izquierda se cruzan índice y pulgar en 946 cuadros. El asa del
//   pocillo entra en el índice hasta 7,90 mm a 29,9 s y la de la lechera
//   en el índice derecho 7,42 mm a 14,867 s. El mango del portafiltro entra
//   3,42 mm en la palma a 1,6 s. La taza queda a 6,80 mm de la cara a 29,367 s.
//   Revisar también el brazo derecho contra la musculosa a 1,067–1,167 s.
// - Joaquín, sillón (781). La bombilla queda a 9,52 mm de la cara a 8,7 s.
//   Revisar la remera contra el brazo izquierdo a 2,267 s y la base del
//   pulgar derecho contra el antebrazo a 6,404 s. El roce palma-termo es
//   persistente (743 cuadros) pero pequeño (hasta 0,18 mm).
// - Fabricio, sillón alternativo (421). El pulgar izquierdo cruza detalles
//   de la cabeza entre 2,567 y 3,067 s. Bombilla a 4,94 mm a 8,867 s.
// - Nilo (151). La palma derecha queda a 12,80–13,42 mm del mouse aunque
//   el índice roza hasta 0,10 mm a 2,3 s. La manga y el antebrazo izquierdos
//   se cruzan en todo el clip (288,63 mm de línea de corte a 1,8 s).
// - Iván (151). Sin cruces de dedos. Revisar la manga izquierda en todo
//   el clip (26,27 mm de línea de corte a 3,6 s).
//
// Un cruce es geométrico. El interior de una manga, las uniones del cuerpo
// y el líquido dentro del recipiente pueden quedar ocultos o ser buscados.
// En ropa abierta la profundidad es orientativa. La distancia a la cabeza
// es el mínimo contra toda la piel de cabeza y cuello, incluidos los labios.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AnimationMixer, Box3, Group, LoopOnce, Ray, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer'
import { lector, propios } from './pies.ts'
import { cosasDeLasPistas, modeloDeCosa } from '../src/scene/cosasDeClip.ts'
import { pistaDePose } from '../src/scene/poses.ts'

function opciones(args) {
  const rutas = []
  let intermedios = 0
  for (const arg of args) {
    if (arg === '--json' || arg === '--regresion') continue
    if (arg === '--intermedios') intermedios = 1
    else if (/^--intermedios=\d+$/.test(arg)) intermedios = Number(arg.split('=')[1])
    else if (arg.startsWith('--')) throw Error('Opción inválida: ' + arg)
    else rutas.push(arg)
  }
  if (!Number.isSafeInteger(intermedios)) throw Error('Cantidad de intermedios inválida')
  if (rutas.length > 2) throw Error('Se esperan una carpeta y, opcionalmente, un clip')
  const [raiz = 'public', filtro] = rutas
  return { raiz, filtro, intermedios, json: args.includes('--json'), regresion: args.includes('--regresion') }
}

// Los workers no heredan los argumentos del proceso principal.
const config = isMainThread ? opciones(process.argv.slice(2)) : workerData.config
const { raiz, filtro, intermedios, regresion } = config
const vector = () => new Vector3()
function red(x) {
  if (!Number.isFinite(x)) throw Error('Medida no finita')
  return Math.round(x * 1000) / 1000
}

// Draco para el cuerpo. Los clips y las cosas van directo al loader del sitio.
async function preparar({ id, accion, altura, modelPath, ruta }) {
  const io = await lector()
  const doc = await io.read(join(raiz, modelPath))
  for (const e of doc.getRoot().listExtensionsUsed()) e.dispose()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync((await io.writeBinary(doc)).slice().buffer, '')
  const caja = new Box3().setFromObject(scene)
  scene.scale.setScalar(altura / (caja.max.y - caja.min.y))
  scene.position.y = -caja.min.y * scene.scale.y
  async function abrir(path) {
    if (path === modeloDeCosa('mate')) {
      // Node no tiene ImageBitmap para el WebP del mate. Quitar sólo la
      // textura de esta copia y medir las caras y transformaciones reales.
      const mate = await io.read(join(raiz, path))
      for (const textura of mate.getRoot().listTextures()) textura.dispose()
      return loader.parseAsync((await io.writeBinary(mate)).slice().buffer, '')
    }
    const bytes = await readFile(join(raiz, path))
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  }
  const { animations: [clip] } = await abrir(ruta)
  const props = cosasDeLasPistas(clip.tracks.map(p => p.name))
  const partes = new Map()
  const actualizar = []
  scene.updateMatrixWorld(true)
  scene.traverse(m => {
    if (m.isMesh) actualizar.push(malla(m, partes))
  })
  for (const prop of props) {
    const nodo = new Group()
    nodo.name = 'prop_' + prop
    const modelo = (await abrir(modeloDeCosa(prop))).scene
    modelo.updateMatrixWorld(true)
    modelo.traverse(m => {
      if (m.isMesh) actualizar.push(malla(m, partes, prop))
    })
    scene.add(nodo.add(modelo))
  }
  clip.tracks = clip.tracks.filter(p => {
    const [n, atributo] = p.name.split('.')
    if (!n.startsWith('prop_') && !pistaDePose(n, atributo)) return false
    if (!scene.getObjectByName(n)) throw Error('Pista sin nodo ' + n)
    return true
  })
  const inicio = Math.min(...clip.tracks.map(p => p.times[0]))
  if (inicio) for (const p of clip.tracks) p.shift(-inicio)
  const tiempos = [...new Set(clip.tracks.flatMap(p => [...p.times]))].sort((a,b) => a-b)
  const mixer = new AnimationMixer(scene)
  const action = mixer.clipAction(clip.resetDuration()).setLoop(LoopOnce, 1).play()
  action.clampWhenFinished = true
  const regiones = [...partes.values()].map(r => ({
    ...r, esMano: mano.test(r.nombre), arbol: construir(r.caras),
  }))
  // La pose anterior plegaba el antebrazo sobre el bíceps aunque la
  // palma quedara libre. Medir el ángulo real sobre la animación publicada.
  const espera = regresion && accion === 'cafe'
    ? ['Arm', 'ForeArm', 'Hand'].map(n => scene.getObjectByName('mixamorigLeft' + n))
    : null
  return {
    nombre: id + '/' + accion, tiempos, regiones,
    posar(t) {
      action.time = t
      mixer.update(0)
      scene.updateMatrixWorld(true)
      if (espera && t >= 6 && t <= 8) {
        const [hombro, codo, mano] = espera.map(h => h.getWorldPosition(new Vector3()))
        const flexion = codo.clone().sub(hombro).angleTo(mano.sub(codo))
        if (hombro.y - codo.y < .12 || flexion > Math.PI / 2) {
          throw Error(`Brazo izquierdo plegado mientras cae el café a los ${t.toFixed(3)} s`)
        }
      }
      for (const mover of actualizar) mover()
      for (const r of regiones) refit(r.arbol)
    },
  }
}

// El GLB vestido trae un solo material. Soldar virtualmente las costuras UV
// para reconocer prendas por sus cajas en la pose de reposo. Para animar,
// conservar cada copia con sus propios pesos.
function componentes(v, ix) {
  const iguales = new Map()
  const padre = v.map((p,i) => {
    const clave = p.toArray().map(x => x.toFixed(3)).join()
    if (!iguales.has(clave)) iguales.set(clave, i)
    p.soldado = v[iguales.get(clave)]
    return iguales.get(clave)
  })
  function raizDe(i) {
    while (i !== padre[i]) i = padre[i] = padre[padre[i]]
    return i
  }
  for (let i=0; i<ix.length; i++) padre[raizDe(ix[i])] = raizDe(ix[i-i%3])
  const cajas = new Map()
  return v.map((p,i) => {
    const k = raizDe(i)
    if (!cajas.has(k)) cajas.set(k, new Box3())
    return cajas.get(k).expandByPoint(p)
  })
}

function capa({ min, max }) {
  const ancho = max.x - min.x
  if (min.y > 1500) return 'detalle'
  if (min.y < 80 && max.y < 300) return 'calzado'
  if (ancho > 380 && ancho < 900) return max.y > 1200 ? 'prenda' : 'pantalón'
  return 'piel'
}

function pieza(prop, { min, max }) {
  if (prop === 'taza' && min.x > 40 || prop === 'lechera' && min.z < -50 ||
      prop === 'termo' && max.z > 60) return '.asa'
  if (prop === 'portafiltro' && max.z > 0) return '.mango'
  if (prop === 'mate' && max.y > 150) return '.bombilla'
  return ''
}

function zona(m, i) {
  const { skinIndex, skinWeight } = m.geometry.attributes
  let j = 0
  for (let k=1; k<4; k++) if (skinWeight.getComponent(i,k) > skinWeight.getComponent(i,j)) j=k
  const h = m.skeleton.bones[skinIndex.getComponent(i,j)].name.replace('mixamorig','')
  const lado = h.startsWith('Left') ? 'I' : 'D'
  const parte = h.replace(/^(Left|Right)/,'').replace(/\d+$/, '')
  const nombre = { HandThumb:'pulgar', HandIndex:'índice', HandMiddle:'medio', HandRing:'anular',
    HandPinky:'meñique', Hand:'palma', ForeArm:'antebrazo', Arm:'brazo', Shoulder:'hombro',
    UpLeg:'muslo', Leg:'pierna', Foot:'pie', ToeBase:'pie' }[parte]
  return nombre ? nombre + lado : /Head|Neck/.test(h) ? 'cabeza' : 'tronco'
}

function malla(m, partes, prop = '') {
  const ix = m.geometry.index.array
  const v = Array.from({length:m.geometry.attributes.position.count}, vector)
  function mover() {
    for (let i=0; i<v.length; i++) m.getVertexPosition(i,v[i]).applyMatrix4(m.matrixWorld).multiplyScalar(1000)
  }
  mover()
  const cajas = componentes(v,ix)
  const nombres = v.map((_,i) => prop ? '@'+prop+pieza(prop,cajas[i]) : capa(cajas[i]) + '.' + zona(m,i))
  for (let i=0; i<ix.length; i+=3) {
    const a=ix[i], b=ix[i+1], c=ix[i+2]
    const nombre = nombres[b] === nombres[c] ? nombres[b] : nombres[a]
    if (!partes.has(nombre)) partes.set(nombre, { nombre, prop, caras: [] })
    const cara = new Triangle(v[a],v[b],v[c])
    cara.puntos = [cara.a, cara.b, cara.c]
    cara.indice = m.name + '/' + i/3
    partes.get(nombre).caras.push(cara)
  }
  return mover
}

// Un árbol de cajas por región. Se recalculan sus límites después del skinning.
function construir(caras) {
  const caja = new Box3()
  for (const c of caras) for (const p of c.puntos) caja.expandByPoint(p)
  const n = { caja, cantidad:caras.length }
  if (caras.length === 1) n.cara = caras[0]
  else {
    const s = caja.getSize(vector())
    const eje = s.x > s.y && s.x > s.z ? 'x' : s.y > s.z ? 'y' : 'z'
    const centro = c => c.a[eje]+c.b[eje]+c.c[eje]
    caras.sort((a,b) => centro(a)-centro(b))
    const mitad = caras.length >> 1
    n.i = construir(caras.slice(0,mitad))
    n.d = construir(caras.slice(mitad))
  }
  return n
}

function refit(n) {
  if (n.cara) return n.caja.setFromPoints(n.cara.puntos)
  return n.caja.copy(refit(n.i)).union(refit(n.d))
}

// Intersección transversal. Se recortan ambos triángulos con el plano
// contrario y se mide el tramo común sobre la recta de intersección.
const normalA=vector(), normalB=vector(), eje=vector(), tmp=vector()
const limitesA=[0,0], limitesB=[0,0]
function recortar(t, normal, origen, limites) {
  const a=tmp.subVectors(t.a,origen).dot(normal)
  const b=tmp.subVectors(t.b,origen).dot(normal)
  const c=tmp.subVectors(t.c,origen).dot(normal)
  if (Math.min(a,b,c) >= -1e-7 || Math.max(a,b,c) <= 1e-7) return false
  const x=t.a.dot(eje), y=t.b.dot(eje), z=t.c.dot(eje)
  if ((a>0) === (b>0)) {
    limites[0]=z+(x-z)*c/(c-a)
    limites[1]=z+(y-z)*c/(c-b)
  } else {
    limites[0]=x+(y-x)*a/(a-b)
    limites[1]=(a>0) === (c>0) ? y+(z-y)*b/(b-c) : x+(z-x)*a/(a-c)
  }
  return true
}

function corte(a,b) {
  a.getNormal(normalA)
  b.getNormal(normalB)
  eje.crossVectors(normalA,normalB).normalize()
  if (!recortar(a,normalB,b.a,limitesA) || !recortar(b,normalA,a.a,limitesB)) return 0
  return Math.max(0, Math.min(Math.max(...limitesA),Math.max(...limitesB)) -
    Math.max(Math.min(...limitesA),Math.min(...limitesB)))
}

function cruzar(a,b,resultado,mismoCuerpo) {
  if (a === b) {
    if (!a.cara) {
      cruzar(a.i,a.i,resultado,true)
      cruzar(a.d,a.d,resultado,true)
      cruzar(a.i,a.d,resultado,true)
    }
  } else if (!a.caja.intersectsBox(b.caja)) return
  else if (a.cara && b.cara) {
    if (mismoCuerpo) for (const p of a.cara.puntos) {
      const k=p.soldado
      if (k===b.cara.a.soldado || k===b.cara.b.soldado || k===b.cara.c.soldado) return
    }
    const mm=corte(a.cara,b.cara)
    if (mm>1e-5) {
      resultado.longitud+=mm
      resultado.pares++
      if (mm>resultado.mayor) {
        resultado.mayor=mm
        resultado.caras=[a.cara.indice,b.cara.indice]
      }
    }
  } else if (a.cantidad >= b.cantidad) {
    cruzar(a.i,b,resultado,mismoCuerpo)
    cruzar(a.d,b,resultado,mismoCuerpo)
  } else {
    cruzar(a,b.i,resultado,mismoCuerpo)
    cruzar(a,b.d,resultado,mismoCuerpo)
  }
}

// Distancia mínima entre superficies para el agarre. A falta de cruce,
// el mínimo está entre vértice y cara o entre dos aristas.
const u=vector(), v=vector(), w=vector(), vecino=vector()
// El termo tiene caras colapsadas tras la cuantización. En una arista
// de longitud cero el cálculo baricéntrico de Three puede dividir por cero.
function puntoCara2(p,c) {
  const d=c.closestPointToPoint(p,vecino).distanceToSquared(p)
  if (Number.isFinite(d)) return d
  let min=Infinity
  for (let i=0; i<3; i++) {
    const a=c.puntos[i]
    const lado=tmp.subVectors(c.puntos[(i+1)%3],a)
    const t=vecino.subVectors(p,a).dot(lado)/(lado.lengthSq() || 1)
    min=Math.min(min,vecino.addScaledVector(lado,-Math.max(0,Math.min(1,t))).lengthSq())
  }
  return min
}

function distancia2(a,b,mejor) {
  for (const p of a.puntos) mejor=Math.min(mejor,puntoCara2(p,b))
  for (const p of b.puntos) mejor=Math.min(mejor,puntoCara2(p,a))
  for (let i=0;i<3;i++) {
    const p=a.puntos[i]
    u.subVectors(a.puntos[(i+1)%3],p)
    for (let j=0;j<3;j++) {
      const q=b.puntos[j]
      v.subVectors(b.puntos[(j+1)%3],q)
      w.subVectors(p,q)
      const aa=u.dot(u), ab=u.dot(v), bb=v.dot(v), aw=u.dot(w), bw=v.dot(w)
      const det=aa*bb-ab*ab
      if (det<=0) continue
      const s=(ab*bw-bb*aw)/det, t=(aa*bw-ab*aw)/det
      if (s>0 && t>0 && s<1 && t<1) mejor=Math.min(mejor,w.addScaledVector(u,s).addScaledVector(v,-t).lengthSq())
    }
  }
  return mejor
}

function cota(a,b) {
  const x=Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x)
  const y=Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y)
  const z=Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z)
  return x*x+y*y+z*z
}

function distancia(a,b,mejor) {
  if (a.cantidad<b.cantidad) return distancia(b,a,mejor)
  if (a.cara) return distancia2(a.cara,b.cara,mejor)
  const i=cota(a.i.caja,b.caja), d=cota(a.d.caja,b.caja)
  if (Math.min(i,d)<mejor) mejor=distancia(i<d?a.i:a.d,b,mejor)
  if (Math.max(i,d)<mejor) mejor=distancia(i<d?a.d:a.i,b,mejor)
  return mejor
}

// Profundidad estimada por muestras. Las prendas y las regiones recortadas
// están abiertas. Sólo contamos un punto si en dos de tres rectas oblicuas
// las primeras caras a ambos lados miran hacia afuera. Puede subestimar
// pliegues finos y zonas de borde. El largo del corte se mide aun sin vértices internos.
const rayo=new Ray(), hit=vector()
const ejes=[[1,.17,.31],[.29,1,-.22],[-.18,.35,1]].map(x=>vector().fromArray(x).normalize())
function salida(n,mejor) {
  if (!rayo.intersectsBox(n.caja)) return mejor
  if (!n.cara) return salida(n.d,salida(n.i,mejor))
  const {a,b,c}=n.cara
  if (!rayo.intersectTriangle(a,b,c,false,hit)) return mejor
  const d=hit.distanceToSquared(rayo.origin)
  if (d>=Math.abs(mejor)) return mejor
  return n.cara.getNormal(tmp).dot(rayo.direction)>0 ? d : -d
}

function dentro(p,n) {
  rayo.origin.copy(p)
  let votos=0
  for (let i=0;i<3;i++) {
    rayo.direction.copy(ejes[i])
    if (salida(n,-Infinity)>0) {
      rayo.direction.negate()
      if (salida(n,-Infinity)>0) votos++
    }
    if (votos===2) return true
    if (i===1 && !votos) return false
  }
  return false
}

function cercana(p,n,mejor) {
  if (n.cara) return Math.min(mejor,puntoCara2(p,n.cara))
  const i=n.i.caja.distanceToPoint(p), d=n.d.caja.distanceToPoint(p)
  if (Math.min(i*i,d*d)<mejor) mejor=cercana(p,i<d?n.i:n.d,mejor)
  if (Math.max(i*i,d*d)<mejor) mejor=cercana(p,i<d?n.d:n.i,mejor)
  return mejor
}

function profundidad(a,b,resultado,clave) {
  let max=0
  let punto
  function probar(p) {
    if (!b.arbol.caja.containsPoint(p)) return
    const d=cercana(p,b.arbol,Infinity)
    if (d>max && d>1e-6 && dentro(p,b.arbol)) {
      max=d
      punto=p.toArray().map(red)
    }
  }
  for (const p of a.vertices) probar(p)
  // En las asas una arista puede atravesar el dedo de lado a lado.
  if (a.prop || b.prop || a.esMano || b.esMano) {
    const centro=vector()
    for (const c of a.caras) {
      probar(c.getMidpoint(centro))
      for (let i=0; i<3; i++) probar(centro.addVectors(c.puntos[i],c.puntos[(i+1)%3]).multiplyScalar(.5))
    }
  }
  resultado[clave]=red(Math.sqrt(max))
  if (punto) resultado[clave+'XYZ']=punto
}

const mano=/\.(pulgar|índice|medio|anular|meñique|palma)[ID]$/
const partesMano = ['palma', 'pulgar', 'índice', 'medio', 'anular', 'meñique']
// Joaquín envuelve el cuerpo del termo; Fabricio lo toma del asa.
const agarresTermo = {
  'joaquin/viendo': partesMano.map(p => `piel.${p}I / @termo`),
  'fabricio/viendo': ['índice', 'medio'].map(p => `piel.${p}I / @termo.asa`),
}

// En el modelo vestido el short es la capa pantalón. Importa también
// la mano libre y todo el recorrido, aunque no sea el intervalo del agarre.
function obstaculo(r) {
  return Boolean(r.prop) || r.nombre === 'piel.cabeza' || r.nombre.startsWith('pantalón.') || r.nombre.startsWith('prenda.')
}

function agarre(a,b) {
  if (!b.prop || a.prop) return false
  if (a.nombre==='piel.cabeza') return /bombilla|^@taza$/.test(b.nombre)
  if (!a.esMano) return false
  const lado={mate:'D',termo:'I',portafiltro:'D',lechera:'D',taza:'I',mouse:'D'}[b.prop]
  return lado && a.nombre.endsWith(lado) && !b.nombre.endsWith('.bombilla')
}

function medir(regiones, reposo=false, sillon=false) {
  const datos={}
  for (let i=0; i<regiones.length; i++) {
    const a=regiones[i]
    for (let j=i; j<regiones.length; j++) {
      const b=regiones[j]
      const sorbo = a.nombre === 'piel.cabeza' && b.nombre === '@mate.bombilla'
      const munecaI = sillon && (
        a.nombre.endsWith('.palmaI') && b.nombre.endsWith('.antebrazoI') ||
        b.nombre.endsWith('.palmaI') && a.nombre.endsWith('.antebrazoI')
      )
      // Las regiones del cuerpo preceden a las de los objetos. El codo
      // puede cambiar de lugar aunque la mano siga el asa exactamente.
      const antebrazoTermo = sillon && a.nombre === 'piel.antebrazoI' && b.prop === 'termo'
      if (regresion && !a.esMano && !b.esMano && !sorbo && !antebrazoTermo) continue
      if (a.prop && (a.prop===b.prop || reposo) || reposo && b.prop) continue
      const grip=agarre(a,b)
      const x=a.arbol, y=b.arbol
      if (!grip && !x.caja.intersectsBox(y.caja)) continue
      const m={ longitud:0, pares:0, mayor:0 }
      // En la muñeca dos caras pueden compartir un vértice de la costura
      // y cruzarse más allá de él. corte ya descarta la unión sin traspaso.
      cruzar(x,y,m,!b.prop && !munecaI)
      const contenido=a!==b && (x.caja.containsBox(y.caja) || y.caja.containsBox(x.caja))
      if (!m.pares && !grip && !contenido) continue
      const r={}
      if (a!==b && (m.pares || contenido)) {
        profundidad(a,b,r,'aEnB')
        profundidad(b,a,r,'bEnA')
      }
      if (!m.pares && !grip && !r.aEnB && !r.bEnA) continue
      if (grip) {
        const hueco = m.pares ? 0 : Math.sqrt(distancia(x,y,Infinity))
        // Conservar la distancia sin redondear para aplicar los 2 mm exactos.
        r.hueco = sillon && b.prop === 'termo' ? hueco : red(hueco)
      }
      if (m.pares) {
        r.corte=red(m.longitud)
        r.pares=m.pares
        r.caras=m.caras
      }
      // Un corte transversal alcanza aunque no encontremos un punto
      // interior. A la inversa, una pieza enteramente dentro puede no cortar.
      if (regresion && (m.pares || r.aEnB || r.bEnA) &&
          (sorbo || munecaI || antebrazoTermo || (a.esMano && obstaculo(b)) || (b.esMano && obstaculo(a)))) {
        r.regresion = true
      }
      datos[a.nombre+' / '+b.nombre]=r
    }
  }
  return datos
}

async function auditar(caso) {
  const { tiempos, regiones, posar, nombre }=await preparar(caso)
  const sillon = regresion && Boolean(agarresTermo[nombre])
  const extras = sillon ? Math.max(3, intermedios) : intermedios
  for (const r of regiones) r.vertices=[...new Set(r.caras.flatMap(c=>c.puntos))]
  if (regiones.filter(r=>r.esMano).length!==12) throw Error('Faltan dedos en '+nombre)
  for (const capa of ['prenda.', 'pantalón.', 'calzado.', 'piel.cabeza']) {
    if (!regiones.some(r=>r.nombre.startsWith(capa))) throw Error('Revisar clasificación de '+capa+' en '+nombre)
  }
  if (sillon) {
    // Una región ausente dejaría de comprobar cruces y agarres en silencio.
    const esperadas = [
      ...partesMano.flatMap(p => [`piel.${p}I`, `piel.${p}D`]),
      'piel.antebrazoI', '@mate', '@mate.bombilla', '@termo', '@termo.asa', '@chorro',
    ]
    for (const region of esperadas) {
      if (!regiones.some(r => r.nombre === region)) throw Error('Falta región ' + region + ' en ' + nombre)
    }
  }
  const reposo=medir(regiones,true,sillon)
  // Evaluar el mixer en cada instante antes de deformar la malla. Interpolar
  // distancias o posiciones de vértices perdería el arco de las falanges.
  const cuadros=[]
  for (const [i,t] of tiempos.entries()) {
    posar(t)
    cuadros.push({ t, datos:medir(regiones,false,sillon) })
    if (i === tiempos.length - 1) break
    for (let j=1; j<=extras; j++) {
      const entre = t + (tiempos[i+1] - t) * j / (extras + 1)
      posar(entre)
      cuadros.push({ t:entre, intermedio:true, datos:medir(regiones,false,sillon) })
    }
  }
  return { nombre, triangulos:Object.fromEntries(regiones.map(r=>[r.nombre,r.caras.length])), reposo, cuadros }
}

// Intervalos de Cafe.agarra en secuencias-mpfb.py. No confundir haber
// soltado la taza para accionar la máquina con perderla mientras se camina.
function enMano(par,t) {
  if (par.startsWith('piel.cabeza')) return true
  if (par.includes('@taza')) return t<=4.55 || t>=9.35
  if (par.includes('@lechera')) return t>=10.2 && t<=14.4
  if (par.includes('@portafiltro')) return t<=2.1 || t>=48.3
  return true
}

function describir({nombre,cuadros,reposo}) {
  console.log('\n'+nombre, cuadros.length, cuadros.some(c=>c.intermedio) ? 'muestras hasta' : 'cuadros hasta',red(cuadros.at(-1).t),'s')
  const filas=new Map()
  for (const {t,datos} of cuadros) for (const [par,m] of Object.entries(datos)) {
    if (!filas.has(par)) filas.set(par,[])
    filas.get(par).push({...m,t:red(t)})
  }
  for (const [par,lista] of filas) {
    const cruces=lista.filter(m=>m.pares)
    const max=k=>lista.reduce((a,b)=>(b[k]??0)>(a[k]??0)?b:a)
    const pico=k=>(max(k)[k]??0)+'@'+max(k).t
    const datos=[par]
    const agarres=lista.filter(m=>m.hueco!=null && enMano(par,m.t))
    if (agarres.length) {
      const min=agarres.reduce((a,b)=>b.hueco<a.hueco?b:a)
      const mayor=agarres.reduce((a,b)=>b.hueco>a.hueco?b:a)
      datos.push('hueco '+red(min.hueco)+'@'+min.t+' a '+red(mayor.hueco)+'@'+mayor.t,
        '≤2 mm '+agarres.filter(m=>m.hueco<=2).length+'/'+agarres.length)
    }
    if (cruces.length) datos.push('cruce '+cruces.length+' ('+cruces[0].t+'…'+cruces.at(-1).t+')',
      'longitud '+pico('corte')+' (reposo '+(reposo[par]?.corte??0)+')')
    if (max('aEnB').aEnB) datos.push('A en B '+pico('aEnB'))
    if (max('bEnA').bEnA) datos.push('B en A '+pico('bEnA'))
    console.log(datos.join(' | '))
  }
}

// Un diagnóstico por par, incluso con --json. Recorrer todos los clips
// antes de fallar para ver en una sola corrida qué queda por corregir.
function revisar({ nombre, cuadros }) {
  const fallos = new Map()
  for (const { t, intermedio, datos } of cuadros) {
    for (const [par, m] of Object.entries(datos)) {
      if (!m.regresion) continue
      const f = fallos.get(par) ?? { claves: 0, extras: 0, profundidad: -1 }
      if (intermedio) f.extras++
      else f.claves++
      const profundidad = Math.max(m.aEnB ?? 0, m.bEnA ?? 0)
      if (profundidad > f.profundidad || (profundidad === f.profundidad && m.corte > f.corte)) {
        Object.assign(f, { profundidad, corte: m.corte ?? 0, t })
      }
      fallos.set(par, f)
    }
  }
  for (const [par, f] of fallos) {
    const medida = f.profundidad ? 'profundidad estimada ' + f.profundidad : 'longitud de corte ' + f.corte
    console.error(nombre, par, '· claves', f.claves, '· intermedios', f.extras, '·', medida, 'mm a', red(f.t), 's')
  }
  // Cada sorbo debe acercar la bombilla al menos una vez. Se comprueba la
  // superficie de la cara, el ajuste específico del labio vive en agarre-mate.
  const sorbos = {
    'joaquin/viendo': [[7.7, 9.3], [13.6, 16]],
    'fabricio/viendo': [[7.7, 10.3]],
  }
  let ausentes = 0
  for (const [inicio, fin] of sorbos[nombre] ?? []) {
    const contacto = cuadros.some(({ t, datos }) => t >= inicio && t <= fin &&
      datos['piel.cabeza / @mate.bombilla']?.hueco <= 2)
    if (!contacto) {
      console.error(nombre, '· bombilla a más de 2 mm de la cara entre', inicio, 'y', fin, 's')
      ausentes++
    }
  }
  // Cada palma/dedo exigido debe conservar el contacto en cada muestra.
  // Un par sin medida también falla; no alcanza con el máximo de las filas
  // que llegaron a existir. Los cruces se comprueban aparte, incluso con hueco 0.
  let agarres = 0
  for (const par of agarresTermo[nombre] ?? []) {
    const hueco = c => Number.isFinite(c.datos[par]?.hueco) ? c.datos[par].hueco : Infinity
    const fuera = cuadros.filter(c => hueco(c) > 2)
    if (!fuera.length) continue
    const peor = fuera.reduce((a, b) => hueco(b) > hueco(a) ? b : a)
    const extras = fuera.filter(c => c.intermedio).length
    const medida = Number.isFinite(hueco(peor)) ? `hueco ${red(hueco(peor))} mm` : 'sin medida de hueco'
    console.error(nombre, par, '· claves', fuera.length-extras, '· intermedios', extras, '·', medida, 'a', red(peor.t), 's (máximo 2 mm)')
    agarres++
  }
  return fallos.size + ausentes + agarres
}

if (isMainThread) {
  const casos=propios.filter(c=>!filtro || c.id+'/'+c.accion===filtro)
  if (!casos.length) throw Error('Clip desconocido '+filtro)
  const informes=await Promise.all(casos.map(c=>new Promise((resolve,reject)=>{
    new Worker(new URL(import.meta.url),{ workerData:{ config, caso:c } }).once('message',resolve).once('error',reject)
  })))
  if (config.json) console.log(JSON.stringify(informes))
  else {
    console.log('mm@segundo · I izquierda, D derecha · A/B en orden de la fila · cruce indica cantidad de cuadros y primero…último')
    console.log('Hueco en agarre o cara durante el clip · cruces transversales en todo el clip · profundidad estimada por muestras interiores')
    informes.forEach(describir)
  }
  if (regresion) {
    const fallos = informes.reduce((n, informe) => n + revisar(informe), 0)
    console.error('Regresión de manos · clips', informes.length, '· fallos', fallos)
    if (fallos) process.exitCode = 1
  }
} else parentPort.postMessage(await auditar(workerData.caso))
