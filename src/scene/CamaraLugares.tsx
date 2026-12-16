import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { useAncla } from './useAncla'
import { ALTO_ARCO, movimiento, suavizar } from './encuadres'
import type { Lugar } from './lugares'

/**
 * Cuánto dura el viaje de un lugar a otro, en segundos.
 *
 * **Antes no había duración.** El movimiento era un `lerp` exponencial hacia el
 * destino: arrancaba rápido, frenaba al llegar y nunca terminaba del todo. En
 * papel suena bien y en pantalla no lo era, por dos motivos que se ven.
 *
 * El primero es que un exponencial **no tiene principio**: la cámara sale
 * disparada en el primer cuadro. El segundo es peor — ver `ALTO_ARCO`.
 *
 * 1,6 s; con `?camaras=`, lo que diga `encuadres.ts`.
 */
const VIAJE = movimiento.viaje

/**
 * Cuánto se levanta el viaje por encima de la recta, por metro recorrido.
 *
 * **La cámara iba en línea recta y la línea recta cruza la cabaña por adentro.**
 * De Servicios a Equipo hay que ir del living al altillo: en recta eso pasa a
 * través del piso del altillo, de la baranda y de la escalera. Se veía
 * exactamente así, como atravesar el edificio en vez de recorrerlo.
 *
 * Con el arco el trayecto sube hacia la mitad y baja al llegar, que es lo que
 * hace una cámara de verdad al cambiar de plano y lo que además la saca de
 * adentro de los muebles. 0,18 por metro deja el viaje largo —siete metros—
 * subiendo poco más de un metro en el medio: se nota como intención, no como un
 * salto.
 *
 * El número, `ALTO_ARCO`, vive en `encuadres.ts` para que el test de los
 * encuadres recorra el mismo camino.
 */

/**
 * Cuánto acompaña la cámara al mouse, en metros.
 *
 * **18 cm y no 45.** Con 45 el gesto dejaba de leerse como una cámara que
 * respira y pasaba a leerse como una cámara que alguien maneja: cruzar la
 * pantalla movía el plano casi un metro, lo suficiente para que los muebles del
 * primer plano se corrieran contra el fondo y distrajeran de la escena. El
 * paralaje tiene que notarse cuando lo buscás y no cuando no.
 *
 * Con `?camaras=` es más corto y sólo de costado: ver `MOVIMIENTO_CERCA`.
 */
const PARALAJE = movimiento.paralaje
/** Cuánto del paralaje va también hacia arriba y abajo. */
const PARALAJE_VERTICAL = movimiento.paralajeVertical

/** Qué tan rápido sigue al mouse. Bajo, para que se sienta pesada. */
const SEGUIMIENTO = 2.2

/**
 * Lleva la cámara al lugar elegido y la deja respirando ahí.
 *
 * La posición no está escrita a mano: sale del mueble al que apunta el lugar.
 * Escribir coordenadas a ojo sobre el bounding box del modelo nos dejó la
 * cámara afuera de la cabaña, porque esa caja incluye el deck y el terreno.
 *
 * Encima del lugar fijo hay un **paralaje suave con el mouse**: la cámara se
 * corre unos centímetros hacia donde mirás. No es una cámara libre — el plano
 * sigue siendo el mismo — pero alcanza para que la escena se sienta viva en
 * lugar de una foto. Es lo que hace la referencia.
 *
 * El movimiento entre lugares es exponencial y no lineal: arranca rápido y
 * frena al llegar, que es como se mueve una cámara de verdad.
 */
