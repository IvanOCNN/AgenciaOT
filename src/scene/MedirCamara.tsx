import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { PerspectiveCamera, SkinnedMesh, Vector3, type Object3D } from 'three'
import { buscarMueble, NOMBRE_ESPACIO } from './anclas'
import { puestosCuarto } from './estudio'

/** Cada cuántos vértices se mira uno: con 4.000 por malla la caja sale al píxel. */
const MUESTRAS = 4000

function seDibuja(o: Object3D) {
  for (let n: Object3D | null = o; n; n = n.parent) if (!n.visible) return false
  return true
}

function esGato(o: Object3D) {
  for (let n: Object3D | null = o; n; n = n.parent) if (n.name === 'gato') return true
  return false
}

/**
 * Con `?medir`, cuánto ocupa cada persona en pantalla: su caja en píxeles, el
 * porcentaje del alto y los píxeles por metro. Va al DOM (`#medir-camara`, en
 * JSON) porque es lo que un script puede leer: lo usa `scripts/ver-camaras.mjs`.
 * El gato va aparte, como `gato`, con la matriz de la cámara (`vista`) para que
 * `scripts/gato/medir-gato.mjs` proyecte la vuelta entera.
 */
export function MedirCamara() {
  const get = useThree((s) => s.get)

  useEffect(() => {
    const salida = document.createElement('pre')
    salida.id = 'medir-camara'
    salida.hidden = true
    document.body.append(salida)

    const v = new Vector3()
    const anterior = new Vector3()

    const medir = () => {
      const { scene, camera, size } = get()
      const espacio = scene.getObjectByName(NOMBRE_ESPACIO)
      if (!espacio || !(camera instanceof PerspectiveCamera)) return

      const puestos = puestosCuarto.flatMap((p) => {
        const nodo = buscarMueble(espacio, p.id)
        return nodo ? [{ id: p.id, en: nodo.getWorldPosition(new Vector3()) }] : []
      })
      const cajas = new Map<string, { x0: number; y0: number; x1: number; y1: number; bajo: number; alto: number; centro: Vector3; n: number }>()

      scene.traverse((o) => {
        if (!(o instanceof SkinnedMesh) || !seDibuja(o)) return
        const cuenta = o.geometry.attributes.position.count
        const paso = Math.max(1, Math.floor(cuenta / MUESTRAS))
        // A quién pertenece: el puesto más cercano al primer vértice.
        o.getVertexPosition(0, v).applyMatrix4(o.matrixWorld)
        const puesto = esGato(o)
          ? { id: 'gato' }
          : puestos.reduce<(typeof puestos)[number] | null>(
              (m, p) => (!m || Math.hypot(p.en.x - v.x, p.en.z - v.z) < Math.hypot(m.en.x - v.x, m.en.z - v.z) ? p : m),
              null,
            )
        if (!puesto) return
        const c = cajas.get(puesto.id) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, bajo: Infinity, alto: -Infinity, centro: new Vector3(), n: 0 }
        cajas.set(puesto.id, c)
        for (let i = 0; i < cuenta; i += paso) {
          o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)
          c.bajo = Math.min(c.bajo, v.y)
          c.alto = Math.max(c.alto, v.y)
          c.centro.add(v)
          c.n++
          v.project(camera)
          if (v.z > 1) continue
          const x = ((v.x + 1) / 2) * size.width
          const y = ((1 - v.y) / 2) * size.height
          c.x0 = Math.min(c.x0, x)
          c.x1 = Math.max(c.x1, x)
          c.y0 = Math.min(c.y0, y)
          c.y1 = Math.max(c.y1, y)
        }
      })

      const medidas = [...cajas].map(([id, c]) => {
        const centro = c.centro.divideScalar(c.n)
        // Un metro vertical a la altura de la persona, en píxeles.
        const arriba = v.set(centro.x, centro.y + 0.5, centro.z).project(camera).y
        const abajo = v.set(centro.x, centro.y - 0.5, centro.z).project(camera).y
        const recorte = (n: number, tope: number) => Math.min(tope, Math.max(0, n))
        const visto = recorte(c.y1, size.height) - recorte(c.y0, size.height)
        const afuera = c.x1 < 0 || c.x0 > size.width || c.y1 < 0 || c.y0 > size.height || c.x0 === Infinity
        return {
          puesto: id,
          caja: [c.x0, c.y0, c.x1, c.y1].map(Math.round),
          altoMetros: +(c.alto - c.bajo).toFixed(2),
          pxPorMetro: Math.round(((arriba - abajo) / 2) * size.height),
          pctAlto: afuera ? 0 : +((100 * visto) / size.height).toFixed(1),
          entera: !afuera && c.x0 >= 0 && c.y0 >= 0 && c.x1 <= size.width && c.y1 <= size.height,
          distancia: +centro.distanceTo(camera.position).toFixed(2),
        }
      })

      const quieta = anterior.distanceTo(camera.position) < 0.002
      anterior.copy(camera.position)
      const gato = scene.getObjectByName('recorrido_gato')
      salida.textContent = JSON.stringify({
        paseo: gato && {
          lugar: gato.position.toArray(), rumbo: gato.rotation.y,
          acariciado: gato.userData.acariciado, gesto: gato.userData.gesto,
        },
        ancho: size.width,
        alto: size.height,
        fov: +camera.fov.toFixed(2),
        camara: camera.position.toArray().map((n) => +n.toFixed(3)),
        quieta,
        gente: medidas.filter((m) => m.puesto !== 'gato'),
        gato: medidas.find((m) => m.puesto === 'gato') ?? null,
        vista: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements.map((n) => +n.toFixed(6)),
      })
    }

    const id = setInterval(medir, 300)
    return () => {
      clearInterval(id)
      salida.remove()
    }
  }, [get])

  return null
}
