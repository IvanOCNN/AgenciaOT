import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { caseStudies } from '../data/caseStudies'
import type { ProjectId } from '../data/projects'
import { t } from '../idioma'

interface Props {
  proyecto: ProjectId
  vista: string
  cambiar: (vista: string) => void
}

type Zoom = 'completa' | 'detalle' | 'zoom'

const consultaMovil = '(max-width: 767px)'

// En una pantalla chica, la vista de detalle arranca sobre lo que se usa en
// cada captura: el chat, la torre o la ficha de producto, por ejemplo.
const centros: Record<ProjectId, Record<string, [number, number]>> = {
  'repuestos-requena': {
    conversaciones: [50, 25],
    'conversacion-valeria': [50, 25],
    'presupuestos-ia': [27, 32],
    'panel-del-dia': [24, 30],
  },
  mobot: { torre: [79, 59], edificio: [18, 35], grilla: [48, 68], bandeja: [74, 50], leads: [54, 45] },
  cadama: {
    inicio: [25, 60],
    catalogo: [16, 70],
    ficha: [72, 68],
    'carrito-pagina': [32, 57],
    carrito: [84, 62],
  },
}

const detalle = { 'repuestos-requena': 1200, mobot: 960, cadama: 800 }

export function Recorrido({ proyecto, vista, cambiar }: Props) {
  const opciones = useRef<HTMLDivElement>(null)
  const visor = useRef<HTMLDivElement>(null)
  const contenido = useRef<HTMLDivElement>(null)
  const [movil, setMovil] = useState(() => window.matchMedia(consultaMovil).matches)
  const [zoomElegido, setZoomElegido] = useState<Zoom | null>(null)
  const zoom = zoomElegido ?? (movil ? 'detalle' : 'completa')
  const { screens } = caseStudies[proyecto]
  const [titulo, pista, zonas] = screens[vista]
  const ruta = '/img/recorrido/' + proyecto + '/' + vista + '.webp'
  const ancho = proyecto === 'mobot' ? 1280 : 1440
  const alto = proyecto === 'mobot' ? 820 : proyecto === 'cadama' ? 1000 : 900
  const encajada = zoom === 'completa'
  const anchoCaptura = encajada ? undefined : movil
    ? zoom === 'detalle' ? detalle[proyecto] : ancho
    : 'max(1200px, 140%)'

  useEffect(() => {
    const consulta = window.matchMedia(consultaMovil)
    const medir = () => setMovil(consulta.matches)
    consulta.addEventListener('change', medir)
    return () => consulta.removeEventListener('change', medir)
  }, [])

  useLayoutEffect(() => {
    if (!movil || encajada) return
    const ventana = visor.current
    const imagen = contenido.current
    if (!ventana || !imagen) return
    const [x, y] = centros[proyecto][vista] ?? [50, 50]
    ventana.scrollTo({
      left: imagen.offsetWidth * x / 100 - ventana.clientWidth / 2,
      top: imagen.offsetHeight * y / 100 - ventana.clientHeight / 2,
      behavior: 'instant',
    })
  }, [proyecto, vista, movil, zoom, encajada])

  const cambiarDesdeCaptura = (destino: string) => {
    opciones.current?.querySelector<HTMLButtonElement>('[data-vista="' + destino + '"]')?.focus({ preventScroll: true })
    cambiar(destino)
  }

  const navegacion = (
    <div ref={opciones} className="grid grid-cols-2 gap-1.5 border-b border-brand-hair p-2 md:flex md:flex-wrap md:gap-1 md:border-0" role="group" aria-label={t('Pantallas', 'Screens', 'Telas')}>
      {Object.entries(screens).map(([id, [nombre]]) => (
        <button key={id} data-vista={id} type="button" aria-pressed={id === vista} onClick={() => cambiar(id)}
          className="min-h-11 min-w-0 touch-manipulation border border-brand-hair px-2 py-1 text-left tipo-texto leading-snug text-brand-cream/80 transition-colors hover:border-brand-green-soft hover:text-brand-green-soft focus-visible:outline-brand-green-soft aria-pressed:border-brand-green-soft aria-pressed:bg-brand-green-soft aria-pressed:text-brand-ink md:border-0 md:px-3 md:py-0 md:hover:underline">
          {nombre}
        </button>
      ))}
    </div>
  )

  return (
    <div className="min-w-0 border border-brand-hair">
      <div className="px-3 py-2 md:flex md:items-center md:justify-between md:gap-2 md:py-0">
        <span className="tipo-rotulo text-brand-cream/75 md:text-inherit">{t(
          'Capturas interactivas · Datos de prueba',
          'Interactive screenshots · Sample data',
          'Capturas de tela interativas · Dados de teste',
        )}</span>
        {movil ? (
          <div className="mt-2 grid grid-cols-3 gap-1.5" role="group" aria-label={t('Zoom de la captura', 'Screenshot zoom', 'Zoom da captura')}>
            {([
              ['completa', t('Completa', 'Full view', 'Inteira')],
              ['detalle', t('Detalle', 'Detail', 'Detalhe')],
              ['zoom', 'Zoom +'],
            ] as const).map(([nivel, texto]) => (
              <button type="button" key={nivel} aria-pressed={zoom === nivel} onClick={() => setZoomElegido(nivel)}
                className="min-h-11 touch-manipulation border border-brand-hair px-1 tipo-texto leading-snug text-brand-cream/80 focus-visible:outline-brand-green-soft aria-pressed:border-brand-green-soft aria-pressed:bg-brand-green-soft/10 aria-pressed:text-brand-green-soft">
                {texto}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" className="min-h-11 shrink-0 tipo-rotulo text-brand-green-soft underline" aria-pressed={!encajada} onClick={() => setZoomElegido(encajada ? 'zoom' : 'completa')}>
            {encajada ? 'Zoom +' : t('Ajustar', 'Fit to screen', 'Ajustar')}
          </button>
        )}
      </div>
      {movil && navegacion}
      {movil && <p aria-live="polite" aria-atomic="true" className="px-3 pb-3 pt-2 tipo-texto leading-relaxed text-brand-cream/80">{pista}</p>}

      <div ref={visor} key={`${vista}-${zoom}`} className="max-w-full overflow-auto focus-visible:outline-brand-green-soft" tabIndex={!encajada ? 0 : undefined}
        aria-label={!encajada ? t(
          'Captura ampliada. Deslizá para recorrerla.',
          'Enlarged screenshot. Scroll to explore.',
          'Captura ampliada. Role para explorar.',
        ) : undefined} role={!encajada ? 'region' : undefined}
        style={{ maxHeight: encajada ? undefined : movil ? 'clamp(16rem, 47dvh, 29rem)' : '65dvh' }}>
        <div ref={contenido} className="relative" style={{ minWidth: anchoCaptura, aspectRatio: `${ancho} / ${alto}` }}>
          <img width={ancho} height={alto} src={ruta} alt={titulo} draggable={false} className="block h-full w-full select-none" />
          {Object.entries(zonas).filter(([id]) => id !== vista).map(([destino, [x, y, w, h]]) => (
            <button key={destino} type="button" aria-label={t('Abrir', 'Open', 'Abrir') + ' ' + screens[destino][0]}
              tabIndex={movil && encajada ? -1 : undefined} aria-hidden={movil && encajada || undefined}
              onClick={() => cambiarDesdeCaptura(destino)}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-sm outline-2 outline-brand-green-soft shadow-[0_0_0_3px_#0009] hover:bg-emerald-400/20 focus-visible:outline-white ${movil ? encajada ? 'pointer-events-none' : 'min-h-11 min-w-11 touch-manipulation' : 'min-h-5 min-w-5'}`}
              style={{ left: x + '%', top: y + '%', width: w + '%', height: h + '%' }} />
          ))}
        </div>
      </div>
      {movil ? (
        <p className="border-t border-brand-hair px-3 py-2 text-[11px] leading-relaxed text-brand-cream/65">
          {encajada ? t(
            'Elegí una pantalla arriba o tocá Detalle para leer sus controles.',
            'Choose a screen above or tap Detail for a closer look at the controls.',
            'Escolha uma tela acima ou toque em Detalhe para ver os controles de perto.',
          ) : t(
            'Deslizá la captura para verla completa. Tocá los controles marcados para cambiar de pantalla.',
            'Swipe to explore the full screenshot. Tap the highlighted controls to switch screens.',
            'Deslize para ver a captura inteira. Toque nos controles destacados para mudar de tela.',
          )}
        </p>
      ) : navegacion}
    </div>
  )
}
