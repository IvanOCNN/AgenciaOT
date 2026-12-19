/**
 * Le pega una pose compartida a un personaje para Blender, con lo mismo que le
 * hace el sitio en `clipsDePose.ts`: el recorte, la cadera quieta, sólo las
 * pistas que le sirven a cualquier cuerpo y el ajuste de éste.
 *
 * Lo usa `scripts/preparar-cuarto.mjs`, y `clipsDePose.test.ts` compara los dos
 * caminos clave por clave: si se separan, el chequeo de traspasos mira una pose
 * que el sitio no muestra. Los imports llevan extensión para que Node lo cargue.
 */
import type { Accessor, Document } from '@gltf-transform/core'
import {
  RECORTES,
  claveAntesDelRecorte,
  clavesDelRecorte,
  ejeVertical,
  empalmar,
  girar,
  huesoDeMixamo,
  correrCadera,
  pistaDePose,
  tramoDelClip,
} from './poses.ts'
import type { AjusteDePose, Recorte, Recortes } from './poses.ts'

const TOPE: Record<string, number> = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 }

/** meshopt deja los cuaterniones en enteros normalizados: Blender los quiere en float. */
function aFloat(acc: Accessor): Float32Array {
  const arr = acc.getArray()
  if (!arr) return new Float32Array()
  const salida = new Float32Array(arr.length)
  const max = acc.getNormalized() && !(arr instanceof Float32Array) ? TOPE[arr.constructor.name] : 0
  for (let i = 0; i < arr.length; i++) salida[i] = max ? Math.max(arr[i] / max, -1) : arr[i]
  return salida
}

/**
 * Copia las animaciones de `pose` a `doc` con el nombre `nombre`, por nombre de
 * hueso. `cruda` la deja con el esqueleto con que se hizo y sin ajuste: es la
 * referencia de `scripts/ajustar-poses.py`. `recortes` es para los tests.
 */
export function copiarPose(
  pose: Document,
  doc: Document,
  nombre: string,
  ajuste?: AjusteDePose,
  cruda = false,
  recortes: Recortes = RECORTES,
): void {
  copiar(pose, doc, nombre, ajuste, cruda, recortes, false)
}

/**
 * Lo mismo con un clip propio (`clips`, en `team.ts`), como `clipPropio` en el
 * sitio: sin ajuste, sin recorte y con la cadera donde la dejó. Las cosas del
 * clip (`prop_*`) no viajan: el cuerpo no tiene esos nodos.
 */
export function copiarPosePropia(pose: Document, doc: Document, nombre: string): void {
  copiar(pose, doc, nombre, undefined, false, {}, true)
}

function copiar(
  pose: Document,
  doc: Document,
  nombre: string,
  ajuste: AjusteDePose | undefined,
  cruda: boolean,
  recortes: Recortes,
  propia: boolean,
): void {
  const huesos = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]))
  const buffer = doc.getRoot().listBuffers()[0]
  const corte: Recorte | undefined = recortes[nombre]
  const tramo = (acc: Accessor): [number, number] =>
    corte ? clavesDelRecorte(acc.getArray() ?? [], corte) : [0, acc.getCount()]

  for (const origen of pose.getRoot().listAnimations()) {
    const canales = origen.listChannels().filter((c) => huesos.has(c.getTargetNode()?.getName() ?? ''))
    // Como en el sitio: el clip va de su primera a su última clave, entre todas las pistas de la pose.
    const entradas = origen.listChannels().map((c) => c.getSampler()?.getInput()?.getArray())
    const [inicio, fin] = tramoDelClip(
      entradas.filter((t) => t != null),
      corte,
    )

    const tiempos = new Map<Accessor, Accessor>()
    const anim = doc.createAnimation(nombre)
    for (const canal of canales) {
      const nodo = canal.getTargetNode()!.getName()
      const ruta = canal.getTargetPath()
      const s = canal.getSampler()
      const entrada = s?.getInput()
      const salida = s?.getOutput()
      if (!s || !entrada || !salida || !ruta) continue
      if (!cruda && !pistaDePose(nodo, ruta)) continue
      if (s.getInterpolation() === 'CUBICSPLINE') {
        throw new Error(`${nombre}: ${nodo} viene en CUBICSPLINE, y acá se recorta y se gira clave por clave`)
      }
      let [de, a] = tramo(entrada)
      // Sin claves adentro del recorte no se tira: se queda con la de antes.
      const sostenida = a <= de
      if (sostenida) {
        if (!corte || entrada.getCount() === 0) continue
        de = claveAntesDelRecorte(entrada.getArray()!, corte)
        a = de + 1
      }
      if (!tiempos.has(entrada)) {
        const t = Float32Array.from(entrada.getArray()!.slice(de, a) as ArrayLike<number>)
        for (let i = 0; i < t.length; i++) t[i] = sostenida ? 0 : t[i] - inicio
        tiempos.set(entrada, doc.createAccessor().setType('SCALAR').setArray(t).setBuffer(buffer))
      }

      const n = salida.getElementSize()
      const todos = aFloat(salida)
      if (corte && !sostenida) empalmar(entrada.getArray()!, todos, n, corte, [inicio, fin], ruta === 'rotation')
      const valores = todos.slice(de * n, a * n)
      if (!propia && ruta === 'translation' && /Hips$/.test(nodo)) {
        // Como `recortar` y `stripRootMotion`: la cadera sube y baja, pero no se corre de donde arrancó.
        const alto = ejeVertical(todos)
        for (let i = 0; i < valores.length; i += 3) {
          for (const eje of [0, 1, 2]) if (eje !== alto) valores[i + eje] = todos[eje]
        }
        if (!cruda && ajuste?.cadera) correrCadera(valores, ajuste.cadera)
      }
      const giro = !cruda && ruta === 'rotation' ? ajuste?.giros?.[huesoDeMixamo(nodo)] : undefined
      if (giro) girar(valores, giro)

      const sampler = doc
        .createAnimationSampler()
        .setInput(tiempos.get(entrada)!)
        .setOutput(doc.createAccessor().setType(salida.getType()).setArray(valores).setBuffer(buffer))
        .setInterpolation(s.getInterpolation())
      anim
        .addSampler(sampler)
        .addChannel(doc.createAnimationChannel().setTargetNode(huesos.get(nodo)!).setTargetPath(ruta).setSampler(sampler))
    }
  }
}
