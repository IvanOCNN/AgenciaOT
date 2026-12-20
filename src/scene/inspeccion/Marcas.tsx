import { useEffect, useRef, useSyncExternalStore } from 'react'
import { disponible, objetos } from '../../data/objetos'
import type { ObjetoInspeccionable } from '../../data/objetos'
import type { Lugar } from '../lugares'
import { lugarEstante, senalEstante } from '../estudio'
import { abrir, inspeccion, leerAbierto, pedir, suscribir } from './estado'
import { anotarMarca } from './proyeccion'
import { enfocarCuandoSePueda, focoPerdido } from './foco'
import { actoVivo } from '../../sitio/seccionActiva'
import { leerJugando } from '../../juegos/pool/abierto'
import { leerJugando as leerJugandoRuta } from '../../juegos/ruta/abierto'

/** La sombra del menú de lugares: se lee sobre cualquier vista. */
const SOMBRA = '[text-shadow:0_1px_2px_rgba(0,0,0,0.85)]'
/** Lo que comparten los textos: las letras del menú. */
const LETRA = 'font-mono text-[11px] uppercase tracking-[0.22em]'
/** Una placa negra detrás del texto: sobre libros y ladrillo, la sombra sola no alcanza. */
const PLACA = 'bg-black/75 px-2 py-1'
const FOCO = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-soft'
/** Escondida hasta que el `useFrame` de `Inspeccion` la ubica y la cámara llegó. */
const APARECE = 'opacity-0 transition-opacity duration-500 data-[ve=true]:opacity-100'
/** Una tecla que llega hasta acá después de cerrar la ficha es la misma que la cerró. */
const MISMA_TECLA_MS = 300

/**
 * La marca de cada objeto: un cuadrado de líneas con una cruz adentro. Con
 * `crispEdges` las diagonales salen en escalones de píxel.
 */
function Cruz({ lado }: { lado: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width={lado} height={lado} shapeRendering="crispEdges" className="shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
      <rect x="0.5" y="0.5" width="15" height="15" fill="none" stroke="currentColor" />
      <path d="M3 3 13 13M13 3 3 13" stroke="currentColor" className="motion-safe:animate-pulse" />
    </svg>
  )
}

/** Anota el nodo con su punto mientras está montado; con esquinas, también su contorno. */
function useMarca<T extends HTMLElement>(id: string, lugar: string, punto: [number, number, number], esquinas?: [number, number, number][]) {
  const nodo = useRef<T>(null)
  const poligono = useRef<SVGPolygonElement>(null)
  const [x, y, z] = punto
  useEffect(() => {
    if (!nodo.current) return
    const contorno = esquinas && poligono.current ? { esquinas, poligono: poligono.current } : undefined
    return anotarMarca(id, { lugar, punto: [x, y, z], nodo: nodo.current, contorno })
  }, [id, lugar, x, y, z, esquinas])
  return { nodo, poligono }
}

/**
 * Lo de HTML que va pegado al estudio: en Pool, la señal del estante; en el
 * estante, una marca por objeto y la vuelta. No tapa la escena: sin fondo,
 * sólo líneas y letras con sombra.
 */
export function MarcasInspeccion({ lugar, onIr, onVolver }: { lugar: Lugar; onIr: () => void; onVolver: () => void }) {
  if (lugar.id === senalEstante.desde) return <SenalEstante onIr={onIr} />
  if (lugar.id !== lugarEstante.id) return null
  return (
    <>
      <ul aria-label="Objetos del estante" className="absolute inset-0">
        {objetos
          .filter((o) => disponible(o, lugar))
          .map((o) => (
            <MarcaObjeto key={o.id} objeto={o} lugar={lugar.id} />
          ))}
      </ul>
      <Volver onVolver={onVolver} />
    </>
  )
}

/**
 * Toda la biblioteca, marcada: un contorno fino con rayas diagonales finas y
 * transparentes, y `[Ir al estante]` encima. El contorno no recibe el puntero:
 * el clic sobre la biblioteca lo toma una caja en la escena, que respeta lo que
 * tenga adelante (`ZonaSenal`, en `Inspeccion`).
 */
