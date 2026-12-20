import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirPool, cargarJuego, cerrarPool, leerOferta, retirarOferta, suscribir } from './abierto'

/** "Jugar al pool", donde se tocó la mesa. */
export function OfertaPool() {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirPool} cargar={cargarJuego} texto="Jugar al pool" clase="pool-oferta" />
}

export const CargandoPool = () => <Cargando cerrar={cerrarPool} texto="Cargando el pool…" />

export const FallaPool = () => <Falla cerrar={cerrarPool} />
