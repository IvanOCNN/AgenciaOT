import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Cuarto, CuartoLuces } from './Cuarto'
import { Entrada } from './Entrada'
import { FovAdaptable } from './FovAdaptable'
import { AjustarCamara } from './AjustarCamara'
import { CamaraLugares } from './CamaraLugares'
import { MedirCamara } from './MedirCamara'
import { lugarDePlano, midiendo } from './encuadres'

import { Contorno } from './Contorno'
import { Diagnostico } from './Diagnostico'

import { Equipo } from './Equipo'
import { Gato } from './gato/Gato'
import { precargarGato } from './gato/archivos'
import { precargarEquipo } from './precarga'
import { prepararKTX2 } from './cargadores'
import { MenuLugares } from './MenuLugares'
import { Post } from './Post'
import { ajustarGrillaPs1, PS1 } from './ps1'
import { Cortina } from '../sitio/Cortina'
import { PortadaPlana } from '../sitio/EscenaBoundary'
import { QUIETA, VIGILANCIA_INICIAL, colgada, estudioBajado, leerAvances, leerAvancesModelos, tic } from './cargaColgada'
import { escucharInicio, saltarA } from '../sitio/saltos'
import { publicarSeccion, escucharSeccion, escucharActo, actoVivo } from '../sitio/seccionActiva'
import { lugares, lugarInicial, type Lugar } from './lugares'
import { usePausarFueraDeVista } from './usePausarFueraDeVista'
import { Inspeccion } from './inspeccion/Inspeccion'
import { cerrar as cerrarInspeccion } from './inspeccion/estado'
import { FichaInspeccion } from './inspeccion/Ficha'
import { MarcasInspeccion } from './inspeccion/Marcas'
import { lugarEstante } from './estudio'
import { enCelular, objetos } from '../data/objetos'
import { CONSULTA_ESCRITORIO, CONSULTA_PARADO, PEDIDA as INSPECCION } from './inspeccion/activa'
import { useMedia } from './inspeccion/useMedia'
import { ZonaPool } from '../juegos/pool/ZonaPool'
import { CargandoPool, FallaPool, OfertaPool } from '../juegos/pool/OfertaPool'
import { ModelBoundary } from './ModelBoundary'
import { pedirReinicio } from './bucleDeClip'
import { POOL_ACTIVO, cargarJuego, leerJugando, suscribir as suscribirPool } from '../juegos/pool/abierto'
import { ZonaRuta } from '../juegos/ruta/ZonaRuta'
import { EtiquetaZona, ZonasLugar } from './ZonasLugar'
import { CargandoRuta, FallaRuta, OfertaRuta } from '../juegos/ruta/OfertaRuta'
import { RUTA_ACTIVA, cargarJuego as cargarRuta, leerJugando as leerJugandoRuta, suscribir as suscribirRuta } from '../juegos/ruta/abierto'

/** El pool se baja recién cuando alguien toca la mesa: ver specs/pool.md. */
const JuegoPool = lazy(cargarJuego)
/** RUTA 12, el juego de la PC gamer: ver specs/ruta.md. */
const JuegoRuta = lazy(cargarRuta)

// El diagnóstico corre siempre en desarrollo: es la única vía que tiene un
// agente para medir la escena, y pedir que alguien recuerde un parámetro en la
// URL es pedir de más. Nunca sale a producción.
const enDesarrollo = import.meta.env.DEV
const verMedidas = typeof window !== 'undefined' && window.location.search.includes('debug')
// ?ajustar: mover la camara a mano y que diga que escribir en lugares.ts
const ajustando = typeof window !== 'undefined' && window.location.search.includes('ajustar')

/** ?sinpost: sin la pasada final; queda el ACES de three a exposición 1. */
const sinPost = typeof window !== 'undefined' && window.location.search.includes('sinpost')

/** Sin Post se dibuja directamente al canvas, incluso con el dpr de la entrada. */
function GrillaSinPost() {
  const gl = useThree((s) => s.gl)
  const tamano = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  useLayoutEffect(() => {
    ajustarGrillaPs1(gl.domElement.width, gl.domElement.height)
  }, [gl, tamano.width, tamano.height, dpr])
  return null
}

