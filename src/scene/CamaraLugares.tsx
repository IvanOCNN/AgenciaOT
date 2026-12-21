import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { useAncla } from './useAncla'
import { aplicarFov, BALANCEO, controlDelViaje, duracionDelViaje, FOV, fovDeLugar, hayCorte, movimiento, suavizar } from './encuadres'
import type { Lugar } from './lugares'
import { llegada } from './llegada'

/*
  **Por qué un viaje con duración y en arco.** Antes era un `lerp` exponencial
  hacia el destino: sin principio —la cámara salía disparada en el primer
  cuadro— y en línea recta, que cruza los muebles por adentro. Ahora el viaje
  sabe que viaja: dura según los metros (`duracionDelViaje`), arranca y llega
  quieto, y va por una Bézier que sube `ALTO_ARCO` por metro hacia la mitad,
  nunca por encima de `TECHO_DEL_ARCO`: más arriba están las vigas.

  **El paralaje** corre la cámara de costado hacia donde está el mouse: 7 cm,
  lo justo para que se note si lo buscás. Por qué ese número, en `encuadres.ts`.
*/

const PARALAJE = movimiento.paralaje
const PARALAJE_VERTICAL = movimiento.paralajeVertical

/** Qué tan rápido sigue al mouse. Bajo, para que se sienta pesada. */
const SEGUIMIENTO = 2.2

/** Con `prefers-reduced-motion` no se viaja ni se balancea: se corta. */
const QUIETO = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
const BALANCEA = movimiento.balanceo && !QUIETO
const VUELTA = Math.PI * 2
const GRADO = Math.PI / 180

/**
 * Lleva la cámara al lugar elegido y la deja respirando ahí.
 *
 * La posición no está escrita a mano: sale del mueble al que apunta el lugar.
 * Encima va el paralaje con el mouse y el balanceo de cámara de mano
 * (`BALANCEO`). Un lugar `fija` es una cámara de survival horror: se entra y se
 * sale cortando, y ahí no se mueve nada.
 *
 * También lleva el FOV, con el mismo reloj y la misma curva que la posición:
 * el viaje sabe cuánto dura y el ángulo tiene que llegar con la cámara.
 */
