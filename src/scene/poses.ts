/**
 * Lo que se le hace a una pose compartida antes de dársela a un cuerpo.
 *
 * Lo usan el sitio (`clipsDePose.ts`) y Blender (`poseParaBlender.ts`): si
 * dejan de hacer lo mismo, el chequeo de traspasos mira una pose que el sitio no
 * muestra. El porqué de cada número está en specs/personajes.md.
 *
 * Sin imports, para que Node lo cargue tal cual.
 */

/** Los recortes se cuentan a 30 cuadros por segundo. */
export const CUADROS_POR_SEGUNDO = 30

export interface Recorte {
  desde: number
  hasta: number
  /** Cuántos cuadros del final se funden con los de antes de `desde`, para que el bucle no salte (`empalmar`). */
  empalme?: number
}

/** Qué cuadros de cada clip se usan: [desde, hasta). */
export const RECORTES: Record<string, Recorte> = {
  // Arranca parado y se sienta: desde el 120 ya está tomando.
  cafe: { desde: 120, hasta: 239 },
  // El tramo más largo en que la mano derecha no va al mouse. Ningún par de
  // cuadros coincide: el final se funde con el medio segundo de antes del 59.
  tipeando: { desde: 59, hasta: 115, empalme: 15 },
  // Al principio saca el teléfono del bolsillo y al final lo guarda: la mano
  // cruza la cadera. En el medio lo sostiene con las dos.
  telefono: { desde: 35, hasta: 268 },
}

/** El nombre del hueso sin el prefijo de Mixamo, que three y glTF escriben distinto. */
export function huesoDeMixamo(nombre: string): string {
  return nombre.replace(/^mixamorig:?/, '')
}

/**
 * ¿Esta pista de una pose compartida se le aplica a cualquier cuerpo?
 *
 * Los giros sí. El lugar de cada hueso no: es el esqueleto con que se bajó la
 * pose, y a otro cuerpo le cambia el largo de brazos, piernas y columna. Sólo
 * pasa el de la cadera, que es dónde está parado o sentado. Lo que eso
 * desacomoda —las manos sobre el teclado, los pies en el piso— lo devuelve el
 * ajuste de cada cuerpo (`AjusteDePose`). La escala nunca: vale 1.
 */
export function pistaDePose(hueso: string, propiedad: string): boolean {
  if (propiedad === 'quaternion' || propiedad === 'rotation') return true
  if (propiedad === 'position' || propiedad === 'translation') return huesoDeMixamo(hueso) === 'Hips'
  return false
}

/**
 * Cuál de las tres componentes de la cadera es la altura: en el .glb que
 * exporta Blender es la Z, no la Y. Sale del primer cuadro, donde el personaje
 * todavía está parado en el origen y lo único grande es del piso a la cadera.
 */
export function ejeVertical(v: ArrayLike<number>): number {
  const a = Math.abs(v[0])
  const b = Math.abs(v[1])
  const c = Math.abs(v[2])
  if (a >= b && a >= c) return 0
  return b >= c ? 1 : 2
}

/** Las claves de una pista que entran en un recorte: índices [de, a). Como `AnimationUtils.subclip`. */
export function clavesDelRecorte(tiempos: ArrayLike<number>, corte: Recorte): [number, number] {
  let de = -1
  let a = 0
  for (let i = 0; i < tiempos.length; i++) {
    const cuadro = tiempos[i] * CUADROS_POR_SEGUNDO
    if (cuadro < corte.desde || cuadro >= corte.hasta) continue
    if (de < 0) de = i
    a = i + 1
  }
  return de < 0 ? [0, 0] : [de, a]
}

/**
 * La clave con la que se queda una pista que no tiene ninguna adentro del
 * recorte: la última de antes. Mixamo guarda lo que no cambia —el lugar de cada
 * hueso— con una clave en cada punta, y un recorte por el medio las pierde a
 * las dos: la pista no puede desaparecer por eso.
 */
export function claveAntesDelRecorte(tiempos: ArrayLike<number>, corte: Recorte): number {
  let i = 0
  while (i + 1 < tiempos.length && tiempos[i + 1] * CUADROS_POR_SEGUNDO < corte.desde) i++
  return i
}

/**
 * El primer y el último instante del clip, entre todas las pistas de la pose:
 * los del recorte, o los del clip entero si no tiene. El bucle va de uno al
 * otro, y es el mismo para todos los cuerpos.
 */
export function tramoDelClip(pistas: Iterable<ArrayLike<number>>, corte?: Recorte): [number, number] {
  let inicio = Infinity
  let fin = -Infinity
  for (const tiempos of pistas) {
    const [de, a] = corte ? clavesDelRecorte(tiempos, corte) : [0, tiempos.length]
    if (a <= de) continue
    inicio = Math.min(inicio, tiempos[de])
    fin = Math.max(fin, tiempos[a - 1])
  }
  return inicio === Infinity ? [0, 0] : [inicio, fin]
}

