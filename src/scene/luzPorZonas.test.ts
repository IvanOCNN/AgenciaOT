import { beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import type { Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { ShaderLib, Texture } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import publicado from './cuarto-publicado.json'
import { ATRIBUTO_ZONA, inyectarLuzPs1, inyectarSesgo, inyectarZonas, MaterialPorZonas, SESGO_MIP } from './luzPorZonas'
import { PS1 } from './ps1'
import type { ManifiestoLuz } from './luzPorZonas'

/**
 * La luz por zonas falla en silencio por dos lados: si el reemplazo del shader
 * no encuentra lo que busca, la malla lee el atlas de la zona 0 en todas sus
 * caras —luz de otro lugar, sin un error—; y si el manifiesto y el `.glb` no
 * coinciden, una malla queda sin `lightMap` y sale a brillo pleno.
 */
const MODELO = `public${publicado.archivo}`
let doc: Document

beforeAll(async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  doc = await io.read(MODELO)
}, 60_000)

describe('el shader', () => {
  const atlas = [new Texture(), new Texture(), new Texture()]
  const shader = () => ({ vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader, uniforms: {} })

  it('cambia la lectura del lightMap por la de la zona', () => {
    const s = shader()
    inyectarZonas(s, atlas)
    expect(s.fragmentShader).not.toContain('texture2D( lightMap, vLightMapUv )')
    expect(s.fragmentShader).toContain('luzDeZona( vLightMapUv )')
    expect(s.fragmentShader).toContain('textureGrad(luzZona2')
    expect(s.vertexShader).toContain(`attribute float ${ATRIBUTO_ZONA};`)
    expect(Object.keys(s.uniforms)).toEqual(['luzZona0', 'luzZona1', 'luzZona2'])
  })

  it('la lectura de la zona vuelve por un solo lado', () => {
    // Con un `return` por rama, ANGLE sobre D3D avisaba en cada programa que
    // `luzDeZona` podía volver sin valor.
    const s = shader()
    inyectarZonas(s, atlas)
    const cuerpo = s.fragmentShader.slice(s.fragmentShader.indexOf('vec4 luzDeZona'), s.fragmentShader.indexOf('void main()'))
    expect(cuerpo.match(/return/g)).toHaveLength(1)
    expect(cuerpo).toContain('vec4 luz = vec4(0.0);')
  })

  it('sobrevive a que otro le pise el onBeforeCompile, como hace el revelado', () => {
    const m = new MaterialPorZonas({ lightMap: atlas[0] }, atlas)
    let ajeno = false
    m.onBeforeCompile = () => {
      ajeno = true
    }
    m.customProgramCacheKey = () => 'revelado:nada'
    const s = shader()
    m.onBeforeCompile(s as never, null as never)
    expect(ajeno).toBe(true)
    expect(s.fragmentShader).toContain('luzDeZona')
    // Con el look PS1 (la omisión) la luz en bandas es otro programa.
    expect(m.customProgramCacheKey()).toBe(`zonas3${PS1.activo ? 'ps1' : ''}:revelado:nada`)
  })

  it('la luz PS1 envuelve la lectura de la zona, con o sin atlas', () => {
    const conZonas = shader()
    inyectarZonas(conZonas, atlas)
    inyectarLuzPs1(conZonas, { bandas: 5, saturacion: 1.6, sombra: true })
    expect(conZonas.fragmentShader).toContain('luzPs1( luzDeZona( vLightMapUv ) )')
    expect(conZonas.fragmentShader).toContain('smoothstep(0.5 - 0.18')

    const suelto = shader()
    inyectarLuzPs1(suelto, { bandas: 0, saturacion: 1, sombra: false })
    expect(suelto.fragmentShader).toContain('luzPs1( texture2D( lightMap, vLightMapUv ) )')
    expect(suelto.fragmentShader).not.toContain('fract(x)')
  })

  it('el sesgo del piso encuentra la lectura de la textura de three', () => {
    // Si three cambia el texto de `map_fragment`, el reemplazo no encuentra nada y el sesgo se apaga sin un error.
    const s = shader()
    inyectarSesgo(s)
    expect(s.fragmentShader).not.toContain('#include <map_fragment>')
    expect(s.fragmentShader).toContain(`texture2D( map, vMapUv, ${SESGO_MIP.toFixed(2)} )`)
  })

  it('el clon lleva los mismos atlas', () => {
    expect((new MaterialPorZonas({}, atlas).clone() as MaterialPorZonas).atlas).toBe(atlas)
  })
})

describe('el estudio publicado', () => {
  const luz = () => doc.getRoot().getDefaultScene()?.getExtras().ot_luz as ManifiestoLuz

  it('trae el mismo manifiesto que cuarto-publicado.json', () => {
    expect(luz()).toEqual(publicado.luz)
  })

  it('trae un atlas por zona, en el material que dice el manifiesto', () => {
    const materiales = new Map(doc.getRoot().listMaterials().map((m) => [m.getName(), m]))
    for (const z of luz().zonas) expect(materiales.get(z.material)?.getBaseColorTexture(), z.material).toBeTruthy()
  })

  it('cada malla con atlas tiene su canal y la zona de cada vértice', () => {
    const { mallas, zonas } = luz()
    const vistas = new Set<string>()
    for (const malla of doc.getRoot().listMeshes())
      for (const prim of malla.listPrimitives()) {
        const nombre = prim.getMaterial()?.getName() ?? ''
        if (!(nombre in mallas)) continue
        vistas.add(nombre)
        expect(prim.getAttribute(`TEXCOORD_${mallas[nombre]}`), nombre).toBeTruthy()
        const zona = prim.getAttribute('_ZONA_LUZ')?.getArray()
        expect(zona, nombre).toBeTruthy()
        expect(Array.from(zona ?? [], Number).reduce((a, b) => Math.max(a, b), 0), nombre).toBeLessThan(zonas.length)
      }
    expect([...vistas].sort()).toEqual(Object.keys(mallas).sort())
  })
})
