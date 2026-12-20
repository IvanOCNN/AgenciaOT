import { Color, MeshBasicMaterial, ShaderChunk } from 'three'
import type { MeshBasicMaterialParameters, Texture, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three'
import type { Object3D } from 'three'
import { numero, PS1 } from './ps1'
import { LUZ_PS1 } from './luz'

/** Por cuánto se dividió la luz al hornear: `ESCALA_LUZ` en `hornear-cuarto.py`. */
export const ESCALA_LUZ = 4

/**
 * **La luz del estudio va en seis atlas, uno por zona**, y cada malla sigue
 * siendo una sola llamada de dibujo: el piso cruza cuatro zonas y se dibuja una
 * vez. Cada vértice dice en qué atlas leer (`_ZONA_LUZ`, de `publicar-cuarto.mjs`)
 * y el shader elige. Ver `specs/rendimiento.md`, "El horneado por zonas".
 */

/**
 * Con PS1, cuánto más grueso que el píxel se elige el mipmap del piso. Con el
 * téxel más cercano y el nivel redondeado, la raya de un téxel de sus juntas
 * caía más fina que un píxel y salía salteada: puntos que se leían como píxeles
 * muertos. Sólo el piso: a los pósters les borraba el dibujo. `?sesgo=` lo prueba.
 * Ver specs/imagen.md, "Los píxeles muertos".
 */
const pedidoSesgo = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sesgo')
export const SESGO_MIP = PS1.activo ? numero(pedidoSesgo, 0.5, 0, 2) : 0
const CON_SESGO = new Set(['sup_piso'])
/**
 * El resto de las texturas con PS1 elige un mipmap medio nivel más fino: de lejos
 * los pósters se leen. A -1 ya se rompe la letra chica. `?mip=` lo prueba.
 */
const pedidoMip = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('mip')
export const SESGO_RESTO = PS1.activo ? numero(pedidoMip, -0.5, -2, 2) : 0

export function inyectarSesgo(shader: { fragmentShader: string }, valor = SESGO_MIP) {
  const leer = ShaderChunk.map_fragment.replace(/texture2D\( map, (.+) \);/, `texture2D( map, $1, ${valor.toFixed(2)} );`)
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', leer)
}

/** El atributo que pone el GLTFLoader: el `_ZONA_LUZ` del archivo, en minúscula. */
export const ATRIBUTO_ZONA = '_zona_luz'

/** Lo que dice el `.glb` en los extras de la escena (`ot_luz`). */
export interface ManifiestoLuz {
  /** En orden: la zona n lee el atlas n. */
  zonas: { nombre: string; lado: number; material: string }[]
  /** El canal de UV del atlas, por nombre de material. */
  mallas: Record<string, number>
}

type AlCompilar = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => void

/**
 * Cambia la lectura del `lightMap` por la del atlas de la zona. `textureGrad`
 * con las derivadas sacadas antes del `if`: dentro de una rama que no es pareja
 * entre píxeles vecinos, el mipmap que elige la placa no está definido.
 */
export function inyectarZonas(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }, atlas: Texture[]) {
  atlas.forEach((t, i) => (shader.uniforms[`luzZona${i}`] = { value: t }))
  // Un solo `return`: con uno por rama, ANGLE sobre D3D avisa en cada programa
  // que la función puede volver sin valor.
  const ramas = atlas
    .slice(1)
    .map((_, i) => `\telse if (vZonaLuz == ${i + 1}) luz = textureGrad(luzZona${i + 1}, uv, dx, dy);`)
    .join('\n')
  shader.vertexShader = shader.vertexShader.replace(
    'void main() {',
    `attribute float ${ATRIBUTO_ZONA};\nflat varying int vZonaLuz;\nvoid main() {\n\tvZonaLuz = int(${ATRIBUTO_ZONA} + 0.5);`,
  )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      `${atlas.map((_, i) => `uniform sampler2D luzZona${i};`).join('\n')}
flat varying int vZonaLuz;
vec4 luzDeZona(vec2 uv) {
\tvec2 dx = dFdx(uv), dy = dFdy(uv);
\tvec4 luz = vec4(0.0);
\tif (vZonaLuz == 0) luz = textureGrad(luzZona0, uv, dx, dy);
${ramas}
\telse luz = textureGrad(luzZona0, uv, dx, dy);
\treturn luz;
}
void main() {`,
    )
    .replace('texture2D( lightMap, vLightMapUv )', 'luzDeZona( vLightMapUv )')
}

