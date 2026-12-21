// node scripts/circuito-cafe.mjs <salida de agarre-cafe.glb> <circuito.glb>
// Terminar con apoyar-pies.mjs sobre las suelas de los cuerpos publicados.
import assert from 'node:assert/strict'
import { Quaternion, Vector3, MathUtils } from 'three'
import { lector } from './pies.ts'

const [, , entrada, salida] = process.argv
assert(entrada && salida && entrada !== salida)
const io = await lector()
const doc = await io.read(entrada)
const [clip] = doc.getRoot().listAnimations()
assert.equal(clip.getExtras().bucle, 27)
const canales = clip.listChannels()
const reloj = canales[0].getSampler().getInput()
assert.equal(reloj.getCount(), 1063)
const clave = n => n.getName().replace('mixamorig:', '')
const huesos = new Map(doc.getRoot().listNodes().map(n => [clave(n), n]))
const pistas = new Map(canales.filter(c => c.getSampler().getInput() === reloj)
  .map(c => [clave(c.getTargetNode()) + '.' + c.getTargetPath(), c.getSampler().getOutput()]))
const Q = () => new Quaternion()
const V = () => new Vector3()
const giro = (eje, a) => Q().setFromAxisAngle(eje, a)
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
const base = giro(X, Math.PI / 2)
const fase = MathUtils.smootherstep
const mezclar = (a, b, k) => a.isQuaternion ? a.clone().slerp(b, k) : a.clone().lerp(b, k)
const f = s => Math.round(30 * s)
const lados = ['Left', 'Right']

function pose(i) {
  const p = {}
  for (const [nombre, pista] of pistas) {
    const valor = pista.getElement(i, [])
    p[nombre] = valor.length === 4 ? Q().fromArray(valor).normalize() : V().fromArray(valor)
  }
  return p
}

function mundo(p, nombre) {
  const n = huesos.get(nombre)
  const rot = p[nombre + '.rotation']
  if (nombre === 'Hips') return {
    pos: p['Hips.translation'].clone().applyQuaternion(base).multiplyScalar(.01),
    q: base.clone().multiply(rot),
  }
  const padre = mundo(p, clave(n.getParentNode()))
  return {
    pos: V().fromArray(n.getTranslation()).multiplyScalar(.01).applyQuaternion(padre.q).add(padre.pos),
    q: padre.q.multiply(rot),
  }
}

// IK de dos segmentos. Conservar el plano de la rodilla al mover el tobillo
// y dar al zapato un giro independiente del que hace la pantorrilla.
function resolver(p, padre, [primero, segundo, extremo], meta, orientacion, polo) {
  const [muslo, rodilla, pie] = [primero, segundo, extremo].map(n => mundo(p, n))
  const eje = meta.clone().sub(muslo.pos)
  const a = muslo.pos.distanceTo(rodilla.pos), b = rodilla.pos.distanceTo(pie.pos)
  const d = Math.min(eje.length(), a + b - .00001)
  eje.normalize()
  const frente = polo.clone().sub(muslo.pos)
  frente.addScaledVector(eje, -frente.dot(eje)).normalize()
  const x = (a*a - b*b + d*d) / (2*d)
  const nueva = muslo.pos.clone().addScaledVector(eje, x).addScaledVector(frente, Math.sqrt(a*a - x*x))
  const alinear = (a, b, c, d) => Q().setFromUnitVectors(b.clone().sub(a).normalize(), d.clone().sub(c).normalize())
  const giroMuslo = alinear(muslo.pos, rodilla.pos, muslo.pos, nueva).multiply(muslo.q)
  const giroPierna = alinear(rodilla.pos, pie.pos, nueva, meta).multiply(rodilla.q)
  p[primero + '.rotation'] = mundo(p, padre).q.invert().multiply(giroMuslo)
  p[segundo + '.rotation'] = giroMuslo.invert().multiply(giroPierna)
  p[extremo + '.rotation'] = giroPierna.invert().multiply(orientacion)
}

function pierna(p, lado, meta, orientacion, polo) {
  resolver(p, 'Hips', ['UpLeg', 'Leg', 'Foot'].map(h => lado + h), meta, orientacion, polo)
}

