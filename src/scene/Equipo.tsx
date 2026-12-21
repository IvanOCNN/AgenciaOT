import { Suspense, useCallback, useEffect, useState } from 'react'
import { Integrante } from './Integrante'
import { reparto } from './reparto'

/**
 * La gente en sus puestos.
 *
 * Cada uno va por separado y con su propio límite de error: si el modelo de
 * alguien falla, los demás pueden seguir preparándose. La entrada espera a que
 * todos hayan terminado, incluso los que hubieran fallado.
 */
export function Equipo({ cafeActivo, omitirPendientes, onListo }: {
  cafeActivo: boolean
  omitirPendientes: boolean
  onListo: () => void
}) {
  const [listos, setListos] = useState<string[]>([])
  const marcarListo = useCallback((puesto: string) => {
    setListos((previos) => previos.includes(puesto) ? previos : [...previos, puesto])
  }, [])

  useEffect(() => {
    if (listos.length === reparto.length) onListo()
  }, [listos, onListo])

  return (
    <>
      {reparto.map(({ puesto, datos }) => (!omitirPendientes || listos.includes(puesto.id)) && (
        <Suspense key={puesto.id} fallback={null}>
          <Integrante puesto={puesto} datos={datos} cafeActivo={cafeActivo} onListo={marcarListo} />
        </Suspense>
      ))}
    </>
  )
}
