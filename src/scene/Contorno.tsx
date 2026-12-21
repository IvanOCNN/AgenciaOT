import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import {
  Color, DepthTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry, RedFormat, Scene, ShaderMaterial,
  UnsignedShortType, Vector3, WebGLRenderTarget,
} from 'three'
import type { Object3D } from 'three'
import { SIN_POST } from './luz'
import { BARRIDO, entrada, LINEA, ONDAS, tamanoPlano, VERTICE_LINEA, VERTICE_OBRA } from './revelado'

const CONTORNO = '/models/escena/cuarto-contorno.glb'
useGLTF.preload(CONTORNO)

const sinLineas = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('sinlineas')

/**
 * El .glb ya trae los segmentos horneados. Leer cada extremo según su índice
 * deshace la normalización de los enteros. La matriz del nodo pone la escala.
 */
function tiras(lineas: LineSegments) {
  const { index, attributes } = lineas.geometry
  const cantidad = (index?.count ?? attributes.position.count) / 2
  const inicio = new Float32Array(cantidad * 3)
  const fin = new Float32Array(cantidad * 3)
  const punto = new Vector3()
  for (let i = 0; i < cantidad * 2; i++) {
    punto.fromBufferAttribute(attributes.position, index ? index.getX(i) : i)
    punto.toArray(i % 2 === 0 ? inicio : fin, Math.floor(i / 2) * 3)
  }

  const tira = new PlaneGeometry(2, 2)
  const geometria = new InstancedBufferGeometry()
  geometria.setIndex(tira.index)
  geometria.setAttribute('position', tira.attributes.position)
  geometria.setAttribute('inicio', new InstancedBufferAttribute(inicio, 3))
  geometria.setAttribute('fin', new InstancedBufferAttribute(fin, 3))
  geometria.instanceCount = cantidad
  return geometria
}

function prepararPlano(original: Object3D) {
  const destino = new WebGLRenderTarget(1, 1, {
    format: RedFormat,
    depthTexture: new DepthTexture(1, 1, UnsignedShortType),
  })
  const escena = new Scene()
  escena.background = new Color(0)
  const obra = new ShaderMaterial({
    // Evitar que el borde de una cara de canto corte en guiones su propia línea.
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    vertexShader: VERTICE_OBRA,
    fragmentShader: ONDAS,
    uniforms: { uEscala: entrada.escala, uTiempo: entrada.tiempo },
  })
  const vidrio = new MeshBasicMaterial({ color: 0 })
  const tinta = new ShaderMaterial({
    vertexShader: VERTICE_LINEA,
    fragmentShader: LINEA,
    uniforms: { uResolucion: entrada.resolucion },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  })

  const geometrias: InstancedBufferGeometry[] = []
  const origen = original.clone(true)
  origen.updateMatrixWorld(true)
  origen.traverse((o) => {
    if (!(o instanceof Mesh || o instanceof LineSegments)) return
    const malla = o instanceof LineSegments
      ? new Mesh(tiras(o), tinta)
      : new Mesh(o.geometry, o.name === 'vidrios' ? vidrio : obra)
    if (malla.geometry instanceof InstancedBufferGeometry) {
      geometrias.push(malla.geometry)
      // La caja del cuadrilátero base no representa las aristas instanciadas.
      malla.frustumCulled = false
    }
    malla.matrixAutoUpdate = false
    malla.matrix.copy(o.matrixWorld)
    escena.add(malla)
  })

  const frente = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPlano: { value: destino.texture },
      uProgreso: entrada.progreso,
      uContorno: entrada.contorno,
      uResolucion: entrada.resolucion,
      uFranja: entrada.franja,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec2 uResolucion;
      uniform vec2 uFranja;
      void main() {
        vUv = uv;
        float y = (uFranja.x + uv.y * uFranja.y) / uResolucion.y;
        gl_Position = vec4(position.x, y * 2.0 - 1.0, 0.0, 1.0);
      }
    `,
    fragmentShader: BARRIDO,
  }))
  frente.frustumCulled = false

  return {
    escena, destino, frente,
    liberar() {
      destino.dispose()
      frente.material.dispose()
      frente.geometry.dispose()
      obra.dispose()
      vidrio.dispose()
      tinta.dispose()
      for (const geometria of geometrias) geometria.dispose()
    },
  }
}

/** El plano tiene profundidad propia. Nunca escribe en la del cuarto ni pasa por el filtro PS1. */
export function Contorno({ onListo }: { onListo: () => void }) {
  const { scene } = useGLTF(CONTORNO)
  const tamano = useThree((s) => s.size)
  const plano = useMemo(() => prepararPlano(scene), [scene])

  useLayoutEffect(() => {
    const { ancho, alto, altoFranja } = tamanoPlano(tamano.width, tamano.height)
    plano.destino.setSize(ancho, altoFranja)
    entrada.escala.value = ancho / Math.max(1, tamano.width)
    entrada.resolucion.value.set(ancho, alto)
  }, [plano, tamano.width, tamano.height])

  useEffect(() => {
    onListo()
    return plano.liberar
  }, [onListo, plano])

  // Prioridad 2, después de Post. Sin Post esta suscripción reemplaza al render automático.
  useFrame(({ gl, scene, camera }) => {
    if (SIN_POST) gl.render(scene, camera)
    if (sinLineas && entrada.progreso.value === 0) {
      gl.clear()
      return
    }
    if (sinLineas || entrada.progreso.value >= 1) return

    const limpiar = gl.autoClear
    const { x: ancho, y: alto } = entrada.resolucion.value
    const { destino, escena, frente } = plano
    try {
      // La cámara y el trazo siguen siendo del cuadro entero. El viewport
      // desplaza la proyección y sólo se guarda la parte que entra en la franja.
      for (let y = 0; y < alto; y += destino.height) {
        entrada.franja.value.set(y, destino.height)
        destino.viewport.set(0, -y, ancho, alto)
        gl.setRenderTarget(destino)
        gl.autoClear = true
        gl.render(escena, camera)
        gl.setRenderTarget(null)
        gl.autoClear = false
        gl.render(frente, camera)
      }
    } finally {
      gl.autoClear = limpiar
      gl.setRenderTarget(null)
    }
  }, 2)

  return null
}
