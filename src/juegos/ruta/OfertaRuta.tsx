import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirRuta, cargarJuego, cerrarRuta, leerOferta, retirarOferta, suscribir } from './abierto'

/** "Jugar a RUTA 12", donde se tocó el monitor; parado en Gamer, fijo a la vista; desde otro lugar, también "Ir a Gamer". */
export function OfertaRuta({ enGamer, irAGamer }: { enGamer: boolean; irAGamer?: () => void }) {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  const ir = irAGamer && { texto: 'Ir a Gamer', hacer: irAGamer }
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirRuta} cargar={cargarJuego} texto="Jugar a RUTA 12" clase="ruta-oferta" fija={enGamer} ir={ir} />
}

export const CargandoRuta = () => <Cargando cerrar={cerrarRuta} texto="Cargando RUTA 12…" />

export const FallaRuta = () => <Falla cerrar={cerrarRuta} />
