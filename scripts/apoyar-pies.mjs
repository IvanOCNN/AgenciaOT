/**
 * node scripts/apoyar-pies.mjs <directorio temporal> [ruta a blender] [circuito.glb]
 * Con la salida de circuito-cafe.mjs como tercer argumento, Three resuelve
 * la marcha y la banqueta de Fabricio con el cuerpo de public. La ruta de
 * Blender ocupa el segundo lugar, aunque en este modo no se ejecuta.
 * Sin circuito, Blender ajusta la altura de los clips propios de public.
 * Los clips ajustados quedan en <directorio temporal>/<quien>/.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { lector, medirClip, propios } from './pies.ts'

const [, , salida, blender = 'blender', circuito] = process.argv
if (!salida) throw new Error('Falta el directorio temporal')
mkdirSync(salida, { recursive: true })
const io = await lector()
const cuarto = await io.read('public' + JSON.parse(readFileSync('src/scene/cuarto-publicado.json')).archivo)
const lados = ['Left', 'Right']
const huesos = ['UpLeg', 'Leg', 'Foot']

const vertical = new Vector3(0, 1, 0)
const suave = MathUtils.smoothstep
const rad = MathUtils.degToRad
const vector = p => new Vector3(...p)
const rotacion = q => new Quaternion(...q).normalize()

// Toda la zapatilla de Fabricio sigue a Foot. Medimos el rumbo y la
// inclinación en el cuarto y guardamos el punto de apoyo en ejes de Foot.
function calzado(pie) {
  const { talon, planta, punta } = pie.huella
  const giro = rotacion(pie.giros[3])
  const eje = punta.clone().sub(talon).normalize()
  return {
    giro,
    inclinacion: Math.asin(eje.y),
    rumbo: Math.atan2(eje.x, eje.z),
    planta: planta.clone().sub(vector(pie.puntos[2])).applyQuaternion(giro.clone().invert()),
  }
}

function huella(pie, abrir = 0) {
  const tobillo = vector(pie.puntos[2])
  const { planta, talon, punta } = pie.huella
  return {
    planta: planta.clone().sub(tobillo).applyAxisAngle(vertical, abrir).add(tobillo),
    rumbo: Math.atan2(punta.x - talon.x, punta.z - talon.z) + abrir,
  }
}

// Al reflejar la ida, la cuarta huella de la vuelta queda demasiado lejos.
// Recortar sólo lo que excede el alcance al caer sobre el talón (89 mm
// del piso al tobillo en reposo), para no arrastrarla durante el apoyo.
function pisada(centro, alCaer, abrir) {
  const destino = huella(centro, abrir)
  const [cadera, rodilla, tobillo] = alCaer.puntos.map(vector)
  const largo = cadera.distanceTo(rodilla) + rodilla.distanceTo(tobillo)
  const horizontal = vector(centro.puntos[2]).sub(cadera).setY(0)
  const alcance = Math.sqrt(largo ** 2 - (cadera.y - .089) ** 2)
  const distancia = horizontal.length()
  if (distancia > alcance) destino.planta.addScaledVector(horizontal, alcance / distancia - 1)
  return destino
}

function marcha(modelo, lado) {
  const muestra = t => modelo.en(t)[lado]
  const zapato = calzado(muestra(0))
  const maquina = huella(muestra(0)), frente = huella(muestra(23.6))
  const atras = huella(muestra(24.4)), aro = huella(muestra(27))
  const vuelos = []
  function paso(inicio, fin, desde, hasta) {
    const amplitud = Math.min(1, desde.planta.distanceTo(hasta.planta) / .6)
    vuelos.push({ inicio, fin, desde, hasta, amplitud })
  }
  function paseo(inicio, primero, desde, final) {
    const ritmo = 8.5 / 16 // PASO y caidas de secuencias-mpfb.py
    for (let n = primero === lado ? 1 : 2; n <= 16; n += 2) {
      const fin = inicio + n * ritmo
      // En el pivote de salida las puntas se tocaban mirando hacia adentro.
      const abrir = n <= 2 ? rad(lado ? -15 : 15) : 0
      const hasta = n >= 15 ? final : pisada(muestra(fin + ritmo / 2), muestra(fin), abrir)
      paso(fin - ritmo * .92, fin, desde, hasta)
      desde = hasta
    }
  }
  paseo(14.8, 0, maquina, frente)
  // circuito-cafe.mjs rebobina desde 27 s al levantarse a los 35,4 s.
  const espejo = 27 + 35.4
  const retrocede = lado ? 23.99 : 23.69
  const sube = lado ? 24.62 : 24.74
  paso(retrocede, retrocede + .27, frente, atras)
  paso(espejo - retrocede - .27, espejo - retrocede, atras, frente)
  paseo(38.8, 1, frente, maquina)

  return (pie, centro, t) => orientar(pie, centro, t, zapato, trayectoria(t))

  function trayectoria(t) {
    const sentado = Math.min(t, espejo - t) - sube
    if (sentado >= 0) {
      // Levantar primero, pasar el talón sobre el caño y descargar el peso.
      const u = suave(sentado, .14, .36)
      return {
        desde: atras, hasta: aro, u, altura: .285 * suave(sentado, 0, .25),
        inclinacion: 1 - 12 * u, apoyo: suave(sentado, .30, .42),
      }
    }
    const i = vuelos.findIndex(v => t <= v.fin)
    if (i < 0) return { desde: maquina, hasta: maquina, u: 0, altura: 0, inclinacion: 1 }
    const { desde, hasta, inicio, fin, amplitud } = vuelos[i]
    const anterior = vuelos[i - 1]
    const k = (t - inicio) / (fin - inicio)
    // Rueda desde el talón hasta la planta y despega de punta. Al girar
    // en el lugar hace un paso corto. La huella sólo se mueve en vuelo.
    const entrada = anterior ? 3.5 * anterior.amplitud * (1 - suave(t - anterior.fin, 0, .14)) : 0
    return {
      desde, hasta, u: suave(k, .055, .945),
      altura: (.024 + .055 * amplitud) * Math.sin(Math.PI * Math.max(k, 0)) ** 2,
      inclinacion: 1 + entrada + amplitud * (-15 * suave(k, -.42, 0) + 18.5 * suave(k, .15, .82)),
    }
  }
}

// Respetamos el plano de flexión de la toma. Limitamos el alcance a 5 mm
// de la extensión completa para que la rodilla no se invierta al dar un paso largo.
function resolver(pie, meta, giro) {
  const [cadera, rodilla, tobillo] = pie.puntos.map(vector)
  const [pelvis, muslo, pierna] = pie.giros.map(rotacion)
  const antes = rodilla.clone().sub(cadera)
  const a = antes.length(), b = tobillo.distanceTo(rodilla)
  const eje = meta.clone().sub(cadera)
  if (eje.length() > a + b - .005) {
    const r = (a + b - .005) ** 2 - eje.x ** 2 - eje.z ** 2
    if (r <= 0) throw new Error('Tobillo fuera de alcance')
    meta.y = cadera.y - Math.sqrt(r)
    eje.subVectors(meta, cadera)
  }
  const d = eje.length()
  eje.normalize()
  const polo = antes.clone().addScaledVector(eje, -antes.dot(eje)).normalize()
  const x = (a*a - b*b + d*d) / (2*d)
  const nuevo = polo.multiplyScalar(Math.sqrt(a*a - x*x)).addScaledVector(eje, x)
  const alinear = (v, w) => new Quaternion().setFromUnitVectors(v.normalize(), w.normalize())
  pierna.premultiply(alinear(tobillo.sub(rodilla), meta.clone().sub(cadera).sub(nuevo)))
  muslo.premultiply(alinear(antes, nuevo))
  return [pelvis.invert().multiply(muslo), muslo.invert().multiply(pierna), pierna.invert().multiply(giro)]
}

function orientar(pie, centro, t, zapato, { desde, hasta, u, altura, inclinacion, apoyo }) {
  const delta = hasta.rumbo - desde.rumbo
  const rumbo = desde.rumbo + u * Math.atan2(Math.sin(delta), Math.cos(delta))
  const lateral = new Vector3(Math.cos(rumbo), 0, -Math.sin(rumbo))
  const giro = new Quaternion().setFromAxisAngle(vertical, rumbo - zapato.rumbo).multiply(zapato.giro)
  giro.premultiply(new Quaternion().setFromAxisAngle(lateral, zapato.inclinacion - rad(inclinacion)))
  const meta = desde.planta.clone().lerp(hasta.planta, u).sub(zapato.planta.clone().applyQuaternion(giro))

  // En una curva la cuerda entre las huellas pasa por la otra pierna.
  // Durante el vuelo, mantener el tobillo de su lado (ANDANDO, 10,5 cm).
  const afuera = vector(pie.puntos[0]).sub(centro).setY(0).normalize()
  const ancho = meta.clone().sub(centro).dot(afuera)
  meta.addScaledVector(afuera, Math.max(0, .105 - ancho) * Math.sin(Math.PI * u))

  // A orientación fija, mover el tobillo un milímetro sube toda la suela
  // exactamente un milímetro. Basta medir una vez, también sobre el aro.
  meta.y = vector(pie.puntos[2]).y
  const { y, sobreAro } = pie.probar(resolver(pie, meta, giro))
  if (apoyo && !Number.isFinite(sobreAro)) throw new Error('Falta el aro a los ' + t + ' s')
  const camina = (t > 14.7 && t < 23.4) || (t > 38.8 && t < 47.5)
  const margen = camina ? .0008 : .00055
  meta.y += margen + (apoyo ? MathUtils.lerp(altura - y, -sobreAro, apoyo) : altura - y)
  return resolver(pie, meta, giro).map(q => q.toArray())
}

async function ajustarCafe(caso, doc, piernas, tiempos) {
  const modelo = await medirClip(io, cuarto, caso, doc)
  if (Math.abs(modelo.duracion - 50.4) > .001) throw new Error('Se esperaba el circuito completo de café')
  const metas = lados.map((_, lado) => marcha(modelo, lado))
  for (const [i, t] of tiempos.entries()) {
    const pies = modelo.en(t)
    const centro = vector(pies[0].puntos[0]).lerp(vector(pies[1].puntos[0]), .5)
    for (const [lado, pie] of pies.entries()) {
      const giros = metas[lado](pie, centro, t)
      escribir(piernas[lado], i, giros)
    }
  }
}

function escribir(pistas, i, giros) {
  for (const [j, pista] of pistas.entries()) {
    const salida = pista.getOutput()
    const q = giros[j]
    if (salida.getElement(i, []).reduce((s, v, k) => s + v * q[k], 0) < 0) q.forEach((v, k) => q[k] = -v)
    salida.setElement(i, q)
  }
}

// Ajuste vertical de los clips publicados. Fuera de los apoyos de la
// marcha, sólo corregimos el café si la suela queda cerca del piso o del aro.
function distancia(accion, pie) {
  if (accion !== 'cafe') return pie.y - (accion === 'jugando' ? 0.096 : 0.012)
  const d = Math.min(pie.y, pie.sobreAro)
  return d < 0.005 ? d : null
}

function pistas(doc, lado) {
  const canales = doc.getRoot().listAnimations()[0].listChannels()
  return huesos.map(h => {
    const nombre = 'mixamorig:' + lado + h
    return canales.find(c => c.getTargetNode().getName() === nombre && c.getTargetPath() === 'rotation').getSampler()
  })
}

const clips = []
for (const caso of propios) {
  if (circuito && caso.accion !== 'cafe') continue
  const doc = await io.read(circuito ?? 'public' + caso.ruta)
  const piernas = lados.map(lado => pistas(doc, lado))
  const tiempos = piernas[0][0].getInput().getArray()
  if (piernas.flat().some(p => p.getInput() !== piernas[0][0].getInput())) throw new Error('Tiempos distintos')
  if (circuito) await ajustarCafe(caso, doc, piernas, tiempos)
  clips.push({ caso, doc, piernas, tiempos, cambio: Boolean(circuito) })
}

// En otros cuerpos la suela comparte pesos con la pantorrilla. Por eso
// volvemos a medir la malla en Three después de cada ajuste de Blender.
for (let vuelta = 0; !circuito && vuelta < 5; vuelta++) {
  const metas = []
  const pendientes = []
  const aplicar = []
  for (const clip of clips) {
    const { caso, doc, piernas, tiempos } = clip
    const modelo = await medirClip(io, cuarto, caso, doc)
    for (const [i, t] of tiempos.entries()) {
      const pies = modelo.en(t)
      const camina = caso.accion === 'cafe' && ((t >= 14.7 && t < 24.8) || (t > 37.6 && t < 47.6))
      for (const [lado, pie] of pies.entries()) {
        // Al suavizar el giro del tobillo, la huella de apoyo puede
        // levantarse aunque la otra pierna siga en pleno paso.
        const apoya = camina && (pie.y <= pies[1 - lado].y || pie.y < .010)
        const d = apoya ? pie.y : distancia(caso.accion, pie)
        // Reservar margen para el descenso de la suela entre claves.
        const margen = camina ? 0.00065 : 0.00035
        // Cerca del aro cambia el vértice de apoyo entre dos soluciones de IK.
        const tolerancia = camina ? 0.00014 : 0.0002
        if (d === null || Math.abs(d - margen) < tolerancia) continue
        if (!Number.isFinite(d) || Math.abs(d) > 0.03) throw new Error('Revisar apoyo en ' + caso.ruta + ' a ' + t)
        pendientes.push(`${caso.ruta} ${t.toFixed(3)} ${lados[lado]} (${(d * 1000).toFixed(2)} mm)`)
        metas.push({ puntos: pie.puntos, giros: pie.giros, subir: margen - d })
        aplicar.push(giros => {
          escribir(piernas[lado], i, giros)
          clip.cambio = true
        })
      }
    }
  }
  console.log('Apoyos por ajustar:', metas.length)
  if (!metas.length) break
  if (vuelta === 4) throw new Error('El ajuste no convergió en ' + pendientes.join(', '))
  const archivo = join(salida, 'metas.json')
  writeFileSync(archivo, JSON.stringify(metas))
  execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'scripts/apoyar-pies.py', '--', archivo], { stdio: 'inherit' })
  const soluciones = JSON.parse(readFileSync(join(salida, 'metas.giros.json')))
  aplicar.forEach((aplicarGiros, i) => aplicarGiros(soluciones[i]))
}

for (const { cambio, caso, doc } of clips) {
  if (!cambio) continue
  mkdirSync(join(salida, caso.id), { recursive: true })
  const archivo = join(salida, caso.id, basename(caso.ruta))
  await io.write(archivo, doc)
  console.log(archivo)
}
