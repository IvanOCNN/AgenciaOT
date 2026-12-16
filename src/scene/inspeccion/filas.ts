import type { Dato, ObjetoInspeccionable } from '../../data/objetos'

/**
 * Las filas de la ficha: las del objeto sin las vacías, sin espacios de más
 * y sin repetir etiqueta (la lista las usa de clave).
 */
export function filasDeFicha(objeto: ObjetoInspeccionable): Dato[] {
  const vistas = new Set<string>()
  const filas: Dato[] = []
  for (const { etiqueta, valor } of objeto.datos) {
    const e = etiqueta.trim()
    const v = valor.trim()
    if (!e || !v || vistas.has(e)) continue
    vistas.add(e)
    filas.push({ etiqueta: e, valor: v })
  }
  return filas
}
