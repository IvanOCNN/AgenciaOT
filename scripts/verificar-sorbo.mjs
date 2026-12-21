/**
 * node scripts/verificar-sorbo.mjs
 * Las referencias anatómicas están en coordenadas locales del hueso Head.
 * Sólo lee los cuerpos, props y clips publicados.
 */
import assert from 'node:assert/strict'
import { Box3, Matrix4, Quaternion, Ray, Triangle, Vector3 } from 'three'
import { preparar, verificarSorbo } from './agarre-mate.mjs'
import { lector, propios } from './pies.ts'

const io = await lector()
async function malla(nombre) {
  const doc = await io.read(`public/models/objetos/${nombre}.glb`)
  const nodos = doc.getRoot().listNodes().filter(n => n.getMesh())
  assert.equal(nodos.length, 1, nombre)
  const [nodo] = nodos
  const primitivas = nodo.getMesh().listPrimitives()
  assert.equal(primitivas.length, 1, nombre)
  const [primitiva] = primitivas
  assert.equal(primitiva.getMode(), 4)
  const mundo = new Matrix4().fromArray(nodo.getWorldMatrix())
  const posicion = primitiva.getAttribute('POSITION')
  const puntos = Array.from({ length: posicion.getCount() }, (_, i) =>
    new Vector3().fromArray(posicion.getElement(i, [])).applyMatrix4(mundo))
  return { primitiva, puntos, indices: primitiva.getIndices().getArray() }
}

function verificarDerivado(ficha, mano) {
  for (const atributo of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
    const a = ficha.primitiva.getAttribute(atributo), b = mano.primitiva.getAttribute(atributo)
    assert.equal(a.getNormalized(), b.getNormalized(), atributo)
    assert.deepEqual(a.getArray(), b.getArray(), atributo)
  }
  assert.equal(ficha.indices.length, mano.indices.length)
  for (let i = 0; i < ficha.indices.length; i += 3) {
    // Meshopt puede elegir otro primer vértice conservando cara y orientación.
    const cara = ficha.indices.subarray(i, i+3)
    const k = cara.indexOf(mano.indices[i])
    assert(k >= 0 && cara.every((_, j) => cara[(k+j)%3] === mano.indices[i+j]), 'Cara ' + i/3)
  }
  const pie = new Vector3(-.02532744, 0, .01736359)
  const vertical = new Vector3(0, 1, 0)
  for (const [i, p] of ficha.puntos.entries()) {
    const esperado = p.clone().sub(pie).applyAxisAngle(vertical, -40*Math.PI/180).multiplyScalar(.83)
    esperado.y += .006
    assert(esperado.distanceTo(mano.puntos[i]) < 1e-8, 'Transformación de la palma, vértice ' + i)
  }
  console.log('Ficha y mano:', mano.puntos.length, 'vértices y', mano.indices.length/3, 'caras coinciden')
}

// Separar las islas soldando sólo para la búsqueda las copias de las costuras UV.
function superficies({ puntos, indices }) {
  const porPosicion = new Map()
  const padre = puntos.map((p, i) => {
    const clave = p.toArray().join(',')
    if (!porPosicion.has(clave)) porPosicion.set(clave, i)
    return porPosicion.get(clave)
  })
  function raiz(i) {
    while (padre[i] !== i) i = padre[i]
    return i
  }
  for (let i = 0; i < indices.length; i++) padre[raiz(indices[i])] = raiz(indices[i-i%3])
  const islas = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    const id = raiz(indices[i])
    if (!islas.has(id)) islas.set(id, { caras: [], caja: new Box3() })
    const isla = islas.get(id)
    const cara = new Triangle(...Array.from(indices.subarray(i, i+3), j => puntos[j]))
    isla.caras.push(cara)
    for (const p of [cara.a, cara.b, cara.c]) isla.caja.expandByPoint(p)
  }
  assert.equal(islas.size, 4, 'Copa, greca, yerba y bombilla')
  const piezas = [...islas.values()].sort((a,b) => a.caja.min.y-b.caja.min.y)
  const copa = piezas[0]
  // Bajo la bombilla y por encima del pie, la superficie que cubre el eje es la yerba.
  const eje = new Ray(new Vector3(0, .15, 0), new Vector3(0, -1, 0))
  const centro = piezas.filter(p => p !== copa && p.caja.max.y < .15 &&
    p.caras.some(t => eje.intersectTriangle(t.a, t.b, t.c, false, new Vector3())))
  assert.equal(centro.length, 1, 'Falta la superficie central de yerba')
  return { copa: copa.caras, yerba: centro[0].caras }
}