export function CamaraLugares({ lugar, activo = true }: { lugar: Lugar; activo?: boolean }) {
  const camera = useThree((s) => s.camera)
  const resuelta = useAncla(lugar.ancla)

  // Hasta que la escena llegue y el ancla se pueda resolver, vale el valor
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

  /** De dónde sale el viaje: la posición, la mirada y el FOV al empezarlo. */
  const desdeDonde = useRef(new Vector3())
  const desdeQueMira = useRef(new Vector3())
  const desdeFov = useRef(FOV)
  /** El punto de control del arco, a mitad de camino y más arriba. */
  const control = useRef(new Vector3())
  /** Cuánto lleva el viaje y cuánto dura, en segundos. Iguales, ya llegó. */
  const viajando = useRef(0)
  const duracion = useRef(0)
  /** Hacia qué lado gira el viaje: 1, -1 o 0. La cámara se inclina hacia ahí. */
  const curva = useRef(0)
  /** La inclinación de ahora y con la que salió el viaje: encadenando dos, no salta. */
  const inclinacion = useRef(0)
  const desdeInclinacion = useRef(0)
  const fovAhora = useRef(FOV)
  /** El lugar del que se está viajando, para saber cuándo arranca uno nuevo. */
  const ultimo = useRef<Lugar | null>(null)
  /** El reloj del balanceo. */
  const reloj = useRef(0)

  useFrame((estado, delta) => {
    if (!activo || !mira) return
    const aspecto = estado.size.height ? estado.size.width / estado.size.height : 1
    const fov = fovDeLugar(lugar, aspecto)
    const quieta = lugar.fija || !BALANCEA

    // El lugar: la cámara se para a `distancia` del punto, girada `giro`.
    base.current.set(
      mira.x + Math.sin(lugar.giro) * lugar.distancia,
      mira.y + lugar.altura,
      mira.z + Math.cos(lugar.giro) * lugar.distancia,
    )

    /*
      **Un viaje arranca cuando cambia el lugar, no cuando cambia el destino.**
      Con la pantalla girada el lugar trae otro encuadre pero es el mismo: ahí
      no se viaja, la cámara lo sigue sin prisa.
    */
    if (arrancado.current && ultimo.current?.id !== lugar.id) {
      if (QUIETO || hayCorte(ultimo.current ?? undefined, lugar)) {
        // Un corte: el próximo cuadro abre ya encuadrado, como el primero.
        arrancado.current = false
        desvio.current.set(0, 0, 0)
        inclinacion.current = 0
      } else {
        desdeDonde.current.copy(camera.position)
        desdeQueMira.current.copy(miraActual.current)
        desdeFov.current = fovAhora.current
        desdeInclinacion.current = inclinacion.current
        viajando.current = 0
        duracion.current = duracionDelViaje(desdeDonde.current.distanceTo(base.current))
        // El signo de la vuelta que da la mirada, visto desde arriba.
        const ax = desdeQueMira.current.x - desdeDonde.current.x
        const az = desdeQueMira.current.z - desdeDonde.current.z
        const bx = mira.x - base.current.x
        const bz = mira.z - base.current.z
        curva.current = Math.sign(az * bx - ax * bz)
      }
    }
    ultimo.current = lugar
    llegada.lugar = lugar.id
    llegada.quieta = viajando.current >= duracion.current

    // El paralaje se aplica perpendicular a la mirada, no en ejes del mundo:
    // así funciona igual desde cualquier ángulo de la escena.
    const seguir = 1 - Math.exp(-SEGUIMIENTO * delta)
    const objetivoX = lugar.fija || QUIETO ? 0 : estado.pointer.x * PARALAJE
    const objetivoY = lugar.fija || QUIETO ? 0 : estado.pointer.y * PARALAJE * PARALAJE_VERTICAL
    desvio.current.x += (objetivoX - desvio.current.x) * seguir
    desvio.current.y += (objetivoY - desvio.current.y) * seguir

    // El balanceo: tres senos de períodos que no coinciden, así no se nota el ciclo.
    let costado = desvio.current.x
    let alto = desvio.current.y
    let ladeo = 0
    if (!quieta) {
      reloj.current += delta
      const [p1, p2, p3] = BALANCEO.periodos
      costado += Math.sin((reloj.current * VUELTA) / p1) * BALANCEO.metros
      alto += Math.sin((reloj.current * VUELTA) / p2 + 1.3) * BALANCEO.metros * 0.6
      ladeo = Math.sin((reloj.current * VUELTA) / p3 + 0.7) * BALANCEO.grados * GRADO
    }

    destino.current.copy(base.current)
    destino.current.x += Math.cos(lugar.giro) * costado
    destino.current.z -= Math.sin(lugar.giro) * costado
    destino.current.y += alto


    // El primer cuadro, y después de un corte, no se anima: abre ya encuadrado.
    if (!arrancado.current) {
      camera.position.copy(destino.current)
      miraActual.current.copy(mira)
      camera.lookAt(miraActual.current)
      fovAhora.current = fov
      viajando.current = duracion.current = 0
      aplicarFov(estado.camera, fov, aspecto)
      arrancado.current = true
      return
    }

    if (viajando.current < duracion.current) {
      viajando.current = Math.min(duracion.current, viajando.current + delta)
      const t = suavizar(viajando.current / duracion.current)

      // Una Bézier de tres puntos: el de control va en el medio y levantado, hasta las vigas.
      // Se recalcula cada cuadro porque el destino respira con el paralaje.
      controlDelViaje(desdeDonde.current, destino.current, control.current)

      const u = 1 - t
      camera.position
        .copy(desdeDonde.current)
        .multiplyScalar(u * u)
        .addScaledVector(control.current, 2 * u * t)
        .addScaledVector(destino.current, t * t)

      // La mirada va derecho de un punto al otro: curvarla también marearía.
      miraActual.current.lerpVectors(desdeQueMira.current, mira, t)
      camera.lookAt(miraActual.current)
      // Inclinada hacia la curva, más en la mitad y nada en las puntas; si el
      // viaje salió de otro a medio camino, la de antes se apaga de a poco.
      if (BALANCEA) {
        inclinacion.current = desdeInclinacion.current * u + curva.current * Math.sin(Math.PI * t) * BALANCEO.inclinacion * GRADO
        camera.rotateZ(ladeo + inclinacion.current)
      }

      fovAhora.current = desdeFov.current + (fov - desdeFov.current) * t
      aplicarFov(estado.camera, fovAhora.current, aspecto)
      return
    }

    // Ya llegó: sólo queda el paralaje y el balanceo, que siguen sin prisa.
    // Con movimiento reducido, girar el teléfono tampoco desliza: salta.
    inclinacion.current = 0
    const paso = QUIETO ? 1 : seguir
    camera.position.lerp(destino.current, paso)
    miraActual.current.lerp(mira, paso)
    camera.lookAt(miraActual.current)
    if (ladeo) camera.rotateZ(ladeo)
    fovAhora.current = fov
    aplicarFov(estado.camera, fov, aspecto)
  })

  return null
}
