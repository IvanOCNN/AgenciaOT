import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { grilla, medirHistorico, medirRelativos, medirShader } from './medir-muertos.mjs'

const W = 9, H = 9, CENTRO = 4 * W + 4
const fondo = (valor) => new Float64Array(W * H).fill(valor)

/** Captura RGB de una grilla en gris, con cada texel repetido en escala² píxeles. */
function captura(valores, escala = 2) {
  const rgb = Buffer.alloc(W * H * escala ** 2 * 3)
  for (let y = 0; y < H * escala; y++) for (let x = 0; x < W * escala; x++) {
    const valor = valores[Math.floor(y / escala) * W + Math.floor(x / escala)]
    const k = 3 * (y * W * escala + x)
    rgb.fill(valor, k, k + 3)
  }
  return rgb
}

describe('comparación de reglas de Post en luz lineal', () => {
  it('saca una grieta suelta con las tres reglas y conserva la pupila con 0,2', () => {
    const luz = fondo(1)
    luz[CENTRO] = 0.1
    luz[CENTRO + 2] = 0.3
    expect(medirShader(luz, W, H)).toEqual({
      actual: [CENTRO], ocho: [CENTRO, CENTRO + 2], siete: [CENTRO, CENTRO + 2],
    })
  })

  it('preserva un par con ocho vecinos y lo perdería con siete', () => {
    const luz = fondo(1)
    luz[CENTRO] = luz[CENTRO + 1] = 0.1
    expect(medirShader(luz, W, H)).toEqual({
      actual: [], ocho: [], siete: [CENTRO, CENTRO + 1],
    })
  })

  it('usa una desigualdad estricta como el shader, incluso ante negro parejo', () => {
    const luz = fondo(1)
    luz[CENTRO] = 0.2
    expect(medirShader(luz, W, H).actual).toEqual([])
    expect(medirShader(fondo(0), W, H)).toEqual({ actual: [], ocho: [], siete: [] })
  })
})

describe('medidas de una captura', () => {
  it('mantiene la cuenta histórica en píxeles de pantalla y compara en píxeles de búfer', () => {
    const valores = fondo(120)
    valores[CENTRO] = 8
    const rgb = captura(valores)
    const { pantalla, luz } = grilla(rgb, W * 2, H * 2, 2)
    expect(medirHistorico(rgb, W * 2, H * 2)).toHaveLength(4)
    expect(medirRelativos(pantalla, W, H)).toEqual({ sueltos: [CENTRO], pares: [] })
    expect(medirShader(luz, W, H).actual).toEqual([CENTRO])
  })

  it('encuentra puntos de contraste relativo que el umbral absoluto omite', () => {
    const valores = fondo(160)
    valores[CENTRO] = 70
    const rgb = captura(valores)
    const { pantalla, luz } = grilla(rgb, W * 2, H * 2, 2)
    expect(medirHistorico(rgb, W * 2, H * 2)).toEqual([])
    expect(medirRelativos(pantalla, W, H).sueltos).toEqual([CENTRO])
    expect(medirShader(luz, W, H).actual).toEqual([CENTRO])
  })

  it.each([1, W, W - 1, W + 1])('cuenta un par una vez, también en diagonal (%s)', (paso) => {
    const valores = fondo(120)
    valores[CENTRO] = valores[CENTRO + paso] = 8
    const rgb = captura(valores)
    const { pantalla, luz } = grilla(rgb, W * 2, H * 2, 2)
    expect(medirHistorico(rgb, W * 2, H * 2)).toEqual([])
    expect(medirRelativos(pantalla, W, H)).toEqual({ sueltos: [], pares: [[CENTRO, CENTRO + paso]] })
    expect(medirShader(luz, W, H).actual).toEqual([])
  })

  it('un par de distinta luma no se duplica como punto suelto', () => {
    const valores = fondo(120)
    valores[CENTRO] = 0
    valores[CENTRO + 1] = 60
    expect(medirRelativos(valores, W, H)).toEqual({ sueltos: [], pares: [[CENTRO, CENTRO + 1]] })
  })

  it('excluye líneas, sombras, ruido casi negro y bordes sin vecindario completo', () => {
    const valores = fondo(120)
    for (let y = 0; y < H; y++) valores[y * W + 4] = 0
    expect(medirRelativos(valores, W, H)).toEqual({ sueltos: [], pares: [] })
    const oscuro = fondo(5)
    oscuro[CENTRO] = 1
    expect(medirRelativos(oscuro, W, H)).toEqual({ sueltos: [], pares: [] })
    const borde = fondo(120)
    borde[0] = 0
    expect(medirRelativos(borde, W, H)).toEqual({ sueltos: [], pares: [] })
  })

  it('promedia bloques sin mezclar sus vecinos y convierte los canales a lineal antes de calcular luma', () => {
    const rgb = Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0])
    const { pantalla, luz } = grilla(rgb, 2, 2, 2)
    expect(pantalla[0]).toBeCloseTo(255 / 4)
    expect(luz[0]).toBeCloseTo(1 / 4)
    expect(() => grilla(rgb, 2, 2, 3)).toThrow('divida ambas medidas')
  })

  it('mide y marca solo el recorte pedido por CLI, sin cambiar la captura', async () => {
    const carpeta = await mkdtemp(join(tmpdir(), 'medir-muertos-'))
    const archivo = join(carpeta, 'captura.png')
    const marcado = join(carpeta, 'marcado')
    const valores = fondo(120)
    valores[CENTRO - 1] = valores[CENTRO + 3] = 8
    try {
      await sharp(captura(valores), { raw: { width: 18, height: 18, channels: 3 } }).png().toFile(archivo)
      const script = fileURLToPath(new URL('./medir-muertos.mjs', import.meta.url))
      const salida = execFileSync(process.execPath, [script, archivo, '--escala', '2', '--region', '0,0,12,18', '--marcar', marcado], { encoding: 'utf8' })
      expect(salida).toContain('4 píxeles muertos')
      expect(salida).toContain('Grilla 6 × 9: 1 sueltos, 0 pares')
      expect(await sharp(join(marcado, 'captura.png')).metadata()).toMatchObject({ width: 12, height: 18 })
      expect(await sharp(archivo).metadata()).toMatchObject({ width: 18, height: 18 })
    } finally {
      await rm(join(marcado, 'captura.png'), { force: true })
      await rmdir(marcado).catch((error) => { if (error.code !== 'ENOENT') throw error })
      await rm(archivo, { force: true })
      await rmdir(carpeta)
    }
  })
})
