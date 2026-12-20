import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Vector3 } from 'three'
import { NOMBRE_ESPACIO } from '../../scene/anclas'
import { ponerCursor, tapada } from '../tapada'
import { MESA_EN_EL_ESTUDIO, abrirPool, cargarJuego, ofrecer, pool } from './abierto'
import { inspeccion } from '../../scene/inspeccion/estado'

/**
 * Con algo de la inspección abierto, volando o recién cerrado, la mesa no se
 * toca: arrastrar un póster delante del paño ofrecía jugar.
 */
const inspeccionando = () => inspeccion.abierto !== null || inspeccion.progreso > 0 || performance.now() - inspeccion.cerradoEn < 300

/** Cada cuánto se pregunta, con el cursor encima, si algo del estudio la tapa. */
const CADA_MS = 120

/**
 * La caja invisible sobre la mesa de pool: con el cursor encima, la mano; al
 * tocarla, el botón "Jugar al pool" donde se tocó. No dibuja nada.
 */
export function ZonaPool() {
  const [ancho, alto, fondo] = MESA_EN_EL_ESTUDIO.caja
  const [x, y, z] = MESA_EN_EL_ESTUDIO.lugar
  const lienzo = useThree((s) => s.gl.domElement)
  const escena = useThree((s) => s.scene)
  const ultima = useRef(0)
  const encima = useRef(false)

  const camara = useThree((s) => s.camera)

  useEffect(() => () => ponerCursor(lienzo, ''), [lienzo])

  // Para `scripts/ver-pool.mjs`: dónde cae el paño en pantalla, y abrir sin tocar.
  useEffect(() => {
    const ventana = window as unknown as Record<string, unknown>
    ventana.__pool = {
      abrir: abrirPool,
      enPantalla: () => {
        const p = new Vector3(x, y + alto, z).project(camara)
        const r = lienzo.getBoundingClientRect()
        return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
      },
    }
    return () => void delete ventana.__pool
  }, [camara, lienzo, x, y, z, alto])

  const mirar = (e: ThreeEvent<PointerEvent>, ya = false) => {
    if (pool.jugando) return
    if (inspeccionando()) {
      // Si la mano ya estaba por la mesa, que no quede sobre lo abierto.
      encima.current = false
      ponerCursor(lienzo, '')
      return
    }
    const ahora = performance.now()
    if (!ya && ahora - ultima.current < CADA_MS) return
    ultima.current = ahora
    encima.current = !tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))
    if (encima.current) void cargarJuego()
    ponerCursor(lienzo, encima.current ? 'pointer' : '')
  }
  const sale = () => {
    encima.current = false
    ponerCursor(lienzo, '')
  }
  const clic = (e: ThreeEvent<MouseEvent>) => {
    if (pool.jugando || inspeccionando() || tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))) return
    e.stopPropagation()
    void cargarJuego()
    ofrecer(e.nativeEvent.clientX, e.nativeEvent.clientY)
  }

  return (
    <mesh position={[x, y + alto / 2, z]} onPointerOver={(e) => mirar(e, true)} onPointerMove={(e) => mirar(e)} onPointerOut={sale} onClick={clic}>
      <boxGeometry args={[ancho, alto, fondo]} />
      {/* No se dibuja, pero el rayo la encuentra: cero llamadas. */}
      <meshBasicMaterial visible={false} />
    </mesh>
  )
}