/**
 * Cuántos píxeles de verdad se dibujan por píxel de pantalla.
 *
 * **A resolución nativa, porque es lo que hace la referencia.** Acá decía que
 * dibujar chico y estirar "es el truco que usa basement", y **eso era falso**.
 * Medido sobre su sitio con `scripts/mirar-referencia.mjs`:
 *
 *     basement    búfer 1600x900   dpr 1     image-rendering: auto
 *     nosotros    búfer 1280x720   dpr 0,8   image-rendering: pixelated
 *
 * Dibujan a resolución completa y no estiran nada. El aire pixelado de sus
 * capturas no sale del escalado: sale del dither de la pasada final y de los
 * bloques del revelado, que son efectos aplicados **a propósito** sobre una
 * imagen nítida.
 *
 * La diferencia se paga justo donde más se nota: **las líneas**. Un contorno de
 * un píxel dibujado a 0,8 y estirado con escalado duro sale cortado y
 * escalonado, y era exactamente el reclamo —"las líneas tienen una resolución
 * horrible, se las ve cortadas o cruzadas, no rectas"—.
 *
 * Queda el historial de lo que se probó, que sigue valiendo: se bajó a 0,65
 * buscando arreglar el lag y salió el peor de los dos mundos —igual de lageado
 * y encima más pixelado—. O sea que el lag nunca estuvo acá.
 *
 * Se puede probar otro valor sin recompilar: `?dpr=0.5`, `?dpr=0.75`, `?dpr=1`.
 *
 * **Con PS1, que es la omisión, esto ya no es la resolución de la
 * escena**: `Post` la dibuja a `altoPs1()` de alto y la estira. Queda para el
 * canvas y la pasada final.
 */
const RESOLUCION = 1

function resolucionElegida() {
  if (typeof window === 'undefined') return RESOLUCION
  const pedido = new URLSearchParams(window.location.search).get('dpr')
  const valor = pedido ? Number(pedido) : NaN
  return Number.isFinite(valor) && valor > 0 ? Math.min(valor, 2) : RESOLUCION
}


/**
 * Segundos a la vista que se espera el contorno antes de omitirlo.
 *
 * Si el .glb no llega —la red se cortó, el archivo no está— el <Suspense> nunca
 * resuelve y la cortina quedaría puesta para siempre: la pantalla en negro, sin
 * un solo error. Pasado este tiempo se abre con lo que haya.
 *
 * **Abre la cortina y nada más.** Hasta el 2026-12-18 también daba el estudio
 * por cargado: con 4 Mbps el barrido corría a los 12 s sobre nada y quedaban
 * unos 5 s de azul liso hasta que llegaba el .glb. El barrido espera al estudio
 * de verdad; mientras, se ve el plano en líneas. Si se cuelga, `cargaColgada.ts`.
 */
const ESPERA_MAXIMA = 12

/** Un archivo fallido deja de ser una condición de espera. */
function Omitir({ onListo }: { onListo: () => void }) {
  useEffect(onListo, [onListo])
  return null
}

/**
 * La portada: el estudio de noche, con el equipo adentro.
 *
 * Navegar el sitio y recorrer el estudio son la misma cosa: cada sección del
 * menú es un lugar del espacio, y elegirla lleva la cámara hasta ahí.
 *
 * El scroll no mueve la cámara, y eso es lo que nos deja apagar el render
 * cuando la portada sale de pantalla.
 *
 * El plano se retira sobre el estudio ya iluminado y con todos en sus puestos.
 *
 * El estudio no espera (2026-12-09): su plano trae la obra consigo y monta de
 * entrada, mientras `cuarto.glb` baja.
 *
 * Hasta el 2026-12-15 convivía con la cabaña de `?cabana`; ver
 * `specs/escena.md`. El detalle de cada pieza está en `specs/rendimiento.md`.
 */
