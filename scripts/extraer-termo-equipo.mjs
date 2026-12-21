/**
 * node scripts/extraer-termo-equipo.mjs <cuarto-publicado.json> <carpeta-candidata> [cuarto-original.glb] [kaneki.json]
 *
 * Actualiza el cuarto ya publicado sin hornear, cuantizar ni pasar por
 * gltf-transform.write. El BIN original queda íntegro; se anexan el índice
 * sin termo, sus caras sueltas y la deformación local de la bombilla.
 * La textura de stickers se aplica en el sitio sobre TEXCOORD_1 y
 * _TERMO_PARED. El atlas continúa en TEXCOORD_0.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { Quaternion, Vector3 } from 'three'
import { leerPeluche } from './kaneki-cuarto.mjs'
import { objetoPorId } from '../src/data/objetos.ts'
import perfilBombilla from './propios/cafe/bombilla.json' with { type: 'json' }

const [, , rutaManifiesto, salida, rutaOriginal, rutaPeluche] = process.argv
assert(rutaManifiesto && salida, 'Uso: node scripts/extraer-termo-equipo.mjs <manifiesto> <salida>')
assert(!(resolve(salida) + sep).toLowerCase().startsWith((resolve('public') + sep).toLowerCase()), 'Usar una salida candidata')
const manifiesto = JSON.parse(await readFile(rutaManifiesto, 'utf8'))
const entrada = rutaOriginal ?? join('public', manifiesto.archivo)
const original = await readFile(entrada)
assert.equal(original.readUInt32LE(0), 0x46546c67)
assert.equal(original.readUInt32LE(4), 2)
const largoJson = original.readUInt32LE(12)
assert.equal(original.readUInt32LE(16), 0x4e4f534a)
assert.equal(original.readUInt32LE(24 + largoJson), 0x004e4942)
const gltf = JSON.parse(original.subarray(20, 20 + largoJson))
const bin = original.subarray(28 + largoJson, 28 + largoJson + original.readUInt32LE(20 + largoJson))
assert.equal(gltf.buffers[0].byteLength, bin.length)
assert(gltf.buffers[1].extensions.EXT_meshopt_compression.fallback)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])

const alinear = n => Math.ceil(n / 4) * 4
const bloques = [bin]
let largo = bin.length
const decodificados = new Map()
const componentes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const bytes = { 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const lectura = { 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }

function leerVista(i) {
  if (decodificados.has(i)) return decodificados.get(i)
  const vista = gltf.bufferViews[i]
  const e = vista.extensions?.EXT_meshopt_compression
  let datos
  if (e) {
    assert.equal(e.buffer, 0)
    datos = Buffer.alloc(vista.byteLength)
    MeshoptDecoder.decodeGltfBuffer(datos, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset+e.byteLength), e.mode, e.filter ?? 'NONE')
  } else {
    assert.equal(vista.buffer, 0)
    datos = bin.subarray(vista.byteOffset ?? 0, (vista.byteOffset ?? 0)+vista.byteLength)
  }
  decodificados.set(i, datos)
  return datos
}

function leerAccessor(i) {
  const a = gltf.accessors[i]
  const vista = gltf.bufferViews[a.bufferView]
  const datos = leerVista(a.bufferView)
  const paso = vista.byteStride ?? bytes[a.componentType]*componentes[a.type]
  const desde = a.byteOffset ?? 0
  const fila = j => datos.subarray(desde+j*paso, desde+(j+1)*paso)
  const valor = (j,k=0) => datos[lectura[a.componentType]](desde+j*paso+k*bytes[a.componentType])
  return { a, datos, paso, desde, fila, valor }
}

function anexar(datos) {
  const inicio = alinear(largo)
  if (inicio > largo) bloques.push(Buffer.alloc(inicio-largo))
  bloques.push(Buffer.from(datos))
  largo = inicio + datos.length
  return inicio
}

/** Se codifica sólo un flujo nuevo. La parte antigua del BIN no se altera. */
function vistaComprimida(datos, count, paso, mode) {
  const comprimido = MeshoptEncoder.encodeGltfBuffer(datos, count, paso, mode)
  const comprobacion = Buffer.alloc(datos.length)
  MeshoptDecoder.decodeGltfBuffer(comprobacion, count, paso, comprimido, mode, 'NONE')
  if (mode === 'ATTRIBUTES') assert(comprobacion.equals(datos))
  else {
    // Meshopt puede rotar cíclicamente los tres índices de un triángulo.
    // Conserva sus posiciones, orientación y orden de triángulos.
    const leer = paso === 4 ? 'readUInt32LE' : 'readUInt16LE'
    for (let i = 0; i < count; i+=3) {
      const a = [0,1,2].map(k => datos[leer]((i+k)*paso))
      const b = [0,1,2].map(k => comprobacion[leer]((i+k)*paso))
      assert([0,1,2].some(k => a.every((x,j)=>x===b[(j+k)%3])), 'Índices alterados')
    }
  }
  const fallback = alinear(gltf.buffers[1].byteLength)
  gltf.buffers[1].byteLength = fallback + datos.length
  const indice = gltf.bufferViews.push({
    buffer: 1, byteOffset: fallback, byteLength: datos.length,
    target: mode === 'ATTRIBUTES' ? 34962 : 34963,
    ...(mode === 'ATTRIBUTES' ? { byteStride: paso } : {}),
    extensions: { EXT_meshopt_compression: {
      buffer: 0, byteOffset: anexar(comprimido), byteLength: comprimido.length,
      count, byteStride: paso, mode,
    } },
  }) - 1
  return indice
}

