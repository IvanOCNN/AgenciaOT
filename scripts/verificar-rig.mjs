/**
 * ¿Este personaje riggeado sirve para la escena?
 *
 * Responde lo único que no se puede ver mirando el archivo: si las poses que ya
 * tenemos se le van a aplicar. Un rig con otros nombres de hueso abre igual, se
 * ve igual y recién falla en pantalla — la gente entra en reposo y los objetos
 * quedan flotando en el origen.
 *
 *   node scripts/verificar-rig.mjs public/models/fabricio-v3/fabricio-idle.fbx
 */
import { readFileSync, existsSync } from 'node:fs'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { Box3, Vector3 } from 'three'

// Una imagen que nunca carga: los FBX con la textura adentro (los v3) piden una.
const imagenMuda = () => ({ addEventListener() {}, removeEventListener() {}, setAttribute() {}, style: {} })
globalThis.document ??= { createElement: () => ({ getContext: () => null }), createElementNS: imagenMuda }

/** De dónde se saca qué huesos hacen falta: de una pose de verdad, no de una lista. */
const POSE_REFERENCIA = 'origen/modelos/poses/pose-tipeando.fbx'

/** Los que busca CharacterModel para colgar el mate, la taza y el teléfono. */
const MANOS = ['mixamorigLeftHand', 'mixamorigRightHand']

/**
 * Cuánta malla se llevan los dedos, en por ciento del personaje.
 *
 * **Va en porcentaje y no en vértices** porque el FBX que sale de Mixamo viene
 * sin soldar —tres vértices por cara, cada triángulo suelto— y el .glb sí está
 * soldado. Los mismos dedos dan 919 vértices en uno y 5.532 en el otro, así que
 * un umbral absoluto sólo sirve para el formato con el que se lo calibró. La
 * proporción, en cambio, se mueve menos de un punto entre los dos.
 *
 * Medido sobre los cuatro el 2026-09-19: Fabricio 11,3%, que son manos con los
 * cinco dedos separados; Iván 6,0% y Joaquín 6,1%, que tienen los cinco pero con
 * membrana hasta media falange y el meñique corto; Nilo 5,6%, que es una
 * manopla. El número no reemplaza mirar la mano —para eso está ver-manos.py—
 * pero separa una mano de un guante sin abrir nada.
 */
const DEDOS_BIEN = 9
const DEDOS_POBRES = 7

/** Presupuesto por personaje, de specs/rendimiento.md. */
const MAX_TRIANGULOS = 65_000

const archivos = process.argv.slice(2)
if (!archivos.length) {
  console.error('uso: node scripts/verificar-rig.mjs <personaje.fbx> [...]')
  process.exit(1)
}

const cargar = (ruta) => {
  const b = readFileSync(ruta)
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}

/** Los huesos que las pistas de una pose van a buscar. */
function huesosQuePideLaPose() {
  if (!existsSync(POSE_REFERENCIA)) return null
  const clip = cargar(POSE_REFERENCIA).animations[0]
  if (!clip) return null
  return [...new Set(clip.tracks.map((t) => t.name.split('.')[0]))]
}

const pedidos = huesosQuePideLaPose()

