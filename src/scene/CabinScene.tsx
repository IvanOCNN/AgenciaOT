import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Cuarto, CuartoLuces } from './Cuarto'
import { Entrada } from './Entrada'
import { Precompilar } from './Precompilar'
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
import { VIGILANCIA_INICIAL, colgada, estudioBajado, leerAvances, tic } from './cargaColgada'
import { saltarA } from '../sitio/saltos'
import { publicarSeccion, escucharSeccion, escucharActo, actoVivo } from '../sitio/seccionActiva'
import { lugares, lugarInicial, type Lugar } from './lugares'
import { usePausarFueraDeVista } from './usePausarFueraDeVista'
import { Inspeccion } from './inspeccion/Inspeccion'
import { FichaInspeccion } from './inspeccion/Ficha'
import { MarcasInspeccion } from './inspeccion/Marcas'
import { lugarEstante } from './estudio'
import { CONSULTA_ESCRITORIO, PEDIDA as INSPECCION } from './inspeccion/activa'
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

/**
 * La resolución **mientras carga**: mucho más baja que la definitiva.
 *
 * **El arranque es el peor momento para pedirle píxeles a la placa.** Mientras
 * la entrada corre está pasando todo junto: se descomprimen el estudio y la
 * gente, se compilan los shaders del revelado —que llevan el
 * triplanar y el barrido encima de cada material—, y el navegador todavía está
 * ejecutando el resto del sitio. Dibujar eso a resolución completa es apilar
 * trabajo justo donde ya está saturado.
 *
 * **Estaba en 0,4, y el argumento para dejarlo ahí era falso.** Decía que no se
 * notaba porque lo que se ve son líneas y bloques, que no hay textura que
 * perder. Es exactamente al revés: una línea de un píxel es lo que **peor**
 * sobrevive a la resolución baja. Una textura a media resolución se ve un poco
 * blanda; un wireframe a 0,4 se convierte en un escalón grueso y tembloroso, y
 * la entrada —que es puro wireframe— quedaba con el aspecto pixelado que
 * justamente no queríamos.
 *
 * Ahora es la misma que el resto. Además de verse como corresponde, saca el
 * salto de nitidez que había justo al cerrar la entrada.
 *
 * Si alguna vez hay que bajarla por rendimiento, el número a mirar primero es
 * este, pero midiendo con la ventana enfocada: ver `specs/rendimiento.md`.
 */
const RESOLUCION_CARGA = RESOLUCION

function resolucionElegida() {
  if (typeof window === 'undefined') return RESOLUCION
  const pedido = new URLSearchParams(window.location.search).get('dpr')
  const valor = pedido ? Number(pedido) : NaN
  return Number.isFinite(valor) && valor > 0 ? Math.min(valor, 2) : RESOLUCION
}


/**
 * Cuánto se espera al estudio antes de abrir la cortina igual.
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
const ESPERA_MAXIMA = 12_000

/**
 * Lo mínimo que dura la carga, en milisegundos.
 *
 * No es un retraso porque sí: **la entrada es la presentación del estudio**.
 * Con todo en caché el revelado empezaba a los 300 ms y terminaba antes de que
 * nadie hubiera mirado, y lo único que quedaba era un parpadeo raro al abrir.
 *
 * **Bajado de 4.000 a 1.400, porque el reparto estaba al revés.** Con 4 segundos
 * de espera y un barrido de 1,9, lo que más duraba de la entrada era la parte en
 * la que no pasa nada: más del doble esperando que mirando. Se leía como que el
 * sitio tarda en cargar, no como una presentación. Ahora la espera es apenas la
 * necesaria para que el plano en líneas se registre, y el peso quedó del lado
 * del barrido, que es lo que hay para ver. Ver `DURACION` en `Entrada.tsx`.
 */
const MINIMO_CARGA = 1_400

/**
 * Y lo máximo que se espera a la gente antes de revelar sin ellos.
 *
 * Son 11 MB de personajes: con red mala pueden no llegar nunca, y el estudio
 * no puede quedar rehén de eso. Si se cumple este tiempo entra la escena igual y
 * la gente aparece después, como aparecía antes.
 */
const ESPERA_EQUIPO = 9_000