function mano(p, lado, delta) {
  if (delta.lengthSq() < 1e-12) return
  const muneca = mundo(p, lado + 'Hand')
  const codo = mundo(p, lado + 'ForeArm').pos
  resolver(p, lado + 'Shoulder', ['Arm', 'ForeArm', 'Hand'].map(h => lado + h),
    muneca.pos.add(delta), muneca.q, codo)
}

// Abrir el brazo libre durante el balanceo sin estirar la cadena del codo.
function separar(p, a) {
  if (!a) return
  const hombro = mundo(p, 'RightShoulder').q
  const eje = new Vector3(0, 0, 1).applyQuaternion(giro(Y, rumbo(p))).applyQuaternion(hombro.invert())
  p['RightArm.rotation'].premultiply(giro(eje, -a))
}

function sentarse(p, t) {
  mano(p, 'Right', new Vector3(0, .009 * fase(t, 26, 26.6), 0))
  for (const lado of lados) {
    const inicio = lado === 'Left' ? 24.83 : 24.71
    const k = fase(t, inicio, inicio + .42)
    if (!k) continue
    const pie = mundo(p, lado + 'Foot')
    const polo = mundo(p, lado + 'Leg').pos
    // Evitar que los dedos queden apuntando al techo en la banqueta.
    const meta = pie.pos.clone().addScaledVector(new Vector3(0, .006, -.030), k)
    const orientacion = giro(X, -.39 * k).multiply(pie.q)
    pierna(p, lado, meta, orientacion, polo)
    p[lado + 'ToeBase.rotation'].slerp(inicial[lado + 'ToeBase.rotation'], k)
  }
}

// El pocillo se lleva con la izquierda durante la vuelta. Tomar la
// transformación relativa a la mano, incluso en la transición al asa.
function llevar(p, desde) {
  const antes = mundo(desde, 'LeftHand')
  const ahora = mundo(p, 'LeftHand')
  const cambio = ahora.q.multiply(antes.q.invert())
  p['prop_taza.translation'] = desde['prop_taza.translation'].clone().sub(antes.pos).applyQuaternion(cambio).add(ahora.pos)
  p['prop_taza.rotation'] = cambio.multiply(desde['prop_taza.rotation'])
}

function vaciar(p, k = 1) {
  for (const bebida of ['prop_cafe', 'prop_cortado']) {
    p[bebida + '.scale'].lerp(inicial[bebida + '.scale'], k)
    const q = p['prop_taza.rotation']
    p[bebida + '.rotation'] = q.clone()
    p[bebida + '.translation'].lerp(new Vector3(0, .013, 0).applyQuaternion(q).add(p['prop_taza.translation']), k)
  }
}

const inicial = pose(0)
const dePie = pose(f(23.6))
const llega = pose(f(2.8))
const salidaZ = mundo(inicial, 'Hips').pos.z
const frente = mundo(dePie, 'Hips').pos

