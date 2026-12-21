/**
 * Después de secuencias-mpfb.py, sobre los clips ya comprimidos.
 * node scripts/apoyar-pies.mjs <directorio temporal> [ruta a blender]
 * Sólo deja los clips que necesitan ajuste, en <directorio>/<quien>/.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { lector, medirClip, propios } from './pies.ts'

const [, , salida, blender = 'blender'] = process.argv
if (!salida) throw new Error('Falta el directorio temporal')
mkdirSync(salida, { recursive: true })
const io = await lector()
const cuarto = await io.read('public' + JSON.parse(readFileSync('src/scene/cuarto-publicado.json')).archivo)
const lados = ['Left', 'Right']
const huesos = ['UpLeg', 'Leg', 'Foot']

// En el café, al subir al aro llega antes el derecho (pie_sentandose).
// Durante el vuelo sólo se interviene si la suela llega a rozar el piso.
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
  const doc = await io.read('public' + caso.ruta)
  const piernas = lados.map(lado => pistas(doc, lado))
  const tiempos = piernas[0][0].getInput().getArray()
  if (piernas.flat().some(p => p.getInput() !== piernas[0][0].getInput())) throw new Error('Tiempos distintos')
  clips.push({ caso, doc, piernas, tiempos })
}

// Una parte de la suela comparte pesos con la pantorrilla. Después de cada
// solución de Blender volvemos a medir la malla deformada en Three.
for (let vuelta = 0; vuelta < 5; vuelta++) {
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
        // Al caminar la interpolación entre dos apoyos baja hasta 0,4 mm.
        const margen = camina ? 0.00065 : 0.00035
        // Cerca del aro cambia el vértice de apoyo entre dos soluciones de IK.
        const tolerancia = camina ? 0.00014 : 0.0002
        if (d === null || Math.abs(d - margen) < tolerancia) continue
        if (!Number.isFinite(d) || Math.abs(d) > 0.03) throw new Error('Revisar apoyo en ' + caso.ruta + ' a ' + t)
        pendientes.push(`${caso.ruta} ${t.toFixed(3)} ${lados[lado]} (${(d * 1000).toFixed(2)} mm)`)
        metas.push({ puntos: pie.puntos, giros: pie.giros, subir: margen - d })
        aplicar.push(giros => {
          for (const [j, pista] of piernas[lado].entries()) {
            const salida = pista.getOutput()
            const q = giros[j]
            if (salida.getElement(i, []).reduce((s, v, k) => s + v * q[k], 0) < 0) q.forEach((v, k) => q[k] = -v)
            salida.setElement(i, q)
          }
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
  await io.write(join(salida, caso.id, basename(caso.ruta)), doc)
}
