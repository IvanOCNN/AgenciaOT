import { describe, expect, it } from 'vitest'
import { CompressedTexture, LinearMipmapLinearFilter, NearestFilter, ShaderLib, Texture, UniformsUtils } from 'three'
import { ajustarGrillaPs1, altoPs1, buferPs1, tamanoPs1, texturaPs1 } from './ps1'

describe('el búfer PS1', () => {
  it('divide al canvas en un entero, lo más cerca del objetivo', () => {
    expect(altoPs1(1080, 360)).toBe(360)
    expect(altoPs1(900, 360)).toBe(300)
    expect(altoPs1(1080, 288)).toBe(270)
    expect(altoPs1(1080, 240)).toBe(216)
    expect(altoPs1(720, 360)).toBe(360)
    expect(altoPs1(1080, 540)).toBe(540)
    expect(altoPs1(900, 540)).toBe(450)
  })

  it('no estira a ×1 sin pedirlo', () => {
    expect(altoPs1(720, 540)).toBe(360)
    expect(altoPs1(720, 720)).toBe(720)
    // Con 720: 1440 da 720 (con 540 daba 480) y 1080 sigue en 540.
    expect(altoPs1(1440, 720)).toBe(720)
    expect(altoPs1(1080, 720)).toBe(540)
    expect(altoPs1(900, 720)).toBe(450)
  })

  it('no baja de 120 ni pasa del canvas', () => {
    expect(altoPs1(1080, 10)).toBe(120)
    expect(altoPs1(200, 360)).toBe(200)
  })

  it.each([[1600, 900], [1920, 1080]])('dibuja 768 líneas reales en %i × %i', (ancho, alto) => {
    expect(buferPs1(ancho, alto, 4)).toEqual({ ancho: 1365, alto: 768, reducir: true })
    expect(buferPs1(ancho, alto, 8)).toEqual({ ancho: 1080, alto: 607, reducir: true })
    expect(tamanoPs1(ancho, alto, 540)).toEqual({ ancho: ancho / 2, alto: alto / 2 })
  })

  it('prefiere un divisor entero cercano y redondea ambos ejes por separado', () => {
    expect(tamanoPs1(1366, 768)).toEqual({ ancho: 1366, alto: 768 })
    expect(tamanoPs1(3440, 1440)).toEqual({ ancho: 1583, alto: 663 })
    expect(tamanoPs1(2560, 1440)).toEqual({ ancho: 1280, alto: 720 })
    expect(tamanoPs1(3840, 2160)).toEqual({ ancho: 1280, alto: 720 })
    expect(tamanoPs1(2560, 1440, undefined, false)).toEqual({ ancho: 1365, alto: 768 })
    expect(tamanoPs1(390, 219.375)).toEqual({ ancho: 390, alto: 219 })
    expect(tamanoPs1(0, 0)).toEqual({ ancho: 1, alto: 1 })
    expect(tamanoPs1(1920, 1080, 720, false)).toEqual({ ancho: 1280, alto: 720 })
  })

  it('reduce el halo según el formato, incluso con menos de medio megapíxel', () => {
    expect(buferPs1(1024, 512, 4).reducir).toBe(false)
    expect(buferPs1(1025, 512, 4).reducir).toBe(true)
    expect(buferPs1(1024, 512, 8).reducir).toBe(true)
    expect(buferPs1(390, 219.375, 8).reducir).toBe(false)
  })

  it.each([4, 8] as const)('deja 21 MB para texturas con color de %i bytes', (bytes) => {
    for (const proporcion of [9 / 16, 4 / 3, 16 / 9, 21 / 9, 32 / 9]) {
      for (let h = 180; h <= 4320; h += 13) {
        const { ancho, alto, reducir } = buferPs1(h * proporcion, h, bytes)
        const escena = ancho * alto * (bytes + 4)
        // bloom.ajustar redondea cada dimensión de los dos destinos.
        const divisor = reducir ? 2 : 1
        const halo = Math.round(ancho / divisor) * Math.round(alto / divisor) * bytes
        expect((escena + 2 * halo) / 1048576 + 21).toBeLessThan(32)
      }
    }
  })

  it('los materiales compilados antes de redimensionar siguen los dos ejes del búfer', () => {
    // WebGLPrograms clona los uniforms de ShaderLib al preparar cada material.
    const estudio = UniformsUtils.clone(ShaderLib.basic.uniforms)
    ajustarGrillaPs1(960, 540)
    expect(estudio.uGrillaPs1.value).toEqual({ x: 960, y: 540 })
    const cuerpo = UniformsUtils.clone(ShaderLib.standard.uniforms)
    for (const [ancho, alto] of [[1365, 768], [1080, 607], [711, 450], [390, 219]]) {
      ajustarGrillaPs1(ancho, alto)
      expect(estudio.uGrillaPs1.value).toEqual({ x: ancho, y: alto })
      expect(cuerpo.uGrillaPs1.value).toBe(estudio.uGrillaPs1.value)
    }
  })

  it('ajusta un cuarto en perspectiva y exceptúa los cuerpos y el detalle de inspección', () => {
    for (const shader of [ShaderLib.basic, ShaderLib.standard, ShaderLib.points]) {
      expect(shader.vertexShader).toContain('uniform vec2 uGrillaPs1;')
      expect(shader.vertexShader).toContain('#include <project_vertex>')
      expect(shader.vertexShader).toContain('#if !defined(INSPECCION_DETALLE) && !defined(USE_SKINNING)')
      expect(shader.vertexShader).toContain('projectionMatrix[3][3] == 0.0')
      expect(shader.vertexShader).toContain('(floor(pixelPs1 + 0.5) - pixelPs1) * 0.25')
    }
  })
})

describe('las texturas PS1', () => {
  it('filtra al reducir y conserva el téxel duro al ampliar sin cambiar la cadena de mipmaps', () => {
    const textura = new Texture()
    textura.anisotropy = 8
    const niveles = textura.mipmaps
    texturaPs1(textura)
    expect(textura.magFilter).toBe(NearestFilter)
    expect(textura.minFilter).toBe(LinearMipmapLinearFilter)
    expect(textura.anisotropy).toBe(1)
    expect(textura.mipmaps).toBe(niveles)
  })

  it('usa los mipmaps que ya trae una textura comprimida sin generarlos de nuevo', () => {
    const niveles = [4, 2, 1].map((lado) => ({ width: lado, height: lado, data: new Uint8Array(16) }))
    const textura = new CompressedTexture(niveles, 4, 4)
    texturaPs1(textura)
    expect(textura.minFilter).toBe(LinearMipmapLinearFilter)
    expect(textura.generateMipmaps).toBe(false)
    expect(textura.mipmaps).toBe(niveles)
  })

  it('sin mipmaps usa el téxel más cercano también al achicar', () => {
    const textura = new Texture()
    textura.generateMipmaps = false
    texturaPs1(textura)
    expect(textura.minFilter).toBe(NearestFilter)
    expect(textura.generateMipmaps).toBe(false)
  })
})
