import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirRuta, cargarJuego, cerrarRuta, leerOferta, retirarOferta, suscribir } from './abierto'

export function OfertaRuta() {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirRuta} cargar={cargarJuego} texto="Jugar a RUTA 12" clase="ruta-oferta" />
}

export const CargandoRuta = () => <Cargando cerrar={cerrarRuta} texto="Cargando RUTA 12…" />

export const FallaRuta = () => <Falla cerrar={cerrarRuta} />