/**
 * **La luz PS1**: la del horneado, en bandas y más teñida. El color de la luz
 * (su matiz) se satura sin tocar el de la superficie, así cada lámpara tiñe lo
 * que alumbra; el brillo cae a `bandas` escalones por unidad, contados en raíz
 * cuadrada para que haya más abajo, donde vive la noche; y lo oscuro se corre
 * al azul. Ver `specs/imagen.md`, "La luz PS1".
 */
export function inyectarLuzPs1(shader: { fragmentShader: string }, opciones = LUZ_PS1, enVertices = false) {
  const lectura = enVertices
    ? // `vColor` es vec4 si el atributo trae alfa: con .rgb compila igual con los dos.
      'vec4( vColor.rgb, 1.0 )'
    : shader.fragmentShader.includes('luzDeZona( vLightMapUv )') ? 'luzDeZona( vLightMapUv )' : 'texture2D( lightMap, vLightMapUv )'
  // Lo suelto trae la luz en los vértices: se lee donde three aplica el color de vértice.
  if (enVertices) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb *= ${lectura}.rgb;`)
  // El escalón tiene un tramo suave en el medio: el horneado trae ruido, y
  // con el corte seco cada grano que cruza un borde deja una mancha.
  const b = opciones.bandas.toFixed(1)
  const bandas = opciones.bandas > 0
    ? `\tfloat x = v * ${b};\n\tv = max((floor(x) + smoothstep(0.5 - ${ANCHO_BANDA}, 0.5 + ${ANCHO_BANDA}, fract(x))) / ${b}, v * ${PISO_BANDA});\n`
    : ''
  const sombra = opciones.sombra
    ? '\tcolor = mix(color, color * vec3(0.8, 0.88, 1.2) + vec3(0.002, 0.003, 0.009), 0.6 - 0.6 * smoothstep(0.0, 0.6, v));\n'
    : ''
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      `vec4 luzPs1(vec4 t) {
\t// Sin negativos: la luz de vértice, interpolada en un borde, da apenas menos que cero y la raíz es NaN.
\tvec3 l = max(t.rgb, 0.0) * ${ESCALA_LUZ.toFixed(1)};
\tfloat m = max(l.r, max(l.g, l.b));
\tvec3 tinte = l / max(m, 1e-4);
\ttinte = max(mix(vec3(dot(tinte, vec3(0.2126, 0.7152, 0.0722))), tinte, ${opciones.saturacion.toFixed(3)}), 0.0);
\ttinte /= max(max(tinte.r, tinte.g), max(tinte.b, 1e-4));
\tfloat v = sqrt(m);
${bandas}\tvec3 color = tinte * v * v;
${sombra}\treturn vec4(color / ${ESCALA_LUZ.toFixed(1)}, t.a);
}
void main() {`,
    )
    .replace(lectura, `luzPs1( ${lectura} )`)
}

/**
 * Lo que queda de la luz en el escalón de abajo: sin piso, todo lo de menos de
 * medio escalón valía 0 y se veía negro muerto. Arriba no cambia nada: ahí el
 * escalón ya da más que esto.
 */
const PISO_BANDA = '0.75'

/** Media anchura del tramo suave de cada escalón, en fracción del escalón. */
const ANCHO_BANDA = '0.18'

/** Si la luz PS1 va: con el look y sin `?bandas=0&satluz=1&sombra=no`. */
const CON_LUZ_PS1 = PS1.activo && (LUZ_PS1.bandas > 0 || LUZ_PS1.saturacion !== 1 || LUZ_PS1.sombra)

/**
 * Un `MeshBasicMaterial` que lee la luz de su zona.
 *
 * **El revelado de la entrada le pisa el `onBeforeCompile` a todos los
 * materiales**, y al terminar lo deja vacío. Para que lo nuestro sobreviva, la
 * propiedad es un accesor: lo que otro asigne se guarda y corre después de lo
 * nuestro, y lo mismo con la llave del programa.
 */
export class MaterialPorZonas extends MeshBasicMaterial {
  atlas: Texture[]

  constructor(parametros?: MeshBasicMaterialParameters, atlas: Texture[] = []) {
    super(parametros)
    this.atlas = atlas
    let ajeno: AlCompilar = () => {}
    const sesgo = () => (!this.map ? 0 : CON_SESGO.has(this.name) ? SESGO_MIP : SESGO_RESTO)
    // Como three: sin llave propia, la de `onBeforeCompile` es su código.
    let llaveAjena = () => ajeno.toString()
    Object.defineProperty(this, 'onBeforeCompile', {
      configurable: true,
      get: (): AlCompilar => (shader, renderer) => {
        if (sesgo() !== 0) inyectarSesgo(shader, sesgo())
        if (this.lightMap && this.atlas.length) inyectarZonas(shader, this.atlas)
        if (this.lightMap && CON_LUZ_PS1) inyectarLuzPs1(shader)
        else if (this.vertexColors && CON_LUZ_PS1) inyectarLuzPs1(shader, LUZ_PS1, true)
        ajeno(shader, renderer)
      },
      set: (f: AlCompilar) => {
        ajeno = f
      },
    })
    Object.defineProperty(this, 'customProgramCacheKey', {
      configurable: true,
      get: () => () => `zonas${this.atlas.length}${CON_LUZ_PS1 ? 'ps1' : ''}${this.vertexColors ? 'v' : ''}${sesgo() || ''}:${llaveAjena()}`,
      set: (f: () => string) => {
        llaveAjena = f
      },
    })
  }

  copy(fuente: MeshBasicMaterial) {
    super.copy(fuente)
    if (fuente instanceof MaterialPorZonas) this.atlas = fuente.atlas
    return this
  }
}

/**
 * El material de lo suelto —el termo, el mouse gamer, los portafiltros—: la luz
 * viene horneada en sus vértices, dividida por `ESCALA_LUZ` como el atlas, y
 * pasa por la misma luz PS1. Ver `hornear_sueltos` en `hornear-cuarto.py`.
 */
export function materialSuelto() {
  const m = new MaterialPorZonas({ vertexColors: true, color: new Color().setScalar(ESCALA_LUZ) })
  m.name = 'suelto'
  return m
}

/** Lo que se usa de lo que devuelve el GLTFLoader. */
interface ConParser {
  scene: Object3D
  parser: { json: { materials?: unknown[] }; getDependency: (tipo: string, indice: number) => Promise<unknown> }
}

const cargados = new WeakMap<object, Promise<Texture[]>>()

/**
 * Los atlas del `.glb`, en el orden de las zonas. Viajan como textura de un
 * material que no usa nadie (`luz_<zona>`): se piden al parser por ese índice.
 * La promesa se guarda por archivo para que `use()` la encuentre en cada render.
 */
export function cargarAtlas(gltf: ConParser): Promise<Texture[]> {
  let p = cargados.get(gltf)
  if (!p) {
    const manifiesto = gltf.scene.userData.ot_luz as ManifiestoLuz | undefined
    const materiales = (gltf.parser.json.materials ?? []) as { name?: string; pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]
    p = Promise.all(
      (manifiesto?.zonas ?? []).map(async (z) => {
        const indice = materiales.find((m) => m.name === z.material)?.pbrMetallicRoughness?.baseColorTexture?.index
        if (indice === undefined) throw new Error(`El estudio no trae el atlas ${z.material}`)
        const textura = (await gltf.parser.getDependency('texture', indice)) as Texture | null
        if (!textura) throw new Error(`No cargó el atlas ${z.material}`)
        return textura
      }),
    )
    // Una falla no se guarda: el reintento de `ModelBoundary` vuelve a pedir.
    p.catch(() => cargados.delete(gltf))
    cargados.set(gltf, p)
  }
  return p
}
