import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { WebGLRenderTarget } from 'three'
import type { Camera, Material, Object3D, Scene, WebGLRenderer } from 'three'
import { conMaterialesLimpios, entrada } from './revelado'

/**
 * Compilar shaders sin trabar el hilo principal.
 *
 * three compila cada programa la primera vez que dibuja algo con ese material,
 * y en ese cuadro espera al driver: con 83 programas eran ~3 s de página
 * congelada. `compile` los manda a compilar en paralelo
 * (`KHR_parallel_shader_compile`) y `esperar` avisa cuando están, sin bloquear.
 */

// La escena se dibuja en el búfer de `Post`, no en pantalla, y three arma otro
// programa según el destino (sin tone mapping, en espacio lineal). Compilar con
// la pantalla como destino daría programas que después nadie usa.
let bufer: WebGLRenderTarget | null = null

/** Cuánto se espera como mucho: si el driver no avisa, se sigue igual. */
const TOPE = 6000

/**
 * Espera a que los programas de `materiales` estén listos, o al tope.
 *
 * Es la espera de `compileAsync`, rehecha: la de three revienta si un material
 * se descarta mientras compila (pasa en desarrollo, donde StrictMode desmonta y
 * vuelve a montar). Uno descartado ya no tiene programa y se da por listo.
 */
function esperar(gl: WebGLRenderer, materiales: Set<Material>) {
  const limite = performance.now() + TOPE
  return new Promise<void>((listo) => {
    const mirar = () => {
      for (const m of materiales) {
        const { currentProgram: programa } = gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }
        if (!programa || programa.isReady()) materiales.delete(m)
      }
      if (materiales.size === 0 || performance.now() > limite) listo()
      else setTimeout(mirar, 10)
    }
    mirar()
  })
}

/**
 * Compila lo que `objeto` usa ahora y, si la entrada sigue abierta, también lo
 * que va a usar cuando cierre: si no, el cierre recompila en el cuadro.
 */
export function compilar(gl: WebGLRenderer, objeto: Object3D, camara: Camera, escena: Scene) {
  bufer ??= new WebGLRenderTarget(1, 1)
  const previo = gl.getRenderTarget()
  gl.setRenderTarget(bufer)
  // `compile` manda los programas al driver en esta misma llamada; lo asíncrono es sólo la espera.
  const materiales = gl.compile(objeto, camara, escena)
  if (!entrada.terminado) {
    for (const m of conMaterialesLimpios(objeto, () => gl.compile(objeto, camara, escena))) materiales.add(m)
  }
  gl.setRenderTarget(previo)
  return esperar(gl, materiales)
}

/** `true` cuando los shaders de `objeto` están compilados: hasta ahí, mejor no mostrarlo. */
export function useCompilado(objeto: Object3D | null) {
  const gl = useThree((s) => s.gl)
  const camara = useThree((s) => s.camera)
  const escena = useThree((s) => s.scene)
  const [listo, setListo] = useState<Object3D | null>(null)

  useEffect(() => {
    if (!objeto) return
    let vivo = true
    void compilar(gl, objeto, camara, escena).then(() => vivo && setListo(objeto))
    return () => {
      vivo = false
    }
  }, [gl, objeto, camara, escena])

  return objeto !== null && listo === objeto
}
