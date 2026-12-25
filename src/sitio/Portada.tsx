import { lazy, Suspense } from 'react'
import { t } from '../idioma'
import { Cortina } from './Cortina'
import { EscenaBoundary, PortadaPlana } from './EscenaBoundary'
import { haywebgl } from './webgl'

/**
 * La escena 3D, cargada aparte del resto del sitio.
 *
 * three.js y sus amigos son el 90% del peso del bundle. Si viajaran con el
 * código del sitio, el texto no aparecería hasta terminar de bajarlos. Así el
 * contenido se lee enseguida y la escena llega cuando llega.
 */
const CabinScene = lazy(() =>
  import('../scene/CabinScene').then((m) => ({ default: m.CabinScene })),
)

/**
 * El espacio ya reservado mientras baja el chunk de la escena.
 *
 * Es la única pantalla de carga que queda. Apenas el chunk llega, el canvas se
 * hace cargo: la carga de los modelos ya no se tapa, se muestra.
 */
function Cargando() {
  return (
    <div className="relative h-full w-full bg-black">
      <Cortina />
    </div>
  )
}

export function Portada() {
  // Se pregunta antes de montar nada. Sin WebGL el `<Canvas>` no tiene forma de
  // funcionar, y traerse el chunk de three —el 90% del peso— para que después
  // no se dibuje es hacerle bajar megabytes al navegador que menos puede.
  if (!haywebgl()) return <PortadaPlana motivo={t('el navegador no tiene WebGL disponible', 'WebGL is unavailable in this browser', 'o WebGL está indisponível neste navegador')} />

  return (
    <EscenaBoundary>
      <Suspense fallback={<Cargando />}>
        <CabinScene />
      </Suspense>
    </EscenaBoundary>
  )
}
