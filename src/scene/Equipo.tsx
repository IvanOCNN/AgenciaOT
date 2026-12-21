import { Suspense } from 'react'
import { Integrante } from './Integrante'
import { reparto } from './reparto'

/**
 * La gente en sus puestos.
 *
 * Cada uno va por separado y con su propio límite de error: si el modelo de
 * alguien falla o todavía no existe, los demás siguen apareciendo.
 */
export function Equipo({ cafeActivo }: { cafeActivo: boolean }) {
  return (
    <>
      {reparto.map(({ puesto, datos }) => (
        <Suspense key={puesto.id} fallback={null}>
          <Integrante puesto={puesto} datos={datos} cafeActivo={cafeActivo} />
        </Suspense>
      ))}
    </>
  )
}