function SenalEstante({ onIr }: { onIr: () => void }) {
  const { nodo, poligono } = useMarca<HTMLDivElement>('senal-estante', senalEstante.desde, senalEstante.punto, senalEstante.esquinas)
  const boton = useRef<HTMLButtonElement>(null)
  // Volviendo del estante por teclado, el foco quedó en lo que se desmontó: que caiga acá.
  useEffect(() => {
    if (focoPerdido()) enfocarCuandoSePueda(boton.current)
  }, [])
  return (
    <>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible">
        <defs>
          <pattern id="rayas-estante" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" stroke="rgb(244 236 220 / 0.22)" strokeWidth="1" />
          </pattern>
        </defs>
        <polygon
          ref={poligono}
          data-ve="false"
          fill="url(#rayas-estante)"
          stroke="rgb(244 236 220 / 0.55)"
          strokeWidth="1"
          shapeRendering="crispEdges"
          className={APARECE}
        />
      </svg>
      <div ref={nodo} data-ve="false" inert className={`pointer-events-none absolute left-0 top-0 z-20 ${APARECE}`}>
        <button
          ref={boton}
          type="button"
          onClick={onIr}
          className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-brand-cream hover:text-brand-green-soft focus-visible:text-brand-green-soft ${LETRA} ${PLACA} ${FOCO}`}
        >
          [Ir al estante]
        </button>
      </div>
    </>
  )
}

function MarcaObjeto({ objeto, lugar }: { objeto: ObjetoInspeccionable; lugar: string }) {
  const [x, y, z] = objeto.lugar
  // Un poco arriba del objeto, para no taparlo.
  const { nodo } = useMarca<HTMLLIElement>(`objeto-${objeto.id}`, lugar, [x, y + objeto.caja[1] + 0.07, z])
  return (
    <li ref={nodo} data-ve="false" inert className={`pointer-events-none absolute left-0 top-0 z-20 ${APARECE}`}>
      <button
        type="button"
        aria-label={`Mirar de cerca: ${objeto.nombre}`}
        onPointerEnter={() => pedir(objeto.id)}
        onFocus={() => pedir(objeto.id)}
        onClick={() => {
          pedir(objeto.id)
          abrir(objeto.id)
        }}
        className={`group pointer-events-auto absolute left-[-11px] top-[-11px] flex items-center gap-2 p-1 text-brand-cream/80 hover:text-brand-green-soft focus-visible:text-brand-green-soft ${FOCO}`}
      >
        <Cruz lado={14} />
        <span
          aria-hidden="true"
          className={`whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${LETRA} ${PLACA}`}
        >
          {objeto.nombre}
        </span>
      </button>
    </li>
  )
}

/** La vuelta a Pool: el botón, y Esc cuando no hay nada abierto. */
function Volver({ onVolver }: { onVolver: () => void }) {
  const abierto = useSyncExternalStore(suscribir, leerAbierto)
  const boton = useRef<HTMLButtonElement>(null)

  // Llegando por teclado, el foco estaba en la señal, que se desmontó: que caiga en la vuelta.
  useEffect(() => {
    if (focoPerdido()) enfocarCuandoSePueda(boton.current)
  }, [])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || inspeccion.abierto) return
      if (performance.now() - inspeccion.cerradoEn < MISMA_TECLA_MS) return
      // Sólo con el estudio a la vista: no el Esc de un proyecto abierto abajo, de un campo o del pool.
      if (!actoVivo() || leerJugando() || leerJugandoRuta()) return
      if (e.target instanceof Element && e.target.closest('dialog, input, textarea, select, [contenteditable="true"]')) return
      onVolver()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onVolver])

  if (abierto) return null
  return (
    <button
      ref={boton}
      type="button"
      onClick={onVolver}
      className={`absolute bottom-6 left-6 z-20 flex items-center gap-2 text-brand-cream/80 hover:text-brand-cream focus-visible:text-brand-cream ${LETRA} ${SOMBRA} ${FOCO}`}
    >
      <span aria-hidden="true">◂</span> Volver al pool <span aria-hidden="true" className="text-brand-cream/50">[Esc]</span>
    </button>
  )
}