// Reflejar el recorrido sobre el eje transversal de la isla. Cada paso
// avanza de frente y la huella izquierda da la derecha del regreso.
// La máquina y la banqueta no están a la misma distancia del pasillo.
function volver(v) {
  const a = fase(v.x, .05, 1.24)
  return new Vector3(v.x + .031 * a + frente.x * (1 - a) * (v.z > -1 ? 1 : -1), v.y, salidaZ + frente.z - v.z)
}
function rumbo(p) {
  const l = mundo(p,'LeftUpLeg').pos.sub(mundo(p,'RightUpLeg').pos)
  return Math.atan2(-l.z, l.x)
}
function regreso(t) {
  const ida = pose(f(t))
  const p = pose(f(t))
  const k = fase(t, 14.8, 15.05), fin = fase(t, 22.95, 23.6)
  const cadera = mundo(ida, 'Hips')
  const izq = rumbo(ida)
  const vuelta = giro(Y, Math.PI - 2 * izq)
  p['Hips.translation'] = volver(cadera.pos).multiplyScalar(100).applyQuaternion(base.clone().invert())
  p['Hips.rotation'] = base.clone().invert().multiply(vuelta).multiply(cadera.q)
  for (const lado of lados) {
    const otro = lado === 'Left' ? 'Right' : 'Left'
    const viejo = mundo(ida, otro + 'Foot')
    const polo = volver(mundo(ida, otro + 'Leg').pos)
    // Aplicar al calzado de este lado el giro del paso opuesto respecto del reposo.
    const delta = viejo.q.multiply(mundo(inicial, otro + 'Foot').q.invert())
    const orientacion = new Quaternion(-delta.x, -delta.y, delta.z, delta.w)
      .multiply(mundo(dePie, lado + 'Foot').q)
    pierna(p, lado, volver(viejo.pos), orientacion, polo)
    p[lado + 'ToeBase.rotation'] = dePie[lado + 'ToeBase.rotation']
  }
  for (const nombre of Object.keys(p)) {
    if (nombre.startsWith('prop_')) {
      p[nombre] = dePie[nombre].clone()
      continue
    }
    const abajo = /Hips|Leg|Foot|ToeBase/.test(nombre)
    const u = abajo ? k : fase(t, 15.85, 16.5)
    const v = abajo ? fin : fase(t, 22.05, 23.55)
    p[nombre] = mezclar(mezclar(dePie[nombre], p[nombre], u), llega[nombre], v)
  }
  // El brazo libre oscila al exterior de la rodilla. Retraer la mano
  // mientras levanta el codo para acercarse por encima de la bandeja.
  // Entre heladera e isla se recoge el codo, pasada la esquina
  // vuelve a abrirse para dejar libre el paso de la rodilla.
  const pasillo = fase(t, 17.64, 18.4) * (1 - fase(t, 19.57, 20.1))
  // El tablero todavía queda al lado de la mano al doblar la esquina.
  // Sólo abrir de nuevo cuando el brazo pasó el límite de la tapa.
  const salidaIsla = .025 * fase(t, 19.05, 19.31) * (1 - fase(t, 19.54, 19.92))
  separar(p, (.14 - .102 * pasillo + salidaIsla) * fase(t, 14.8, 15.15) * (1 - fase(t, 21.95, 22.55)))
  const retirar = fase(t, 22.3, 22.92) * (1 - fase(t, 23.12, 23.6))
  mano(p, 'Right', new Vector3(0, .048, -.185).multiplyScalar(retirar))
  // Antes de girar, levantar el pocillo para librar el mango.
  const recoger = fase(t, 21.2, 22.05) * (1 - fase(t, 22.5, 23.32))
  mano(p, 'Left', new Vector3(.035, .132, -.018).multiplyScalar(recoger))
  llevar(p, dePie)
  vaciar(p)
  return p
}

// Mientras cae el café, la izquierda acompaña el cambio de peso. El codo
// cuelga debajo del hombro. Usar poses vecinas en el espacio del hombro
// permite que la mano acompañe la mirada sin torcer la sisa de la musculosa.
const suelta = pose(f(5.73))
const recogida = pose(f(5.27))
const alcanza = pose(f(8.67))
const brazo = Object.keys(suelta).filter(n => /^Left(Arm|ForeArm|Hand.*)\.rotation$/.test(n))
function esperarCafe(p, t) {
  if (t < 5.8 || t > 8.67) return
  const balanceo = .19 * fase(t, 5.82, 6.64) - .14 * fase(t, 6.9, 7.76)
  const levantar = fase(t, 7.91, 8.67)
  const peso = fase(t, 5.8, 5.95) * (1 - fase(t, 8.59, 8.67))
  for (const n of brazo) {
    const reposo = mezclar(suelta[n], recogida[n], balanceo)
    p[n] = mezclar(p[n], mezclar(reposo, alcanza[n], levantar), peso)
  }
}

const cuadros = Array.from({ length: reloj.getCount() }, (_, i) => {
  const p = pose(i)
  const t = i / 30
  // La nueva pisada adelanta el muslo al pasar frente a la heladera.
  // Abrir desde el primer paso del pasillo hasta dejar atrás la isla.
  separar(p, .04 * fase(t, 16, 16.55) * (1 - fase(t, 19, 20.25)))
  esperarCafe(p, t)
  sentarse(p, t)
  if (i >= f(29.2)) vaciar(p, fase(i / 30, 29.2, 30.15))
  return p
})
// Apoyarse en la barra de la banqueta para ponerse de pie.
for (let i = f(27) - 1; i >= f(23.6); i--) {
  const p = pose(i)
  sentarse(p, i / 30)
  vaciar(p)
  cuadros.push(p)
}
for (let i = f(14.8) + 1; i <= f(23.6); i++) cuadros.push(regreso(i / 30))
// Destrabar el portafiltro antes de preparar el próximo café.
for (let i = f(2.8) - 1; i >= 0; i--) cuadros.push(pose(i))

