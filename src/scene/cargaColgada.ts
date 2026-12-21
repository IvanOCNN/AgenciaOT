/**
 * La descarga del estudio, vigilada: si se queda quieta, la portada pasa a
 * plano. No cuenta tiempo sino bytes: una red lenta que avanza se espera lo que
 * haga falta. Ver specs/rendimiento.md, "Si el estudio no llega".
 */

/** Segundos a la vista antes de poder rendirse. */
export const PACIENCIA = 45
/** Segundos a la vista sin un byte nuevo del estudio que cuentan como colgada. */
export const QUIETA = 20

export interface Vigilancia {
  aLaVista: number
  sinAvance: number
}

export const VIGILANCIA_INICIAL: Vigilancia = { aLaVista: 0, sinAvance: 0 }

/** Un segundo más. Con la pestaña oculta el navegador no baja nada: no cuenta. */
export function tic(v: Vigilancia, visible: boolean, avanzo: boolean): Vigilancia {
  if (!visible) return v
  return { aLaVista: v.aLaVista + 1, sinAvance: avanzo ? 0 : v.sinAvance + 1 }
}

export const colgada = (v: Vigilancia) => v.aLaVista >= PACIENCIA && v.sinAvance >= QUIETA

let avances = 0
/** Cuántos pedazos del estudio llegaron hasta ahora. */
export const leerAvances = () => avances

// La preparación del equipo y el gato se vigila aparte, una vez listo el cuarto.
let avancesModelos = 0
export const leerAvancesModelos = () => avancesModelos
export const progresoModelo = (avisar?: (e: ProgressEvent) => void) => (e: ProgressEvent) => {
  avancesModelos++
  avisar?.(e)
}

let bajado = false
/**
 * El .glb terminó de bajar. Desde ahí lo que falta —parsear, transcodificar el
 * KTX2, los atlas— no avisa progreso y no es la red: ya no se vigila.
 */
export const estudioBajado = () => bajado

function verBajada(ruta: string) {
  if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('resource')) return
  const observador = new PerformanceObserver((lista) => {
    if (!lista.getEntries().some((e) => e.name.endsWith(ruta))) return
    bajado = true
    observador.disconnect()
  })
  // `buffered`: el preload del index.html puede haber terminado antes.
  observador.observe({ type: 'resource', buffered: true })
}

type Cargar = (url: string, onLoad: unknown, onProgress?: (e: ProgressEvent) => void, onError?: unknown) => unknown

const vigilados = new WeakSet<object>()

/**
 * Le engancha al cargador un aviso por cada pedazo de `ruta` que llega. El
 * cargador de `useGLTF` es uno solo para toda la escena: se envuelve una vez.
 */
export function vigilarDescarga(cargador: unknown, ruta: string) {
  const c = cargador as { load: Cargar }
  if (vigilados.has(c)) return
  vigilados.add(c)
  verBajada(ruta)
  const cargar = c.load.bind(c)
  c.load = (url, onLoad, onProgress, onError) =>
    cargar(
      url,
      onLoad,
      (e) => {
        if (url === ruta) avances++
        onProgress?.(e)
      },
      onError,
    )
}