for (const archivo of archivos) {
  if (!existsSync(archivo)) {
    console.log(`\n${archivo}\n  no existe`)
    continue
  }

  const raiz = cargar(archivo)
  const huesos = []
  const mallas = []
  raiz.traverse((o) => {
    if (o.isBone) huesos.push(o.name)
    if (o.isMesh && o.geometry?.getAttribute('position')) mallas.push(o)
  })

  const tris = mallas.reduce((s, m) => {
    const g = m.geometry
    return s + (g.getIndex() ? g.getIndex().count : g.getAttribute('position').count) / 3
  }, 0)
  const tam = new Box3().setFromObject(raiz).getSize(new Vector3())

  console.log(`\n${archivo}`)
  console.log(`  ${mallas.length} malla(s), ${Math.round(tris).toLocaleString('es')} triángulos, alto ${tam.y.toFixed(1)}`)
  console.log(`  ${huesos.length} huesos`)

  const problemas = []
  const avisos = []

  // 1. Las manos, que es de donde cuelgan los objetos.
  const faltanManos = MANOS.filter((h) => !huesos.includes(h))
  if (faltanManos.length)
    problemas.push(
      `sin ${faltanManos.join(' ni ')}: el mate, la taza y el teléfono van a quedar flotando ` +
        `(CharacterModel los busca por ese nombre exacto)`,
    )

  // 2. Los dedos, que es de lo que se trata cada pose.
  const dedos = huesos.filter((h) => /Index|Thumb|Pinky|Middle|Ring/i.test(h))
  if (dedos.length < 30)
    problemas.push(`${dedos.length} huesos de dedos, hacen falta 30: las poses son todas de manos`)

  // 3. Lo que decide si las poses se aplican.
  if (pedidos) {
    const faltan = pedidos.filter((h) => !huesos.includes(h))
    const porcentaje = Math.round(((pedidos.length - faltan.length) / pedidos.length) * 100)
    console.log(`  ${pedidos.length - faltan.length} de ${pedidos.length} huesos que piden las poses (${porcentaje}%)`)
    if (faltan.length)
      problemas.push(
        `faltan ${faltan.length} huesos de los que usan las poses. Los clips de ` +
          `public/models/poses/ no se van a aplicar y la gente entra en reposo.\n` +
          `     Los primeros: ${faltan.slice(0, 6).join(', ')}${faltan.length > 6 ? '…' : ''}`,
      )
  } else {
    avisos.push(`sin ${POSE_REFERENCIA}, no se pudo comparar contra las poses`)
  }

  // 4. Presupuesto y LOD.
  if (tris > MAX_TRIANGULOS) avisos.push(`${Math.round(tris)} triángulos, sobre el presupuesto de ${MAX_TRIANGULOS}`)
  if (mallas.length > 1)
    avisos.push(
      `${mallas.length} mallas: si son LOD del mismo cuerpo se dibujan todas superpuestas. ` +
        `Dejar visible sólo la más fina`,
    )

  // 5. La geometría de los dedos, que es lo que el esqueleto no puede salvar.
  //
  // Un rig correcto sobre una mano fusionada sigue dando una manopla: los
  // huesos están, se mueven, y la piel es una masa. Eso fue exactamente lo que
  // nos pasó y no se ve en ningún conteo de huesos. Lo que se cuenta acá es
  // cuántos vértices manda cada dedo, que sí distingue una mano de un guante.
  const fina = mallas
    .filter((m) => m.isSkinnedMesh && m.skeleton)
    .sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count)[0]

  if (fina) {
    const indices = fina.geometry.getAttribute('skinIndex')
    const pesos = fina.geometry.getAttribute('skinWeight')
    const nombres = fina.skeleton.bones.map((b) => b.name)
    const cuenta = { Left: 0, Right: 0 }

    for (let v = 0; v < indices.count; v++) {
      let mejor = -1
      let mayor = 0
      for (let k = 0; k < 4; k++) {
        const p = pesos.getComponent(v, k)
        if (p > mayor) {
          mayor = p
          mejor = indices.getComponent(v, k)
        }
      }
      if (mayor <= 0.5) continue
      const hueso = nombres[mejor] ?? ''
      if (!/(Index|Middle|Ring|Pinky|Thumb)[123]$/.test(hueso)) continue
      if (hueso.includes('Left')) cuenta.Left++
      else if (hueso.includes('Right')) cuenta.Right++
    }

    const total = fina.geometry.getAttribute('position').count
    const parte = ((cuenta.Left + cuenta.Right) / total) * 100
    console.log(
      `  dedos con geometría propia: ${parte.toFixed(1)}% de la malla ` +
        `(${cuenta.Left} vértices la izquierda, ${cuenta.Right} la derecha)`,
    )
    if (parte < DEDOS_POBRES)
      problemas.push(
        `los dedos son el ${parte.toFixed(1)}% de la malla y hacen falta ${DEDOS_BIEN}%: están ` +
          `fusionados. Un esqueleto correcto no los separa — hay que regenerar el modelo en Rodin, ` +
          `no re-riggearlo`,
      )
    else if (parte < DEDOS_BIEN)
      avisos.push(
        `los dedos son el ${parte.toFixed(1)}% de la malla, contra ${DEDOS_BIEN}% de referencia: ` +
          `probablemente tengan membrana entre ellos y el meñique corto. Se nota de cerca, tecleando`,
      )
  } else {
    avisos.push('la malla no trae pesos de hueso, no se pudo medir la geometría de los dedos')
  }

  for (const p of problemas) console.log(`  ✗ ${p}`)
  for (const a of avisos) console.log(`  ! ${a}`)
  if (!problemas.length) console.log(`  ✔ sirve${avisos.length ? ', con los avisos de arriba' : ''}`)
}