export function CabinScene() {
  const contenedor = useRef<HTMLDivElement>(null)
  const aLaVista = usePausarFueraDeVista(contenedor)
  const [lugar, setLugar] = useState<Lugar>(() => lugarDePlano(window.location.hash) ?? lugarInicial)
  // La primera visita pone en marcha el circuito. La cámara ya no gobierna el clip.
  const [cafeIniciado, setCafeIniciado] = useState(lugar.id === 'cocina')
  const [medidas, setMedidas] = useState('midiendo…')

  /** El estudio cargó. Sólo lo dice `Cuarto`: ver ESPERA_MAXIMA. */
  const [cuartoListo, setCuartoListo] = useState(false)
  const [planoListo, setPlanoListo] = useState(false)
  /** Se acabó la paciencia: la cortina se abre aunque no haya nada. */
  const [rendido, setRendido] = useState(false)
  /** La descarga del estudio se quedó quieta: la portada pasa a plano. Ver cargaColgada.ts. */
  const [colgado, setColgado] = useState(false)
  const [cuartoPreparado, setCuartoPreparado] = useState(false)
  const [equipoListo, setEquipoListo] = useState(false)
  const [gatoListo, setGatoListo] = useState(false)
  const [esperaAgotada, setEsperaAgotada] = useState(false)
  const [escenaLista, setEscenaLista] = useState(false)

  const modelosListos = equipoListo && gatoListo
  const entrando = (planoListo || rendido) && cuartoPreparado && (modelosListos || esperaAgotada)
  // La gente monta invisible mientras baja el estudio: al aparecer, cada clip propio va desde el principio.
  useEffect(() => {
    if (entrando) pedirReinicio('todos')
  }, [entrando])

  // Estables a propósito: son dependencias de efectos allá abajo, y una función
  // nueva por render los haría disparar en cada vuelta.
  const marcarLista = useCallback(() => setCuartoListo(true), [])
  const marcarPreparado = useCallback(() => setCuartoPreparado(true), [])
  const marcarEquipo = useCallback(() => setEquipoListo(true), [])
  const marcarGato = useCallback(() => setGatoListo(true), [])
  /** El plano en líneas ya se dibuja: con eso alcanza para abrir la cortina. */
  const marcarPlano = useCallback(() => setPlanoListo(true), [])
  const omitirPlano = useCallback(() => setRendido(true), [])
  const marcarEntrada = useCallback(() => setEscenaLista(true), [])

  // El sitio lee esto para saber qué contenido mostrar al bajar.
  useEffect(() => publicarSeccion(lugar.seccion ?? lugar.id), [lugar])
  useEffect(() => escucharInicio(() => {
    cerrarInspeccion()
    setLugar(lugarInicial)
  }), [])
  // El menú sigue a la vista en la landing: desde ahí, además, lleva a donde se ve lo elegido.
  const elegirLugar = useCallback((elegido: Lugar) => {
    setLugar(elegido)
    if (elegido.id === 'cocina') setCafeIniciado(true)
    if (!actoVivo()) saltarA((elegido.seccion ?? elegido.id) === elegido.id ? 'contenido' : 'estudio')
  }, [])
  // Y al revés: el sitio también publica secciones (el salto del hero), o la cámara y el
  // contenido quedaban mostrando secciones distintas.
  useEffect(
    () =>
      escucharSeccion((seccion) => {
        const elegido = lugares.find((l) => (l.seccion ?? l.id) === seccion)
        // Si la vista de ahora ya abre esa sección, se queda: los rincones abren la de Inicio.
        if (elegido) setLugar((ahora) => ((ahora.seccion ?? ahora.id) === seccion ? ahora : elegido))
      }),
    [],
  )
  // Calibrar encuadres sin recompilar: `?medir#plano=…`, ver `encuadres.ts`.
  useEffect(() => {
    if (!midiendo) return
    const leer = () => {
      const plano = lugarDePlano(window.location.hash)
      if (plano) setLugar(plano)
    }
    window.addEventListener('hashchange', leer)
    return () => window.removeEventListener('hashchange', leer)
  }, [])

  // Clavada nunca sale de vista, así que el observador no alcanza: el sitio
  // avisa cuándo el panel y el párpado la taparon.
  const [enElActo, setEnElActo] = useState(actoVivo)
  useEffect(() => escucharActo(setEnElActo), [])
  // Jugando al pool la escena no dibuja: el juego la tapa entera y se lleva los 60 fps.
  const jugando = useSyncExternalStore(suscribirPool, leerJugando)
  const jugandoRuta = useSyncExternalStore(suscribirRuta, leerJugandoRuta)
  const dibujando = aLaVista && enElActo && !jugando && !jugandoRuta

  // En escritorio, todo; en el teléfono, lo de `enCelular`. `?inspeccion=no` la apaga: ver specs/inspeccion.md.
  const escritorio = useMedia(CONSULTA_ESCRITORIO)
  const vertical = useMedia(CONSULTA_PARADO)
  const plano = useMemo(() => vertical && lugar.parado
    ? { ...lugar, ...lugar.parado, aspectoMinimo: 1 }
    : lugar, [vertical, lugar])
  const inspeccionando = INSPECCION && (escritorio || objetos.some((o) => enCelular(o, lugar))) && escenaLista && !sinPost
  // El estante también se abre desde su señal en Pool.
  const irAlEstante = useCallback(() => elegirLugar(lugarEstante), [elegirLugar])
  // Las zonas del estudio llevan a un lugar del menú.
  const irA = useCallback(
    (id: string) => {
      const destino = lugares.find((l) => l.id === id)
      if (destino) elegirLugar(destino)
    },
    [elegirLugar],
  )
  const volver = useCallback(() => {
    const atras = lugares.find((l) => l.id === lugar.volverA)
    if (!atras) return
    elegirLugar(atras)
    document.querySelector<HTMLButtonElement>(`button[data-lugar="${atras.id}"]`)?.focus({ preventScroll: true })
  }, [lugar, elegirLugar])
  const enPool = POOL_ACTIVO && escenaLista && !ajustando && lugar.id === 'pool'
  const enGamer = RUTA_ACTIVA && escenaLista && !ajustando && lugar.id === 'gamer'

  useEffect(() => {
    if (planoListo || rendido) return
    let segundos = 0
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible' && ++segundos >= ESPERA_MAXIMA) omitirPlano()
    }, 1000)
    return () => clearInterval(reloj)
  }, [planoListo, rendido, omitirPlano])

  // Un .glb que cuelga sin fallar dejaría el plano en líneas para siempre.
  useEffect(() => {
    if (cuartoListo) return
    let vigilancia = VIGILANCIA_INICIAL
    let vistos = leerAvances()
    const reloj = setInterval(() => {
      if (estudioBajado()) return clearInterval(reloj)
      const ahora = leerAvances()
      vigilancia = tic(vigilancia, document.visibilityState === 'visible', ahora !== vistos)
      vistos = ahora
      if (colgada(vigilancia)) setColgado(true)
    }, 1000)
    return () => clearInterval(reloj)
  }, [cuartoListo])

  // La descarga de la gente arranca acá, junto con la del estudio, y no
  // después: son los dos pedidos más pesados de la portada y no hay motivo para
  // hacerlos en fila.
  useEffect(() => {
    precargarEquipo()
    precargarGato()
  }, [])

  useEffect(() => {
    if (!cuartoPreparado || modelosListos || esperaAgotada) return
    let vigilancia = VIGILANCIA_INICIAL
    let vistos = leerAvancesModelos()
    const reloj = setInterval(() => {
      const ahora = leerAvancesModelos()
      vigilancia = tic(vigilancia, document.visibilityState === 'visible', ahora !== vistos)
      vistos = ahora
      if (vigilancia.sinAvance >= QUIETA) setEsperaAgotada(true)
    }, 1000)
    return () => clearInterval(reloj)
  }, [cuartoPreparado, modelosListos, esperaAgotada])

  if (colgado && !cuartoListo) return <PortadaPlana motivo="la descarga del estudio se quedó quieta" />

  return (
    <div
      ref={contenedor}
      className={`escena-pixelada ${PS1.activo ? 'escena-ps1 ' : ''}relative flex h-full w-full items-center overflow-hidden bg-black`}
    >
      <div className="relative h-full w-full min-[900px]:portrait:h-auto min-[900px]:portrait:aspect-video">
      <Canvas
        // Ya en su sitio desde el primer cuadro: es `lugarInicial.miraHorneada`
        // más su distancia. CamaraLugares la reconfirma cuando el ancla
        // resuelve, y como da el mismo punto no se ve ningún salto.
        // FOV ancho a propósito: con 50 grados no entra el espacio. En un
        // interior el ángulo importa más que la distancia, porque alejarse te
        // mete en una pared. Ver `specs/camaras.md`.
        camera={{ position: [2.0, 2.1, 3.3], fov: 75 }}
        dpr={resolucionElegida()}
        // Sin antialias en el canvas: la escena se dibuja a un búfer aparte, al
        // que el MSAA del canvas no llega. Los bordes los suaviza el FXAA de
        // `Post`; con PS1, el escalón es parte del look.
        // Sin profundidad con la pasada final: al canvas sólo llega un cuadro plano.
        gl={{ antialias: false, depth: sinPost }}
        // Con el renderer recién hecho: KTX2 necesita saber a qué formato de la
        // placa transcodificar antes de que se parsee el primer objeto.
        onCreated={({ gl }) => {
          prepararKTX2(gl)
        }}
        frameloop={dibujando ? 'always' : 'never'}
        // Un lector de pantalla atravesaba el canvas en silencio: no anunciaba
        // nada, ni siquiera que ahí había una imagen. Esto lo declara como lo
        // que es y lo describe.
        //
        // No hace falta más: el recorrido está en <MenuLugares>, que se navega
        // con teclado.
        role="img"
        aria-label="Escena 3D: el estudio de noche, con la luna por el ventanal y los cuatro integrantes trabajando en una isla de computadoras, entre un living, una mesa de pool y una barra de café. Para recorrerla, usá el menú de vistas."
      >
        {/* La noche ya está lista detrás del plano negro, incluso con ?entrada= fijo. */}
        <color attach="background" args={[entrando ? '#0a1220' : '#000000']} />
        <fog attach="fog" args={PS1.activo && PS1.niebla ? ['#0d1626', PS1.niebla.cerca, PS1.niebla.lejos] : ['#0d1626', 30, 130]} />

        {/* Fuera de `?ajustar` el FOV lo lleva <CamaraLugares>, con el reloj de su viaje. */}
        {ajustando && <FovAdaptable lugar={plano} />}
        <CuartoLuces />

        <Suspense fallback={null}>
          <Cuarto onListo={marcarLista} onPreparado={marcarPreparado} ocultarConos={lugar.id === 'equipo'} />
        </Suspense>

        {/*
          **El plano en líneas.** Monta de entrada: su archivo trae las aristas y
          la obra que lleva los cuadraditos, 38 KB, así que se ve mientras
          `cuarto.glb` todavía baja.

          En su propio <Suspense> para que, si tardara, no frene al resto. Se
          desmonta al cerrar la entrada: quedaba a opacidad 0 y se seguía
          dibujando.
        */}
        {!escenaLista && !rendido && (
          <ModelBoundary label="contorno" fallback={<Omitir onListo={omitirPlano} />}>
            <Suspense fallback={null}>
              <Contorno onListo={marcarPlano} />
            </Suspense>
          </ModelBoundary>
        )}

        <Entrada activo={entrando} conPlano={planoListo} onTerminado={marcarEntrada} />

        {/*
          La gente monta apenas hay estudio de donde colgarla —cada `Integrante`
          cuelga de su puesto—, pero se mantiene **invisible** hasta que arranca
          el color. Así el parseo de los modelos pasa durante el plano en líneas
          y el frente del barrido los revela junto con el resto: montados recién
          con el barrido, el <Suspense> los mostraba cuando ya había terminado.
        */}
        {cuartoListo && (
          <Suspense fallback={null}>
            <group visible={entrando}>
              <Equipo onListo={marcarEquipo} omitirPendientes={esperaAgotada} cafeActivo={entrando && cafeIniciado} />
            </group>
          </Suspense>
        )}
        {/* Si falla el gato, el barrido sigue con los demás modelos. */}
        {cuartoListo && (!esperaAgotada || gatoListo) && (
          <Suspense fallback={null}>
            <group visible={entrando}>
              <ModelBoundary label="gato" fallback={<Omitir onListo={marcarGato} />}>
                <Gato onListo={marcarGato} interactivo={escenaLista && dibujando && !ajustando} />
              </ModelBoundary>
            </group>
          </Suspense>
        )}

        {/* Los objetos que se miran de cerca. `Post` dibuja su escena aparte. */}
        {inspeccionando && <Inspeccion lugar={lugar} onIrAlEstante={irAlEstante} />}
        {/* La mesa de pool: tocarla ofrece jugar. */}
        {enPool && <ZonaPool />}
        {/* El monitor de la PC gamer: tocarlo ofrece jugar a lo que juega Nilo. */}
        {enGamer && <ZonaRuta />}
        {/* El sillón, los escritorios y la barra: tocarlos lleva a su lugar. */}
        {escenaLista && !ajustando && <ZonasLugar lugar={lugar} jugando={jugando || jugandoRuta} onIr={irA} />}

        {/* Fuera del Suspense: la cámara tiene que mandar aunque algo no cargue. */}
        {ajustando ? (
          <AjustarCamara lugar={plano} onValores={setMedidas} />
        ) : (
          <CamaraLugares lugar={plano} activo={dibujando} />
        )}
        {/*
          En desarrollo siempre, y en la versión compilada cuando la URL lo pide
          con `?debug`. Lo segundo hace falta porque los únicos FPS que valen
          salen de `pnpm run preview`: en `dev`, React monta la escena dos veces
          y el número miente. Sin esto había que elegir entre medir bien y poder
          ver la medición.
        */}
        {(enDesarrollo || verMedidas) && !ajustando && (
          // `listo` no es un detalle: sin él, el rendimiento se mide mientras la
          // escena todavía se está armando y da el costo de la carga, no el de
          // andar. Ver el comentario de la prop en Diagnostico.tsx.
          <Diagnostico onMedir={setMedidas} listo={escenaLista} />
        )}

        {midiendo && <MedirCamara />}

        {/* Último del árbol y último en dibujar: de acá en adelante ya no hay
            escena, hay una imagen. */}
        {sinPost ? PS1.activo && <GrillaSinPost /> : <Post />}
      </Canvas>
      {/* Pegadas al estudio: las ubica `Inspeccion` en cada cuadro. Sobre el lienzo, del mismo tamaño. */}
      {inspeccionando && !ajustando && (
        <div className="pointer-events-none absolute inset-0">
          <MarcasInspeccion lugar={lugar} onIr={irAlEstante} onVolver={volver} />
        </div>
      )}
      </div>

      {/* La cortina se queda hasta que haya algo que mirar: un hueco en negro sin
          cortina se lee como si la página cargara dos veces. */}
      <Cortina abierta={planoListo || rendido || escenaLista} />

      {/* Va en la barra fija del sitio y entra cuando la escena ya se ve. */}
      <MenuLugares lugares={lugares} actual={lugar} onElegir={elegirLugar} visible={escenaLista} />

      {inspeccionando && <FichaInspeccion lugar={lugar} />}

      {escenaLista && !ajustando && <EtiquetaZona />}
      {enPool && <OfertaPool />}
      {jugando && (
        <ModelBoundary label="pool" fallback={<FallaPool />}>
          <Suspense fallback={<CargandoPool />}>
            <JuegoPool />
          </Suspense>
        </ModelBoundary>
      )}
      {enGamer && <OfertaRuta />}
      {jugandoRuta && (
        <ModelBoundary label="ruta" fallback={<FallaRuta />}>
          <Suspense fallback={<CargandoRuta />}>
            <JuegoRuta />
          </Suspense>
        </ModelBoundary>
      )}

      {(verMedidas || ajustando) && (
        <pre className="pointer-events-none fixed left-2 top-16 z-50 max-h-[80vh] overflow-auto whitespace-pre rounded bg-black/80 px-3 py-2 font-mono text-[11px] leading-snug text-emerald-300">
          {medidas}
        </pre>
      )}
    </div>
  )
}
