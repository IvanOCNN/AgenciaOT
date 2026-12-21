import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Vector3 } from 'three'
import { NOMBRE_ESPACIO } from './anclas'
import { ponerCursor, tapada } from '../juegos/tapada'
import { inspeccionando } from './inspeccion/estado'
import { llegada } from './llegada'
import { ARRASTRE_PX, cede, leerZona, senalarZona, suscribirZona, zonaSenalada, zonasDesde } from './zonas'
import type { ZonaDeLugar } from './zonas'
import { leerOferta as ofertaPool } from '../juegos/pool/abierto'
import { leerOferta as ofertaRuta } from '../juegos/ruta/abierto'

/** Cada cuánto se pregunta, con el cursor encima, si algo del estudio la tapa. */
const CADA_MS = 120

/** `?zonas=ver` las dibuja en líneas, para ajustar las cajas. */
const VER = new URLSearchParams(window.location.search).get('zonas') === 'ver'

interface Props {
  lugar: { id: string; volverA?: string }
  /** Si hay un juego abierto: la escena ni se toca. */
  jugando: boolean
  onIr: (id: string) => void
}

/** Las cajas invisibles de las zonas, dentro del canvas. Ver `zonas.ts`. */
export function ZonasLugar({ lugar, jugando, onIr }: Props) {
  const aca = useMemo(() => zonasDesde(lugar), [lugar])
  const camara = useThree((s) => s.camera)
  const lienzo = useThree((s) => s.gl.domElement)
  // Para `scripts/ver-zonas.mjs`: dónde cae el medio de cada zona y cuál está señalada.
  useEffect(() => {
    const ventana = window as unknown as Record<string, unknown>
    ventana.__zonas = {
      senalada: () => zonaSenalada.actual?.lugar ?? null,
      enPantalla: () =>
        aca.map((z) => {
          const p = new Vector3(...z.centro).project(camara)
          const r = lienzo.getBoundingClientRect()
          return { lugar: z.lugar, x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, delante: p.z < 1 }
        }),
    }
    return () => void delete ventana.__zonas
  }, [aca, camara, lienzo])
  // Al cambiar de lugar, que no quede la etiqueta ni la mano de una zona.
  useEffect(
    () => () => {
      if (!zonaSenalada.actual) return
      senalarZona(null)
      ponerCursor(lienzo, '')
    },
    [lugar, lienzo],
  )
  return (
    <>
      {aca.map((z) => (
        <Zona key={z.lugar} zona={z} jugando={jugando} onIr={onIr} />
      ))}
    </>
  )
}

function Zona({ zona, jugando, onIr }: { zona: ZonaDeLugar; jugando: boolean; onIr: (id: string) => void }) {
  const lienzo = useThree((s) => s.gl.domElement)
  const escena = useThree((s) => s.scene)
  const ultima = useRef(0)
  // Si al apretar había una oferta abierta, ese toque es para cerrarla y nada más.
  const cerraba = useRef(false)

  useEffect(
    () => () => {
      if (zonaSenalada.actual === zona) {
        senalarZona(null)
        ponerCursor(lienzo, '')
      }
    },
    [lienzo, zona],
  )

  // Quieta, sin nada abierto ni jugándose, y sin algo con acción propia en el camino.
  const barata = (e: ThreeEvent<PointerEvent | MouseEvent>) =>
    llegada.quieta && !jugando && !inspeccionando() && !cede(e.intersections, zona, e.distance)
  // El rayo contra el estudio entero es lo caro: va aparte, y con el cursor encima cada CADA_MS.
  const libre = (e: ThreeEvent<PointerEvent | MouseEvent>) => barata(e) && !tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))

  // Suelta la etiqueta y la mano. Si se cedió, la otra caja pone su mano después: va más lejos.
  const soltar = () => {
    if (zonaSenalada.actual !== zona) return
    senalarZona(null)
    ponerCursor(lienzo, '')
  }
  const mirar = (e: ThreeEvent<PointerEvent>, ya = false) => {
    // Con el dedo no hay hover: la etiqueta quedaría colgada después de arrastrar.
    if (e.nativeEvent.pointerType !== 'mouse') return
    // Lo barato se mira siempre, para no dejar la etiqueta sobre algo que ya tiene la suya.
    if (!barata(e)) return soltar()
    const ahora = performance.now()
    if (!ya && ahora - ultima.current < CADA_MS) return
    ultima.current = ahora
    if (tapada(e, escena.getObjectByName(NOMBRE_ESPACIO))) return soltar()
    senalarZona(zona)
    ponerCursor(lienzo, 'pointer')
  }
  const clic = (e: ThreeEvent<MouseEvent>) => {
    // Un dedo que arrastra mueve la página: eso no es un toque.
    if (cerraba.current || e.delta > ARRASTRE_PX || !libre(e)) return
    e.stopPropagation()
    senalarZona(null)
    ponerCursor(lienzo, '')
    onIr(zona.lugar)
  }

  return (
    <mesh
      position={zona.centro}
      onPointerOver={(e) => mirar(e, true)} onPointerMove={(e) => mirar(e)} onPointerOut={soltar}
      onPointerDown={() => (cerraba.current = ofertaPool() !== null || ofertaRuta() !== null)}
      onClick={clic}
    >
      <boxGeometry args={zona.tam} />
      {/* No se dibuja, pero el rayo la encuentra: cero llamadas. */}
      {VER ? <meshBasicMaterial color="#5cffb0" wireframe /> : <meshBasicMaterial visible={false} />}
    </mesh>
  )
}

const ultimo = { x: -9999, y: -9999 }
const ubicar = (caja: HTMLDivElement | null) => {
  if (caja) caja.style.transform = `translate(${ultimo.x + 16}px, ${ultimo.y + 18}px)`
}

/** `[Ir a …]`, pegado a la flecha, con la letra de la señal del estante. */
export function EtiquetaZona() {
  const zona = useSyncExternalStore(suscribirZona, leerZona)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const seguir = (e: PointerEvent) => {
      ultimo.x = e.clientX
      ultimo.y = e.clientY
      ubicar(caja.current)
    }
    window.addEventListener('pointermove', seguir)
    return () => window.removeEventListener('pointermove', seguir)
  }, [])

  useEffect(() => {
    if (!zona) return
    ubicar(caja.current)
    const fuera = () => senalarZona(null)
    document.documentElement.addEventListener('pointerleave', fuera)
    return () => document.documentElement.removeEventListener('pointerleave', fuera)
  }, [zona])

  if (!zona) return null
  return (
    <div
      ref={caja}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-40 whitespace-nowrap px-2 py-1 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-cream sombra-rotulo"
      style={{ transform: 'translate(-9999px, -9999px)' }}
    >
      {zona.texto}
    </div>
  )
}
