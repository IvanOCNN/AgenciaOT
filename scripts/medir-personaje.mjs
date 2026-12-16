/**
 * Medir un personaje FBX sin abrir el navegador.
 *
 * Dice lo único que importa antes de meterlo en la escena: cuántos triángulos
 * tiene, qué tan alto es, si el esqueleto trae dedos y qué animaciones incluye.
 *
 * Los dedos son la razón principal de que exista. Mixamo ofrece cuatro niveles
 * de esqueleto y solo el de 65 huesos tiene las cinco manos completas; los otros
 * bajan a pulgar+índice, solo índice, o ninguno. Desde afuera los archivos se
 * ven iguales, y el error recién aparece en pantalla.
 *
 *   node scripts/medir-personaje.mjs public/models/fabricio-v2/fabricio-idle.fbx
 */
import { readFileSync } from 'node:fs'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { Box3, Vector3 } from 'three'

const archivos = process.argv.slice(2)
if (!archivos.length) {
  console.error('uso: node scripts/medir-personaje.mjs <archivo.fbx> [...]')
  process.exit(1)
}

// El FBXLoader de three toca document/Image solo si hay texturas embebidas.
// Con estos archivos no pasa, pero conviene no romper si algún día pasa.
globalThis.document ??= { createElement: () => ({ getContext: () => null }) }

const loader = new FBXLoader()

for (const archivo of archivos) {
  const buffer = readFileSync(archivo)
  const grupo = loader.parse(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    '',
  )

  let triangulos = 0
  let mallas = 0
  const huesos = new Set()

  grupo.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      mallas++
      const g = o.geometry
      triangulos += g.index ? g.index.count / 3 : g.attributes.position.count / 3
    }
    if (o.isBone) huesos.add(o.name)
  })

  // Mixamo nombra los dedos mixamorigLeftHandIndex1, ...Thumb2, etc.
  const dedos = [...huesos].filter((n) => /Hand(Thumb|Index|Middle|Ring|Pinky)/i.test(n))
  const porDedo = new Set(dedos.map((n) => n.replace(/^.*Hand/, '').replace(/\d+$/, '')))

  const caja = new Box3().setFromObject(grupo)
  const tam = caja.getSize(new Vector3())

  console.log(`\n${archivo}`)
  console.log(`  ${mallas} malla(s), ${triangulos.toLocaleString('es-AR')} triángulos`)
  console.log(`  alto ${tam.y.toFixed(1)} (ancho ${tam.x.toFixed(1)}, fondo ${tam.z.toFixed(1)})`)
  console.log(`  ${huesos.size} huesos · ${dedos.length} de dedos · ${[...porDedo].sort().join(', ') || 'ninguno'}`)
  if (huesos.size) {
    const nivel =
      porDedo.size === 5 ? '65 (cinco dedos) ✔' :
      porDedo.size === 2 ? '41 (pulgar + índice)' :
      porDedo.size === 1 ? '33 (solo índice)' : '25 (sin dedos)'
    console.log(`  esqueleto Mixamo ~${nivel}`)
  }
  const clips = grupo.animations ?? []
  console.log(`  ${clips.length} animación(es)${clips.length ? ':' : ''}`)
  for (const c of clips) console.log(`    "${c.name}"  ${c.duration.toFixed(2)}s  ${c.tracks.length} pistas`)
}