function limites(datos, count, paso, tipo, dimensiones) {
  const min = Array(dimensiones).fill(Infinity), max = Array(dimensiones).fill(-Infinity)
  for (let i=0;i<count;i++) for (let j=0;j<dimensiones;j++) {
    const v = datos[lectura[tipo]](i*paso+j*bytes[tipo])
    min[j] = Math.min(min[j],v)
    max[j] = Math.max(max[j],v)
  }
  return { min, max }
}

function atributo(datos, paso, a, count, posicion = false) {
  const nuevo = { ...a, count, byteOffset: 0, bufferView: vistaComprimida(datos, count, paso, 'ATTRIBUTES') }
  if (posicion) Object.assign(nuevo, limites(datos,count,paso,a.componentType,3))
  return gltf.accessors.push(nuevo)-1
}

function indice(lista, corto) {
  const paso = corto ? 2 : 4
  const datos = Buffer.alloc(lista.length*paso)
  for (const [i,x] of lista.entries()) datos[corto?'writeUInt16LE':'writeUInt32LE'](x,i*paso)
  return gltf.accessors.push({
    type:'SCALAR', componentType:corto?5123:5125, count:lista.length, normalized:false, byteOffset:0,
    bufferView:vistaComprimida(datos,lista.length,paso,'TRIANGLES'),
  })-1
}

function geometria(nombre) {
  const nodo = gltf.nodes.find(n=>n.name===nombre)
  assert(nodo && nodo.mesh!==undefined && !nodo.rotation && nodo.scale?.every(x=>x===nodo.scale[0]), nombre)
  const malla = gltf.meshes[nodo.mesh]
  assert.equal(malla.primitives.length,1)
  const prim = malla.primitives[0]
  const pos = leerAccessor(prim.attributes.POSITION)
  assert(pos.a.normalized && pos.a.componentType===5122)
  const indices = leerAccessor(prim.indices)
  const lista = Array.from({length:indices.a.count},(_,i)=>indices.valor(i))
  const puntos = Array.from({length:pos.a.count},(_,i)=>new Vector3(...[0,1,2].map(k=>Math.max(-1,pos.valor(i,k)/32767)*nodo.scale[k]+nodo.translation[k])))
  return { nodo,malla,prim,pos,lista,puntos }
}

// El intervalo se reconoce por la caja en metros, no por numeración interna
// de meshopt. Las cuatro piezas ocupan componentes enteros del objeto.
const props = geometria('cuarto_props')
const termoIndices = [], resto = []
const dentro = p => p.x>.55 && p.x<.641 && p.y>.739 && p.y<1.084 && p.z>-.816 && p.z<-.703
for (let i=0;i<props.lista.length;i+=3) {
  const cara=props.lista.slice(i,i+3)
  ;(cara.every(j=>dentro(props.puntos[j]))?termoIndices:resto).push(...cara)
}
assert.equal(termoIndices.length,1288*3,'Cambió la selección del termo')
const verticesTermo = new Set(termoIndices)
assert.equal(verticesTermo.size,1377)
assert(!resto.some(i=>verticesTermo.has(i)), 'La selección comparte vértices con otro objeto')
assert.equal(termoIndices.length+resto.length,props.lista.length)
props.prim.indices=indice(resto,false)

