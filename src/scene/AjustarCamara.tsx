import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Vector3 } from 'three'
import { useAncla } from './useAncla'
import { FOV, juego } from './encuadres'
import type { Lugar } from './lugares'

/** Un punto de Blender (Z arriba) pasado a three: (x, z, -y). */
function puntoDeUrl(clave: string) {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get(clave)?.split(',').map(Number)
  return v?.length === 3 && v.every(Number.isFinite) ? new Vector3(v[0], v[2], -v[1]) : null
}

const DESDE = puntoDeUrl('desde')
const HACIA = puntoDeUrl('hacia')

/**
 * Modo de ajuste: mové la cámara con el mouse y te dice qué escribir.
 *
 * Se activa con `?ajustar` en la URL. Toma la posición a la que llegaste y la
 * traduce a los tres números que usa `lugares.ts` —distancia, altura y giro—
 * respecto del mueble al que apunta ese lugar.
 *
 * Existe porque afinar encuadres a ciegas no funciona: quien mira la pantalla
 * ajusta en segundos lo que estimar a ojo no acierta nunca.
 *
 * Con `&desde=x,y,z&hacia=x,y,z`, en metros de Blender, arranca ahí: es lo que
 * usa `scripts/ver-cerca.mjs` para mirar un mueble de cerca.
 */
export function AjustarCamara({ lugar, onValores }: { lugar: Lugar; onValores: (t: string) => void }) {
  const camera = useThree((s) => s.camera)
  const mira = useAncla(lugar.ancla)
  const [, tick] = useState(0)

  useEffect(() => {
    if (DESDE) camera.position.copy(DESDE)
  }, [camera])

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 350)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!mira) return

    const d = new Vector3().subVectors(camera.position, mira)
    const distancia = Math.hypot(d.x, d.z)
    const altura = d.y
    // Mismo criterio que CamaraLugares: x usa seno y z coseno.
    const giro = Math.atan2(d.x, d.z)

    onValores(
      [
        `lugar '${lugar.id}' — pegá esto en ${juego ? 'encuadres.ts' : 'lugares.ts'}:`,
        '',
        `    distancia: ${distancia.toFixed(2)},`,
        `    altura: ${altura.toFixed(2)},`,
        `    giro: ${giro.toFixed(3)},`,
        `    fov: ${lugar.fov ?? FOV}, // no cambia con el mouse`,
        '',
        `cámara en ${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)}`,
        `mira ${lugar.ancla.objeto}`,
      ].join('\n'),
    )
  })

  return <OrbitControls makeDefault target={HACIA ?? mira ?? undefined} />
}