// Al cambiar de pierna guía las poses antiguas cambiaban de golpe la
// torsión del muslo. Mezclar los giros a ambos lados del paso y resolver
// de nuevo el tobillo sobre la misma huella. La suela se calibra al final.
for (const inicio of [f(14.8), f(38.8)]) {
  for (const lado of lados) {
    const fin = inicio + f(8.8)
    const estado = cuadros.slice(inicio, fin + 1).map(p => ({
      pie: mundo(p, lado + 'Foot'), rodilla: mundo(p, lado + 'Leg').pos,
      giros: ['UpLeg', 'Leg'].map(h => p[lado + h + '.rotation']),
    }))
    for (let i = 4; i < estado.length - 4; i++) {
      const p = cuadros[inicio + i]
      const centro = estado[i]
      const polo = V(), q = Q(), giros = [Q(), Q()]
      let total = 0
      for (let j = -4; j <= 4; j++) {
        const muestra = estado[i+j]
        const peso = 5 - Math.abs(j)
        total += peso
        polo.lerp(muestra.rodilla, peso / total)
        q.slerp(muestra.pie.q, peso / total)
        giros.forEach((g,k) => g.slerp(muestra.giros[k], peso / total))
      }
      p[lado + 'UpLeg.rotation'] = giros[0]
      p[lado + 'Leg.rotation'] = giros[1]
      pierna(p, lado, centro.pie.pos, q, polo)
    }
  }
}

// El plano de contacto de la rejilla está por encima de su origen.
// Corregir a la vez el recipiente, su contenido y el puño que lo lleva.
for (const [i,p] of cuadros.entries()) {
  const t = i / 30
  const apoyo = fase(t, 2.85, 3.48) * (1 - fase(t, 14.83, 15.8))
  const alza = .00335 * apoyo
  // En la salida y entrada de la rejilla el asa queda entre la palma
  // y el borde metálico. Despejar ambos durante el deslizamiento.
  const paso = fase(t, 10.23, 10.33) * (1 - fase(t, 10.44, 10.55)) +
    fase(t, 14.05, 14.16) * (1 - fase(t, 14.27, 14.37))
  p['prop_lechera.translation'].x += .00005 * paso
  p['prop_lechera.translation'].y += .0023 + .00105 * apoyo - .0001 * paso
  for (const nombre of ['taza', 'cafe', 'cortado', 'chorro_leche']) {
    p['prop_' + nombre + '.translation'].y += alza
  }
  mano(p, 'Left', new Vector3(0, alza * (1 - fase(t, 4.55, 5.22) + fase(t, 8.08, 8.68)), 0))
  mano(p, 'Right', new Vector3(0, alza * fase(t, 9.24, 9.67), 0))
}

const tiempos = new Float32Array(cuadros.length)
tiempos.set(reloj.getArray())
for (let i = reloj.getCount(); i < tiempos.length; i++) tiempos[i] = i / 30
reloj.setArray(tiempos)
for (const c of canales) {
  const s = c.getSampler()
  if (s.getInput() !== reloj) {
    assert.equal(s.getInput().getCount(), 2)
    s.getInput().setScalar(1, tiempos.at(-1))
  }
}
for (const [n, pista] of pistas) {
  const original = pista.getArray()
  pista.setArray(new original.constructor(cuadros.length * pista.getElementSize()))
  for (const [i, p] of cuadros.entries()) {
    const v = p[n]
    if (v.isQuaternion && i && v.dot(cuadros[i-1][n]) < 0) v.fromArray(v.toArray().map(x => -x))
    pista.setElement(i, v.toArray())
  }
}
clip.setExtras({ bucle: 0 })
await io.write(salida, doc)
console.log(cuadros.length, 'cuadros,', tiempos.at(-1), 's')