// Eje de la pieza fuente mate_2_termo, en metros del estudio, medido al
// armar el cuarto. La costura del estampado está girada hacia atrás:
// Equipo mira aproximadamente a -20° del eje del asa.
const eje = new Vector3(.5959,.74,-.7711)
const giro = Math.PI/6
const costura = 135*Math.PI/180
const vertical = new Vector3(0,1,0)
const local = p=>p.clone().sub(eje).applyAxisAngle(vertical,-giro)
const locales = new Map([...verticesTermo].map(i=>[i,local(props.puntos[i])]))
const min = new Vector3(Infinity,Infinity,Infinity), max = new Vector3(-Infinity,-Infinity,-Infinity)
for (const p of locales.values()) { min.min(p);max.max(p) }
const caja = max.clone().sub(min)
const origen = min.clone().add(max).multiplyScalar(.5)
origen.y = 0
const ancla = origen.clone().applyAxisAngle(vertical,giro).add(eje)

// Se duplican solamente los vértices de la pieza extraída que comparten una
// arista entre la pared impresa y el hombro, o entre los dos lados de la
// costura. Cada duplicado conserva exactamente los cuatro atributos del atlas.
const filas = [], uv = [], pared = [], nuevosIndices = [], claves = new Map()
let carasPared = 0
for (let i=0;i<termoIndices.length;i+=3) {
  const ids=termoIndices.slice(i,i+3), pts=ids.map(j=>locales.get(j))
  const ys=pts.map(p=>p.y)
  const esPared=Math.max(...ys)>.265 && Math.min(...ys)<.005 && pts.every(p=>Math.abs(Math.hypot(p.x,p.z)-.043)<.0006)
  const us=pts.map(p=>{
    const a=(Math.atan2(p.x,p.z)-costura)/(2*Math.PI)
    const u=(a+2)%1
    return Math.min(u,1-u)<.002 ? 0 : u
  })
  if (esPared) {
    carasPared++
    if (Math.max(...us)-Math.min(...us)>.5) for (let j=0;j<3;j++) if(us[j]<.5)us[j]+=1
    assert(Math.max(...us)-Math.min(...us)<.05,'Costura del estampado')
  }
  for (const [j,id] of ids.entries()) {
    const u=esPared?us[j]:.5
    const v=esPared?Math.max(0,Math.min(1,(.2661-pts[j].y)/.270)):.96
    const clave=[id,Number(esPared),Math.round(u*65535)].join('/')
    if (!claves.has(clave)) {
      claves.set(clave,filas.length)
      filas.push(id);uv.push([u,v]);pared.push(Number(esPared))
    }
    nuevosIndices.push(claves.get(clave))
  }
}
assert.equal(carasPared,48)
const atributos = {}
for (const [nombre,id] of Object.entries(props.prim.attributes)) {
  const a=leerAccessor(id)
  const datos=Buffer.concat(filas.map(i=>a.fila(i)))
  atributos[nombre]=atributo(datos,a.paso,a.a,filas.length,nombre==='POSITION')
}
const datosUv=Buffer.alloc(4*filas.length), datosPared=Buffer.alloc(4*filas.length)
for (const [i,p] of uv.entries()) {
  datosUv.writeUInt16LE(Math.round(p[0]*65535),i*4)
  datosUv.writeUInt16LE(Math.round(p[1]*65535),i*4+2)
  datosPared.writeUInt8(pared[i],i*4)
}
atributos.TEXCOORD_1=atributo(datosUv,4,{type:'VEC2',componentType:5123,normalized:true},filas.length)
atributos._TERMO_PARED=atributo(datosPared,4,{type:'SCALAR',componentType:5121,normalized:false},filas.length)
const meshTermo=gltf.meshes.push({name:'suelto_termo_equipo',primitives:[{
  attributes:atributos,mode:4,material:props.prim.material,indices:indice(nuevosIndices,true),
}]})-1
const datosTermo={
  origenCilindro:eje.toArray(), ancla:ancla.toArray(), caja:caja.toArray(), giro,
  radio:.043, piso:.74, costuraStickerGrados:135, canalSticker:1, atributoPared:'_termo_pared',
  colorParedLineal:[.034,.035,.038],
  // El material props ya trae el color de la pared multiplicado por luz/AO.
  // Dividir ese color en las caras de la pared antes de aplicar el estampado.
}
const nodoTermo=gltf.nodes.push({
  name:'suelto_termo_equipo',mesh:meshTermo,translation:props.nodo.translation,scale:props.nodo.scale,
  extras:{ot_suelto_mano:false,ot_termo_equipo:datosTermo},
})-1
const nodoAncla=gltf.nodes.push({
  name:'ancla_termo_equipo',translation:ancla.toArray(),
  rotation:new Quaternion().setFromAxisAngle(vertical,giro).toArray(),
  extras:{ot_eje_cilindro:origen.clone().negate().toArray(),ot_costura_sticker_grados:135},
})-1
gltf.scenes[gltf.scene??0].nodes.push(nodoTermo,nodoAncla)

