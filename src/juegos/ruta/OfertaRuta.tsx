import { t } from '../../idioma'
import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirRuta, cargarJuego, cerrarRuta, leerOferta, retirarOferta, suscribir } from './abierto'

export function OfertaRuta() {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirRuta} cargar={cargarJuego} texto={t('Jugar a RUTA 12', 'Play RUTA 12', 'Jogar RUTA 12')} clase="ruta-oferta" />
}

export const CargandoRuta = () => <Cargando cerrar={cerrarRuta} texto={t('Cargando RUTA 12…', 'Loading RUTA 12…', 'Carregando RUTA 12…')} />

export const FallaRuta = () => <Falla cerrar={cerrarRuta} />
