/**
 * Saca de cada personaje la malla desnuda que AccuRig necesita para riggear.
 *
 * AccuRig no acepta un modelo que ya viene riggeado: quiere una malla estática,
 * en pose A o T, sin esqueleto ni animación. Lo que tenemos es lo contrario —
 * los FBX de `origen/modelos/` ya pasaron por Mixamo y traen 65 huesos y un
 * clip— así que hay que devolverlos a ese estado.
 *
 * La geometría de una malla con piel **ya está en la pose de bind**: la
 * animación la deforma en la GPU, no en el buffer. O sea que exportar los
 * vértices tal como están da la T-pose de Mixamo, que es justo lo que se sube.
 *
 *   node scripts/preparar-accurig.mjs
 *
 * Deja todo en `origen/accurig/<nombre>/`. Ver el README que se genera al lado.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { Box3, Mesh, Vector3 } from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import sharp from 'sharp'
// Los cuerpos de antes: los .fbx de Mixamo son de los v3 y del v2.
import { equipo as team } from '../src/data/team.ts'

globalThis.document ??= { createElement: () => ({ getContext: () => null }) }

const SALIDA = 'origen/accurig'

/**
 * Los LOD de Rodin: sólo el más fino va a AccuRig.
 *
 * El .fbx de Rodin trae el cuerpo entero cinco veces, cada uno la mitad del
 * anterior. Subirlos todos le daría a AccuRig cinco cuerpos superpuestos.
 */
const MEJOR_LOD = 'model_LOD0'

/** De dónde sale cada uno: el .fbx original, no el .glb que sirve la web. */
function fuente(m) {
  const carpeta = m.modelPath.split('/').slice(0, -1).pop()
  const archivo = m.modelPath.split('/').pop().replace(/\.glb$/i, '.fbx')
  return `origen/modelos/${carpeta}/${archivo}`
}

/** La malla del cuerpo, con las matrices del árbol ya aplicadas. */
function mallaDelCuerpo(raiz) {
  const mallas = []
  raiz.updateMatrixWorld(true)
  raiz.traverse((o) => {
    if (o instanceof Mesh && o.geometry?.getAttribute('position')) mallas.push(o)
  })
  if (!mallas.length) return null

  const fina = mallas.find((o) => o.name === MEJOR_LOD)
  const elegida = fina ?? mallas.sort((a, b) => cuentaTris(b) - cuentaTris(a))[0]

  let g = elegida.geometry.clone()
  g.applyMatrix4(elegida.matrixWorld)

  // **Soldada.** El FBXLoader entrega la malla expandida —tres vértices por
  // cara, sin índice— así que cada triángulo queda suelto de sus vecinos. Un
  // auto-rigger que ve eso no encuentra la superficie continua que necesita
  // para repartir los pesos, y salen costuras que se abren al doblar un codo.
  const antes = g.getAttribute('position').count
  g = mergeVertices(g)
  const despues = g.getAttribute('position').count

  return { geometria: g, nombre: elegida.name, deVarias: mallas.length, soldado: [antes, despues] }
}

const cuentaTris = (o) => {
  const g = o.geometry
  const n = g.getIndex() ? g.getIndex().count : g.getAttribute('position').count
  return n / 3
}

/**
 * La geometría a Wavefront OBJ.
 *
 * Se escribe a mano y no con el exportador de three porque el de three es para
 * el navegador. Un OBJ es texto plano: posiciones, UV, normales y caras.
 */
function aOBJ(g, nombreMaterial, mtl) {
  const pos = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const nor = g.getAttribute('normal')
  const idx = g.getIndex()
  const l = [`# ${nombreMaterial} — malla desnuda para AccuRig`, `mtllib ${mtl}`, `o ${nombreMaterial}`]

  for (let i = 0; i < pos.count; i++)
    l.push(`v ${pos.getX(i).toFixed(4)} ${pos.getY(i).toFixed(4)} ${pos.getZ(i).toFixed(4)}`)
  if (uv) for (let i = 0; i < uv.count; i++) l.push(`vt ${uv.getX(i).toFixed(6)} ${uv.getY(i).toFixed(6)}`)
  if (nor) for (let i = 0; i < nor.count; i++)
    l.push(`vn ${nor.getX(i).toFixed(4)} ${nor.getY(i).toFixed(4)} ${nor.getZ(i).toFixed(4)}`)

  l.push(`usemtl ${nombreMaterial}`)
  // El OBJ indexa desde 1, y three desde 0.
  const v = (i) => (uv && nor ? `${i + 1}/${i + 1}/${i + 1}` : nor ? `${i + 1}//${i + 1}` : `${i + 1}`)
  const cuenta = idx ? idx.count : pos.count
  for (let i = 0; i < cuenta; i += 3) {
    const [a, b, c] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2]
    l.push(`f ${v(a)} ${v(b)} ${v(c)}`)
  }
  return l.join('\n')
}

mkdirSync(SALIDA, { recursive: true })
const gente = team.filter((m) => m.modelPath && !m.modelPending)
const informe = []

for (const m of gente) {
  const fbx = fuente(m)
  if (!existsSync(fbx)) {
    console.log(`  ${m.id.padEnd(10)} sin .fbx en ${fbx}`)
    continue
  }

  // parse() y no load(): el FileLoader de three quiere una URL, y acá hay rutas.
  const bytes = readFileSync(fbx)
  const raiz = new FBXLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const cuerpo = mallaDelCuerpo(raiz)
  if (!cuerpo) {
    console.log(`  ${m.id.padEnd(10)} no tiene malla`)
    continue
  }

  const dir = `${SALIDA}/${m.id}`
  mkdirSync(dir, { recursive: true })

  // La textura a PNG: el OBJ es de 1992 y no sabe qué es un .webp.
  let textura = null
  if (m.texturePath) {
    // El WebP de al lado: el sitio usa el .ktx2, que sharp no lee.
    const origen = `public${m.texturePath}`.replace(/\.ktx2$/, '.webp')
    if (existsSync(origen)) {
      textura = `${m.id}-textura.png`
      await sharp(origen).png().toFile(`${dir}/${textura}`)
    }
  }

  const mtl = `${m.id}.mtl`
  writeFileSync(
    `${dir}/${mtl}`,
    [`newmtl ${m.id}`, 'Kd 1.000 1.000 1.000', 'd 1.0', 'illum 1', textura && `map_Kd ${textura}`]
      .filter(Boolean)
      .join('\n'),
  )
  writeFileSync(`${dir}/${m.id}.obj`, aOBJ(cuerpo.geometria, m.id, mtl))

  const caja = new Box3().setFromBufferAttribute(cuerpo.geometria.getAttribute('position'))
  const tam = caja.getSize(new Vector3())
  const tris = Math.round(
    (cuerpo.geometria.getIndex()?.count ?? cuerpo.geometria.getAttribute('position').count) / 3,
  )
  informe.push({ id: m.id, tris, alto: tam.y, malla: cuerpo.nombre, deVarias: cuerpo.deVarias })
  console.log(
    `  ${m.id.padEnd(10)} ${String(tris).padStart(6)} tris   alto ${tam.y.toFixed(1)} cm   ` +
      `malla "${cuerpo.nombre}"${cuerpo.deVarias > 1 ? ` (de ${cuerpo.deVarias})` : ''}` +
      `   soldado ${cuerpo.soldado[0]} → ${cuerpo.soldado[1]} vértices`,
  )
}

console.log(`\nlisto: ${informe.length} personaje(s) en ${SALIDA}/`)