// La bombilla es una isla de 80 triángulos y 150 vértices. Se corrigen los
// anillos del tubo en su propia sección; los colores, índices y UV no cambian.
const mate=geometria('suelto_mate_equipo')
const inicioBombilla=1320*3
assert.equal(mate.lista.length,1400*3)
const idsBombilla=new Set(mate.lista.slice(inicioBombilla))
assert.equal(idsBombilla.size,150)
assert(!mate.lista.slice(0,inicioBombilla).some(i=>idsBombilla.has(i)))
assert([...idsBombilla].some(i=>mate.puntos[i].y>.98))
const cuerpoIds=new Set(mate.lista.slice(0,952*3))
const cajaCuerpoMin=new Vector3(Infinity,Infinity,Infinity), cajaCuerpoMax=new Vector3(-Infinity,-Infinity,-Infinity)
for(const i of cuerpoIds){cajaCuerpoMin.min(mate.puntos[i]);cajaCuerpoMax.max(mate.puntos[i])}
const centroMate=cajaCuerpoMin.clone().add(cajaCuerpoMax).multiplyScalar(.5)
centroMate.y=cajaCuerpoMin.y
// El centro de la copa no incluye el extremo de la vieja bombilla.
const fichaMate = objetoPorId('mate-equipo')
const baseMate = new Vector3(...fichaMate.lugar)
assert(Math.abs(centroMate.y - baseMate.y) < .0001)
const anclaMate = gltf.nodes.push({
  name: fichaMate.ancla, translation: baseMate.toArray(),
  rotation: new Quaternion().setFromAxisAngle(vertical, fichaMate.giro).toArray(),
}) - 1
gltf.scenes[gltf.scene ?? 0].nodes.push(anclaMate)
const direccion=new Vector3(Math.cos(220*Math.PI/180),0,-Math.sin(220*Math.PI/180)).applyAxisAngle(vertical,giro)
const anterior=[[.024,.077],[.0505,.1275],[.078,.1795],[.097,.2155],[.107,.232],[.118,.244],[.130,.251]]
// El mismo perfil de Blender que usa mate-inspeccion.py en la ficha.
const camino=pares=>pares.map(([r,h])=>centroMate.clone().addScaledVector(direccion,r).addScaledVector(vertical,h))
const a=camino(anterior), b=camino(perfilBombilla)
const tangente=(c,i)=>c[Math.min(i+1,c.length-1)].clone().sub(c[Math.max(0,i-1)]).normalize()
const giros=a.map((_,i)=>new Quaternion().setFromUnitVectors(tangente(a,i),tangente(b,i)))
const normal=leerAccessor(mate.prim.attributes.NORMAL)
const posiciones=Buffer.from(mate.pos.datos), normales=Buffer.from(normal.datos)
let maxRadio=0
for(const i of idsBombilla){
  const p=mate.puntos[i]
  const anillo=a.reduce((mejor,c,j)=>p.distanceToSquared(c)<p.distanceToSquared(a[mejor])?j:mejor,0)
  assert(p.distanceTo(a[anillo])<.0075,'Vértice fuera de los anillos originales')
  const corregido=p.clone().sub(a[anillo]).applyQuaternion(giros[anillo]).add(b[anillo])
  const n=new Vector3(...[0,1,2].map(k=>Math.max(-1,normal.valor(i,k)/32767))).applyQuaternion(giros[anillo]).normalize()
  for(const k of [0,1,2]){
    const valor=Math.round((corregido.getComponent(k)-mate.nodo.translation[k])/mate.nodo.scale[k]*32767)
    assert(Math.abs(valor)<=32767)
    posiciones.writeInt16LE(valor,mate.pos.desde+i*mate.pos.paso+k*2)
    normales.writeInt16LE(Math.round(n.getComponent(k)*32767),normal.desde+i*normal.paso+k*2)
  }
  if(corregido.y-centroMate.y<=.124)maxRadio=Math.max(maxRadio,Math.hypot(corregido.x-centroMate.x,corregido.z-centroMate.z))
}
assert(maxRadio<.0478,'La bombilla sale de la virola')
for(let i=0;i<mate.pos.a.count;i++)if(!idsBombilla.has(i)){
  assert(posiciones.subarray(i*mate.pos.paso,(i+1)*mate.pos.paso).equals(mate.pos.fila(i)))
  assert(normales.subarray(i*normal.paso,(i+1)*normal.paso).equals(normal.fila(i)))
}
mate.prim.attributes.POSITION=atributo(posiciones,mate.pos.paso,mate.pos.a,mate.pos.a.count,true)
mate.prim.attributes.NORMAL=atributo(normales,normal.paso,normal.a,normal.a.count)

