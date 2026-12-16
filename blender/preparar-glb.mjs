/**
 * Deja un .glb en un estado que Blender pueda abrir, para hornearle la luz.
 *
 *   node blender/preparar-glb.mjs [entrada.glb]
 *
 * **Lo que Blender no traga es KTX2.** Nuestra cabaña de producción lleva las
 * texturas comprimidas para la placa de video —la mitad de por qué la portada
 * bajó de 138 a 54 MB de VRAM—, y el importador ni siquiera empieza a leer el
 * archivo: corta con "KHR_texture_basisu is not available".
 *
 * **Y desnudarlo tiene un costo que se paga tres pasos después.** La primera
 * versión de esto le sacaba *todas* las texturas y listo. Blender abría, el
 * horneado salía bien… y el modelo que exportaba no tenía color: sólo geometría
 * y el UV del atlas. Tampoco se podían juntar los dos archivos después, porque
 * el exportador **parte vértices** en cada costura del UV nuevo —medido: 101.532
 * contra los 76.528 del original— así que no hay forma de pasarle el canal al
 * modelo con textura.
 *
 * Por eso el camino bueno es partir del **modelo original comprado**, que trae
 * las texturas en JPEG y PNG y Blender lee sin ayuda. Ahí no hay nada que
 * sacarle: entra entero y sale entero, con color y con atlas.
 *
 * El desnudado queda igual, para cuando la entrada sea la de producción y no
 * haya original a mano. Sirve para ver de dónde viene la luz, pero lo que salga
 * de ahí no se puede publicar.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { existsSync } from 'node:fs'

/**
 * De dónde salir, en orden de preferencia.
 *
 * El original vive fuera de git —son 19 MB y `blender/*` está ignorado—, así
 * que si no está, se avisa y se sigue con el de producción.
 */
const ORIGINAL = 'blender/a-frame-cabin-original.glb'
const PRODUCCION = 'public/models/escena/cabana.glb'
const SALIDA = 'blender/cabana-para-hornear.glb'

const pedida = process.argv[2]
const ENTRADA = pedida ?? (existsSync(ORIGINAL) ? ORIGINAL : PRODUCCION)

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(ENTRADA)
const raiz = doc.getRoot()

const texturas = raiz.listTextures()
const conKTX2 = texturas.filter((t) => t.getMimeType() === 'image/ktx2').length

console.log('entrada    ', ENTRADA)
console.log('mallas     ', raiz.listMeshes().length)
console.log('materiales ', raiz.listMaterials().length)
console.log('texturas   ', texturas.length, conKTX2 ? `(${conKTX2} en KTX2)` : '(todas legibles por Blender)')

if (conKTX2 === 0) {
  // El caso bueno: se copia tal cual. Las texturas viajan al horneado y vuelven
  // en el modelo exportado, que es lo único que lo hace publicable.
  console.log('')
  console.log('Las texturas quedan: Blender las lee y el modelo horneado va a salir con color.')
} else {
  console.log('')
  console.log('⚠ Hay texturas en KTX2, que Blender no puede abrir. Se sacan todas.')
  console.log('⚠ El modelo que salga del horneado NO va a tener color y no se puede publicar.')
  console.log(`⚠ Para una corrida buena, poné el original comprado en ${ORIGINAL}.`)

  // El color base de cada material pasa a ser un color plano. Sin esto los
  // materiales quedan blancos y la luz rebotada sale incolora: la madera no tiñe
  // de naranja el rincón de la estufa, que es justo lo que da la sensación de
  // refugio. Con un color plano por material el rebote toma el tono correcto,
  // que a la resolución de un lightmap es todo lo que se nota.
  for (const material of raiz.listMaterials()) {
    material.setBaseColorTexture(null)
    material.setMetallicRoughnessTexture(null)
    material.setNormalTexture(null)
    material.setOcclusionTexture(null)
    material.setEmissiveTexture(null)
  }

  for (const textura of texturas) textura.dispose()

  // Las extensiones quedan declaradas aunque ya no las use nadie, y el
  // importador se planta igual con verlas en la lista.
  for (const ext of raiz.listExtensionsUsed()) ext.dispose()
}

await io.write(SALIDA, doc)
console.log('')
console.log('escrito    ', SALIDA)
