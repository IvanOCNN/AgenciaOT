import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, type Scene } from 'three'
import { entrada, limpiarRevelado } from './revelado'
import { bufer, escalaBufer } from './bufer'

/**
 * Cuánto dura el barrido, en segundos.
 *
 * **Corto a propósito, y el número sale de medir la referencia.** Con
 * `scripts/mirar-referencia.mjs` se capturó la entrada de basement cuadro a
 * cuadro: su plano en líneas se sostiene unos **4,6 segundos** y el pasaje a
 * color ocurre en **menos de 400 ms**. No es un barrido lento que uno mira
 * avanzar; es un plano que se deja leer y después se enciende de golpe.
 *
 * Nosotros lo teníamos al revés: 0,7 de plano y 3,6 de barrido. Cada intento de
 * arreglarlo alargando el barrido iba en la dirección equivocada.
 *
 * (Antes de acotar el paso —ver `PASO_MAXIMO`— este valor era decorativo: la
 * animación se comía a sí misma en unos 300 ms dijera lo que dijera acá.)
 */
const DURACION = 0.9

/**
 * Lo máximo que puede avanzar la entrada en un solo cuadro, en segundos.
 *
 * 50 ms es el paso de una máquina a 20 fps. Un cuadro que tardó más que eso no
 * fue un cuadro: fue la escena cargando, y lo que hay que hacer con ese tiempo
 * es descartarlo, no dárselo a la animación.
 */
const PASO_MAXIMO = 0.05

/**
 * Cuánto tiene que estar el wireframe en pantalla antes de barrer, en segundos
 * **contados desde que aparece**.
 *
 * Sin esta pausa el efecto sólo se ve con la red lenta: en localhost la escena
 * llega 350 ms después del contorno y el barrido se come las líneas antes de
 * que nadie las haya visto.
 *
 * **Desde que aparece, y ahí estaba el problema.** Este reloj arrancaba junto
 * con el barrido, o sea recién cuando la escena terminaba de cargar, así que
 * los dos tiempos se sumaban en vez de solaparse. Medido en el navegador: la
 * escena quedaba lista a los 4,0 s y el color empezaba a los **7,1**, con la
 * escena en líneas siete segundos. La referencia sostiene su plano 4,6.
 *
 * Contándolo desde el primer cuadro, los 3,6 s ya se cumplieron cuando la
 * escena está lista, y el barrido arranca apenas ésta lo está: el wireframe
 * dura lo que tarda la carga, no eso más una espera. Si algún día la escena
 * baja en un segundo, este número es lo que le sigue dando su momento.
 */
const ESPERA_CONTORNO = 3.6

/**
 * El oscuro del que sale todo: **negro puro**.
 *
 * Es el mismo `--color-carga` que pintan el <html> y la <Cortina>, para que
 * entre el DOM y el canvas no se vea una costura. Era el azulado de la marca, y
 * ese medio tono era lo que hacía que la carga se leyera como una pantalla
 * aparte: el wireframe aparecía sobre un fondo que ya tenía color, así que no
 * se leía como un plano técnico sino como la escena a medio dibujar.
 *
 * El color entra después, con el barrido: de acá a `NOCHE_FONDO`.
 */
const OSCURO = new Color('#000000')

/**
 * A dónde llega: la noche.
 *
 * Está a un paso del oscuro de partida, y es a propósito. De noche la entrada
 * no puede ser un cambio de color —no hay a dónde ir desde el negro—, así que
 * lo que cambia es la **luz**: los bloques entran apagados y toman el naranja
 * de la estufa y el azul de la luna a medida que el frente avanza.
 */
const NOCHE_FONDO = new Color('#0a1220')
const NOCHE_NIEBLA = new Color('#0d1626')