// En Equipo el termo tapaba la copa y capturaba su clic. Correr toda
// la pieza suelta sobre la madera mantiene la virola y el pie unidos.
const trasladoMate = baseMate.clone().sub(centroMate)
mate.nodo.translation = new Vector3(...mate.nodo.translation).add(trasladoMate).toArray()

// El peluche comparte con los demás objetos del estante el material de luz
// por vértice. Se anexa al horneado sin recodificar los atlas del estudio.
if (rutaPeluche) {
  const { vertices, normales, luz: colores, uv, indices, ficha, mapa, base } = await leerPeluche(rutaPeluche)
  // El horneado de referencia tiene la cabeza de Suzanne con su pedestal.
  // Reutilizar su hueco y sus índices evita renumerar nodos y mallas.
  const ancla = gltf.nodes.find(n => n.name === 'ancla_suzanne')
  const pieza = gltf.nodes.find(n => n.name === 'suelto_suzanne')
  assert(ancla && pieza && gltf.nodes.filter(n => n.mesh === pieza.mesh).length === 1)
  assert(new Vector3(...ancla.translation).distanceTo(new Vector3(...base.translation)) < .001)
  assert(!gltf.nodes.some(n => n.name === ficha.ancla))
  const cantidad = vertices.length
  assert(cantidad > 0 && cantidad < 65536 && normales.length === cantidad && colores.length === cantidad && uv.length === cantidad)
  assert(indices.length && indices.length % 3 === 0 && indices.every(i => Number.isInteger(i) && i >= 0 && i < cantidad))

  // Cada fila ocupa un múltiplo de cuatro bytes para meshopt. La escala
  // uniforme del nodo devuelve las posiciones normalizadas a metros.
  const escala = Math.max(...vertices.flat().map(Math.abs))
  const posiciones = Buffer.alloc(8 * cantidad)
  const direcciones = Buffer.alloc(8 * cantidad)
  const luz = Buffer.alloc(8 * cantidad)
  const texeles = Buffer.alloc(4 * cantidad)
  for (let i = 0; i < cantidad; i++) {
    for (let k = 0; k < 2; k++) texeles.writeUInt16LE(Math.round(uv[i][k] * 65535), 4*i + 2*k)
    for (let k = 0; k < 3; k++) {
      const p = vertices[i][k] / escala, n = normales[i][k], c = colores[i][k]
      assert(Math.abs(p) <= 1 && Math.abs(n) <= 1.00001 && c >= 0 && c <= 1)
      posiciones.writeInt16LE(Math.round(p * 32767), 8*i + 2*k)
      direcciones.writeInt16LE(Math.round(n * 32767), 8*i + 2*k)
      luz.writeUInt16LE(Math.round(c * 65535), 8*i + 2*k)
    }
  }
  const vec3 = { type: 'VEC3', componentType: 5122, normalized: true }
  const attributes = {
    POSITION: atributo(posiciones, 8, vec3, cantidad, true),
    NORMAL: atributo(direcciones, 8, vec3, cantidad),
    TEXCOORD_0: atributo(texeles, 4, { type: 'VEC2', componentType: 5123, normalized: true }, cantidad),
    COLOR_0: atributo(luz, 8, { ...vec3, componentType: 5123 }, cantidad),
  }
  // Separar el tejido de la luz conserva los ojos y los pespuntes incluso
  // al simplificar la malla. El atlas de 512 se reserva para la inspección.
  const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: anexar(mapa), byteLength: mapa.length }) - 1
  const source = gltf.images.push({ name: 'bordado', mimeType: 'image/png', bufferView }) - 1
  const index = gltf.textures.push({ source }) - 1
  const material = gltf.materials.push({
    name: 'suelto_bordado', pbrMetallicRoughness: { baseColorTexture: { index }, metallicFactor: 0 },
  }) - 1
  const name = 'suelto_' + ficha.id
  gltf.meshes[pieza.mesh] = {
    name, primitives: [{ attributes, mode: 4, material, indices: indice(indices, true) }],
  }
  Object.assign(pieza, base, { name, scale: Array(3).fill(escala * ficha.aumento) })
  Object.assign(ancla, base, { name: ficha.ancla })
  console.log('Peluche', cantidad, 'vértices y', indices.length / 3, 'triángulos')
}

