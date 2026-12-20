import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirPool, cargarJuego, cerrarPool, leerOferta, retirarOferta, suscribir } from './abierto'

/** "Jugar al pool", donde se tocó la mesa; desde otro lugar, también "Ir a Pool". */
export function OfertaPool({ irAPool }: { irAPool?: () => void }) {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  const ir = irAPool && { texto: 'Ir a Pool', hacer: irAPool }
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirPool} cargar={cargarJuego} texto="Jugar al pool" clase="pool-oferta" ir={ir} />
}

export const CargandoPool = () => <Cargando cerrar={cerrarPool} texto="Cargando el pool…" />

export const FallaPool = () => <Falla cerrar={cerrarPool} />