export function CamaraLugares({ lugar, activo = true }: { lugar: Lugar; activo?: boolean }) {
  const camera = useThree((s) => s.camera)
  const resuelta = useAncla(lugar.ancla)

  // Hasta que la cabaña llegue y el ancla se pueda resolver, vale el valor
  // medido de antemano. Es el mismo punto, así que cuando el ancla resuelve no
  // se ve ningún salto: la cámara ya estaba ahí.
  const horneada = useMemo(
    () => (lugar.miraHorneada ? new Vector3(...lugar.miraHorneada) : null),
    [lugar.miraHorneada],
  )
  const mira = resuelta ?? horneada

  const base = useRef(new Vector3())
  const destino = useRef(new Vector3())
  const miraActual = useRef(new Vector3())
  const desvio = useRef(new Vector3())
  const arrancado = useRef(false)

  /** De dónde sale el viaje: la posición y la mirada al empezarlo. */
  const desdeDonde = useRef(new Vector3())
  const desdeQueMira = useRef(new Vector3())
  /** El punto de control del arco, a mitad de camino y más arriba. */
  const control = useRef(new Vector3())
  /** Cuánto lleva el viaje, en segundos. Igual a `VIAJE`, ya llegó. */
  const viajando = useRef(VIAJE)
  /** El lugar del que se está viajando, para saber cuándo arranca uno nuevo. */
  const ultimoLugar = useRef(lugar.id)

  useFrame((estado, delta) => {
    if (!activo || !mira) return

    /*
      **Un viaje arranca cuando cambia el lugar, no cuando cambia el destino.**

      Es la diferencia con el `lerp` de antes, que perseguía el destino cuadro a
      cuadro sin saber que estaba viajando. Sabiéndolo se pueden hacer las dos
      cosas que faltaban: darle una duración con principio y final, y curvarlo.
    */
    if (ultimoLugar.current !== lugar.id && arrancado.current) {
      ultimoLugar.current = lugar.id
      viajando.current = 0
      desdeDonde.current.copy(camera.position)
      desdeQueMira.current.copy(miraActual.current)
    }

    // El lugar: la cámara se para a `distancia` del punto, girada `giro`.
    base.current.set(
      mira.x + Math.sin(lugar.giro) * lugar.distancia,
      mira.y + lugar.altura,
      mira.z + Math.cos(lugar.giro) * lugar.distancia,
    )

    // El paralaje se aplica perpendicular a la mirada, no en ejes del mundo:
    // así funciona igual desde cualquier ángulo de la cabaña.
    const objetivoX = estado.pointer.x * PARALAJE
    const objetivoY = estado.pointer.y * PARALAJE * PARALAJE_VERTICAL
    const seguir = 1 - Math.exp(-SEGUIMIENTO * delta)
    desvio.current.x += (objetivoX - desvio.current.x) * seguir
    desvio.current.y += (objetivoY - desvio.current.y) * seguir

    destino.current.copy(base.current)
    destino.current.x += Math.cos(lugar.giro) * desvio.current.x
    destino.current.z -= Math.sin(lugar.giro) * desvio.current.x
    destino.current.y += desvio.current.y

    // El primer cuadro no se anima: la escena abre ya encuadrada.
    if (!arrancado.current) {
      camera.position.copy(destino.current)
      miraActual.current.copy(mira)
      camera.lookAt(miraActual.current)
      arrancado.current = true
      ultimoLugar.current = lugar.id
      return
    }

    if (viajando.current < VIAJE) {
      viajando.current = Math.min(VIAJE, viajando.current + delta)
      const t = suavizar(viajando.current / VIAJE)

      /*
        **Una curva de Bézier de tres puntos, no una recta.**

        El de control va en el medio del trayecto y levantado: eso es todo lo que
        hace falta para que el camino salga curvo y por arriba. Se recalcula en
        cada cuadro porque el destino respira con el paralaje, y cuesta tres
        restas.
      */
      control.current.addVectors(desdeDonde.current, destino.current).multiplyScalar(0.5)
      control.current.y += desdeDonde.current.distanceTo(destino.current) * ALTO_ARCO

      const u = 1 - t
      camera.position
        .copy(desdeDonde.current)
        .multiplyScalar(u * u)
        .addScaledVector(control.current, 2 * u * t)
        .addScaledVector(destino.current, t * t)

      // La mirada va derecho de un punto al otro: curvarla también marearía.
      miraActual.current.lerpVectors(desdeQueMira.current, mira, t)
      camera.lookAt(miraActual.current)
      return
    }

    // Ya llegó: sólo queda el paralaje, que sigue al mouse sin prisa.
    const paso = 1 - Math.exp(-SEGUIMIENTO * delta)
    camera.position.lerp(destino.current, paso)
    miraActual.current.lerp(mira, paso)
    camera.lookAt(miraActual.current)
  })

  return null
}