// Exportar el BIN original intacto más los nuevos flujos. Los atlas, los
// atributos de todos los demás nodos y sus extensiones conservan sus bytes.
if(largo%4)bloques.push(Buffer.alloc(4-largo%4))
const nuevoBin=Buffer.concat(bloques)
assert(nuevoBin.subarray(0,bin.length).equals(bin))
gltf.buffers[0].byteLength=nuevoBin.length
const json=Buffer.from(JSON.stringify(gltf))
const relleno=Buffer.alloc(alinear(json.length)-json.length,0x20)
const cabecera=Buffer.alloc(12), chunkJson=Buffer.alloc(8), chunkBin=Buffer.alloc(8)
cabecera.writeUInt32LE(0x46546c67,0);cabecera.writeUInt32LE(2,4)
cabecera.writeUInt32LE(12+8+json.length+relleno.length+8+nuevoBin.length,8)
chunkJson.writeUInt32LE(json.length+relleno.length,0);chunkJson.writeUInt32LE(0x4e4f534a,4)
chunkBin.writeUInt32LE(nuevoBin.length,0);chunkBin.writeUInt32LE(0x004e4942,4)
const candidato=Buffer.concat([cabecera,chunkJson,json,relleno,chunkBin,nuevoBin])
const hash=createHash('sha256').update(candidato).digest('hex').slice(0,10)
const nombre='cuarto.'+hash+'.glb'
await mkdir(salida,{recursive:true})
await writeFile(join(salida,nombre),candidato,{flag:'wx'})
await writeFile(join(salida,'cuarto-publicado.json'),JSON.stringify({...manifiesto,archivo:'/models/escena/'+nombre},null,2)+'\n',{flag:'wx'})
await writeFile(join(salida,'termo-equipo.json'),JSON.stringify(datosTermo,null,2)+'\n',{flag:'wx'})
// Muestra de geometría real para validar la bombilla con BVH en Blender.
const mallaMate={
  vertices:mate.puntos.map((p,i)=>idsBombilla.has(i)?[0,1,2].map(k=>Math.max(-1,posiciones.readInt16LE(i*mate.pos.paso+k*2)/32767)*mate.nodo.scale[k]+mate.nodo.translation[k]):p.clone().add(trasladoMate).toArray()),
  cuerpo:mate.lista.slice(0,952*3),yerba:mate.lista.slice(1240*3,1320*3),bombilla:mate.lista.slice(inicioBombilla),
}
await writeFile(join(salida,'validacion-mate.json'),JSON.stringify(mallaMate),{flag:'wx'})
console.log(nombre, candidato.length, 'bytes; incremento', candidato.length-original.length)
console.log('Termo:',termoIndices.length/3,'triángulos,',carasPared,'caras impresas,',filas.length,'vértices; datos',datosTermo)
console.log('Mate:',idsBombilla.size,'vértices de la bombilla; radio máximo a la altura de la virola', (maxRadio*1000).toFixed(2),'mm')
