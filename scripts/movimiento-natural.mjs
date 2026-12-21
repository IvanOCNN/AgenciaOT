/**
 * node scripts/movimiento-natural.mjs public/models/poses blender/salida/mov-prueba
 * Entrada y salida son raíces de poses, con una carpeta por integrante.
 * Usar siempre los originales como entrada. No sobrescribe archivos existentes.
 */
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve, sep } from 'node:path'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { lector, propios } from './pies.ts'

// Segundos de secuencias-mpfb.py. Cada mirada tiene inicio, llegada, salida,
// fin y tres ángulos en grados (mentón, giro, inclinación). Dejamos la subida,
// el sorbo y la bajada completos con la pose de boca original.
const gestos = {
  'ivan/trabajar': {
    duracion: 5,
    aire: [[0, 1.85, 5, 1]],
    miradas: [
      [0.14, 0.48, 0.77, 1.22, 1, -3.2, -0.7],
      [1.5, 1.89, 2.14, 2.7, 5.2, 1.4, 0.4], // comprueba el teclado
      [2.91, 3.48, 3.95, 4.8, -2.6, 4.4, 2.1], // relee durante la pausa
    ],
  },
  'nilo/jugando': {
    duracion: 5,
    aire: [[0, 1.4, 3.4, 0.8], [3.56, 3.98, 5, 0.55]],
    miradas: [
      [0.1, 0.52, 0.7, 1.13, 0.7, 3.6, -1.8],
      [1.15, 1.39, 1.58, 1.95, 1.6, -2.8, 0.6],
      [2.21, 2.69, 2.85, 3.5, 0.8, -3.8, 2.4],
      [3.53, 3.74, 3.79, 4.45, -3.6, 1.3, -1.5], // respingo tras el choque
      [4.12, 4.36, 4.49, 4.93, 1.5, 1.9, 0],
    ],
  },
  'joaquin/viendo': {
    duracion: 26,
    aire: [[0, 1.9, 5.8, 0.85], [10.55, 11.35, 12.72, 0.5],
      [17.3, 18.96, 21.3, 1], [21.3, 23.05, 26, 0.85]],
    miradas: [
      [0.28, 0.99, 1.4, 2.3, 1.7, 5, 1],
      [2.7, 3.32, 4.72, 5.45, 2.5, -1.4, -1.2],
      [10.65, 11.28, 11.78, 12.57, -1.5, -4, 1.3],
      [17.5, 18.2, 18.44, 19.1, 3.3, 0, -1.2],
      [19.45, 20.43, 21.89, 23.04, -2, 8, 2.6], // mira al costado entre cebadas
      [23.5, 24.21, 24.52, 25.68, 0.8, -3.2, -1.4],
    ],
  },
  'fabricio/viendo': {
    duracion: 14,
    aire: [[0, 1.64, 5.9, 0.95], [11.9, 12.7, 14, 0.55]],
    miradas: [
      [0.25, 0.76, 1.1, 1.85, -1.4, -4, -1],
      [2, 2.72, 3.4, 4.1, 1.5, 3.4, -1.5],
      [4.62, 5.13, 5.4, 6.24, 2.3, -1.3, 0.8],
      [11.96, 12.58, 13.12, 13.89, -1.8, 4.8, 1.7],
    ],
  },
  'fabricio/cafe': {
    duracion: 35.4,
    aire: [[0, 1.6, 4.28, 0.7], [4.28, 5.91, 8.6, 1], [8.6, 10.1, 13, 0.7],
      [13, 14.94, 17.1, 0.85], [17.1, 18.47, 20.8, 0.72], [20.8, 22, 23.9, 0.67],
      [23.9, 25, 27, 0.73], [31.1, 32.74, 35.4, 1]],
    miradas: [
      [0.22, 0.86, 1.17, 1.9, 1.4, -2.8, 0.7],
      [3.82, 4.22, 4.61, 5.2, -2.2, -1.5, 0],
      [5.55, 6.36, 7.39, 8.3, 3, 2, 2.3], // sigue el café
      [8.66, 9.35, 9.58, 10.29, 0.5, -4, 0],
      [11.3, 11.94, 12.73, 13.62, 1.8, 0, -1.8],
      [16, 16.6, 16.85, 17.76, 3.4, 1, 0.5],
      [19.85, 20.53, 20.8, 21.68, -1.3, 3, -1.4],
      [23.1, 23.73, 24.2, 25.1, 2.4, -3.5, 0],
      [31.3, 31.78, 32.06, 32.7, 2.5, 0, -1.2],
      [32.56, 33.37, 34.15, 35.27, -1.6, -6, 1.7],
    ],
  },
}

