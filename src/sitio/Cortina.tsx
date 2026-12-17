/**
 * El oscuro del que sale todo, mientras no hay nada que mostrar.
 *
 * **Es oscuro y nada más: sin cartel.** Antes decía "ENCENDIENDO LA CABAÑA" y
 * eso metía una pantalla de carga de por sí, con su texto y su latido, delante
 * de la que de verdad queremos mostrar —el wireframe que se revela en
 * cuadraditos—. Dos pantallas de carga seguidas es una de más, y la fea era
 * ésta. Ahora tapa el hueco sin anunciarse: como es exactamente el mismo color
 * que el fondo, nadie la ve, que es justo lo que tiene que pasar.
 *
 * Cubre dos momentos seguidos y por eso es una sola pieza: mientras baja el
 * chunk de la escena —ahí la pone `Portada`— y mientras el canvas ya existe
 * pero el contorno todavía no llegó —ahí la pone `CabinScene`—. Entre uno y
 * otro no se ve nada raro porque es literalmente el mismo cartel del mismo
 * color; sin esto quedaba un hueco en negro en el medio que se leía como si la
 * página cargara dos veces.
 *
 * **Es negro puro, no el azulado de la marca.** Es el mismo color con el que
 * arranca el <Canvas> y el mismo que pinta el <html>, así que entre el hueco y
 * el wireframe no hay ningún cambio de tono: se lee como **una sola carga** y
 * no como una pantalla negra seguida de otra cosa. Ese era el reclamo.
 *
 * Vive en `sitio/` y no en `scene/` a propósito: si importara algo de drei,
 * three.js entero viajaría en el bundle principal y se perdería el motivo de
 * cargar la escena aparte.
 */
export function Cortina({ abierta = false }: { abierta?: boolean }) {
  return (
    <div
      aria-hidden={abierta}
      className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black transition-opacity duration-500 ease-out ${
        abierta ? 'opacity-0' : 'opacity-100'
      }`}
    />
  )
}