/**
 * Cuánta línea del contorno queda al terminar: ninguna.
 *
 * **Estuvo en 0,16 y volvió a cero**, que es la segunda vuelta sobre lo mismo.
 * La primera vez se apagó porque el contorno eran sólo aristas y quedaban tan
 * pocas que se leía como un resto de la carga; se volvió a encender cuando
 * `hornear-contorno.mjs` aprendió a trazar los tablones y el plano pasó a
 * cubrir el lugar entero. Con eso a la vista, Fabricio lo decidió al revés:
 * "sacar cuando tiene color los cuadraditos y las líneas".
 *
 * O sea que el plano es de la **carga** y nada más. Se dibuja completo mientras
 * el modelo baja, el barrido lo reemplaza por el render, y cuando la escena
 * está en color no queda nada encima — ni líneas ni cuadritos, que se van por
 * el mismo motivo desde `limpiarRevelado`.
 */
const CONTORNO_RESIDUAL = 0

/**
 * Si el visitante pidió menos movimiento.
 *
 * Se lee una sola vez y fuera del componente: es una preferencia del sistema,
 * no cambia a mitad de una visita, y la necesitan dos cosas distintas —saltear
 * la intro y **frenar la grilla**—.
 */
const prefiereQuieto =
  typeof window !== 'undefined' &&
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * ?entrada=0 clava el barrido en ese progreso y no lo avanza.
 *
 * El plano dura menos de lo que se tarda en mirarlo. El tiempo sigue
 * corriendo: lo único que no avanza es el frente.
 */
const congelado = (() => {
  if (typeof window === 'undefined') return null
  const pedido = new URLSearchParams(window.location.search).get('entrada')
  if (pedido === null) return null
  const n = Number(pedido)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null
})()

/** El fondo y la niebla, ya de noche. Suelta para poder escribirle a la escena. */
function ponerNoche(escena: Scene) {
  if (escena.background instanceof Color) escena.background.copy(NOCHE_FONDO)
  if (escena.fog) escena.fog.color.copy(NOCHE_NIEBLA)
}

/** Un `smoothstep` de toda la vida, que GLSL tiene y JS no. */
function suavizar(borde0: number, borde1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - borde0) / (borde1 - borde0)))
  return t * t * (3 - 2 * t)
}

/**
 * La entrada: de la cabaña en líneas a la cabaña de día.
 *
 * Mueve un solo número —`entrada.progreso`— y de él cuelga todo lo demás: los
 * materiales descartan los fragmentos que el frente no alcanzó, el fondo pasa
 * del oscuro al celeste y las líneas del contorno se apagan cuando ya no hacen
 * falta porque atrás hay render de verdad.
 *
 * Nada de esto pasa por estado de React. Son unos 115 cuadros seguidos, y un
 * `setState` por cuadro re-renderizaría el árbol entero de la escena.
 */
