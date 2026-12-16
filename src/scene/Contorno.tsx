import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Line, LineBasicMaterial, Mesh, MeshBasicMaterial } from 'three'
import type { Object3D } from 'three'
import { barrerLineas, entrada, materialPlano } from './revelado'

const CONTORNO = '/models/escena/cuarto-contorno.glb'

useGLTF.preload(CONTORNO)

/** Cuánto tarda el contorno en aparecer cuando llega, en segundos. */
const APARICION = 0.45

/**
 * El material de las líneas. Uno solo para toda la página: el contorno se
 * dibuja una vez, y así su opacidad se puede mover en cada cuadro sin que sea
 * el resultado de ningún hook —que es lo que las reglas de react-hooks no
 * dejan tocar—.
 */
const material = new LineBasicMaterial({
  // Blanco puro. Era '#dce8f5', un blanco azulado, y sobre el fondo azulado de
  // antes toda la entrada quedaba teñida: se veía como una escena nocturna a
  // medio cargar en vez del plano en blanco y negro de la referencia.
  color: '#ffffff',
  transparent: true,
  opacity: 0,
  // Son un dibujo, no geometría de la escena: no tienen que tapar nada ni
  // pelear por el z-buffer cuando el estudio aparece encima.
  depthWrite: false,
  toneMapped: false,
})

/**
 * La obra del estudio, que viene en el mismo archivo que las líneas: tapa las
 * de atrás y lleva los cuadraditos mientras `cuarto.glb` baja. El vidrio, negro
 * y sin trama. Ver `hornear-contorno.mjs`.
 */
const plano = materialPlano()
const vidrio = new MeshBasicMaterial({ color: '#000000', fog: false, toneMapped: false })

/**
 * Desde y hasta dónde se desvanecen las líneas, en metros.
 *
 * De lejos dos líneas caen a menos de un píxel y con antialias apagado eso es
 * moiré: puntos fijos que parecen cuadraditos estáticos. No baja a cero porque
 * el fondo también tiene que leerse.
 */
const CERCA = 6
const LEJOS = 17
const LEJOS_OPACIDAD = 0.25

/**
 * Cuánto se acerca cada línea a la cámara, en fracción de su distancia.
 *
 * Las líneas de los tablones caen **sobre** la pared, a la misma profundidad,
 * y una línea y un triángulo no interpolan la profundidad igual: un tramo
 * ganaba y otro perdía, y la línea salía en guiones. Acercándola un 0,3% —3 cm
 * a diez metros— gana siempre sin asomar por detrás de nada que tenga grosor.
 */
const ACERCAR = 0.003

// Por onBeforeCompile y no por la niebla de la escena: ésa empieza a los 30 y
// adentro del estudio no llega a actuar.
material.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying float vDistLinea;\nvoid main() {')
    .replace(
      '#include <fog_vertex>',
      '#include <fog_vertex>\n  vDistLinea = -(modelViewMatrix * vec4(transformed, 1.0)).z;',
    )
    // Sólo la profundidad: x e y quedan como las dejó el chunk.
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  vec4 cercaLinea = projectionMatrix * vec4(mvPosition.xyz * ${(1 - ACERCAR).toFixed(4)}, 1.0);
  gl_Position.z = cercaLinea.z / cercaLinea.w * gl_Position.w;`,
    )
  barrerLineas(shader)

  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'varying float vDistLinea;\nvoid main() {')
    .replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      gl_FragColor.a *= mix(
        1.0,
        ${LEJOS_OPACIDAD.toFixed(2)},
        smoothstep(${CERCA.toFixed(1)}, ${LEJOS.toFixed(1)}, vDistLinea)
      );`,
    )
}

/**
 * El estudio dibujado en líneas.
 *
 * Es lo primero que se ve: el espacio entero en contorno, con la cámara ya en
 * su lugar, mientras el modelo con textura todavía está bajando. Pesa una
 * fracción de `cuarto.glb`, así que llega mucho antes — y esa diferencia no es
 * un detalle de implementación, es el efecto.
 *
 * Las aristas vienen horneadas por `scripts/hornear-contorno.mjs`. Sacarlas en
 * el navegador cuesta entre 510 y 700 ms de hilo principal, que es exactamente
 * el momento en el que no se puede frenar nada.
 */
/** ?sinlineas: dibuja sin contorno, para saber qué capa produce un artefacto. */
const sinLineas =
  typeof window !== 'undefined' && window.location.search.includes('sinlineas')

export function Contorno({ onListo }: { onListo?: () => void }) {
  const { scene } = useGLTF(CONTORNO)
  const aparicion = useRef(0)


  /**
   * El objeto entero, no sólo su geometría.
   *
   * El .glb va cuantizado a 14 bits, y la escala y el corrimiento que deshacen
   * esa cuantización viven en el **nodo padre**, no en la malla. Quedarse sólo
   * con la geometría los tira, y el contorno aparece diminuto al lado del
   * origen en vez de alrededor de la cámara. Costó un rato entenderlo.
   */
  const objeto = useMemo(() => {
    const copia = scene.clone(true)
    copia.traverse((o: Object3D) => {
      // Modo LINES: el GLTFLoader devuelve LineSegments, que hereda de Line y
      // no de Mesh. Buscar Mesh acá no encuentra nada.
      if (o instanceof Line) o.material = material
      else if (o instanceof Mesh) o.material = o.name === 'vidrios' ? vidrio : plano
    })
    return copia
  }, [scene])

  // Montar es haber cargado: <Suspense> no monta a sus hijos antes. Es la
  // señal para que la cortina se abra, porque recién acá hay algo que mostrar.
  useEffect(() => {
    onListo?.()
  }, [onListo])

  useFrame((_, delta) => {
    aparicion.current = Math.min(1, aparicion.current + delta / APARICION)
    // Dos cosas la gobiernan: cuánto lleva desde que llegó, y cuánto le permite
    // la entrada. La segunda es la que la apaga cuando el render ya la tapó.
    material.opacity = aparicion.current * entrada.contorno.value
  })

  // dispose={null}: la geometría sale del caché de useGLTF y la comparte todo
  // el que pida este archivo. Si r3f la liberara al desmontar, un remonte
  // —StrictMode, sin ir más lejos— se quedaría sin líneas.
  // Sigue montado y avisando que cargó; sólo no dibuja.
  if (sinLineas) return null

  return <primitive object={objeto} dispose={null} />
}
