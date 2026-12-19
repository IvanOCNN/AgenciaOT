import { beforeAll, describe, expect, it } from 'vitest'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { AnimationClip, AnimationMixer, Object3D, PropertyBinding, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { conGente, equipo, team, todasLasVersiones } from '../data/team'
import { CLIP_ALIASES, clipNameFromPath } from './clips'
import { clipPropio, sinHuesosDeMas } from './clipsDePose'
import { PREFIJO_DE_COSA, REEMPLAZA, cosaEnUso, cosasDeLasPistas, cosasDelGlb, modeloDeCosa, usarCosas } from './cosasDeClip'
import publicado from './cuarto-publicado.json'
import { COSAS_DE_MANO } from './enLaMano'
import { puestosCuarto } from './estudio'
import { REPARTO_FIJO, repartir } from './reparto'

/**
 * Las cosas de un clip propio. Nada de esto falla con un error: una pista sin
 * nodo queda muerta, un `.glb` que falta deja la mano vacía y un nodo
 * renombrado en el cuarto deja dos termos.
 */

describe('las cosas de un clip, por sus pistas', () => {
  it('salen de los nodos `prop_*`, una vez cada una y sin los huesos', () => {
    const pistas = ['mixamorigHips.position', 'prop_mate.position', 'prop_mate.quaternion', 'prop_chorro.scale', 'mixamorigLeftHand.quaternion']
    expect(cosasDeLasPistas(pistas)).toEqual(['mate', 'chorro'])
    expect(cosasDeLasPistas(['mixamorigHips.position'])).toEqual([])
  })

  it('cada una tiene su modelo aparte del de la mano', () => {
    // `mate.glb` es otro: va en los ejes del hueso, para las poses compartidas.
    expect(modeloDeCosa('mate')).toBe('/models/objetos/prop-mate.glb')
    expect(COSAS_DE_MANO.map((c) => c.modelo)).not.toContain(modeloDeCosa('mate'))
  })

  it('se leen del `.glb` sin parsearlo, y lo que no es un `.glb` no trae ninguna', async () => {
    const doc = new Document()
    doc.createBuffer()
    const escena = doc.createScene()
    for (const nombre of ['mixamorig:Hips', 'prop_mate', 'prop_termo']) escena.addChild(doc.createNode(nombre))
    const bytes = await new NodeIO().writeBinary(doc)
    expect(cosasDelGlb(bytes.slice().buffer)).toEqual(['mate', 'termo'])
    expect(cosasDelGlb(new ArrayBuffer(8))).toEqual([])
    expect(cosasDelGlb(new TextEncoder().encode('<!doctype html><html>no es un modelo</html>').buffer as ArrayBuffer)).toEqual([])
  })
})

describe('un clip propio, en el mixer', () => {
  const clip = () =>
    new AnimationClip('viendo', -1, [
      new VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 0, -50, 10, 0, -50]),
      new QuaternionKeyframeTrack('mixamorigHips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new QuaternionKeyframeTrack('mixamorigDedo.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new VectorKeyframeTrack('prop_mate.position', [0, 1], [0, 1, 0, 2, 1, 0]),
      new QuaternionKeyframeTrack('prop_mate.quaternion', [0, 1], [0, 0, 0, 1, 0, 1, 0, 0]),
      new VectorKeyframeTrack('prop_mate.scale', [0, 1], [1, 1, 1, 1, 1, 3]),
    ])

  const cuerpo = () => {
    const raiz = new Object3D()
    const cadera = new Object3D()
    cadera.name = 'mixamorigHips'
    raiz.add(cadera)
    return { raiz, cadera }
  }

  it('las pistas de las cosas pasan aunque el cuerpo no tenga ese nodo; las de huesos que no tiene, no', () => {
    const [listo] = sinHuesosDeMas([clipPropio(clip())], cuerpo().raiz)
    expect(listo.tracks.map((t) => t.name)).toEqual([
      'mixamorigHips.position',
      'mixamorigHips.quaternion',
      'prop_mate.position',
      'prop_mate.quaternion',
      'prop_mate.scale',
    ])
    // La cadera se corre, como la dejó el clip.
    expect(Array.from(listo.tracks[0].values)).toEqual([0, 0, -50, 10, 0, -50])
  })

  it('con el nodo puesto antes de enlazar, el clip lo mueve', () => {
    const { raiz, cadera } = cuerpo()
    const [listo] = sinHuesosDeMas([clipPropio(clip())], raiz)
    // Como `CharacterModel`: un nodo por cosa, al lado del esqueleto.
    const nodos = cosasDeLasPistas(listo.tracks.map((t) => t.name)).map((nombre) => {
      const nodo = new Object3D()
      nodo.name = PREFIJO_DE_COSA + nombre
      raiz.add(nodo)
      return nodo
    })
    expect(nodos.map((n) => n.name)).toEqual(['prop_mate'])
    const mixer = new AnimationMixer(raiz)
    mixer.clipAction(listo).play()
    mixer.update(0.5)
    expect(nodos[0].position.toArray()).toEqual([1, 1, 0])
    expect(nodos[0].scale.z).toBeCloseTo(2, 5)
    expect(cadera.position.x).toBeCloseTo(5, 5)
  })

  it('sin el nodo, la pista queda muerta: por eso se crea antes', () => {
    const { raiz } = cuerpo()
    const [listo] = sinHuesosDeMas([clipPropio(clip())], raiz)
    const mixer = new AnimationMixer(raiz)
    mixer.clipAction(listo).play()
    const tarde = new Object3D()
    tarde.name = 'prop_mate'
    raiz.add(tarde)
    mixer.update(0.5)
    expect(tarde.position.toArray()).toEqual([0, 0, 0])
  })
})