// Velocidad y aceleración nulas en las puntas, también al volver al bucle.
function pulso(t, inicio, llega, sale, fin) {
  return MathUtils.smootherstep(t, inicio, llega) - MathUtils.smootherstep(t, sale, fin)
}

const rad = MathUtils.degToRad
const giro = (x, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(rad(x), rad(y), rad(z), 'YXZ'))
const leer = (pista, i) => new Quaternion().fromArray(pista.getElement(i, [])).normalize()

function animar(doc, clave) {
  const { duracion, aire, miradas } = gestos[clave]
  const [clip] = doc.getRoot().listAnimations()
  assert.equal(clip.getExtras().bucle ?? 0, clave === 'fabricio/cafe' ? 27 : 0)
  const canales = clip.listChannels().filter(c => c.getTargetPath() === 'rotation')
  const canal = nombre => canales.find(c => c.getTargetNode().getName() === 'mixamorig:' + nombre)
  const reloj = canal('Head').getSampler().getInput()
  const tiempos = reloj.getArray()
  assert(Math.abs(tiempos.at(-1) - duracion) < 0.0001, clave)
  const pista = nombre => {
    const s = canal(nombre).getSampler()
    assert.deepEqual(s.getInput().getArray(), tiempos)
    assert.equal(s.getInterpolation(), 'LINEAR')
    return s.getOutput()
  }
  const cuello = pista('Neck'), cabeza = pista('Head')
  const lumbar = pista('Spine'), medio = pista('Spine1'), pecho = pista('Spine2')
  const largo = nombre => new Vector3().fromArray(canal(nombre).getTargetNode().getTranslation()).length()
  const proporcion = largo('Spine1') / largo('Spine2')
  for (const [i, t] of tiempos.entries()) {
    const a = aire.reduce((s, [de, pico, fin, fuerza]) => s + fuerza * pulso(t, de, pico, pico, fin), 0)
    if (a) {
      // El sitio descarta las traslaciones salvo la cadera. Arqueamos la
      // columna compensando por longitud y devolvemos al pecho su orientación
      // antes de los hombros para minimizar el desplazamiento de las manos.
      const abre = giro(0.28 * a), recoge = giro(-0.28 * a * proporcion)
      lumbar.setElement(i, leer(lumbar, i).multiply(abre).toArray())
      medio.setElement(i, leer(medio, i).premultiply(abre.invert()).multiply(recoge).toArray())
      pecho.setElement(i, leer(pecho, i).premultiply(recoge.invert()).toArray())
    }
    let x = 0, y = 0, z = 0
    for (const [de, llega, sale, fin, menton, lado, inclina] of miradas) {
      const peso = pulso(t, de, llega, sale, fin)
      x += peso * menton
      y += peso * lado
      z += peso * inclina
    }
    if (a || x || y || z) {
      cuello.setElement(i, leer(cuello, i).multiply(giro(0.35 * x - 0.85 * a, 0.35 * y, 0.35 * z)).toArray())
      cabeza.setElement(i, leer(cabeza, i).multiply(giro(0.65 * x + 0.4 * a, 0.65 * y, 0.65 * z)).toArray())
    }
    // Acercar la boca al pocillo sin inclinarlo ni cambiar la mirada.
    if (clave === 'fabricio/cafe' && t > 28.25 && t < 30.65) {
      const acerca = giro(6 * pulso(t, 28.25, 28.8, 30.1, 30.65))
      cuello.setElement(i, leer(cuello, i).multiply(acerca).toArray())
      cabeza.setElement(i, leer(cabeza, i).premultiply(acerca.invert()).toArray())
    }
  }

  if (clave === 'fabricio/cafe') manoLibre(pista, tiempos)
  if (clave === 'ivan/trabajar') teclear(pista, tiempos, 'Right')
  if (clave === 'ivan/trabajar' || clave === 'nilo/jugando') teclear(pista, tiempos, 'Left')
  if (clave.endsWith('/viendo')) {
    // El pico de velocidad de la muñeca cae entre 5,53 y 5,57 s.
    // Estirar el tiempo localmente para toda la toma, incluidos mate, termo y agua.
    // La derivada se mantiene positiva y los extremos del clip quedan intactos.
    const relojes = new Set(clip.listSamplers().map(s => s.getInput()))
    for (const reloj of relojes) {
      for (let i = 0; i < reloj.getCount(); i++) {
        const t = reloj.getScalar(i)
        const d = t - 5.55
        reloj.setScalar(i, t + .48 * d * Math.exp(-((d / .39) ** 2)))
      }
    }
  }
}