/**
 * La portada: el estudio de noche, con el equipo adentro.
 *
 * Navegar el sitio y recorrer el estudio son la misma cosa: cada sección del
 * menú es un lugar del espacio, y elegirla lleva la cámara hasta ahí.
 *
 * El scroll no mueve la cámara, y eso es lo que nos deja apagar el render
 * cuando la portada sale de pantalla.
 *
 * **La entrada.** No hay pantalla de carga tapando el canvas: la carga *es* la
 * escena. Primero el plano en líneas, después las superficies en **bloques
 * grises**, y un frente que barre desde el centro cambiándolos por el render de
 * verdad. Recién ahí entra la gente.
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
  /** Se acabó la paciencia: la cortina se abre aunque no haya nada. */
  const [rendido, setRendido] = useState(false)
  /** La descarga del estudio se quedó quieta: la portada pasa a plano. Ver cargaColgada.ts. */
  const [colgado, setColgado] = useState(false)
  /** Los archivos de la gente ya bajaron (o se acabó la paciencia). */
  const [equipoBajado, setEquipoBajado] = useState(false)
  /** Se cumplió el tiempo mínimo de carga. */
  const [tiempoCumplido, setTiempoCumplido] = useState(false)
  /** El revelado terminó: entra todo lo demás. */
  const [escenaLista, setEscenaLista] = useState(false)

  /**
   * Recién acá se revela, y se revela **todo junto**.
   *
   * Si el espacio entraba apenas llegaba, la gente aparecía segundos más
   * tarde, de a uno, encima de una escena quieta: se veía como si la página
   * cargara dos veces. El barrido espera a los tres: el estudio, la gente y el
   * tiempo mínimo.
   */
  const listoParaEntrar = cuartoListo && equipoBajado && tiempoCumplido
  /** Los shaders ya compilaron en paralelo: recién ahí se barre y se muestra la gente. */
  const [compilado, setCompilado] = useState(false)
  const entrando = listoParaEntrar && compilado
  // La gente monta invisible mientras baja el estudio: al aparecer, cada clip propio va desde el principio.
  useEffect(() => {
    if (entrando) pedirReinicio('todos')
  }, [entrando])

  // Estables a propósito: son dependencias de efectos allá abajo, y una función
  // nueva por render los haría disparar en cada vuelta.
  const marcarLista = useCallback(() => setCuartoListo(true), [])
  const marcarCompilado = useCallback(() => setCompilado(true), [])
  /** El plano en líneas ya se dibuja: con eso alcanza para abrir la cortina. */
  const [planoListo, setPlanoListo] = useState(false)
  const marcarPlano = useCallback(() => setPlanoListo(true), [])
  const marcarEntrada = useCallback(() => setEscenaLista(true), [])

  // El sitio lee esto para saber qué contenido mostrar al bajar.
  useEffect(() => publicarSeccion(lugar.seccion ?? lugar.id), [lugar])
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

  // Sólo en escritorio, y `?inspeccion=no` la apaga: ver specs/inspeccion.md.
  const escritorio = useMedia(CONSULTA_ESCRITORIO)
  const inspeccionando = INSPECCION && escritorio && escenaLista && !sinPost
  // El estante no está en el menú: se llega por la señal de Pool y se vuelve ahí.
  const irAlEstante = useCallback(() => elegirLugar(lugarEstante), [elegirLugar])
  // Las zonas del estudio y la segunda acción de las ofertas llevan a un lugar del menú.
  const irA = useCallback(
    (id: string) => {
      const destino = lugares.find((l) => l.id === id)
      if (destino) elegirLugar(destino)
    },
    [elegirLugar],
  )
  const irAPool = useCallback(() => irA('pool'), [irA])
  const irAGamer = useCallback(() => irA('gamer'), [irA])
  const volver = useCallback(() => {
    const atras = lugares.find((l) => l.id === lugar.volverA)
    if (atras) elegirLugar(atras)
  }, [lugar, elegirLugar])
  // Con la pantalla parada el lienzo es una franja apaisada (ver abajo) y se ve
  // el mismo encuadre que en la PC: `lugar.parado` ya no se aplica. Si deja de
  // ser escritorio parado en el estante, se ve el lugar al que vuelve.
  const encuadre = inspeccionando || !lugar.volverA ? lugar : (lugares.find((l) => l.id === lugar.volverA) ?? lugar)

  useEffect(() => {
    const reloj = setTimeout(() => setRendido(true), ESPERA_MAXIMA)
    return () => clearTimeout(reloj)
  }, [])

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
    let vivo = true
    const rendirse = setTimeout(() => vivo && setEquipoBajado(true), ESPERA_EQUIPO)

    void precargarEquipo().then(() => {
      if (vivo) setEquipoBajado(true)
    })
    // Después de la gente: son 200 KB que no tienen que demorarla.
    precargarGato()

    const minimo = setTimeout(() => vivo && setTiempoCumplido(true), MINIMO_CARGA)

    return () => {
      vivo = false
      clearTimeout(rendirse)
      clearTimeout(minimo)
    }
  }, [])

  if (colgado && !cuartoListo) return <PortadaPlana motivo="la descarga del estudio se quedó quieta" />

  return (
    <div
      ref={contenedor}
      className={`escena-pixelada ${PS1.activo ? 'escena-ps1 ' : ''}relative flex h-[100dvh] w-full items-center overflow-hidden bg-black`}
    >
      {/* Con la pantalla parada, el estudio va en una franja 16:9 al medio: el
          mismo cuadro que en la PC, sin cortar los costados. */}
      <div className="relative h-full w-full portrait:h-auto portrait:aspect-video">
      <Canvas
        // Ya en su sitio desde el primer cuadro: es `lugarInicial.miraHorneada`
        // más su distancia. CamaraLugares la reconfirma cuando el ancla
        // resuelve, y como da el mismo punto no se ve ningún salto.
        // FOV ancho a propósito: con 50 grados no entra el espacio. En un
        // interior el ángulo importa más que la distancia, porque alejarse te
        // mete en una pared. Ver `specs/camaras.md`.
        camera={{ position: [2.0, 2.1, 3.3], fov: 75 }}
        // **Sube cuando la escena está lista, no antes.** Ver RESOLUCION_CARGA:
        // durante la entrada se dibuja a la cuarta parte de los píxeles, y como
        // lo que se ve son líneas y bloques, no se pierde nada. El post-proceso
        // sigue este número solo —toma el `dpr` del store para dimensionar su
        // búfer—, así que el ahorro es doble: el lienzo y el búfer intermedio.
        dpr={escenaLista ? resolucionElegida() : RESOLUCION_CARGA}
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
        {/*
          **Arranca en negro puro, y ahí se queda toda la carga.** La entrada
          es en blanco y negro —wireframe blanco, bloques grises, fondo negro—
          y el color entra recién con el barrido: <Entrada> lleva el fondo de
          acá al azul de la noche a medida que el frente avanza. El salto es de
          luz y no de color, porque de noche no hay a dónde ir desde el oscuro.

          La niebla va con el fondo y arranca lejos, a 30 metros: adentro no
          tiene nada que hacer. Con PS1 es la niebla de la consola, que tapa lo
          lejano del estudio: `PS1.niebla`.
        */}
        <color attach="background" args={['#000000']} />
        <fog attach="fog" args={PS1.activo && PS1.niebla ? ['#000000', PS1.niebla.cerca, PS1.niebla.lejos] : ['#000000', 30, 130]} />

        {/* Fuera de `?ajustar` el FOV lo lleva <CamaraLugares>, con el reloj de su viaje. */}
        {ajustando && <FovAdaptable lugar={encuadre} />}
        <CuartoLuces />

        <Suspense fallback={null}>
          <Cuarto onListo={marcarLista} ocultarConos={encuadre.id === 'equipo'} />
        </Suspense>

        {/*
          **El plano en líneas.** Monta de entrada: su archivo trae las aristas y
          la obra que lleva los cuadraditos, 38 KB, así que se ve mientras
          `cuarto.glb` todavía baja.

          En su propio <Suspense> para que, si tardara, no frene al resto. Se
          desmonta al cerrar la entrada: quedaba a opacidad 0 y se seguía
          dibujando.
        */}
        {!escenaLista && (
          <Suspense fallback={null}>
            <Contorno onListo={marcarPlano} />
          </Suspense>
        )}

        <Precompilar pedir={listoParaEntrar} onListo={marcarCompilado} />
        <Entrada activo={entrando} onTerminado={marcarEntrada} />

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
              <Equipo cafeActivo={entrando && cafeIniciado} />
            </group>
          </Suspense>
        )}
        {/* El gato, en su propio Suspense: la gente no lo espera. Ver specs/gato.md. */}
        {cuartoListo && (
          <Suspense fallback={null}>
            <group visible={entrando}>
              <Gato interactivo={escenaLista && dibujando && !ajustando} />
            </group>
          </Suspense>
        )}

        {/* Los objetos que se miran de cerca. `Post` dibuja su escena aparte. */}
        {inspeccionando && <Inspeccion lugar={lugar} onIrAlEstante={irAlEstante} />}
        {/* La mesa de pool: tocarla ofrece jugar. */}
        {POOL_ACTIVO && escenaLista && !ajustando && <ZonaPool />}
        {/* El monitor de la PC gamer: tocarlo ofrece jugar a lo que juega Nilo. */}
        {RUTA_ACTIVA && escenaLista && !ajustando && <ZonaRuta />}
        {/* El sillón, los escritorios, la gamer, el pool y la barra: tocarlos lleva a su lugar. */}
        {escenaLista && !ajustando && <ZonasLugar lugar={lugar} jugando={jugando || jugandoRuta} onIr={irA} />}

        {/* Fuera del Suspense: la cámara tiene que mandar aunque algo no cargue. */}
        {ajustando ? (
          <AjustarCamara lugar={encuadre} onValores={setMedidas} />
        ) : (
          <CamaraLugares lugar={encuadre} activo={dibujando} />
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
      <Cortina abierta={cuartoListo || planoListo || rendido} />

      {/* Va en la barra fija del sitio y entra cuando la escena ya se ve. */}
      <MenuLugares lugares={lugares} actual={encuadre} onElegir={elegirLugar} visible={escenaLista} />

      {inspeccionando && <FichaInspeccion lugar={lugar} />}

      {escenaLista && !ajustando && <EtiquetaZona />}
      {POOL_ACTIVO && escenaLista && !ajustando && <OfertaPool irAPool={lugar.id === 'pool' ? undefined : irAPool} />}
      {jugando && (
        <ModelBoundary label="pool" fallback={<FallaPool />}>
          <Suspense fallback={<CargandoPool />}>
            <JuegoPool />
          </Suspense>
        </ModelBoundary>
      )}
      {RUTA_ACTIVA && escenaLista && !ajustando && <OfertaRuta enGamer={lugar.id === 'gamer' && !jugandoRuta} irAGamer={lugar.id === 'gamer' ? undefined : irAGamer} />}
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
