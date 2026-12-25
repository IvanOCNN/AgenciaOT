import { t } from '../../idioma'
import { useSyncExternalStore } from 'react'
import { Cargando, Falla, Oferta } from '../Oferta'
import { abrirPool, cargarJuego, cerrarPool, leerOferta, retirarOferta, suscribir } from './abierto'

export function OfertaPool() {
  const oferta = useSyncExternalStore(suscribir, leerOferta)
  return <Oferta oferta={oferta} retirar={retirarOferta} abrir={abrirPool} cargar={cargarJuego} texto={t('Jugar al pool', 'Play pool', 'Jogar sinuca')} clase="pool-oferta" />
}

export const CargandoPool = () => <Cargando cerrar={cerrarPool} texto={t('Cargando el pool…', 'Loading pool…', 'Carregando sinuca…')} />

export const FallaPool = () => <Falla cerrar={cerrarPool} />