// Sólo mientras camina con la derecha suelta. La pose del muslo da
// la dirección de extensión de cada falange en este rig.
function manoLibre(pista, tiempos) {
  // Al girar para sentarse, despejar la mano del pantalón desde el hombro.
  // Eje local perpendicular al brazo y a la normal del muslo en el cuadro 667.
  const brazo = pista('RightArm')
  const eje = new Vector3(-.73, .32, -.60).normalize()
  const alSentarse = new Vector3(-.64, .75, .18).normalize()
  for (const [i, t] of tiempos.entries()) {
    const paso = rad(.72) * pulso(t, 16.83, 17.18, 17.28, 17.63)
      + rad(2.1) * pulso(t, 19.75, 20.36, 20.94, 21.52)
    const giro = rad(2.75) * pulso(t, 21.48, 22.05, 22.36, 22.96)
    // El índice pasa junto a la rodilla justo antes de apoyar el antebrazo.
    const apoyo = rad(7) * pulso(t, 24.29, 24.78, 24.89, 25.36)
    if (paso || giro || apoyo) {
      const q = new Quaternion().setFromAxisAngle(apoyo ? alSentarse : eje, paso + giro + apoyo)
      brazo.setElement(i, leer(brazo, i).multiply(q).toArray())
    }
  }
  for (const [j, dedo] of ['Index', 'Middle', 'Ring', 'Pinky'].entries()) {
    for (const n of [1, 2]) {
      const p = pista('RightHand' + dedo + n)
      const relajado = leer(p, tiempos.length - 1)
      for (const [i, t] of tiempos.entries()) {
        const u = t - j * 0.065
        const k = 0.31 * pulso(u, 16.3, 17, 17.28, 18.53) + 0.22 * pulso(u, 20.3, 21.11, 21.22, 22.77)
        if (k) p.setElement(i, leer(p, i).slerp(relajado, k).toArray())
      }
    }
  }
}

function apoyoDe(p) {
  const frecuencias = new Map()
  for (let i = 0; i < p.getCount(); i++) {
    const clave = p.getElement(i, []).join(',')
    const veces = (frecuencias.get(clave) ?? 0) + 1
    if (veces > p.getCount() / 2) return leer(p, i)
    frecuencias.set(clave, veces)
  }
  throw new Error('El dedo ya no tiene una posición de apoyo mayoritaria')
}

// Acentuar sólo levantadas existentes, sin tocar el mouse ni los pulgares.
function teclear(pista, tiempos, lado) {
  for (const dedo of ['Index', 'Middle', 'Ring']) {
    const p = pista(lado + 'Hand' + dedo + '1')
    const apoyo = apoyoDe(p)
    for (const [i, t] of tiempos.entries()) {
      const q = leer(p, i)
      if (q.angleTo(apoyo) < rad(0.1)) continue
      const k = pulso(t, 0, 0.5, 4.4, 5) * (0.21 + 0.12 * Math.sin(2 * Math.PI * t / 1.7))
      if (k) p.setElement(i, q.slerp(apoyo, -k).toArray())
    }
  }
}

const [, , entrada, salida] = process.argv
if (!entrada || !salida) throw new Error('Uso: node scripts/movimiento-natural.mjs <poses> <salida>')
const destino = resolve(salida)
assert(destino !== resolve(entrada) && !(destino + sep).toLowerCase().startsWith((resolve('public') + sep).toLowerCase()),
  'Elegí una salida distinta y fuera de public')
const io = await lector()
for (const { id, accion, ruta } of propios) {
  const archivo = join(id, basename(ruta))
  const doc = await io.read(join(entrada, archivo))
  animar(doc, id + '/' + accion)
  const bytes = await io.writeBinary(doc)
  await mkdir(join(destino, id), { recursive: true })
  await writeFile(join(destino, archivo), bytes, { flag: 'wx' })
  console.log(archivo, bytes.length, 'bytes')
}
