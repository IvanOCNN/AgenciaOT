import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Vector3 } from 'three'
import { NOMBRE_ESPACIO } from '../../scene/anclas'
import { ponerCursor, tapada } from '../tapada'
import { MONITOR_GAMER, abrirRuta, cargarJuego, ofrecer, ruta } from './abierto'
import { inspeccionando } from '../../scene/inspeccion/estado'
import { CON_ACCION } from '../../scene/zonas'

/** Cada cuánto se pregunta, con el cursor encima, si algo del estudio lo tapa. */
const CADA_MS = 120

/**
 * La caja invisible sobre el monitor de la PC gamer: con el cursor encima, la
 * mano; al tocarla, "Jugar a RUTA 12" donde se tocó. No dibuja nada.
 */
export function ZonaRuta() {
  const [ancho, alto, fondo] = MONITOR_GAMER.caja
  const [x, y, z] = MONITOR_GAMER.lugar
  const lienzo = useThree((s) => s.gl.domElement)
  const escena = useThree((s) => s.scene)
  const camara = useThree((s) => s.camera)
  const ultima = useRef(0)

  useEffect(() => () => ponerCursor(lienzo, ''), [lienzo])

  // Para `scripts/ver-ruta.mjs`: dónde cae el monitor en pantalla, y abrir sin tocar.
  useEffect(() => {
    const ventana = window as unknown as Record<string, unknown>
    ventana.__ruta = {
      abrir: abrirRuta,
      enPantalla: () => {
        const p = new Vector3(x, y, z).project(camara)
        const r = lienzo.getBoundingClientRect()
        return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
      },
    }
    return () => void delete ventana.__ruta
  }, [camara, lienzo, x, y, z])

  const mirar = (e: ThreeEvent<PointerEvent>, ya = false) => {
    if (ruta.jugando || inspeccionando()) {
      ponerCursor(lienzo, '')
      return
    }
    const ahora = performance.now()
    if (!ya && ahora - ultima.current < CADA_MS) return
    ultima.current = ahora
    const encima = !tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))
    if (encima) void cargarJuego()
    ponerCursor(lienzo, encima ? 'pointer' : '')
  }
  const clic = (e: ThreeEvent<MouseEvent>) => {
    if (ruta.jugando || inspeccionando() || tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))) return
    e.stopPropagation()
    void cargarJuego()
    ofrecer(e.nativeEvent.clientX, e.nativeEvent.clientY)
  }

  return (
    <mesh position={[x, y, z]} userData={{ [CON_ACCION]: true }} onPointerOver={(e) => mirar(e, true)} onPointerMove={(e) => mirar(e)} onPointerOut={() => ponerCursor(lienzo, '')} onClick={clic}>
      <boxGeometry args={[ancho, alto, fondo]} />
      {/* No se dibuja, pero el rayo la encuentra: cero llamadas. */}
      <meshBasicMaterial visible={false} />
    </mesh>
  )
}