/** El valor de una pista en el tiempo `t`, interpolando entre sus dos claves vecinas. */
function valorEn(tiempos: ArrayLike<number>, valores: ArrayLike<number>, n: number, t: number, giro: boolean): number[] {
  let k = 0
  while (k + 1 < tiempos.length && tiempos[k + 1] <= t) k++
  const de = Array.from({ length: n }, (_, i) => valores[k * n + i])
  if (k + 1 >= tiempos.length || t <= tiempos[k]) return de
  const a = Array.from({ length: n }, (_, i) => valores[(k + 1) * n + i])
  return mezcla(de, a, (t - tiempos[k]) / (tiempos[k + 1] - tiempos[k]), giro)
}

/** De `de` hacia `a`, en `w` (0 a 1). Los giros, por el camino corto y normalizados. */
function mezcla(de: number[], a: number[], w: number, giro: boolean): number[] {
  const signo = giro && de.reduce((s, v, i) => s + v * a[i], 0) < 0 ? -1 : 1
  const salida = de.map((v, i) => v + (signo * a[i] - v) * w)
  if (!giro) return salida
  const largo = Math.hypot(...salida)
  return salida.map((v) => v / largo)
}

/**
 * Cierra el bucle de un recorte: las claves de los últimos `empalme` cuadros se
 * funden con las que vienen justo antes de `inicio`, así el final llega a la
 * pose del principio y con su mismo movimiento. Escribe sobre `valores`, la
 * pista entera, antes de recortarla. `tramo` es el de `tramoDelClip`.
 *
 * Un giro fijo por hueso o un corrimiento de cadera no lo cambian: se puede
 * empalmar antes o después del ajuste y da lo mismo.
 */
export function empalmar(
  tiempos: ArrayLike<number>,
  valores: { length: number; [i: number]: number },
  n: number,
  corte: Recorte,
  tramo: [number, number],
  giro: boolean,
): void {
  if (!corte.empalme || tiempos.length < 2) return
  const [inicio, fin] = tramo
  const largo = corte.empalme / CUADROS_POR_SEGUNDO
  const vuelta = fin - inicio
  if (largo <= 0 || largo * 2 > vuelta) return
  const originales = Array.from(valores)
  const [de, a] = clavesDelRecorte(tiempos, corte)
  for (let k = de; k < a; k++) {
    const s = (tiempos[k] - (fin - largo)) / largo
    // Con tiempos de 32 bits, la clave del borde da apenas más que cero.
    if (s <= 1e-4) continue
    const w = Math.min(s, 1) ** 2 * (3 - 2 * Math.min(s, 1))
    const propio = originales.slice(k * n, (k + 1) * n)
    const antes = valorEn(tiempos, originales, n, tiempos[k] - vuelta, giro)
    const mezclado = mezcla(propio, antes, w, giro)
    for (let i = 0; i < n; i++) valores[k * n + i] = mezclado[i]
  }
}

/**
 * Le suma un giro fijo a cada clave de una pista de cuaterniones (x, y, z, w),
 * en los ejes del hueso. Es el ajuste de `ajustes-de-pose.json`.
 */
export function girar(valores: { length: number; [i: number]: number }, giro: ArrayLike<number>): void {
  const bx = giro[0]
  const by = giro[1]
  const bz = giro[2]
  const bw = giro[3]
  for (let i = 0; i + 3 < valores.length; i += 4) {
    const ax = valores[i]
    const ay = valores[i + 1]
    const az = valores[i + 2]
    const aw = valores[i + 3]
    valores[i] = aw * bx + ax * bw + ay * bz - az * by
    valores[i + 1] = aw * by - ax * bz + ay * bw + az * bx
    valores[i + 2] = aw * bz + ax * by - ay * bx + az * bw
    valores[i + 3] = aw * bw - ax * bx - ay * by - az * bz
  }
}

/** Le suma `cadera` (x, y, z) a cada clave de una pista de lugar: corre la cadera entera. */
export function correrCadera(valores: { length: number; [i: number]: number }, cadera: number[]): void {
  for (let i = 0; i + 2 < valores.length; i += 3) for (let eje = 0; eje < 3; eje++) valores[i + eje] += cadera[eje]
}

/**
 * Lo que un cuerpo le suma a una pose: un giro (x, y, z, w) por hueso y cuánto
 * se corre la cadera (x, y, z), en las unidades y los ejes de su pista.
 */
export interface AjusteDePose {
  giros?: Record<string, number[]>
  cadera?: number[]
}

/** Por modelo y por pose. Lo escribe `scripts/ajustar-poses.py`. */
export type AjustesDePose = Record<string, Record<string, AjusteDePose>>