describe('lo del cuarto que una cosa reemplaza', () => {
  let nombres: Set<string>

  beforeAll(async () => {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    const doc = await io.read(`public${publicado.archivo}`)
    nombres = new Set(doc.getRoot().listNodes().map((n) => PropertyBinding.sanitizeNodeName(n.getName())))
  }, 60_000)

  it('cada nodo de `REEMPLAZA` existe en el estudio publicado', () => {
    // Renombrado en Blender, quedan dos termos: el del cuarto y el de la mano.
    expect(Object.values(REEMPLAZA).flat().filter((n) => !nombres.has(n))).toEqual([])
  })

  it('la taza del clip del café esconde la roja de la mesada', async () => {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    const clip = await io.read('public/models/poses/fabricio/pose-cafe.glb')
    expect(cosasDeLasPistas(clip.getRoot().listNodes().map((n) => n.getName()))).toContain('taza')
    expect(REEMPLAZA.taza).toEqual(['suelto_taza_barra'])
  })

  it('se esconde mientras alguien lleva la cosa, y vuelve cuando la suelta el último', () => {
    expect(cosaEnUso('termo')).toBe(false)
    const soltarUno = usarCosas(['termo', 'mate'])
    // En desarrollo el efecto corre dos veces: se cuentan.
    const soltarOtro = usarCosas(['termo'])
    expect(cosaEnUso('termo')).toBe(true)
    soltarUno()
    expect(cosaEnUso('termo')).toBe(true)
    expect(cosaEnUso('mate')).toBe(false)
    soltarOtro()
    expect(cosaEnUso('termo')).toBe(false)
  })
})

/** Lo que hay en `public/models/objetos/`, como rutas del sitio. */
const OBJETOS = new Set(Object.keys(import.meta.glob('/public/models/objetos/*')).map((k) => k.slice(7)))

/** Cada clip propio que declara `team.ts`. */
/** Los puestos donde no se lleva nada en la mano: se tipea. */
const SIN_COSAS = new Set(['trabajar'])

const PROPIOS = todasLasVersiones().flatMap((m) =>
  Object.entries(m.clips ?? {}).map(([accion, ruta]) => ({ id: m.id, accion: accion as keyof typeof CLIP_ALIASES, ruta })),
)