export function Entrada({ activo, onTerminado }: { activo: boolean; onTerminado: () => void }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const transcurrido = useRef(0)
  /**
   * Cuánto hace que hay algo en pantalla, en segundos de reloj de verdad.
   *
   * Va aparte de `transcurrido` porque miden dos cosas distintas: éste cuenta
   * el rato que el wireframe estuvo a la vista —y corre desde el primer cuadro,
   * cargando o no—, mientras que aquél mide la animación y por eso se acota.
   */
  const enPantalla = useRef(0)
  const avisado = useRef(false)

  // Quien pidió menos movimiento no quiere una intro de dos segundos: se le
  // deja la escena puesta y listo. Y quien ya la vio tampoco: `entrada.terminado`
  // vive fuera de React, así que un remonte —StrictMode -en desarrollo monta,
  // desmonta y vuelve a montar— no la reproduce de nuevo.
  const sinMovimiento =
    typeof window !== 'undefined' &&
    congelado === null &&
    (entrada.terminado || prefiereQuieto)

  useEffect(() => {
    if (!activo || !sinMovimiento || avisado.current) return
    avisado.current = true
    entrada.progreso.value = 1
    entrada.contorno.value = CONTORNO_RESIDUAL
    // Sin barrido nadie lleva el fondo a la noche: quedaba en negro puro.
    ponerNoche(scene)
    limpiarRevelado()
    onTerminado()
  }, [activo, sinMovimiento, onTerminado, scene])

  useFrame((_, delta) => {
    // Sin pasada final no hay `Post` que la escriba. Va antes de la salida para
    // que valga toda la sesión, no sólo mientras dura la entrada.
    if (bufer.alto <= 1) escalaBufer.value = gl.getPixelRatio()

    // Cerrada la entrada, los materiales volvieron a su shader: nadie lee esto.
    if (entrada.terminado && congelado === null) return

    // En píxeles del búfer donde se dibuja la escena, que es la unidad de
    // gl_FragCoord: con PS1 es el chico de `Post`; sin post, el del canvas.
    if (bufer.alto > 1) entrada.resolucion.value.set(bufer.ancho, bufer.alto)
    else gl.getDrawingBufferSize(entrada.resolucion.value)

    // El tiempo hace derivar los manchones de bloques mientras dura la entrada.
    //
    // **Salvo que hayan pedido menos movimiento.** Ahí el reloj no arranca y la
    // grilla queda quieta: se ve igual, pero no se mueve. Es más barato y más
    // honesto que apagarla — lo que molesta de una animación de fondo es que se
    // mueva, no que exista.
    if (!prefiereQuieto) entrada.tiempo.value += delta

    // El reloj de la espera corre siempre, también mientras la escena baja: lo
    // que mide es cuánto hace que el wireframe está a la vista, y el wireframe
    // aparece con el contorno, que pesa 241 KB y llega enseguida.
    enPantalla.current += delta

    // No se avisa que terminó, así los materiales conservan el shader.
    if (congelado !== null) {
      entrada.progreso.value = congelado
      entrada.contorno.value = 1
      return
    }

    if (!activo || sinMovimiento) return

    // El wireframe se sostiene solo, sin barrer, hasta cumplir su tiempo.
    if (enPantalla.current < ESPERA_CONTORNO) return

    // **El paso se acota, y esto era el bug de la entrada.**
    //
    // `delta` es el tiempo real entre cuadros, y justo cuando la entrada
    // arranca ese número es enorme: el cuadro anterior se fue en descomprimir
    // 3,79 MB de cabaña, compilar los shaders del revelado y subir las texturas
    // a la placa. Medido en el navegador: el progreso pasaba de 0 a 0,62 entre
    // dos capturas separadas por 200 ms, y a 1 antes de los 1.700 ms. El barrido
    // entero duraba unos 300 ms **sin importar qué dijera `DURACION`**, y por eso
    // subirlo de 1,9 a 3,6 no cambiaba nada: el número nunca se respetaba.
    //
    // Con el tope, un cuadro lento avanza la animación lo que avanzaría un
    // cuadro a 20 fps y no más. La intro dura lo que dice que dura, en cualquier
    // máquina; lo único que cambia es que en una lenta se ve a menos cuadros.
    transcurrido.current += Math.min(delta, PASO_MAXIMO)

    const t = Math.min(1, transcurrido.current / DURACION)
    // Arranca rápido y se acomoda al final, para que el último bloque no se
    // haga esperar.
    const p = 1 - Math.pow(1 - t, 3)

    entrada.progreso.value = p

    // Las líneas las va borrando el propio frente, donde entra el color: ver
    // `barrerLineas`. Esto sólo apaga lo que quede en el último tramo. Bajaban
    // todas juntas desde la mitad, y el centro ya en color quedaba con el
    // wireframe entero encima.
    entrada.contorno.value = 1 - (1 - CONTORNO_RESIDUAL) * suavizar(0.85, 1, p)

    // Amanece al revés: se enciende la noche. El fondo y la niebla van juntos,
    // si no el horizonte se separa del cielo.
    if (scene.background instanceof Color) scene.background.lerpColors(OSCURO, NOCHE_FONDO, p)
    if (scene.fog) scene.fog.color.lerpColors(OSCURO, NOCHE_NIEBLA, p)

    if (t >= 1 && !avisado.current) {
      avisado.current = true
      // Los shaders vuelven a compilarse sin el `discard`: ver limpiarRevelado.
      limpiarRevelado()
      onTerminado()
    }
  })

  return null
}