// El agua es un prisma cuadrado abierto de cuatro caras. En sus propios
// ejes se puede comprobar su volumen entero contra el pie y la pared.
function prismaDelAgua({ puntos }) {
  const ejes = new Matrix4().makeRotationY(Math.PI/4)
  const vertices = puntos.map(p => p.clone().applyMatrix4(ejes))
  const caja = new Box3().setFromPoints(vertices)
  const esquinas = new Set()
  for (const p of vertices) {
    const clave = ['x','y','z'].map(k => {
      if (Math.abs(p[k]-caja.min[k]) < 1e-7) return 0
      assert(Math.abs(p[k]-caja.max[k]) < 1e-7, 'Se esperaba el prisma cuadrado del chorro')
      return 1
    })
    esquinas.add(clave.join(''))
  }
  assert.equal(esquinas.size, 8)
  return { caja, ejes }
}

function tramos(cuadros) {
  const intervalos = []
  for (const i of cuadros) {
    const ultimo = intervalos.at(-1)
    if (ultimo && ultimo[1] === i-1) ultimo[1] = i
    else intervalos.push([i,i])
  }
  return intervalos.map(par => par.map(i => (i/60).toFixed(3)).join('–')).join(', ')
}

function tapaDeBombilla({ indices, puntos }) {
  // Los últimos seis vértices forman el pico achatado. Conservar sus caras
  // reales permite medir también el centro y los cantos de la boquilla.
  const alto = Math.max(...puntos.map(p => p.y))
  const tapa = []
  for (let i = 0; i < indices.length; i += 3) {
    const vertices = Array.from(indices.subarray(i, i+3), j => puntos[j])
    if (vertices.every(p => p.y > alto-.002)) tapa.push(new Triangle(...vertices))
  }
  assert.equal(tapa.length, 4, 'Tapa hexagonal de la bombilla')
  return tapa
}

const centrosDeLabio = { joaquin: [0, 3.3, 14.06], fabricio: [0, 2.25, 14.30] }

// Recortar la piel al entorno del labio. Una misma cara grande puede
// cubrir tanto el punto de referencia como una parte del mentón.
function pielDelLabio(caras, centro, margen) {
  const recortadas = []
  for (const t of caras) {
    let poligono = [t.a,t.b,t.c]
    for (const eje of ['x','y','z']) {
      for (const signo of [-1,1]) {
        const dentro = p => margen[eje] - signo*(p[eje]-centro[eje])
        const siguiente = []
        for (let i = 0; i < poligono.length; i++) {
          const p = poligono[i], q = poligono[(i+1)%poligono.length]
          const dp = dentro(p), dq = dentro(q)
          if (dp >= 0) siguiente.push(p)
          if (dp*dq < 0) siguiente.push(p.clone().lerp(q, dp/(dp-dq)))
        }
        poligono = siguiente
      }
    }
    for (let i = 2; i < poligono.length; i++) {
      recortadas.push(new Triangle(poligono[0],poligono[i-1],poligono[i]))
    }
  }
  return recortadas
}

// Distancia entre dos triángulos, incluidos interiores, bordes y cruces.
function separacion(a, b) {
  let minimo = Infinity
  const cerca = new Vector3(), sobreRayo = new Vector3()
  for (const [t,u] of [[a,b],[b,a]]) {
    for (const [p,q] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]) {
      minimo = Math.min(minimo, p.distanceToSquared(u.closestPointToPoint(p, cerca)))
      const largo = p.distanceTo(q)
      if (!largo) continue
      const rayo = new Ray(p, q.clone().sub(p).divideScalar(largo))
      if (rayo.intersectTriangle(u.a,u.b,u.c,false,cerca) && p.distanceTo(cerca) <= largo) return 0
      for (const [s,f] of [[u.a,u.b],[u.b,u.c],[u.c,u.a]]) {
        const d = rayo.distanceSqToSegment(s,f,sobreRayo)
        if (p.distanceTo(sobreRayo) <= largo) minimo = Math.min(minimo,d)
      }
    }
  }
  return Math.sqrt(Math.max(0,minimo))
}

function verificarLabio(preparado, caso, tapa) {
  const local = new Vector3(...centrosDeLabio[caso.id])
  const vertices = new Map(tapa.flatMap(t => [t.a,t.b,t.c]).map(p => [p.toArray().join(),p]))
  const centroPico = [...vertices.values()].reduce((s,p) => s.add(p), new Vector3()).divideScalar(vertices.size)
  const cabeza = preparado.scene.getObjectByName('mixamorigHead')
  const margen = new Vector3(.006,.006,.006).divide(cabeza.getWorldScale(new Vector3()))
  const caras = pielDelLabio(preparado.caras, local, margen)
  assert(caras.length, 'Falta la piel en la referencia anatómica de ' + caso.id)
  let maxCentro = 0
  const medir = (h, mate) => {
    const referencia = h.localToWorld(local.clone())
    maxCentro = Math.max(maxCentro, referencia.distanceTo(mate.localToWorld(centroPico.clone())))
    const matriz = h.matrixWorld.clone().invert().multiply(mate.matrixWorld)
    const pico = tapa.map(t => new Triangle(...[t.a,t.b,t.c].map(p => p.clone().applyMatrix4(matriz))))
    // Head tiene escala uniforme. La distancia entre superficies se calcula
    // en su marco rígido y se devuelve en metros de escena.
    const escala = h.getWorldScale(new Vector3())
    assert(Math.max(escala.x,escala.y,escala.z)-Math.min(escala.x,escala.y,escala.z) < 1e-6)
    return Math.min(...pico.flatMap(t => caras.map(c => separacion(t,c)))) * escala.x
  }
  try {
    verificarSorbo(preparado, caso, medir)
  } finally {
    console.log(caso.id, 'distancia máxima entre centros:', (1000*maxCentro).toFixed(3), 'mm')
  }
  assert(maxCentro <= .006, caso.id + ': la boquilla sale del radio de 6 mm')
}