describe('los clips propios que declara el equipo', () => {
  it('son de un puesto, y su archivo lleva el nombre de esa acción', () => {
    // Con el cuerpo trae también su `idle`: el clip se elige por el nombre del archivo.
    for (const { id, accion, ruta } of PROPIOS) {
      expect(puestosCuarto.map((p) => p.accion), `${id}: ${accion} no es de ningún puesto`).toContain(accion)
      const nombre = clipNameFromPath(ruta) ?? ''
      expect(CLIP_ALIASES[accion].some((a) => nombre.includes(a)), `${id}: ${ruta} no se llama como "${accion}"`).toBe(true)
      expect(ruta, id).toMatch(new RegExp(`^/models/poses/${id}/pose-[a-z]+\\.glb$`))
    }
  })

  it('los cuerpos de antes no tienen: `?gente=v3` usa las poses compartidas', () => {
    for (const m of conGente(equipo, 'v3')) expect(m.clips, m.id).toBeUndefined()
    // Y los PS1 los reciben de `ps1.clips`.
    expect(PROPIOS.length).toBeGreaterThan(0)
  })

  it.each(PROPIOS)('$id $accion: sus cosas cuelgan de la escena, cada una con su modelo', async ({ accion, ruta }) => {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    const doc = await io.read(`public${ruta}`)
    const [escena] = doc.getRoot().listScenes()
    const cosas = doc.getRoot().listNodes().filter((n) => n.getName().startsWith(PREFIJO_DE_COSA))
    if (SIN_COSAS.has(accion)) expect(cosas).toEqual([])
    else expect(cosas.length).toBeGreaterThan(0)
    for (const nodo of cosas) {
      const nombre = nodo.getName().slice(PREFIJO_DE_COSA.length)
      // En los ejes del modelo: hija de la escena, no de un hueso.
      expect(escena.listChildren(), nodo.getName()).toContain(nodo)
      expect(nombre).toMatch(/^[a-z0-9_]+$/)
      expect([...OBJETOS], nombre).toContain(modeloDeCosa(nombre))
      const caminos = doc.getRoot().listAnimations().flatMap((a) => a.listChannels()).filter((c) => c.getTargetNode() === nodo)
      expect(caminos.map((c) => c.getTargetPath()), nombre).toEqual(expect.arrayContaining(['translation', 'rotation']))
    }
    // Y lo que dice el JSON es lo que la precarga sale a buscar. Sin meshopt, que acá no hay con qué codificar.
    for (const extension of doc.getRoot().listExtensionsUsed()) extension.dispose()
    const bytes = await io.writeBinary(doc)
    expect(cosasDelGlb(bytes.slice().buffer).sort()).toEqual(cosas.map((n) => n.getName().slice(PREFIJO_DE_COSA.length)).sort())
  })
})

describe('`?reparto=`', () => {
  const gente = team
  const pedir = (pedido: string | null) => repartir(gente, puestosCuarto, pedido)
  const donde = (lista: ReturnType<typeof pedir>, id: string) => lista.find((r) => r.datos.id === id)?.puesto.id

  it('fija a quien se nombra, con el puesto con o sin `puesto_`, y sortea al resto', () => {
    for (let i = 0; i < 20; i++) {
      const lista = pedir('sillon:fabricio,puesto_gamer:nilo')
      expect(donde(lista, 'fabricio')).toBe('puesto_sillon')
      expect(donde(lista, 'nilo')).toBe('puesto_gamer')
      expect(new Set(lista.map((r) => r.datos.id)).size).toBe(4)
      expect(new Set(lista.map((r) => r.puesto.id)).size).toBe(4)
    }
  })

  it('lo que no existe o se repite se saltea, sin dejar a nadie afuera', () => {
    for (const pedido of ['sillon:nadie', 'luna:fabricio', 'sillon:fabricio,sillon:nilo,gamer:fabricio', 'sillon', '', null]) {
      const lista = pedir(pedido)
      expect(new Set(lista.map((r) => r.datos.id)).size, String(pedido)).toBe(4)
      expect(new Set(lista.map((r) => r.puesto.id)).size, String(pedido)).toBe(4)
    }
    expect(donde(pedir('sillon:fabricio,sillon:nilo,gamer:fabricio'), 'fabricio')).toBe('puesto_sillon')
  })

  it('el reparto fijo nombra a los cuatro, uno por puesto, y todos existen', () => {
    const lista = pedir(REPARTO_FIJO)
    for (const par of REPARTO_FIJO.split(',')) {
      const [lugar, quien] = par.split(':')
      expect(donde(lista, quien), par).toBe(`puesto_${lugar}`)
    }
    expect(REPARTO_FIJO.split(',')).toHaveLength(puestosCuarto.length)
  })

  it('lo que pide la URL le gana al reparto fijo', () => {
    const lista = pedir(`sillon:fabricio,${REPARTO_FIJO}`)
    expect(donde(lista, 'fabricio')).toBe('puesto_sillon')
    expect(new Set(lista.map((r) => r.datos.id)).size).toBe(4)
    expect(new Set(lista.map((r) => r.puesto.id)).size).toBe(4)
  })
})
