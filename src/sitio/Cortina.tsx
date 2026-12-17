import { useState, type CSSProperties } from 'react'
import { Marca } from './Marca'

/** Cuándo arrancó la página: de acá se mide por dónde va el arranque. */
const INICIO = typeof performance === 'undefined' ? 0 : performance.now()

/** Un renglón del chequeo: rótulo, puntos y valor. `en` es cuándo aparece, en ms. */
const DATOS = [
  { en: 120, rotulo: 'Procesador', valor: '4 núcleos · 4 personas' },
  { en: 220, rotulo: 'Memoria', memoria: true },
  { en: 760, rotulo: 'Video', valor: '360 líneas' },
  { en: 860, rotulo: 'Mate', valor: 'cebado' },
]
/** Cuando aparece la barra de la carga. */
const ESTUDIO = 980

const en = (ms: number) => ({ '--en': `${ms}ms` }) as CSSProperties

/**
 * El arranque: lo que se ve mientras baja la escena, como el chequeo de una
 * consola al prenderse.
 *
 * **Sale a negro puro.** La entrada de la escena es un wireframe que se revela
 * en cuadraditos sobre negro: al abrirse, primero se apaga el texto y después
 * la cortina, así que entre una cosa y la otra no hay ningún cambio de tono y
 * se lee como **una sola carga**. Es el mismo negro con el que arranca el
 * <Canvas> y el que pinta el <html>.
 *
 * **No alarga nada.** Se muestra mientras ya se está cargando; si la escena
 * llega antes de que termine, se va igual. Todo lo mueve el CSS (`.arranque`
 * en `index.css`): no hay un solo estado de React que cambie por cuadro.
 *
 * Cubre dos momentos seguidos y por eso es una sola pieza: mientras baja el
 * chunk de la escena —ahí la pone `Portada`— y mientras el canvas ya existe
 * pero el contorno todavía no llegó —ahí la pone `CabinScene`—. Al montarse
 * la segunda vez sigue donde iba: cada renglón aparece a su hora contada desde
 * el arranque de la página, no desde que se montó.
 *
 * Vive en `sitio/` y no en `scene/` a propósito: si importara algo de drei,
 * three.js entero viajaría en el bundle principal y se perdería el motivo de
 * cargar la escena aparte.
 */
export function Cortina({ abierta = false }: { abierta?: boolean }) {
  const [ya] = useState(() => Math.round(performance.now() - INICIO))

  return (
    <div
      aria-hidden="true"
      className={`arranque ${abierta ? 'abierta' : ''}`}
      style={{ '--ya': `-${ya}ms` } as CSSProperties}
    >
      <div className="arranque-texto">
        <Marca className="arranque-marca arranque-linea" style={en(0)} />
        <p className="arranque-linea arranque-titulo" style={en(0)}>
          OT·WEB
        </p>
        <p className="arranque-linea" style={en(40)}>
          Sistema del estudio v1.0 · © 2026 OT Web
        </p>
        <p className="arranque-linea" style={en(80)}>
          Resistencia · Corrientes
        </p>

        <div className="mt-6 flex flex-col gap-1">
          {DATOS.map((d) => (
            <p key={d.rotulo} className="arranque-linea arranque-dato" style={en(d.en)}>
              <span>{d.rotulo}</span>
              <span className="arranque-puntos" />
              {d.memoria ? <span className="arranque-memoria" style={en(d.en)} /> : <span>{d.valor}</span>}
              <span className="arranque-ok arranque-linea" style={en(d.memoria ? d.en + 480 : d.en)}>
                OK
              </span>
            </p>
          ))}
          <p className="arranque-linea arranque-dato" style={en(ESTUDIO)}>
            <span>Estudio</span>
            <span className="arranque-puntos" />
            <span>cargando</span>
          </p>
        </div>

        <div className="arranque-linea arranque-barra mt-3" style={en(ESTUDIO)}>
          <span style={en(ESTUDIO)} />
        </div>

        <p className="arranque-linea mt-6" style={en(ESTUDIO + 200)}>
          <span className="arranque-cursor titila" data-deco />
        </p>
      </div>
    </div>
  )
}