function verificarPostura({ mate, clip, posar }, caso) {
  // La orientación se mantiene también en las subidas, las bajadas y la
  // espera. Ver sólo el instante en que toca el labio ocultaría un vuelco.
  posar(0)
  const inicial = mate.getWorldQuaternion(new Quaternion()).normalize()
  const arriba = new Vector3(0, 1, 0)
  assert(arriba.clone().applyQuaternion(inicial).angleTo(arriba) < .0001, 'Copa inclinada en reposo')
  const giro = new Quaternion()
  for (let i = 0; i <= Math.ceil(clip.duration*60); i++) {
    posar(Math.min(clip.duration, i/60))
    mate.getWorldQuaternion(giro).normalize()
    assert(inicial.angleTo(giro) < .0001, `${caso.id}: el mate gira en ${i/60} s`)
  }
}

function verificarCebada({ mate, chorro, clip, posar }, caso, superficies, prisma) {
  for (const pista of ['prop_mate.position', 'prop_mate.quaternion', 'prop_chorro.position',
    'prop_chorro.quaternion', 'prop_chorro.scale']) {
    assert(clip.tracks.some(t => t.name === pista), 'Falta ' + pista)
  }
  const extension = [], formado = [], corte = [], sinContacto = [], cruces = [], fueraDeCebada = []
  const triangulo = new Triangle()
  const impacto = new Vector3()
  for (let i = 0; i <= Math.floor(clip.duration*60); i++) {
    posar(i/60)
    // El clip guarda el chorro dentro del termo con escala uniforme 0,001
    // (cuantizada). Incluir el primer y último intermedio donde se despliega.
    if (Math.max(...chorro.scale.toArray()) <= .00101) continue
    if (i/60 < 3.15 || i/60 > 5.15) fueraDeCebada.push(i)
    // Meseta exigida en los clips publicados, independiente del resultado
    // geométrico: 97 muestras, de 3,333 a 4,933 s inclusive.
    const fase = i < 200 ? extension : i > 296 ? corte : formado
    fase.push(i)
    const alMate = mate.matrixWorld.clone().invert().multiply(chorro.matrixWorld)
    const alPrisma = prisma.ejes.clone().multiply(alMate.clone().invert())
    const inicio = new Vector3(0, prisma.caja.max.y, 0).applyMatrix4(alMate)
    const fin = new Vector3(0, prisma.caja.min.y, 0).applyMatrix4(alMate)
    const rayo = new Ray(inicio, fin.clone().sub(inicio).normalize())
    const largo = inicio.distanceTo(fin)
    const toca = superficies.yerba.some(t => rayo.intersectTriangle(t.a,t.b,t.c,false,impacto) &&
      inicio.distanceTo(impacto) <= largo)
    if (!toca && fase === formado) sinContacto.push(i)
    const atraviesa = superficies.copa.some(t => {
      triangulo.copy(t)
      for (const p of [triangulo.a, triangulo.b, triangulo.c]) p.applyMatrix4(alPrisma)
      return prisma.caja.intersectsTriangle(triangulo)
    })
    if (atraviesa) cruces.push(i)
  }
  console.log(`${caso.id}: extensión ${extension.length}, formado ${formado.length-sinContacto.length}/97 en yerba, corte ${corte.length}; ${cruces.length} cruces en todo el cebado`)
  assert(extension.length && corte.length && formado.length === 97 && !sinContacto.length &&
    !cruces.length && !fueraDeCebada.length,
    `${caso.id}: sin contacto con yerba [${tramos(sinContacto)}] s; cruces de fondo/pared [${tramos(cruces)}] s; activo fuera del cebado [${tramos(fueraDeCebada)}] s`)
}

const mano = await malla('prop-mate')
verificarDerivado(await malla('mate-equipo'), mano)
const superficiesMate = superficies(mano)
const tapa = tapaDeBombilla(mano)
const agua = prismaDelAgua(await malla('prop-chorro'))
const casos = propios.filter(c => c.accion === 'viendo')
assert.deepEqual(casos.map(c => c.id).sort(), ['fabricio','joaquin'])
for (const caso of casos) {
  const preparado = await preparar(io, 'public', caso)
  for (const comprobar of [() => verificarPostura(preparado, caso),
    () => verificarLabio(preparado, caso, tapa),
    () => verificarCebada(preparado, caso, superficiesMate, agua)]) {
    try { comprobar() } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
